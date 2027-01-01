import { FloatingNav } from '@/components/landingPage/FloatingNav';
import Hero from '@/components/landingPage/Hero';
import { About, Features, Footer } from '@/components/landingPage/Sections';
import { currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';

const navItems = [
  { name: 'About', link: '#about' },
  { name: 'Features', link: '#features' },
  { name: 'Connect', link: '#connect' },
];

export default async function LandingPage() {
  if (await currentUser()) redirect('/home');
  return <div id="top" className="mx-auto max-w-6xl px-6 sm:px-10">
    <FloatingNav navItems={navItems} />
    <main>
      <Hero/>
      <About/>
      <Features/>
    </main>
    <Footer/>
  </div>;
}
