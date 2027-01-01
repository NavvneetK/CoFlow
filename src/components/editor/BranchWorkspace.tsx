'use client';

import { useState } from 'react';
import Link from 'next/link';
import { GitBranch, GitMerge, History, Network } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog';
import { manageBranch, restoreRevision, saveRevision, workspace } from '@/lib/actions/history.actions';

type Data = Awaited<ReturnType<typeof workspace>>;
const control = 'rounded-md border border-slate-500/40 px-2.5 py-1.5 text-xs hover:bg-slate-500/15 disabled:opacity-50';

function graphRows(tree: Data['tree']) {
  const labels = new Map(tree.map(item => [item.name, item.label]));
  const children = new Map<string, Data['tree']>();
  for (const item of tree) {
    const parent = labels.has(item.parent) ? item.parent : 'main';
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)!.push(item);
  }
  function descend(parent: string, depth: number): Array<{ item: Data['tree'][number]; depth: number }> {
    return (children.get(parent) || []).flatMap(item => [
      { item, depth }, ...descend(item.name, depth + 1),
    ]);
  }
  return descend('main', 0);
}

export default function BranchWorkspace({ id, branch, editor, ready, onUpdate }: {
  id: string; branch: string; editor: boolean; ready: boolean; onUpdate: () => void;
}) {
  const [data, setData] = useState<Data>();
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [title, setTitle] = useState('');
  const [restore, setRestore] = useState<{ key: string; version: string }>();
  const path = '/documents/' + encodeURIComponent(id);

  async function run(task?: () => Promise<void>) {
    setBusy(true);
    setNotice('');
    try {
      await task?.();
      setData(await workspace(id, branch));
    } catch {
      setNotice('Could not confirm the operation. Check the latest document, access, and branch name before retrying.');
      setRestore(undefined);
    } finally {
      setBusy(false);
    }
  }

  function change(name: string, action: string, label?: string) {
    void run(async () => {
      await manageBranch(id, name, action, label);
      if (name === branch && (action === 'archived' || action === 'trash')) {
        window.location.assign(path);
        return;
      }
      onUpdate();
    });
  }

  return <Dialog onOpenChange={open => {
    if (!open) return;
    setRestore(undefined);
    setData(undefined);
    void run();
  }}>
    <DialogTrigger disabled={busy} title="Branches and history" aria-label="Branches and history"
      className="inline-flex h-8 shrink-0 items-center gap-2 rounded-md border border-slate-500/40 px-2 hover:bg-slate-500/10">
      <Network size={16}/><span className="hidden lg:inline">History</span>
    </DialogTrigger>
    <DialogContent className="branch-review flex max-h-[85dvh] flex-col border-slate-500/40 bg-[#10161f] p-5 text-sm text-slate-100 sm:max-w-3xl">
      <DialogTitle>Branches and history</DialogTitle>
      <DialogDescription className="break-all text-inherit">Current branch · {branch}</DialogDescription>
      <div className="flex gap-4 border-b border-slate-500/30">
        {['Branch graph', 'Checkpoints'].map((tab, index) =>
          <button key={tab} aria-pressed={history === (index === 1)} onClick={() => setHistory(index === 1)}
            className="flex items-center gap-2 border-b-2 border-transparent pb-2 aria-pressed:border-blue-400">
            {index ? <History size={16}/> : <GitBranch size={16}/>}{tab}
          </button>)}
      </div>
      <div className="min-h-0 overflow-y-auto">
        {data && !history && <>
          <a className="inline-flex items-center gap-2 font-semibold" href={path}><GitBranch size={16}/>main</a>
          {data.tree.length === 0 && <p className="mt-3 opacity-70">Create a branch to start a draft.</p>}
          {graphRows(data.tree).map(({ item, depth }) => <div key={item.name}
            style={{ marginLeft: 8 + Math.min(depth, 5) * 18 }}
            className="flex flex-wrap items-center gap-2 border-l border-slate-500/50 py-3 text-xs">
            <span className="relative w-4 border-t border-slate-500/50">
              <span className="absolute -top-1 -right-1 size-2 rounded-full bg-violet-400"/>
            </span>
            <div className="min-w-32 flex-1 break-all">
              <div className="flex items-center gap-1">
                <span className="opacity-70">{item.parent || 'Origin unknown'} →</span>
                {item.state === 'active' ? <a className="font-semibold underline" href={path + '?branch=' + item.name}>{item.label}</a> : <strong>{item.label} · {item.state}</strong>}
              </div>
              {item.label !== item.name && <p>Link name · {item.name}</p>}
              {item.merged && <p className="flex items-center gap-1"><GitMerge size={13}/>Merged into main · {new Date(item.merged).toLocaleDateString()}</p>}
              {item.reviewer && <p>Reviewer · {item.reviewer}</p>}
            </div>
            {item.state === 'active' && (ready && !busy
              ? <Link className={control} prefetch={false} href={path + '/compare?branch=' + encodeURIComponent(item.name)}>Review</Link>
              : <button className={control} disabled>Waiting for sync…</button>)}
            {editor && item.editable && <fieldset disabled={busy || !ready} className="flex gap-1">
              {item.state === 'active' ? <>
                <button className={control} onClick={() => {
                  const label = window.prompt('Branch display name (shared links keep their original name)', item.label)?.trim();
                  if (label && label !== item.label) change(item.name, 'rename', label);
                }}>Rename</button>
                <button className={control} onClick={() => change(item.name, 'archived')}>Archive</button>
                <button className={control} onClick={() => {
                  if (window.confirm('Move ' + item.label + ' to trash? You can restore it here.')) change(item.name, 'trash');
                }}>Delete</button>
              </> : <button className={control} onClick={() => change(item.name, 'active')}>Restore</button>}
            </fieldset>}
          </div>)}
        </>}
        {data && history && <>
          {editor && <form className="flex gap-2 pb-4" onSubmit={event => {
            event.preventDefault();
            void run(async () => {
              await saveRevision(id, branch, title);
              setTitle('');
              setRestore(undefined);
            });
          }}>
            <input className="min-w-0 flex-1 rounded-md border border-slate-500/50 bg-transparent px-3" placeholder="Describe this version" aria-label="Checkpoint name"
              value={title} maxLength={100} onChange={event => setTitle(event.target.value)}/>
            <button className={control} disabled={busy || !ready || !title.trim()}>Save checkpoint</button>
          </form>}
          {!data.history.length && <p>No checkpoints yet.</p>}
          {data.history.map(item => <div key={item.key} className="flex flex-wrap items-center gap-3 border-t border-slate-500/30 py-3">
            <div className="flex-1 break-words"><strong>{item.title}</strong>
              <p className="text-xs opacity-75">{item.author} · {new Date(item.date).toLocaleString()}</p></div>
            {editor && <button className={control} disabled={!ready || busy} onClick={() => run(async () => {
              const confirmed = restore?.key === item.key;
              const version = await restoreRevision(id, branch, item.key, confirmed ? restore.version : undefined);
              if (confirmed) {
                setRestore(undefined);
                setNotice('Restored. The previous version is saved in history.');
              } else setRestore({ key: item.key, version });
            })}>{restore?.key === item.key ? 'Confirm restore' : 'Restore'}</button>}
            {restore?.key === item.key && <p className="w-full text-xs">Replace the current branch content with this version? A backup will be saved. <button className="underline" onClick={() => setRestore(undefined)}>Cancel</button></p>}
          </div>)}
        </>}
      </div>
      <p role="status" className="text-xs">{busy ? 'Updating…' : notice}</p>
    </DialogContent>
  </Dialog>;
}
