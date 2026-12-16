'use client';

import { useState } from 'react';
import { GitCompare } from 'lucide-react';
import { compareBranch, mergeBranch } from '@/lib/actions/merge.actions';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog';

type Review = Awaited<ReturnType<typeof compareBranch>>;

// Bound the comparison table for long documents. Fall back to full text.
function Changes({ before, after }: { before: string; after: string }) {
  if (before === after) return <p className="p-4">No visible text differences.</p>;
  const a = before.split('\n');
  const b = after.split('\n');
  if (a.length * b.length > 500000 || a.length + b.length > 6000) {
    return <div className="grid gap-4 p-4 sm:grid-cols-2">
      <div><strong>Before</strong><pre className="whitespace-pre-wrap">{before}</pre></div>
      <div><strong>After</strong><pre className="whitespace-pre-wrap">{after}</pre></div>
    </div>;
  }
  const lengths = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i][j] = a[i] === b[j] ? 1 + lengths[i + 1][j + 1]
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const rows = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
      rows.push(<div key={i + ':' + j} className="px-3">{'  ' + a[i]}</div>);
      i++; j++;
    } else if (j === b.length || (i < a.length && lengths[i + 1][j] >= lengths[i][j + 1])) {
      rows.push(<div key={i + ':' + j} className="bg-red-500/20 px-3">{'- ' + a[i++]}</div>);
    } else {
      rows.push(<div key={i + ':' + j} className="bg-green-500/20 px-3">{'+ ' + b[j++]}</div>);
    }
  }
  return <div className="font-mono whitespace-pre-wrap">{rows}</div>;
}

export default function BranchReview({ id, branch, editor, ready }: {
  id: string; branch: string; editor: boolean; ready: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState<Review>();
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function load() {
    setBusy(true);
    setMessage('');
    setReview(undefined);
    setPreview(false);
    try {
      setReview(await compareBranch(id, branch));
    } catch {
      setMessage('Comparison unavailable. Check your connection and access.');
    } finally { setBusy(false); }
  }

  async function confirm() {
    if (!review || !preview || !ready || busy) return;
    setBusy(true);
    try {
      const result = await mergeBranch(id, branch, review.version);
      setMessage(result === 'stale' ? 'A document changed. Refresh and review the new result before merging.'
        : result === 'merged' ? 'Merged into main. Your branch is still available.' : 'Already up to date.');
    } catch {
      setMessage('Could not confirm the merge. Refresh the comparison before retrying.');
    } finally {
      setReview(undefined);
      setBusy(false);
    }
  }

  return <Dialog open={open} onOpenChange={next => {
    if (busy) return;
    setOpen(next);
    if (next) void load();
  }}>
    <DialogTrigger disabled={!ready} aria-label="Compare with main" title="Compare with main"
      className="flex h-8 items-center gap-2 rounded-md border border-slate-500/60 px-2 disabled:opacity-50">
      <GitCompare size={16} /><span className="hidden lg:inline">Compare</span>
    </DialogTrigger>
    <DialogContent className="branch-review flex max-h-[88dvh] flex-col overflow-hidden border-slate-500/50 bg-[#151b23] text-sm text-[#f0f6fc] sm:max-w-3xl">
      <DialogTitle className="pr-6 break-all">{branch} → main</DialogTitle>
      <DialogDescription className="text-inherit">
        Text preview only. Merging includes formatting. Overlapping edits combine automatically, so review the result carefully.
      </DialogDescription>
      {review && <>
        <div className="flex gap-4">
          <button className={!preview ? 'border-b-2 border-blue-400' : ''} onClick={() => setPreview(false)}>Branch vs main</button>
          <button className={preview ? 'border-b-2 border-blue-400' : ''} onClick={() => setPreview(true)}>Proposed changes to main</button>
        </div>
        <div className="min-h-0 overflow-auto rounded-md border border-slate-500/40 py-2 [overflow-wrap:anywhere]">
          <Changes before={review.before} after={preview ? review.after : review.sourceText} />
        </div>
        {!review.changed && <p>Main already includes this branch.</p>}
        {review.changed && editor && <button disabled={!ready || busy} className="self-end rounded-md bg-green-700 px-4 py-2 text-white disabled:opacity-50"
          onClick={() => preview ? void confirm() : setPreview(true)}>
          {preview ? 'Confirm merge into main' : 'Review merge result'}
        </button>}
      </>}
      <p role="status">{busy ? 'Working…' : message}</p>
      {!busy && !review && <div className="flex gap-5">
        <button className="underline" disabled={!ready} onClick={load}>Refresh comparison</button>
        <a className="underline" href={'/documents/' + encodeURIComponent(id)} target="_blank" rel="noopener noreferrer">Open main</a>
      </div>}
    </DialogContent>
  </Dialog>;
}
