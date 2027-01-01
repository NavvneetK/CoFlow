'use server';

import { branchDirectory, branchId, branchNames, memberRoom, requireMember } from '../branches';
import { validBranch } from '../branch-name';
import { liveblocks } from '../liveblocks';
import { checkpoint } from '../revisions';

export async function refreshBranches(id: string) {
  const { email } = await requireMember(id);
  return branchNames(id, email);
}

export async function refreshDirectory(id: string) {
  const { email } = await requireMember(id);
  return branchDirectory(id, email);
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
    let fork: string | undefined;
    try {
      if (snapshot.status === 'rejected') throw snapshot.reason;
      const bytes = new Uint8Array(snapshot.value);
      const [seed, history] = await Promise.allSettled([
        liveblocks.sendYjsBinaryUpdate(target, bytes),
        checkpoint(id, name, 'Forked from ' + source, email, bytes),
      ]);
      if (history.status === 'rejected') throw history.reason;
      fork = history.value;
      if (seed.status === 'rejected') throw seed.reason;
      const { room: main } = await memberRoom(id, email, true);
      try {
        await liveblocks.updateRoom(target, {
          metadata: { documentId: id, branch: name, parent: source, fork },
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
      if (fork) await liveblocks.deleteRoom(fork);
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
