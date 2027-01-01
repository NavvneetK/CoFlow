'use server';

import { branchId, branchNames, memberRoom, requireMember } from '../branches';
import { validBranch } from '../branch-name';
import { liveblocks } from '../liveblocks';

export async function refreshBranches(id: string) {
  const { email } = await requireMember(id);
  return branchNames(id, email);
}

export async function createBranch(id: string, source: string, name: string) {
  if (!validBranch(name) || (source !== 'main' && !validBranch(source))) {
    return 'Choose a name other than main using letters, numbers, underscores or hyphens.';
  }
  const target = branchId(id, name);
  try {
    const { email } = await requireMember(id, true);
    const from = branchId(id, source);
    if (source !== 'main') await memberRoom(id, email, true, source);
    // Wait for both results so cleanup only removes a reservation we own.
    const [reservation, snapshot] = await Promise.allSettled([
      liveblocks.createRoom(target, { defaultAccesses: [] }),
      liveblocks.getYjsDocumentAsBinaryUpdate(from),
    ]);
    if (reservation.status === 'rejected') throw reservation.reason;
    try {
      if (snapshot.status === 'rejected') throw snapshot.reason;
      await liveblocks.sendYjsBinaryUpdate(target, new Uint8Array(snapshot.value));
      const { room: main } = await memberRoom(id, email, true);
      try {
        await liveblocks.updateRoom(target, {
          metadata: { documentId: id, branch: name },
          usersAccesses: main.usersAccesses,
        });
      } catch (error) {
        // A lost response can still mean the room was published.
        const check = await liveblocks.getRoom(target).catch(() => null);
        if (!check) return 'Could not confirm creation. Reopen the branch menu to check.';
        if (check.metadata.branch !== name) throw error;
      }
      return null;
    } catch (error) {
      await liveblocks.deleteRoom(target);
      throw error;
    }
  } catch (error) {
    if (error instanceof Error && 'status' in error && error.status === 409) {
      return 'That branch already exists. Reopen the menu to switch to it.';
    }
    return 'Could not create branch. Check your connection, edit access and whether the name is taken.';
  }
}
