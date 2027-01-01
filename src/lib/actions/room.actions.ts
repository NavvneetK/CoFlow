'use server';

import { nanoid } from 'nanoid'
import { liveblocks } from '../liveblocks';
import { revalidatePath } from 'next/cache';
import { getAccessType, parseStringify } from '../utils';
import { redirect } from 'next/navigation';
import { branches, requireEditor, requireMember, revisions } from '../branches';
import { currentUser } from '@clerk/nextjs/server';


export const createDocument = async ({ userId, email }: CreateDocumentParams) => {
  const roomId = nanoid();

  try {
    const metadata = {
      creatorId: userId,
      email,
      title: 'Untitled'
    }

    const usersAccesses: RoomAccesses = {
      [email]: ['room:write']
    }

    const room = await liveblocks.createRoom(roomId, {
      metadata,
      usersAccesses,
      defaultAccesses: [],
    });
    
    revalidatePath('/');

    return parseStringify(room);
  } catch (error) {
    console.log(`Error happened while creating a room: ${error}`);
  }
}

export const getDocument = async (roomId: string) => {
  try {
      const { room } = await requireMember(roomId);
      return parseStringify(room);
  } catch (error) {
    console.log(`Error happened while getting a room: ${error}`);
  }
}

export const updateDocument = async (roomId: string, title: string) => {
  try {
    await requireEditor(roomId);
    const updatedRoom = await liveblocks.updateRoom(roomId, {
      metadata: {
        title
      }
    })

    revalidatePath(`/documents/${roomId}`);

    return parseStringify(updatedRoom);
  } catch (error) {
    console.log(`Error happened while updating a room: ${error}`);
  }
}
//on homepage
// This function retrieves all documents for a user

export const getDocuments = async (email: string ) => {
  try {
      const user = await currentUser();
      if (!user || user.emailAddresses[0]?.emailAddress !== email) throw Error('Forbidden');
      const data = [];
      let cursor: string | undefined;
      do {
        const page = await liveblocks.getRooms({ userId: email, startingAfter: cursor });
        data.push(...page.data.filter(room => !room.id.startsWith('branch:')));
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return parseStringify({ data });
  } catch (error) {
    console.log(`Error happened while getting rooms: ${error}`);
  }
}

export const updateDocumentAccess = async ({ roomId, email, userType, updatedBy }: ShareDocumentParams) => {
  try {
    const usersAccesses: RoomAccesses = {
      [email]: getAccessType(userType) as AccessType,
    }

    await requireEditor(roomId);
    const children = await branches(roomId);
    const room = await liveblocks.updateRoom(roomId, { 
      usersAccesses
    })
    await Promise.all(children.map(child => liveblocks.updateRoom(child.id, { usersAccesses })));

    if(room) {
      const notificationId = nanoid();

      await liveblocks.triggerInboxNotification({
        userId: email,
        kind: '$documentAccess',
        subjectId: notificationId,
        activityData: {
          userType,
          title: `You have been granted ${userType} access to the document by ${updatedBy.name}`,
          updatedBy: updatedBy.name,
          avatar: updatedBy.avatar,
          email: updatedBy.email
        },
        roomId
      })
    }

    revalidatePath(`/documents/${roomId}`);
    return parseStringify(room);
  } catch (error) {
    console.log(`Error happened while updating a room access: ${error}`);
  }
}

export const removeCollaborator = async ({ roomId, email }: {roomId: string, email: string}) => {
  try {
    const room = await requireEditor(roomId)

    if(room.metadata.email === email) {
      throw new Error('You cannot remove yourself from the document');
    }

    const children = await branches(roomId);
    await Promise.all(children.map(child => liveblocks.updateRoom(child.id, {
      usersAccesses: { [email]: null }
    })));
    const updatedRoom = await liveblocks.updateRoom(roomId, {
      usersAccesses: {
        [email]: null
      }
    })

    revalidatePath(`/documents/${roomId}`);
    return parseStringify(updatedRoom);
  } catch (error) {
    console.log(`Error happened while removing a collaborator: ${error}`);
  }
}

export const deleteDocument = async (roomId: string) => {
  try {
    await requireEditor(roomId);
    const [children, history] = await Promise.all([branches(roomId), revisions(roomId)]);
    await Promise.all(children.map(child => liveblocks.deleteRoom(child.id)));
    await Promise.all(history.map(snapshot => liveblocks.deleteRoom(snapshot.id)));
    await liveblocks.deleteRoom(roomId);
    revalidatePath('/');
  } catch (error) {
    console.log(`Error happened while deleting a room: ${error}`);
    return;
  }
  redirect('/');
}
