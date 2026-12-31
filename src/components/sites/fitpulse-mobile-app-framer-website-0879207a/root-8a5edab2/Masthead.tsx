import { useEffect, useRef, useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import './Masthead.css';

const links = [
  ['Inicio', 'top'],
  ['Funciones', 'landing-capacidades'],
  ['Recorrido', 'landing-recorrido'],
  ['Planes', 'landing-planes'],
  ['Contacto', 'landing-contacto'],
] as const;

export function Wordmark({ onHome, disabled }: { onHome?: () => void; disabled?: boolean }) {
  const brand = <>
    <span className="ap-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="currentColor">
        <path d="M14 4c1.4 6.1 3.1 8.3 10 10-6.9 1.8-8.6 3.9-10 10-1.5-6.1-3.2-8.2-10-10 6.8-1.7 8.5-3.9 10-10Z"/>
        <circle cx="24" cy="6" r="2.6"/><circle cx="23.7" cy="23.8" r="4.2"/>
      </svg>
    </span>
    <span className="ap-name">AuraPuntos</span>
  </>;
  return onHome
    ? <button className="ap-wordmark" type="button" disabled={disabled} onClick={onHome} aria-label="AuraPuntos, inicio">{brand}</button>
    : <a className="ap-wordmark" href="#top" aria-label="AuraPuntos, inicio">{brand}</a>;
}

interface NavigationProps {
  theme: 'light' | 'dark';
  onLogin: () => void;
  onThemeChange: () => void;
}

export function ThemeSwitch({ theme, onThemeChange }: Pick<NavigationProps, 'theme' | 'onThemeChange'>) {
  const label = theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  return <button type="button" className="ap-theme" aria-label={label} title={label} onClick={onThemeChange}>
    {theme === 'dark' ? <Sun aria-hidden="true"/> : <Moon aria-hidden="true"/>}
  </button>;
}

export function Masthead({ theme, onLogin, onThemeChange }: NavigationProps) {
  const [expanded, setExpanded] = useState(false);
  const [compact, setCompact] = useState(false);
  const [active, setActive] = useState<string>('top');
  const trigger = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    const items = links.map(([, id]) => document.getElementById(id));
    let frame = 0;
    function update() {
      frame = 0;
      const marker = Math.min(window.innerHeight * .36, 320);
      const current = items.reduce((id, el) =>
        el && el.getBoundingClientRect().top <= marker ? el.id : id, 'top');
      setActive(current);
      setCompact(window.scrollY > 180);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const desktop = window.matchMedia('(min-width: 901px)');
    function close() { setExpanded(false); }
    function dismiss(event: Event) {
      if (!header.current?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { close(); trigger.current?.focus(); }
    }
    desktop.addEventListener('change', close);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      desktop.removeEventListener('change', close);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [expanded]);

  return <>
    <a href="#ap-content" className="ap-skip">Saltar al contenido</a>
    <header ref={header} className="ap-nav" data-open={expanded} data-compact={compact}
      onClick={event => {
        if ((event.target as Element).closest('a')) setExpanded(false);
      }}>
      <div className="ap-home"><Wordmark /></div>
      <ThemeSwitch theme={theme} onThemeChange={onThemeChange} />
      <button type="button" className="ap-toggle" ref={trigger} aria-label={expanded ? 'Cerrar menú' : 'Abrir menú'}
        aria-controls="ap-links" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}
      </button>
      <nav id="ap-links" aria-label="Secciones de AuraPuntos">
        {links.map(([label,id]) => <a key={id} href={'#'+id} aria-current={id === active ? 'location' : undefined}>{label}</a>)}
      </nav>
      <button className="ap-login" type="button" onClick={onLogin}>Ingresar</button>
    </header>
  </>;
}
