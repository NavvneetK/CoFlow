import { ArrowUp, GitBranch, GitPullRequest, History, MessageSquare, Users, Github, ShieldCheck } from 'lucide-react';
import ReviewExample from './ReviewExample';

const features = [
  { icon: Users, title: 'Live editing', copy: 'See who’s writing and follow edits as they happen in the same draft.' },
  { icon: GitBranch, title: 'Document branches', copy: 'Try another opening or rewrite a section in a separate draft. Share a link to that version.' },
  { icon: MessageSquare, title: 'Comments', copy: 'Discuss a passage in context and resolve the thread when the edit is complete.' },
  { icon: GitPullRequest, title: 'Review and merge', copy: 'Compare drafts side by side, invite an editor to review and choose how overlapping edits fit together.' },
  { icon: History, title: 'Checkpoints', copy: 'Name a version before a big rewrite. Restore it later from the branch history.' },
  { icon: ShieldCheck, title: 'Sharing controls', copy: 'Choose who can read a document and who can edit, branch and merge it.' },
];

export function About() {
  return <section id="about" className="grid scroll-mt-16 items-center gap-10 border-t border-white/10 py-20 md:grid-cols-2 md:gap-16">
    <div>
      <h2 className="text-sm font-medium text-violet-300">About CoFlow</h2>
      <p className="my-5 text-3xl font-semibold tracking-tight sm:text-4xl">A shared document with room for another draft.</p>
      <p className="leading-7 text-slate-300">CoFlow gives teams a place to write together and explore different versions. Start a branch when you want to try an idea, then review exactly which lines would change in the shared document.</p>
      <p className="mt-4 text-sm text-slate-400">Switch between main, launch and Compare to try the example.</p>
    </div>
    <ReviewExample/>
  </section>;
}

export function Features() {
  return <section id="features" className="scroll-mt-16 border-t border-white/10 py-20">
    <h2 className="mb-10 text-3xl font-semibold tracking-tight sm:text-4xl">Features</h2>
    <ul className="grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
      {features.map(({ icon: Icon, title, copy }) => <li key={title}>
        <Icon aria-hidden size={24} className="mb-4 text-violet-300"/>
        <h3 className="mb-2 text-lg font-semibold">{title}</h3>
        <p className="leading-7 text-slate-300">{copy}</p>
      </li>)}
    </ul>
  </section>;
}

export function Footer() {
  return <footer id="connect" className="flex flex-wrap items-center gap-6 border-t border-white/10 py-9 text-sm text-slate-300">
    <span className="mr-auto font-semibold text-white">CoFlow © {new Date().getFullYear()}</span>
    <a className="inline-flex items-center gap-2 hover:text-white" href="https://github.com/NavvneetK/CoFlow" target="_blank" rel="noopener noreferrer"><Github size={16}/>GitHub</a>
    <a href="https://github.com/NavvneetK/CoFlow/issues" className="hover:text-white">Give feedback</a>
    <a href="#top" className="inline-flex items-center gap-2 hover:text-white">Back to top <ArrowUp size={16}/></a>
  </footer>;
}
