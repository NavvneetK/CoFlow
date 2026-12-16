'use client';

import Theme from './plugins/Theme';
import ToolbarPlugin from './plugins/ToolbarPlugin';
import { HeadingNode } from '@lexical/rich-text';
import { AutoFocusPlugin } from '@lexical/react/LexicalAutoFocusPlugin';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import React from 'react';
import { FloatingComposer, liveblocksConfig, LiveblocksPlugin, useEditorStatus, FloatingThreads} from '@liveblocks/react-lexical';
import Loader from '../Loader';
import FloatingToolbarPlugin from './plugins/FloatingToolbarPlugin';
import { useThreads } from '@liveblocks/react/suspense';
import BranchToolbar, { type BranchProps } from './BranchToolbar';
import Comments from '../Comments';
import { DeleteModal } from '../DeleteModal';

// Catch any errors that occur during Lexical updates and log them
// or throw them as needed. If you don't throw them, Lexical will
// try to recover gracefully without losing user data.

function Placeholder() {
  return <div className="editor-placeholder">Enter some rich text...</div>;
}

export function Editor(props: BranchProps) {
  const { currentUserType, documentId } = props;
  const status = useEditorStatus();
  const { threads } = useThreads();

  
  const initialConfig = liveblocksConfig({
    namespace: 'Editor',
    nodes: [HeadingNode],
    onError: (error: Error) => {
      console.error(error);
      throw error;
    },
    theme: Theme,
    editable:currentUserType==='editor', 
  });

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <BranchToolbar {...props} />
      <div className="editor-container flex min-h-0 w-full flex-1 flex-col">
        <div className="toolbar-wrapper flex min-w-full justify-between">
          <ToolbarPlugin />
          {currentUserType === 'editor' && props.branch === 'main' && <DeleteModal roomId={documentId} />}
        </div>

       <div className="editor-wrapper flex min-h-0 flex-1 flex-col items-center justify-start">
          {status === 'not-loaded' || status === 'loading' ? <Loader /> : (
            <div className="editor-inner min-h-[1100px] relative mb-5 h-fit w-full max-w-[800px] shadow-md lg:mb-10">
              <RichTextPlugin
                contentEditable={
                  <ContentEditable className="editor-input h-full" />
                }
                placeholder={<Placeholder />}
                ErrorBoundary={LexicalErrorBoundary}
              />
              {currentUserType === 'editor' && <FloatingToolbarPlugin />}
           <HistoryPlugin />
              <AutoFocusPlugin />
            </div>
          )}


          {/* {currentUserType==='editor' && <FloatingToolbarPlugin/>} */}

          
          <LiveblocksPlugin>
            <FloatingComposer className='w-[20px]'/>
            <FloatingThreads threads={threads} />
            <Comments />
          </LiveblocksPlugin>
        </div>
      </div>
    </LexicalComposer>
  );
}
