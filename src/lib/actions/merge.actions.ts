'use server';

import { checkpoint, copyContent, digest as hash, documentFrom } from '../revisions';
import * as Y from 'yjs';
import { memberEmail, memberRoom } from '../branches';
import { validBranch } from '../branch-name';
import { liveblocks } from '../liveblocks';

// Lexical stores a format bitmask on the map preceding each text run.
const formats = ['bold', 'italic', 'strikethrough', 'underline', 'code', 'subscript', 'superscript', 'highlight'];

function readText(node: Y.XmlText, depth = 0): string {
  if (depth > 64) throw Error('Document too deeply nested');
  const parts: string[] = [];
  let style = '';
  for (const { insert } of node.toDelta()) {
    if (insert instanceof Y.Map && insert.get('__type') === 'text') {
      const mask = Number(insert.get('__format'));
      style = formats.filter((_, bit) => mask & (1 << bit)).join(', ');
    } else if (typeof insert === 'string') parts.push(style ? '[' + style + '] ' + insert + ' [/]' : insert);
    else if (insert instanceof Y.XmlText) {
      const tag = insert.getAttribute('__tag');
      const heading = tag === 'h1' ? '# ' : tag === 'h2' ? '## ' : tag === 'h3' ? '### ' : '';
      parts.push(heading + readText(insert, depth + 1));
    } else if (insert instanceof Y.Map && insert.get('__type') === 'linebreak') parts.push('\n');
    else if (insert instanceof Y.XmlElement) parts.push('[embedded content]');
  }
  return parts.join(depth === 0 ? '\n' : '');
}

function blocks(doc: Y.Doc) {
  const result = new Map<string, Y.XmlText>();
  for (const { insert } of doc.get('root', Y.XmlText).toDelta()) {
    if (insert instanceof Y.XmlText) {
      const { client, clock } = Y.createRelativePositionFromTypeIndex(insert, 0).type!;
      result.set(client + '-' + clock, insert);
    }
  }
  return result;
}

// Fork history is optional. A slow or missing checkpoint must not block the live diff.
async function forkSnapshot(key: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      liveblocks.getYjsDocumentAsBinaryUpdate(key),
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 4000); }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function snapshots(id: string, name: string, write: boolean) {
  if (!validBranch(name)) throw Error('Invalid branch');
  const email = await memberEmail();
  const versions = await Promise.all(['main', name].map(async branch => {
    const { room } = await memberRoom(id, email, write, branch);
    const key = String(room.metadata.fork || '');
    const [snapshot, fork] = await Promise.all([
      liveblocks.getYjsDocumentAsBinaryUpdate(room.id),
      !write && branch !== 'main' && key.startsWith('revision:' + id + ':')
        ? forkSnapshot(key) : null,
    ]);
    return { bytes: new Uint8Array(snapshot), room, fork };
  }));
  const [base, incoming] = versions.map(version => version.bytes);
  const editors = Object.keys(versions[0].room.usersAccesses).filter(user =>
    versions.every(({ room }) => room.usersAccesses[user]?.some(p => p === 'room:write')));
  const source = versions[1].room;
  const version = hash(base) + hash(incoming);
  const reviewer = String(source.metadata.reviewer || '');
  const approved = reviewer !== '' && editors.includes(reviewer) && source.metadata.approved === version;
  return { base, incoming, version, source, email, editors, reviewer, approved, forkBytes: versions[1].fork, canMerge: editors.includes(email) };
}

export async function reviewRequest(id: string, name: string, version: string, action: 'request' | 'approve' | 'close', reviewer = '') {
  const current = await snapshots(id, name, true);
  if (current.version !== version) throw Error('Stale');
  const { source, email, editors } = current;
  if (action === 'request') {
    if (reviewer === email || !editors.includes(reviewer) || current.reviewer) throw Error('Invalid reviewer');
    await liveblocks.updateRoom(source.id, { metadata: { reviewer, requester: email, approved: null } });
  } else if (action === 'approve' && email === current.reviewer && email !== source.metadata.requester) {
    await liveblocks.updateRoom(source.id, { metadata: { approved: version } });
  } else if (action === 'close' && email === source.metadata.requester) {
    await liveblocks.updateRoom(source.id, { metadata: { reviewer: null, requester: null, approved: null } });
  } else throw Error('Forbidden');
}

