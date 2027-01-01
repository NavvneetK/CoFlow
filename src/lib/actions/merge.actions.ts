'use server';

import { createHash } from 'node:crypto';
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

function hash(bytes: Uint8Array) {
  return createHash('sha256').update(bytes).digest('hex');
}

async function snapshots(id: string, name: string, write: boolean) {
  if (!validBranch(name)) throw Error('Invalid branch');
  const email = await memberEmail();
  const versions = await Promise.all(['main', name].map(async branch => {
    const { room } = await memberRoom(id, email, write, branch);
    const bytes = new Uint8Array(await liveblocks.getYjsDocumentAsBinaryUpdate(room.id));
    return { bytes, writable: room.usersAccesses[email]?.some(access => access === 'room:write') };
  }));
  const [base, incoming] = versions.map(version => version.bytes);
  return { base, incoming, version: hash(base) + hash(incoming), canMerge: versions.every(version => version.writable) };
}

function applyBranch(target: Y.Doc, incoming: Uint8Array) {
  const updates: Uint8Array[] = [];
  const collect = (update: Uint8Array) => updates.push(update);
  target.on('update', collect);
  Y.applyUpdate(target, incoming);
  target.off('update', collect);
  return updates.length ? Y.mergeUpdates(updates) : null;
}

export async function compareBranch(id: string, name: string) {
  const { base, incoming, version, canMerge } = await snapshots(id, name, false);
  const target = new Y.Doc();
  const branch = new Y.Doc();
  try {
    const root = target.get('root', Y.XmlText);
    const other = branch.get('root', Y.XmlText);
    Y.applyUpdate(target, base);
    Y.applyUpdate(branch, incoming);
    const before = readText(root);
    const sourceText = readText(other);
    // Capture only the CRDT operations main has not received, including deletions.
    const update = applyBranch(target, incoming);
    const after = readText(root);
    return { before, sourceText, after, version, changed: !!update, canMerge };
  } finally {
    target.destroy();
    branch.destroy();
  }
}

export async function mergeBranch(id: string, name: string, version: string) {
  const current = await snapshots(id, name, true);
  if (version !== current.version) return 'stale';
  const target = new Y.Doc();
  try {
    target.get('root', Y.XmlText);
    Y.applyUpdate(target, current.base);
    const update = applyBranch(target, current.incoming);
    if (!update) return 'unchanged';
    await liveblocks.sendYjsBinaryUpdate(id, update);
    // A collaborator can write between validation and upload. Verify the saved
    // state before reporting success, including formatting and deletions.
    const saved = new Uint8Array(await liveblocks.getYjsDocumentAsBinaryUpdate(id));
    return hash(saved) === hash(Y.encodeStateAsUpdate(target)) ? 'merged' : 'unverified';
  } finally {
    target.destroy();
  }
}
