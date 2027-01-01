import Link from 'next/link';

export function FloatingNav({ navItems }: { navItems: { name: string; link: string }[] }) {
  return <nav aria-label="Page sections"
    className="fixed inset-x-0 top-4 z-50 mx-auto flex w-fit items-center gap-5 rounded-xl border border-white/15 bg-slate-900/85 px-5 py-3 text-sm text-slate-200 shadow-lg backdrop-blur-xl">
    <Link href="#top" className="font-semibold text-violet-200">CoFlow</Link>
    {navItems.map(item => <Link key={item.link} href={item.link} className="transition-colors hover:text-violet-300">
      {item.name}
    </Link>)}
  </nav>;
}
