import { currentUser } from '@clerk/nextjs/server';
import type { RoomData } from '@liveblocks/node';
import { liveblocks } from './liveblocks';

import { uniqueBranches, validBranch } from './branch-name';

export function branchId(id: string, name: string) {
  return name === 'main' ? id : `branch:${id}:${name}`;
}

export async function memberEmail() {
  const user = await currentUser();
  const email = user?.emailAddresses[0]?.emailAddress;
  if (!email) throw Error('Forbidden');
  return email;
}

export async function requireMember(id: string, edit = false, name = 'main') {
  return memberRoom(id, await memberEmail(), edit, name);
}

// Reuse the authenticated identity for multiple room checks within one request.
export async function memberRoom(id: string, email: string, edit = false, name = 'main') {
  if (typeof id !== 'string' || id.includes(':')) throw Error('Forbidden');
  const room = await liveblocks.getRoom(branchId(id, name));
  if (name !== 'main' && (room.metadata.documentId !== id || room.metadata.branch !== name)) throw Error('Unknown branch');
  if (name !== 'main' && ['archived', 'trash'].includes(String(room.metadata.state))) throw Error('Inactive branch');
  const access = room.usersAccesses[email];
  if (!access?.some(p => p === 'room:write' || (!edit && p === 'room:read'))) throw Error('Forbidden');
  return { room, email };
}

export const requireEditor = async (id: string) => (await requireMember(id, true)).room;

export async function branchNames(id: string, email: string) {
  return (await branchDirectory(id, email)).names;
}

export async function branchDirectory(id: string, email: string) {
  const children = await branches(id);
  const visible = children.filter(room => room.usersAccesses[email]?.length && !['archived', 'trash'].includes(String(room.metadata.state)));
  const labels: Record<string, string> = {};
  for (const { metadata } of visible) {
    labels[String(metadata.branch)] = String(metadata.label || metadata.branch);
  }
  return { names: uniqueBranches(Object.keys(labels).sort()), labels };
}

async function listRooms(metadata: Record<string, string>) {
  const rooms: RoomData[] = [];
  let cursor: string | undefined;
  do {
    const page = await liveblocks.getRooms({ query: { metadata }, startingAfter: cursor });
    rooms.push(...page.data);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return rooms;
}

export async function branches(id: string) {
  const rooms = await listRooms({ documentId: id });
  return rooms.filter(room => validBranch(room.metadata.branch) && room.id === branchId(id, room.metadata.branch));
}

export async function revisions(id: string, branch?: string) {
  const rooms = await listRooms(branch ? { revisionDoc: id, revisionOf: branch } : { revisionDoc: id });
  return rooms.filter(room => room.id.startsWith('revision:' + id + ':'));
}