function applyBranch(target: Y.Doc, incoming: Uint8Array) {
  const updates: Uint8Array[] = [];
  const collect = (update: Uint8Array) => updates.push(update);
  target.on('update', collect);
  Y.applyUpdate(target, incoming);
  target.off('update', collect);
  return updates.length ? Y.mergeUpdates(updates) : null;
}

function resolveBlocks(target: Y.Doc, left: Y.Doc, right: Y.Doc, choices: Record<string, string>) {
  const originals = blocks(left);
  const drafts = blocks(right);
  const merged = blocks(target);
  for (const [key, side] of Object.entries(choices)) {
    const from = side === 'main' ? originals.get(key) : side === 'draft' ? drafts.get(key) : undefined;
    const to = merged.get(key);
    if (!from || !to) throw Error('Invalid choice');
    copyContent(to, from);
  }
}

export async function compareBranch(id: string, name: string, choices: Record<string, string> = {}) {
  const { base, incoming, version, canMerge, email, editors, source, reviewer, approved, forkBytes } = await snapshots(id, name, false);
  const target = new Y.Doc();
  const branch = new Y.Doc();
  try {
    const root = target.get('root', Y.XmlText);
    const other = branch.get('root', Y.XmlText);
    Y.applyUpdate(target, base);
    Y.applyUpdate(branch, incoming);
    const before = readText(root);
    const sourceText = readText(other);
    const overlaps: { key: string; main: string; draft: string; combined: string }[] = [];
    if (forkBytes) {
      const fork = documentFrom(new Uint8Array(forkBytes));
      const left = blocks(target);
      const right = blocks(branch);
      for (const [key, original] of blocks(fork)) {
        const a = left.get(key);
        const b = right.get(key);
        if (!a || !b) continue;
        const main = readText(a, 1);
        const draft = readText(b, 1);
        const prior = readText(original, 1);
        if (main !== prior && draft !== prior && main !== draft) overlaps.push({ key, main, draft, combined: '' });
      }
      fork.destroy();
    }
    // Capture only the CRDT operations main has not received, including deletions.
    const update = applyBranch(target, incoming);
    const merged = blocks(target);
    for (const conflict of overlaps) conflict.combined = readText(merged.get(conflict.key)!, 1);
    if (Object.keys(choices).length) {
      const left = documentFrom(base);
      try {
        resolveBlocks(target, left, branch, choices);
      } finally {
        left.destroy();
      }
    }
    const after = readText(root);
    return { before, sourceText, after, version, changed: !!update, canMerge, overlaps, hasFork: !!forkBytes,
      reviewer, approved, assigned: reviewer === email, requested: source.metadata.requester === email,
      editors: canMerge ? editors.filter(user => user !== email) : [] };
  } finally {
    target.destroy();
    branch.destroy();
  }
}

export async function mergeBranch(id: string, name: string, version: string, choices: Record<string, string> = {}) {
  const current = await snapshots(id, name, true);
  if (version !== current.version) return 'stale';
  if (current.reviewer && (!current.approved || Object.keys(choices).length)) throw Error('Review required');
  const target = new Y.Doc();
  try {
    target.get('root', Y.XmlText);
    Y.applyUpdate(target, current.base);
    const update = applyBranch(target, current.incoming);
    if (!update) return 'unchanged';
    let outgoing = update;
    if (Object.keys(choices).length) {
      const left = documentFrom(current.base);
      const right = documentFrom(current.incoming);
      const vector = Y.encodeStateVector(left);
      try {
        resolveBlocks(target, left, right, choices);
        outgoing = Y.encodeStateAsUpdate(target, vector);
      } finally {
        left.destroy();
        right.destroy();
      }
    }
    await checkpoint(id, 'main', 'Before merging ' + name, current.email, current.base);
    // A checkpoint upload can take long enough for permissions, approval or content to change.
    const latest = await snapshots(id, name, true);
    if (latest.version !== version || latest.reviewer !== current.reviewer || latest.approved !== current.approved) return 'stale';
    await liveblocks.sendYjsBinaryUpdate(id, outgoing);
    // A collaborator can write between validation and upload. Verify the saved
    // state before reporting success, including formatting and deletions.
    const saved = new Uint8Array(await liveblocks.getYjsDocumentAsBinaryUpdate(id));
    if (hash(saved) !== hash(Y.encodeStateAsUpdate(target))) return 'unverified';
    await liveblocks.updateRoom(current.source.id, { metadata: {
      merged: new Date().toISOString(), reviewer: null, requester: null, approved: null,
    } });
    return 'merged';
  } finally {
    target.destroy();
  }
}
