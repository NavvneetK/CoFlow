'use client';

import { ClientSideSuspense, RoomProvider } from '@liveblocks/react/suspense'
import React, { useEffect, useRef, useState } from 'react'
import { Editor } from '@/components/editor/Editor'
import Header from '@/components/Header'
import { SignedIn, SignedOut, SignInButton, UserButton } from '@clerk/nextjs'
import ActiveCollaborators from './ActiveCollaborators';
import { Input } from './ui/input';
import Image from 'next/image';
import { updateDocument } from '@/lib/actions/room.actions';
import Loader from './Loader';
import ShareModal from './ShareModal';
import ThemeSwitch from './ThemeSwitch';

const CollaborativeRoom = ({ documentId: roomId, roomId: activeRoom, branch, names, labels, roomMetadata,users,currentUserType }: {
    documentId: string;
    branch: string;
    names: string[];
    labels: Record<string, string>;
    roomId: string;
    roomMetadata: {
      title: string;
      creatorId: string;
      email: string;
    };
    users: User[];
    // currentUserType: 'editor' | 'viewer';
    currentUserType: UserType
  }) => {
  
  

  const [documentTitle, setDocumentTitle] = useState(roomMetadata.title);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const updateTitleHandler = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      setLoading(true);

      try {
        if (documentTitle !== roomMetadata.title) {
          const updatedDocument = await updateDocument(roomId, documentTitle);

          if (updatedDocument) {
            setEditing(false);
          }
        }
        console.log(`title of this document is updated to: ${documentTitle}`);
      } catch (error) {
        console.error(error);
      }

      setLoading(false);
    }
  }

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setEditing(false);
        updateDocument(roomId, documentTitle);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
     return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [roomId, documentTitle])

  useEffect(() => {
    if(editing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [editing])
  


    return (
      <div>
        <RoomProvider id={activeRoom}>
          <ClientSideSuspense fallback={<Loader/>}>
            <div className='collaborative-room'>
              <Header>
                <div ref={containerRef} className='flex w-fit items-center justify-center gap-2'>
                  {editing && !loading ? (
                    <Input type="text"
                      value={documentTitle} ref={inputRef} placeholder="Enter Title"
                      onChange={(e) => setDocumentTitle(e.target.value)}
                      onKeyDown={updateTitleHandler}
                      disabled={!editing}
                      className="document-title-input"
                    />
                  ) : (
                    <>
                      <p className='document-title'>{documentTitle}</p>
                    </>
                  )
                  }

                  {currentUserType === 'editor' && !editing && (
                    <Image src="/assets/icons/edit.svg"
                      alt='edit'
                      width={24}
                      height={24}
                      onClick={() => setEditing(true)}
                      className='pointer' />
                  )}

                  {currentUserType !== 'editor' && !editing && (
                    <p className='view-only-tag'>View Only</p>
                  )}

                  {loading && <p className='text-sm text-gray-400 '>Saving...</p>}
                  
                </div>
                

                <div className='flex flex-1 items-center justify-end gap-2 sm:gap-3'>
                  <ActiveCollaborators />
                  <ThemeSwitch />
                  <ShareModal
                    roomId={roomId}
                    collaborators={users}
                    creatorId={roomMetadata.creatorId}
                    currentUserType={currentUserType}
                  
                  />

                  <SignedOut>
                    <SignInButton />
                  </SignedOut>

                  <SignedIn>
                    <UserButton />
                  </SignedIn>

                </div>


              </Header>
              <Editor documentId={roomId} branch={branch} names={names} labels={labels} currentUserType={currentUserType}/>
            </div>
          </ClientSideSuspense>
        </RoomProvider>
      </div>
    )
  }

export default CollaborativeRoom
