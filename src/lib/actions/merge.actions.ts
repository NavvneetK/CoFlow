'use server';

import { createHash } from 'node:crypto';
import * as Y from 'yjs';
import { requireMember } from '../branches';
import { validBranch } from '../branch-name';
import { liveblocks } from '../liveblocks';

// Lexical stores paragraphs as XmlText and text metadata as embedded maps.
function readText(node: Y.XmlText, depth = 0): string {
  if (depth > 64) throw Error('Document too deeply nested');
  const parts: string[] = [];
  for (const { insert } of node.toDelta()) {
    if (typeof insert === 'string') parts.push(insert);
    else if (insert instanceof Y.XmlText) {
      const tag = insert.getAttribute('__tag');
      const heading = tag === 'h1' ? '# ' : tag === 'h2' ? '## ' : tag === 'h3' ? '### ' : '';
      parts.push(heading + readText(insert, depth + 1));
    } else if (insert instanceof Y.Map && insert.get('__type') === 'linebreak') parts.push('\n');
    else if (insert instanceof Y.XmlElement) parts.push('[embedded content]');
  }
  return parts.join(depth === 0 ? '\n' : '');
}

async function prepare(id: string, name: string, write: boolean) {
  if (!validBranch(name)) throw Error('Invalid branch');
  const [main, source] = await Promise.all([
    requireMember(id, write), requireMember(id, write, name),
  ]);
  const [base, incoming] = await Promise.all([main, source].map(async ({ room }) =>
    new Uint8Array(await liveblocks.getYjsDocumentAsBinaryUpdate(room.id))));
  const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
  const version = hash(base) + hash(incoming);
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
    const updates: Uint8Array[] = [];
    target.on('update', update => updates.push(update));
    Y.applyUpdate(target, incoming);
    const after = readText(root);
    const update = updates.length ? Y.mergeUpdates(updates) : null;
    return { update, review: { before, sourceText, after, version, changed: !!update } };
  } finally {
    target.destroy();
    branch.destroy();
  }
}

export async function compareBranch(id: string, name: string) {
  return (await prepare(id, name, false)).review;
}

export async function mergeBranch(id: string, name: string, version: string) {
  const { review, update } = await prepare(id, name, true);
  if (version !== review.version) return 'stale';
  if (!update) return 'unchanged';
  await liveblocks.sendYjsBinaryUpdate(id, update);
  return 'merged';
}
