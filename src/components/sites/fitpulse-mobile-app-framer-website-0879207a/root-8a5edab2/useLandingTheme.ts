import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const storageKey = 'aurapuntos:landing:theme';
const preference = '(prefers-color-scheme: dark)';
let visitTheme: Theme | null = null;

function savedTheme(): Theme | null {
  if (visitTheme) return visitTheme;
  try {
    const value = localStorage.getItem(storageKey);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    // Browsers can block storage. Manual changes still work for this visit.
    return null;
  }
}

export function useLandingTheme() {
  const [choice, setChoice] = useState(savedTheme);
  const [darkSystem, setDarkSystem] = useState(() => window.matchMedia(preference).matches);
  const theme: Theme = choice ?? (darkSystem ? 'dark' : 'light');

  useEffect(() => {
    const media = window.matchMedia(preference);
    const followSystem = () => setDarkSystem(media.matches);
    function syncTab(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) {
        visitTheme = null;
        setChoice(savedTheme());
      }
    }
    media.addEventListener('change', followSystem);
    window.addEventListener('storage', syncTab);
    followSystem();
    return () => {
      media.removeEventListener('change', followSystem);
      window.removeEventListener('storage', syncTab);
    };
  }, []);

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setChoice(next);
    try {
      localStorage.setItem(storageKey, next);
      visitTheme = null;
    } catch {
      visitTheme = next;
    }
  }

  return { theme, toggleTheme };
}
