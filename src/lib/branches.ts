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
  if (typeof id !== 'string' || id.startsWith('branch:')) throw Error('Forbidden');
  const room = await liveblocks.getRoom(branchId(id, name));
  if (name !== 'main' && (room.metadata.documentId !== id || room.metadata.branch !== name)) throw Error('Unknown branch');
  const access = room.usersAccesses[email];
  if (!access?.some(p => p === 'room:write' || (!edit && p === 'room:read'))) throw Error('Forbidden');
  return { room, email };
}

export const requireEditor = async (id: string) => (await requireMember(id, true)).room;

export async function branchNames(id: string, email: string) {
  const children = await branches(id);
  return uniqueBranches(children.filter(room => room.usersAccesses[email]?.length)
    .map(room => room.metadata.branch as string).sort());
}

export async function branches(id: string) {
  const rooms: RoomData[] = [];
  let cursor: string | undefined;
  do {
    const page = await liveblocks.getRooms({ query: { metadata: { documentId: id } }, startingAfter: cursor });
    rooms.push(...page.data.filter(room => validBranch(room.metadata.branch)
      && room.id === branchId(id, room.metadata.branch)));
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return rooms;
}
