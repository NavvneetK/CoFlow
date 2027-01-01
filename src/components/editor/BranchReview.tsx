'use client';

import { memo, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GitCompare, GitMerge, LoaderCircle, RefreshCw } from 'lucide-react';
import { compareBranch, mergeBranch } from '@/lib/actions/merge.actions';
import { changedPhrase, compareLines, type Section } from '@/lib/branch-diff';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog';

type Review = Awaited<ReturnType<typeof compareBranch>>;
const button = 'inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-500/40 px-3 py-1.5 text-xs font-medium hover:bg-slate-400/15 disabled:opacity-50';
const primary = button + ' bg-[#238636] text-white hover:bg-[#1a7530]';

function Lines({ lines, other, start, add }: {
  lines: string[]; other: string[]; start: number; add: boolean;
}) {
  return <div className={add ? 'bg-emerald-500/15' : 'bg-red-500/15'}>
    {lines.map((line, index) => {
      const [prefix, changed, suffix] = changedPhrase(line, other[index]);
      return <div key={index} className="flex py-0.5 pr-3">
        <span className="w-12 shrink-0 select-none text-right opacity-60">{start + index}</span>
        <span className="mx-3 select-none">{add ? '+' : '−'}</span>
        <span>{prefix}<mark className={add ? 'bg-emerald-500/30 text-inherit' : 'bg-red-500/30 text-inherit'}>{changed}</mark>{suffix}</span>
      </div>;
    })}
  </div>;
}

const Diff = memo(function Diff({ sections, split }: { sections: Section[]; split: boolean }) {
  return <div className="font-mono text-[13px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
    {sections.map((part, index) => {
      if ('context' in part) {
        const lines = part.context;
        const head = index ? 2 : 0;
        const tail = index === sections.length - 1 ? 0 : 2;
        const hidden = lines.length - head - tail;
        if (hidden <= 1) return <div key={index} className="px-5 py-1 opacity-75">{lines.join('\n')}</div>;
        return <div key={index} className="px-5 py-1">
          {lines.slice(0, head).join('\n')}
          <details className="my-1">
            <summary className="cursor-pointer rounded bg-blue-500/10 px-3 py-1 font-sans text-xs">{hidden} unchanged lines</summary>
            {lines.slice(head, lines.length - tail).join('\n')}
          </details>
          {lines.slice(lines.length - tail).join('\n')}
        </div>;
      }
      return <section key={index} data-change className="scroll-mt-2">
        <div className="bg-blue-500/10 px-5 text-xs leading-7">@@ −{part.oldLine},{part.left.length} +{part.newLine},{part.right.length} @@</div>
        <div className={split ? 'md:grid md:grid-cols-2' : ''}>
          <Lines lines={part.left} other={part.right} start={part.oldLine} add={false} />
          <Lines lines={part.right} other={part.left} start={part.newLine} add />
        </div>
      </section>;
    })}
  </div>;
});

function Comparison({ review, proposed }: { review: Review; proposed: boolean }) {
  const after = proposed ? review.after : review.sourceText;
  const diff = useMemo(() => compareLines(review.before, after), [review.before, after]);
  const [split, setSplit] = useState(false);
  const [position, setPosition] = useState(-1);
  const area = useRef<HTMLDivElement>(null);
  const count = diff.sections.filter(section => 'left' in section).length;
  function move(direction: number) {
    const next = position < 0 ? (direction > 0 ? 0 : count - 1) : (position + direction + count) % count;
    setPosition(next);
    area.current?.querySelectorAll('[data-change]')[next]?.scrollIntoView({ block: 'start' });
  }
  return <>
    <div className="flex items-center gap-2 border-y border-slate-500/30 bg-slate-500/5 px-4 py-2 text-xs">
      {diff.large ? 'Large comparison · full text' : <>
        <strong>{count} {count === 1 ? 'change' : 'changes'}</strong>
        <span className="rounded bg-emerald-500/20 px-2 py-1">+{diff.added}</span>
        <span className="rounded bg-red-500/20 px-2 py-1">−{diff.removed}</span>
      </>}
      {!!count && <>
        <button className={button + ' ml-auto hidden md:flex'} aria-pressed={split} onClick={() => setSplit(!split)}>{split ? 'Unified view' : 'Split view'}</button>
        <span className="ml-auto md:ml-1" aria-live="polite">{position >= 0 && (position + 1) + ' / ' + count}</span>
        <button className={button} aria-label="Previous change" onClick={() => move(-1)}><ArrowUp size={14}/></button>
        <button className={button} aria-label="Next change" onClick={() => move(1)}><ArrowDown size={14}/></button>
      </>}
    </div>
    <div ref={area} className="min-h-0 flex-1 overflow-auto overscroll-contain" tabIndex={0}>
      {diff.large ? <div className="grid gap-5 p-5 md:grid-cols-2">
        <div><strong>Current main</strong><pre className="whitespace-pre-wrap [overflow-wrap:anywhere]">{review.before}</pre></div>
        <div><strong>{proposed ? 'Proposed main' : 'Draft'}</strong><pre className="whitespace-pre-wrap [overflow-wrap:anywhere]">{after}</pre></div>
      </div> : count ? <Diff sections={diff.sections} split={split}/> :
        <p className="p-8 text-center">{review.changed && proposed
          ? 'No visible text changes. Formatting or document structure may still change.'
          : 'No visible text differences.'}</p>}
    </div>
  </>;
}

