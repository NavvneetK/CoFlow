'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useStatus } from '@liveblocks/react/suspense';
import { useEditorStatus } from '@liveblocks/react-lexical';
import { Check, ChevronDown, Copy, ExternalLink, GitBranch, GitCompare, GitFork, Plus, Search, X } from 'lucide-react';
import { createBranch, refreshDirectory } from '@/lib/actions/branch.actions';
import BranchWorkspace from './BranchWorkspace';
import { uniqueBranches, validBranch } from '@/lib/branch-name';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

export type BranchProps = {
  documentId: string;
  branch: string;
  names: string[];
  labels: Record<string, string>;
  currentUserType: UserType;
};

function branchPath(id: string, name: string) {
  return '/documents/' + encodeURIComponent(id) + (name === 'main' ? '' : '?branch=' + encodeURIComponent(name));
}

export default function BranchToolbar({ documentId, branch, names, labels: initialLabels, currentUserType }: BranchProps) {
  const [labels, setLabels] = useState(initialLabels);
  const connected = useStatus() === 'connected';
  const status = useEditorStatus();
  const ready = connected && status === 'synchronized';
  const editor = currentUserType === 'editor';
  const [open, setOpen] = useState(false);
  const [newBranch, setNewBranch] = useState(false);
  const [list, setList] = useState(() => uniqueBranches(names, branch));
  const branchUrl = (name: string) => branchPath(documentId, name);
  const [query, setQuery] = useState('');
  const router = useRouter();
  const [switching, startTransition] = useTransition();
  const [creating, setCreating] = useState(false);
  const busy = creating || switching;
  const switchTo = (next: string) => startTransition(() => router.push(branchUrl(next), { scroll: false }));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const name = query.trim();
  const matches = list.filter(item => [item, labels[item]].some(value => value?.toLowerCase().includes(name.toLowerCase())));
  const canCreate = editor && !!name && !list.includes(name) && !Object.values(labels).includes(name);

  useEffect(() => {
    if (!open || !connected || newBranch) return;
    let active = true;
    refreshDirectory(documentId).then(items => {
      if (!active) return;
      setLabels(items.labels);
      setList(uniqueBranches(items.names, branch));
    }).catch(() => {
      if (active) setError('Could not refresh branches. Showing the last known list.');
    });
    return () => { active = false; };
  }, [open, connected, documentId, branch, newBranch]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + branchUrl(branch));
      setNotice('Link copied');
    } catch {
      setNotice('Copy the URL from your address bar');
    }
  }

  function toggle(next: boolean, createMode = false) {
    if (busy) return;
    setNewBranch(createMode);
    setOpen(next);
    setQuery('');
    setError('');
  }

  async function create() {
    if (!ready || busy || !canCreate || !validBranch(name)) return;
    setCreating(true);
    setError('');
    try {
      const message = await createBranch(documentId, branch, name);
      if (message) setError(message);
      else switchTo(name);
    } catch {
      setError('Could not confirm creation. Reopen the menu to check.');
    } finally {
      setCreating(false);
    }
  }

  const control = 'inline-flex h-8 items-center justify-center gap-2 rounded-md border border-[#3d444d] bg-[#212830] px-3 font-medium hover:bg-[#2a313c] focus-visible:outline-2 focus-visible:outline-blue-400';
  const row = 'flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[#262c36] focus-visible:bg-[#262c36] disabled:opacity-50';
  return (
    <div role="group" aria-label="Document branches" className="branch-bar flex w-full shrink-0 items-center gap-2 bg-[#0d1117] px-3 py-2.5 text-sm text-[#f0f6fc] sm:gap-4 sm:px-5">
      <Popover modal open={open} onOpenChange={toggle}>
        <PopoverTrigger className={control + ' min-w-0 max-w-[48vw] sm:max-w-xs'} aria-label={`Switch branches, current branch ${branch}`} title={branch}>
          <GitBranch size={16} className="shrink-0 text-[#9198a1]" />
          <span className="truncate">{labels[branch] || branch}</span>
          <ChevronDown size={14} className="shrink-0" />
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={7} collisionPadding={10} aria-label="Switch branches"
          onOpenAutoFocus={event => { event.preventDefault(); input.current?.focus(); }}
          className="branch-menu z-[100] flex max-h-[var(--radix-popover-content-available-height)] w-[min(340px,92vw)] flex-col overflow-hidden rounded-xl border-[#3d444d] bg-[#151b23] p-0 text-sm text-[#f0f6fc] shadow-2xl">
          <div className="flex items-center justify-between px-4 pt-3 font-semibold">
            {newBranch ? 'Create a branch' : editor ? 'Switch or create a branch' : 'Switch branches'}
            <button aria-label="Close branch menu" onClick={() => toggle(false)} className="rounded p-1 text-[#9198a1] hover:bg-[#262c36]"><X size={16} /></button>
          </div>
          <div className="relative m-3">
            <Search size={15} className="absolute top-2.5 left-2.5 text-[#9198a1]" />
            <input ref={input} value={query} disabled={busy} aria-label={newBranch ? 'Branch name' : 'Find a branch'} autoComplete="off" spellCheck={false}
              placeholder={newBranch ? 'Name your branch' : editor ? 'Find or create a branch…' : 'Find a branch…'}
              className="h-9 w-full rounded-md border border-[#3d444d] bg-[#0d1117] pr-2 pl-8 outline-none focus:border-[#4493f8] focus:ring-1 focus:ring-[#4493f8]"
              onChange={event => { setQuery(event.target.value); setError(''); }}
              onKeyDown={event => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing || !ready || busy) return;
                const match = list.find(item => item === name || labels[item] === name);
                if (match) {
                  if (newBranch) return;
                  if (match === branch) toggle(false);
                  else switchTo(match);
                } else if (name) void create();
              }} />
          </div>
          {newBranch ? <div className="px-4 pb-3 text-xs">
            <p className="flex items-center gap-2"><GitFork size={14}/>Branch from <strong className="truncate">{branch}</strong></p>
            {name && !canCreate && <p role="alert" className="mt-2">This name is already in use.</p>}
          </div> : <>
          <div className="border-b border-[#30363d] px-4 pb-2 text-xs font-semibold text-[#9198a1]">Branches</div>
          <div className="max-h-64 overflow-y-auto py-1">
            {matches.map(item => (
              <div key={item} className="flex items-center">
              <button className={row} disabled={!ready || busy} aria-current={item === branch ? 'true' : undefined}
                onClick={() => item === branch ? toggle(false) : switchTo(item)}>
                <Check size={16} className={item === branch ? 'shrink-0' : 'invisible shrink-0'} />
                <span className="break-all">{labels[item] || item}</span>
                {item === 'main' && <span className="ml-auto rounded-full border border-[#3d444d] px-2 text-xs text-[#9198a1]">default</span>}
              </button>
              <a href={branchUrl(item)} target="_blank" rel="noopener noreferrer"
                title={`Open ${item} in a new tab`} aria-label={`Open ${item} in a new tab`}
                className="mr-2 rounded p-2 text-[#9198a1] hover:text-blue-400"><ExternalLink size={15} /></a>
              </div>
            ))}
            {!matches.length && !canCreate && <p className="px-4 py-2 text-[#9198a1]">No matching branches</p>}
          </div></>}
          {canCreate && (validBranch(name) ? (
            <button className={row + ' border-t border-[#30363d] py-3'} disabled={!ready || busy} onClick={create}>
              <Plus size={17} className="shrink-0" />
              <span className="break-all">{creating ? 'Creating…' : switching ? 'Opening…' : 'Create branch'} <strong>{name}</strong>
                {!newBranch && <span className="block text-xs text-[#9198a1]">from {branch}</span>}
              </span>
            </button>
          ) : <p className="px-4 pb-3 text-xs text-[#e3b341]">Use 1–40 letters, digits, underscores or hyphens. Start with a letter or digit. Main is reserved.</p>)}
          {error && <p role="alert" className="px-4 pb-3 text-xs text-[#ff7b72]">{error}</p>}
          {switching && <p role="status" className="px-4 pb-3 text-xs">Switching branches…</p>}
          {!ready && <p className="px-4 pb-3 text-xs text-[#e3b341]">Waiting for document sync before switching.</p>}
        </PopoverContent>
      </Popover>
      <span className="hidden items-center gap-1.5 text-[#9198a1] sm:flex">
        <GitFork size={15} /><strong className="text-[#f0f6fc]">{list.length}</strong>{list.length === 1 ? 'Branch' : 'Branches'}
      </span>
      <BranchWorkspace id={documentId} branch={branch} editor={editor} ready={ready}
        onUpdate={() => refreshDirectory(documentId).then(items => {
          setLabels(items.labels);
          setList(items.names);
        }).catch(() => setNotice('Reopen the branch list to refresh'))} />
      <span role="status" className="ml-auto hidden items-center gap-2 text-xs text-[#9198a1] sm:flex">
        {notice || <><span className={`size-2 shrink-0 rounded-full ${ready ? 'bg-[#3fb950]' : 'bg-[#d29922]'}`} />
          {!connected ? 'Connecting…' : ready ? 'Synced' : 'Syncing…'}</>}
      </span>
      {branch !== 'main' && (
        <a href={branchPath(documentId, 'main') + '/compare?branch=' + encodeURIComponent(branch)}
          target="_blank" rel="noopener noreferrer" className={control + ' shrink-0'}
          aria-label="Compare with main" title="Compare with main in a new window"
          onClick={event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            const popup = window.open('', '_blank', 'popup,width=1180,height=850,resizable=yes,scrollbars=yes');
            if (!popup) return; // Let the regular link open a tab if popups are blocked.
            popup.opener = null;
            popup.location.replace(event.currentTarget.href);
            event.preventDefault();
          }}>
          <GitCompare size={16}/><span className="hidden lg:inline">Compare</span>
        </a>
      )}
      <button onClick={copyLink} className={control} aria-label="Copy branch link" title="Copy branch link">
        <Copy size={15} /><span className="hidden md:inline">Copy link</span>
      </button>
      {editor && <button onClick={() => toggle(true, true)} disabled={busy} aria-label="New branch" title="New branch"
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-white/10 bg-[#238636] px-3 font-medium text-white hover:bg-[#29903b]">
        <Plus size={16} /><span className="hidden sm:inline">New branch</span>
      </button>}
    </div>
  );
}
