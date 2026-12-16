
import CollaborativeRoom from '@/components/CollaborativeRoom'
import { getDocument } from '@/lib/actions/room.actions';
import { getClerkUsers } from '@/lib/actions/user.actions';
import { currentUser } from '@clerk/nextjs/server';
import { notFound, redirect } from 'next/navigation';
import React from 'react'

import { branchNames, branchId, requireMember } from '@/lib/branches';
import { validBranch } from '@/lib/branch-name';

const Document = async ({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ branch?: string | string[] }>;
}) => {
  const { id } = await params;
  const clerkUser = await currentUser();
  if (!clerkUser) redirect('/');

  const room = await getDocument(id);

    if(!room) 
      redirect('/');


    const email = clerkUser.emailAddresses[0].emailAddress;
    const name = (await searchParams).branch ?? 'main';
    if (name !== 'main' && !validBranch(name)) notFound();
    const active = name === 'main' ? room : (await requireMember(id, false, name).catch(() => notFound())).room;
    const names = await branchNames(id, email).catch(() => ['main']);
    if (!names.includes(name)) names.push(name);

    // Assess the permissions of the user to access the document
    const userIds=Object.keys(room.usersAccesses);
    const users=await getClerkUsers({userIds});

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
