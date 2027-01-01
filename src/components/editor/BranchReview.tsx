'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowUp, GitCompare, GitMerge, LoaderCircle, RefreshCw } from 'lucide-react';
import { type compareBranch, mergeBranch, reviewRequest } from '@/lib/actions/merge.actions';
import { changedPhrase, compareLines, type Section } from '@/lib/branch-diff';
import ThemeSwitch from '../ThemeSwitch';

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

export default function BranchReview({ id, branch }: { id: string; branch: string }) {
  const [review, setReview] = useState<Review>();
  const [proposed, setProposed] = useState(true);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'confirm' | 'saving' | 'refresh' | 'done'>('loading');
  const [message, setMessage] = useState('Loading both versions…');
  const pending = useRef<AbortController | null>(null);
  const busy = phase === 'loading' || phase === 'saving';
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [reviewer, setReviewer] = useState('');

  async function request(action: 'request' | 'approve' | 'close') {
    if (!review) return;
    setPhase('saving');
    setMessage('Updating review…');
    try {
      await reviewRequest(id, branch, review.version, action, reviewer);
      await load();
    } catch {
      setMessage('Could not update this request. Refresh to check the latest version and reviewer.');
      setPhase('refresh');
    }
  }

  const load = useCallback(async (next: Record<string, string> = {}, expected?: string) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setPhase('loading');
    setMessage('Loading both versions…');
    setProposed(true);
    try {
      const response = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, branch, choices: next }),
        signal: controller.signal,
      });
      if (pending.current !== controller) return;
      if (response.status === 403) {
        setMessage('Check that you’re signed in and have access to both active branches.');
        setPhase('refresh');
        return;
      }
      if (!response.ok) throw Error('Comparison failed');
      const result: Review = await response.json();
      if (pending.current !== controller) return;
      if (expected && result.version !== expected) {
        setMessage('A version changed. Refresh to review the latest edits.');
        setPhase('refresh');
        return;
      }
      setChoices(next);
      setReview(result);
      setPhase('ready');
      setMessage(result.changed && !result.hasFork ? 'Fork history unavailable. Review overlapping edits manually.' : '');
    } catch {
      if (pending.current !== controller) return;
      setPhase('refresh');
      setMessage(controller.signal.aborted ? 'Comparison timed out. Retry or return to the draft.' : 'Could not load both versions. Check your connection and retry.');
    } finally {
      clearTimeout(timeout);
    }
  }, [id, branch]);

  useEffect(() => {
    void load();
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [load]);

  async function confirm() {
    if (!review?.canMerge || !proposed || phase !== 'confirm') return;
    setPhase('saving');
    setMessage('Merging and checking main…');
    try {
      const result = await mergeBranch(id, branch, review.version, choices);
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

  return <main className="branch-review mx-auto flex h-dvh max-w-[1440px] flex-col overflow-hidden bg-[#10161f] text-sm text-[#f0f6fc]">
      <div className="px-5 pt-5">
        <div className="flex items-center gap-2">
          <h1 className="mr-auto flex items-center gap-2 text-lg font-semibold"><GitCompare size={20}/>Compare changes</h1>
          <ThemeSwitch />
          <Link className={button} prefetch={false} href={'/documents/' + encodeURIComponent(id) + '?branch=' + encodeURIComponent(branch)}>
            <ArrowLeft size={16}/>Back to draft
          </Link>
        </div>
        <p className="mt-3 break-all">
          <code className="rounded bg-blue-500/15 px-2 py-1">{branch}</code> → <code className="rounded bg-blue-500/15 px-2 py-1">main</code>
          <span className="ml-3 text-xs opacity-75">Saved versions · Refresh to include new edits</span>
        </p>
      </div>
      <div className="mt-3 flex items-center gap-4 px-4 text-xs sm:text-sm">
        {['Proposed changes to main', 'Draft vs. main'].map((label, index) =>
          <button key={label} disabled={busy} aria-pressed={proposed === (index === 0)}
            className="border-b-2 border-transparent py-3 aria-pressed:border-blue-400 aria-pressed:font-semibold"
            onClick={() => { setProposed(index === 0); if (phase === 'confirm') setPhase('ready'); }}>{label}</button>)}
        <button disabled={busy} title="Refresh comparison" aria-label="Refresh comparison" className={button + ' ml-auto'} onClick={() => load()}><RefreshCw size={14}/></button>
      </div>
      {review?.changed && phase !== 'done' && <div className="max-h-[30dvh] overflow-auto px-4 pb-2 text-xs">
        {review.canMerge && <fieldset disabled={phase !== 'ready'} className="flex flex-wrap items-center gap-2">
          {review.reviewer ? <>
            <strong>{review.approved ? 'Approved by' : 'Review requested from'} {review.reviewer}</strong>
            {review.assigned && !review.approved && proposed && <button className={button} onClick={() => request('approve')}>Approve changes</button>}
            {review.requested && <button className={button} onClick={() => request('close')}>Close request</button>}
          </> : review.editors.length > 0 && !Object.keys(choices).length && <>
            <select aria-label="Reviewer" className="max-w-full rounded border border-slate-500/40 bg-slate-800 p-1.5 text-white" value={reviewer} onChange={event => setReviewer(event.target.value)}>
              <option value="">Choose an editor</option>
              {review.editors.map(email => <option key={email}>{email}</option>)}
            </select>
            <button className={button} disabled={!reviewer} onClick={() => request('request')}>Request review</button>
          </>}
        </fieldset>}
        {proposed && review.overlaps.length > 0 && <details className="mt-2 rounded-md border border-amber-500/50 p-2">
          <summary className="cursor-pointer">Edited on both branches · {review.overlaps.length} paragraphs</summary>
          {review.overlaps.map(item => <fieldset key={item.key} disabled={!review.canMerge || !!review.reviewer || phase !== 'ready'} className="mt-2 grid gap-2 sm:grid-cols-3">
            {(['main', 'draft', 'combined'] as const).map(side =>
              <button key={side} aria-pressed={(choices[item.key] || 'combined') === side}
                className="rounded border border-slate-500/40 p-2 text-left whitespace-pre-wrap [overflow-wrap:anywhere] aria-pressed:border-blue-400 aria-pressed:bg-blue-500/10"
                onClick={() => {
                  const next = { ...choices };
                  if (side === 'combined') delete next[item.key];
                  else next[item.key] = side;
                  void load(next, review.version);
                }}><strong className="block capitalize">{side}</strong>{item[side]}</button>)}
          </fieldset>)}
        </details>}
      </div>}
      {review ? <Comparison key={review.version + proposed} review={review} proposed={proposed}/> :
        <div className="grid flex-1 place-items-center border-t border-slate-500/30 px-6 text-center">
          {busy ? <LoaderCircle aria-label="Loading comparison" className="animate-spin"/> :
            <div><p>{message}</p><button className={button + ' mt-4'} onClick={() => load()}>Retry comparison</button></div>}
        </div>}
      <footer className="flex flex-wrap items-center gap-3 border-t border-slate-500/30 p-4">
        <p role="status" className="min-w-44 flex-1 text-xs">
          {(!review && !busy) ? '' : message || (!review?.changed ? 'Main already includes this branch.' : phase === 'confirm' ? 'Merge all changes, including formatting, into main?' :
            'Preview labels show text styles. All formatting carries over. Overlapping edits combine automatically.')}
        </p>
        <Link className="text-xs underline" prefetch={false} href={'/documents/' + encodeURIComponent(id)}>Open main</Link>
        {phase === 'refresh' && review && <button className={button} onClick={() => load()}>Refresh preview</button>}
        {review?.canMerge && (!review.reviewer || review.approved) && review.changed && proposed && (phase === 'ready' || phase === 'confirm') &&
          <button className={primary} onClick={() => phase === 'confirm' ? void confirm() : setPhase('confirm')}>
            <GitMerge size={15}/>{phase === 'confirm' ? 'Confirm merge' : 'Merge into main'}
          </button>}
      </footer>
  </main>;
}
