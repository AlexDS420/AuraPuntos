import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CircleUserRound, Coffee, Gift, Menu, Pause, Play, X } from 'lucide-react';
import { Handset, PhoneMask } from './Handset';
import { LANDING_PLANS } from '../../../../utils/landingLogic';
import './Hero.css';

export type Actions = { onRegister: () => void; onLogin: () => void };
const links = [
  ['Inicio','top'], ['Funciones','landing-capacidades'], ['Recorrido','landing-recorrido'],
  ['Planes','landing-planes'], ['Contacto','landing-contacto']
];
const promo = LANDING_PLANS.find(plan => plan.id === 'negocio')!;

export function Wordmark() {
  return <a className="ap-wordmark" href="#top"><span aria-hidden="true" />AuraPuntos</a>;
}

export function Masthead({ onLogin }: Pick<Actions,'onLogin'>) {
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: Event) {
      if (!header.current?.contains(event.target as Node)) setExpanded(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { setExpanded(false); trigger.current?.focus(); }
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [expanded]);
  return <header ref={header} className="ap-nav" data-open={expanded}
    onClick={event => { if ((event.target as HTMLElement).closest('a')) setExpanded(false); }}>
    <Wordmark />
    <button type="button" className="ap-toggle" ref={trigger} aria-label={expanded ? 'Cerrar menú' : 'Abrir menú'}
      aria-controls="ap-links" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? <X /> : <Menu />}
    </button>
    <nav id="ap-links" aria-label="Secciones de AuraPuntos">
      {links.map(([label,id]) => <a key={id} href={'#'+id}><span>{label}</span></a>)}
    </nav>
    <button className="ap-button" type="button" onClick={onLogin}>Ingresar</button>
  </header>;
}

export function Hero({ onRegister, onPromo }: Pick<Actions,'onRegister'> & { onPromo: () => void }) {
  const [paused, setPaused] = useState(false);
  return <section className="ap-hero" aria-labelledby="landing-title">
    <PhoneMask />
    <div className="ap-hero-copy">
      <div className="ap-promotion" data-paused={paused}>
        <a href="#landing-planes" onClick={event => { event.preventDefault(); onPromo(); }}
          aria-label={'Promoción del plan Negocio, S/ '+promo.annualMonthlyEquivalentPen+' al mes con pago anual. Ver planes'}>
          <span aria-hidden="true"><b>Promoción plan Negocio</b><b>Con facturación anual</b></span>
          <em>S/ {promo.annualMonthlyEquivalentPen}/mes</em>
        </a>
        <button type="button" aria-label={paused ? 'Reanudar promoción' : 'Pausar promoción'} aria-pressed={paused}
          onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}</button>
      </div>
      <h1 id="landing-title">Tus clientes vuelven<br className="ap-wide" /> por los premios</h1>
      <p>Da puntos por cada compra. Tus clientes ven su saldo y canjean premios desde el celular, sin descargar una app.</p>
      <div className="ap-actions">
        <button className="ap-button" onClick={onRegister}>Crear cuenta gratis</button>
        <a className="ap-button secondary" href="#landing-recorrido"><Play size={12} fill="currentColor" aria-hidden="true"/>Ver demo</a>
      </div>
    </div>
    <div className="ap-stage" role="img" aria-label="Ejemplo de Café Origen. Camila tiene 27 de 30 puntos, 4 visitas y le faltan 3 puntos para su capuchino.">
      <Handset />
      <div className="ap-widget ap-credit" aria-hidden="true"><Gift/>Puntos acumulados<small>Café Origen</small><strong>0027</strong><span>pts</span></div>
      <div className="ap-widget ap-round" aria-hidden="true"><strong>90</strong>%</div>
      <div className="ap-widget ap-visits" aria-hidden="true"><CircleUserRound/> Visitas <strong>04</strong>
        <svg viewBox="0 0 210 40" fill="none" stroke="white"><path d="M0 28 L19 28 25 12 30 24 44 24 47 34 52 21 68 21 75 10 78 18 81 16 88 30 96 30 99 24 108 24 112 6 117 31 125 23 139 23 152 17 158 28 169 24 178 30 190 7 199 15 209 15" /></svg>
      </div>
      <div className="ap-widget ap-goal" aria-hidden="true"><strong>03</strong><Coffee/><div><i/><i/><i/><i/><i/></div></div>
    </div>
  </section>;
}

export function Invitation({ onLogin, onRegister }: Actions) {
  return <section className="ap-wrap ap-invite">
    <h2 className="ap-title">Crea tu programa de puntos hoy</h2>
    <div>
      <button type="button" onClick={onRegister}>Empezar gratis <ArrowUpRight size={16}/></button>
      <button type="button" onClick={onLogin}>Ya tengo cuenta</button>
    </div>
    <div className="ap-invite-photo"><Handset /></div>
    <p>Empieza con 50 tarjetas digitales y cuatro premios para tu negocio.</p>
    <figure>Escanea con tu celular<img loading="lazy" src="/sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/open.svg" alt="QR para abrir AuraPuntos" width="112" height="112"/></figure>
  </section>;
}