export default function BranchReview({ id, branch, editor, ready }: {
  id: string; branch: string; editor: boolean; ready: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState<Review>();
  const [proposed, setProposed] = useState(true);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'confirm' | 'saving' | 'refresh' | 'done'>('loading');
  const [message, setMessage] = useState('');
  const request = useRef(0);
  const busy = phase === 'loading' || phase === 'saving';

  async function load() {
    const token = ++request.current;
    setPhase('loading');
    setMessage('Loading both versions…');
    setProposed(true);
    try {
      const result = await compareBranch(id, branch);
      if (request.current !== token) return;
      setReview(result);
      setPhase('ready');
      setMessage(result.changed ? '' : 'Main already includes this branch.');
    } catch {
      if (request.current !== token) return;
      setPhase('refresh');
      setMessage('Comparison unavailable. Check your connection and access.');
    }
  }

  async function confirm() {
    if (!review || !proposed || !ready || !editor || phase !== 'confirm') return;
    setPhase('saving');
    setMessage('Merging and checking main…');
    try {
      const result = await mergeBranch(id, branch, review.version);
      setPhase(result === 'stale' || result === 'unverified' ? 'refresh' : 'done');
      setMessage({
        stale: 'A version changed. Refresh and review before merging.',
        unverified: 'Update sent. Saved main differs from the preview. Check main before retrying.',
        merged: 'Merged into main. Your branch is still available.',
        unchanged: 'Main already includes this branch.',
      }[result]);
    } catch {
      setPhase('refresh');
      setMessage('Could not verify the merge. Check main and refresh before retrying.');
    }
  }

  return <Dialog open={open} onOpenChange={next => {
    if (phase === 'saving') return;
    setOpen(next);
    if (next) {
      setReview(undefined);
      void load();
    } else request.current++;
  }}>
    <DialogTrigger disabled={!ready} aria-label="Compare with main" title="Compare with main"
      className={button + ' h-8 shrink-0'}>
      <GitCompare size={16}/><span className="hidden lg:inline">Compare</span>
    </DialogTrigger>
    <DialogContent showCloseButton={phase !== 'saving'} className="branch-review flex h-[92dvh] max-w-[98vw] flex-col gap-0 overflow-hidden border-slate-500/50 bg-[#10161f] p-0 text-sm text-[#f0f6fc] sm:max-w-[min(1120px,94vw)]">
      <div className="px-5 pt-5 pr-12">
        <DialogTitle className="flex items-center gap-2"><GitCompare size={20}/>Compare changes</DialogTitle>
        <DialogDescription className="mt-3 break-all text-inherit">
          <code className="rounded bg-blue-500/15 px-2 py-1">{branch}</code> → <code className="rounded bg-blue-500/15 px-2 py-1">main</code>
        </DialogDescription>
      </div>
      <div className="mt-3 flex items-center gap-4 px-4 text-xs sm:text-sm">
        {['Proposed changes to main', 'Draft vs. main'].map((label, index) =>
          <button key={label} disabled={busy} aria-pressed={proposed === (index === 0)}
            className="border-b-2 border-transparent py-3 aria-pressed:border-blue-400 aria-pressed:font-semibold"
            onClick={() => { setProposed(index === 0); if (phase === 'confirm') setPhase('ready'); }}>{label}</button>)}
        <button disabled={!ready || busy} title="Refresh comparison" aria-label="Refresh comparison" className={button + ' ml-auto'} onClick={load}><RefreshCw size={14}/></button>
      </div>
      {review ? <Comparison key={review.version + proposed} review={review} proposed={proposed}/> :
        <div className="grid flex-1 place-items-center border-t border-slate-500/30">{busy && <LoaderCircle className="animate-spin"/>}</div>}
      <footer className="flex flex-wrap items-center gap-3 border-t border-slate-500/30 p-4">
        <p role="status" className="min-w-44 flex-1 text-xs">
          {message || (phase === 'confirm' ? 'Merge all changes, including formatting, into main?' :
            'Preview labels show text styles. All formatting carries over. Overlapping edits combine automatically.')}
        </p>
        <a className="text-xs underline" href={'/documents/' + encodeURIComponent(id)} target="_blank" rel="noopener noreferrer">Open main</a>
        {phase === 'refresh' && <button className={button} disabled={!ready} onClick={load}>Refresh preview</button>}
        {editor && review?.changed && proposed && (phase === 'ready' || phase === 'confirm') &&
          <button className={primary} disabled={!ready} onClick={() => phase === 'confirm' ? void confirm() : setPhase('confirm')}>
            <GitMerge size={15}/>{phase === 'confirm' ? 'Confirm merge' : 'Merge into main'}
          </button>}
      </footer>
    </DialogContent>
  </Dialog>;
}
