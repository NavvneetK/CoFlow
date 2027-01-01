import { createHash, randomUUID } from 'node:crypto';
import * as Y from 'yjs';
import { liveblocks } from './liveblocks';

export function digest(bytes: Uint8Array) {
  return createHash('sha256').update(bytes).digest('hex');
}

export async function checkpoint(id: string, branch: string, title: string, author: string, bytes: Uint8Array) {
  const key = 'revision:' + id + ':' + randomUUID();
  await liveblocks.createRoom(key, {
    defaultAccesses: [],
    metadata: { revisionDoc: id, revisionOf: branch, title: title.slice(0, 200), author, saved: new Date().toISOString(), digest: digest(bytes) },
  });
  try {
    await liveblocks.sendYjsBinaryUpdate(key, bytes);
    return key;
  } catch (error) {
    await liveblocks.deleteRoom(key);
    throw error;
  }
}

export function documentFrom(bytes: Uint8Array) {
  const doc = new Y.Doc();
  doc.get('root', Y.XmlText);
  Y.applyUpdate(doc, bytes);
  return doc;
}

// Yjs types already attached to another document cannot be inserted directly.
// Copy Lexical's embedded maps and paragraph attributes recursively.
export function copyContent(target: Y.XmlText, source: Y.XmlText) {
  target.delete(0, target.length);
  for (const key of Object.keys(target.getAttributes())) target.removeAttribute(key);
  for (const [key, value] of Object.entries(source.getAttributes())) target.setAttribute(key, value);
  for (const { insert, attributes } of source.toDelta()) {
    if (typeof insert === 'string') target.insert(target.length, insert, attributes);
    else if (insert instanceof Y.XmlText) {
      const child = new Y.XmlText();
      target.insertEmbed(target.length, child, attributes);
      copyContent(child, insert);
    } else if (insert instanceof Y.Map || insert instanceof Y.XmlElement) {
      target.insertEmbed(target.length, insert.clone(), attributes);
    } else throw Error('Unsupported document element');
  }
}
