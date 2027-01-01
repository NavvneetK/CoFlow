
import CollaborativeRoom from '@/components/CollaborativeRoom'
import { getClerkUsers } from '@/lib/actions/user.actions';
import { notFound, redirect } from 'next/navigation';
import React from 'react'

import { branchNames, branchId, memberRoom, requireMember } from '@/lib/branches';
import { validBranch } from '@/lib/branch-name';

const Document = async ({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ branch?: string | string[] }>;
}) => {
  const { id } = await params;
  const { room, email } = await requireMember(id).catch(() => redirect('/'));
    const name = (await searchParams).branch ?? 'main';
    if (name !== 'main' && !validBranch(name)) notFound();
    const [active, names, users] = await Promise.all([
      name === 'main' ? room : memberRoom(id, email, false, name).then(result => result.room).catch(() => notFound()),
      branchNames(id, email).catch(() => ['main']),
      getClerkUsers({ userIds: Object.keys(room.usersAccesses) }),
    ]);

    const userData = (users ?? [])
      .filter((user): user is User => user !== undefined && user !== null)
      .map((user) => ({
        ...user,
        userType: (room.usersAccesses[user.email] as string[] | undefined)?.includes('room:write')
          ? 'editor' as UserType
          : 'viewer' as UserType
      }))

     const currentUserType = [room, active].every(r => (r.usersAccesses[email] as string[] | undefined)?.includes('room:write'))
      ? 'editor' : 'viewer';
 
  

  return (
    <main >
    <CollaborativeRoom 
      key={branchId(id, name)}
      roomId={branchId(id, name)}
      documentId={id}
      branch={name}
      names={names}
      roomMetadata={{
        ...room.metadata,
        creatorId: Array.isArray(room.metadata.creatorId) ? room.metadata.creatorId.join(', ') : room.metadata.creatorId,
        email: Array.isArray(room.metadata.email) ? room.metadata.email.join(', ') : room.metadata.email,
        title: Array.isArray(room.metadata.title) ? room.metadata.title.join(', ') : room.metadata.title
      }}
      users={userData}
      currentUserType={currentUserType}
       
    />
      
      
    </main>
  )
}

export default Document
