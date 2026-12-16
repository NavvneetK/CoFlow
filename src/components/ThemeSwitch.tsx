'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

const key = 'coflow:theme';

export default function ThemeSwitch() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    function readTheme() {
      try { setLight(localStorage.getItem(key) === 'light'); } catch { /* Storage is optional. */ }
    }
    readTheme();
    window.addEventListener('storage', readTheme);
    return () => window.removeEventListener('storage', readTheme);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-workspace-light', light);
    return () => { root.removeAttribute('data-workspace-light'); };
  }, [light]);

  const label = light ? 'Switch to dark mode' : 'Switch to light mode';
  return (
    <button type="button" title={label} aria-label={label}
      className="shrink-0 rounded-md border border-slate-400/40 p-2 hover:bg-slate-400/15"
      onClick={() => {
        setLight(!light);
        try { localStorage.setItem(key, light ? 'dark' : 'light'); } catch { /* Use in-memory preference. */ }
      }}>
      {light ? <Moon size={17} /> : <Sun size={17} />}
    </button>
  );
}
