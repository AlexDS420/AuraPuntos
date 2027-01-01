import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const storageKey = 'aurapuntos:landing:theme';
let visitTheme: Theme | null = null;

function savedTheme(): Theme {
  try {
    return localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function useLandingTheme({ landing = false } = {}) {
  // Start the public page in light mode, then carry manual choices into the app.
  const [theme, setTheme] = useState<Theme>(() => visitTheme ?? (landing ? 'light' : savedTheme()));

  useEffect(() => {
    visitTheme = theme;
  }, [theme]);

  useEffect(() => {
    function syncTab(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) setTheme(savedTheme());
    }
    window.addEventListener('storage', syncTab);
    return () => window.removeEventListener('storage', syncTab);
  }, []);

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // This visit still supports manual theme changes when storage is blocked.
    }
  }

  return { theme, toggleTheme };
}
