'use client';

import { useState } from 'react';
import { GitBranch, GitCompare } from 'lucide-react';

export default function ReviewExample() {
  const [tab, setTab] = useState('Compare');
  return <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#10192b] text-left shadow-2xl">
    <div className="flex flex-wrap gap-1 border-b border-white/10 p-3">
      {['main', 'launch', 'Compare'].map(name =>
        <button key={name} aria-pressed={name === tab} onClick={() => setTab(name)}
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-300 transition-colors hover:bg-white/5 aria-pressed:bg-violet-400/20 aria-pressed:text-violet-200">
          {name === 'Compare' ? <GitCompare size={15}/> : <GitBranch size={15}/>}{name}
        </button>)}
    </div>
    <div className="min-h-56 p-6 sm:p-8" aria-live="polite">
      <h3 className="mb-4 text-xl font-semibold">Launch announcement</h3>
      <p className="mb-3 text-slate-300">Our new studio opens next week.</p>
      {tab !== 'launch' && <p className={tab === 'Compare' ? 'rounded bg-rose-400/10 p-2 text-rose-200' : ''}>
        {tab === 'Compare' && '− '}Join us on Thursday.
      </p>}
      {tab !== 'main' && <p className={tab === 'Compare' ? 'mt-1 rounded bg-emerald-400/10 p-2 text-emerald-200' : ''}>
        {tab === 'Compare' && '+ '}Join us on Friday at 4 pm.
      </p>}
    </div>
  </div>;
}
