'use server';

import * as Y from 'yjs';
import { branches, branchId, memberRoom, requireMember, revisions } from '../branches';
import { validBranch } from '../branch-name';
import { liveblocks } from '../liveblocks';
import { checkpoint, copyContent, digest, documentFrom } from '../revisions';

async function access(id: string, name: string, edit: boolean) {
  const main = await requireMember(id, edit);
  if (name === 'main') return main;
  if (!validBranch(name)) throw Error('Invalid branch');
  return memberRoom(id, main.email, edit, name);
}

export async function workspace(id: string, name: string) {
  const { email } = await access(id, name, false);
  const [rooms, snapshots] = await Promise.all([branches(id), revisions(id, name)]);
  const tree = rooms.filter(room => room.usersAccesses[email]?.length)
    .map(({ metadata: m, usersAccesses }) => ({
      name: String(m.branch), label: String(m.label || m.branch), parent: String(m.parent || ''),
      state: String(m.state || 'active'), reviewer: String(m.reviewer || ''),
      merged: String(m.merged || ''), editable: usersAccesses[email]?.some(p => p === 'room:write'),
    }));
  const history = snapshots
    .map(({ id: key, metadata: m }) => ({
      key, title: String(m.title), author: String(m.author), date: String(m.saved),
    })).sort((a, b) => b.date.localeCompare(a.date));
  return { tree, history };
}

export async function manageBranch(id: string, name: string, action: string, label = '') {
  if (!validBranch(name)) throw Error('Invalid branch');
  const { email } = await requireMember(id, true);
  const room = await liveblocks.getRoom(branchId(id, name));
  if (room.metadata.documentId !== id || room.metadata.branch !== name ||
    !room.usersAccesses[email]?.some(p => p === 'room:write')) throw Error('Forbidden');
  if (action === 'rename') {
    if (!validBranch(label)) throw Error('Invalid label');
    const siblings = await branches(id);
    if (siblings.some(other => other.id !== room.id && [other.metadata.label, other.metadata.branch].includes(label))) {
      throw Error('Name taken');
    }
    await liveblocks.updateRoom(room.id, { metadata: { label } });
  } else {
    if (!['active', 'archived', 'trash'].includes(action)) throw Error('Invalid state');
    await liveblocks.updateRoom(room.id, { metadata: { state: action } });
  }
}

export async function saveRevision(id: string, name: string, title: string) {
  if (!title.trim() || title.length > 100) throw Error('Invalid title');
  const { room, email } = await access(id, name, true);
  const bytes = new Uint8Array(await liveblocks.getYjsDocumentAsBinaryUpdate(room.id));
  await checkpoint(id, name, title.trim(), email, bytes);
}

export async function restoreRevision(id: string, name: string, key: string, expected?: string) {
  const { room, email } = await access(id, name, true);
  if (!key.startsWith('revision:' + id + ':')) throw Error('Invalid checkpoint');
  const revision = await liveblocks.getRoom(key);
  if (revision.metadata.revisionOf !== name || revision.metadata.revisionDoc !== id) throw Error('Wrong branch');
  const [current, saved] = await Promise.all([room.id, key].map(async roomId =>
    new Uint8Array(await liveblocks.getYjsDocumentAsBinaryUpdate(roomId))));
  if (digest(saved) !== revision.metadata.digest) throw Error('Checkpoint unavailable');
  const version = digest(current);
  if (!expected) return version;
  if (expected !== version) throw Error('Stale');
  const target = documentFrom(current);
  const source = documentFrom(saved);
  try {
    const vector = Y.encodeStateVector(target);
    target.transact(() => copyContent(target.get('root', Y.XmlText), source.get('root', Y.XmlText)));
    await checkpoint(id, name, 'Before restoring ' + revision.metadata.title, email, current);
    const latest = new Uint8Array(await liveblocks.getYjsDocumentAsBinaryUpdate(room.id));
    if (digest(latest) !== version) throw Error('Stale');
    await liveblocks.sendYjsBinaryUpdate(room.id, Y.encodeStateAsUpdate(target, vector));
    const result = new Uint8Array(await liveblocks.getYjsDocumentAsBinaryUpdate(room.id));
    if (digest(result) !== digest(Y.encodeStateAsUpdate(target))) throw Error('Verify result');
    return 'restored';
  } finally {
    target.destroy();
    source.destroy();
  }
}
