import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Coffee, Gift, Pause, Play } from 'lucide-react';
import { Handset, PhoneMask } from './Handset';
import { LANDING_PLANS } from '../../../../utils/landingLogic';
import coldBrew from '../../../../assets/images/reward_cold_brew_1798573005061.jpg';
import './Hero.css';

export type Actions = { onRegister: () => void; onLogin: () => void };
const promo = LANDING_PLANS.find(plan => plan.id === 'negocio')!;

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
        <a className="ap-button secondary" href="#landing-recorrido"><Play size={12} fill="currentColor" aria-hidden="true"/>Ver recorrido</a>
      </div>
    </div>
    <HeroStage />
  </section>;
}

function HeroStage() {
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stage.current;
    if (!el || CSS.supports('(animation-timeline: scroll(root block)) and (animation-range: 40px 400px)')) return;

    // Scrub the same keyframes in browsers without native scroll timelines.
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let end = 400;
    let last = -1;
    const update = () => {
      frame = 0;
      const haloEnd = innerHeight * .7;
      const y = Math.min(Math.max(0, scrollY), Math.max(end, haloEnd));
      if (last === y || reduced.matches) return;
      last = y;
      el.style.setProperty('--deal-progress', String(Math.min(1, Math.max(0, (y - 40) / (end - 40)))));
      el.style.setProperty('--glow-progress', String(Math.min(1, y / haloEnd)));
    };
    const schedule = () => {
      if (!frame && !reduced.matches) frame = requestAnimationFrame(update);
    };
    const measure = () => {
      end = parseFloat(getComputedStyle(el).getPropertyValue('--reveal-end')) || 400;
      last = -1;
      schedule();
    };
    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', measure);
    reduced.addEventListener('change', measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', measure);
      reduced.removeEventListener('change', measure);
    };
  }, []);

  return <div ref={stage} className="ap-stage" role="img" aria-label="Ejemplo de Café Miraflores. Isabella tiene 39 de 45 puntos, 4 visitas y le faltan 6 puntos para su cold brew.">
    <div className="ap-stage-glow" aria-hidden="true" />
    <svg className="ap-stage-arc" viewBox="0 0 900 380" fill="none" aria-hidden="true">
      <path d="M8 367Q311 -95 883 100" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 6" strokeLinecap="round"/>
      <circle cx="883" cy="100" r="4" fill="currentColor"/>
    </svg>
    <div className="ap-widget ap-stamps" aria-hidden="true">
      <small>Café Miraflores</small>
      <strong>4 visitas</strong>
      <div><Coffee/><Coffee/><Coffee/><Coffee/></div>
    </div>
    <div className="ap-widget ap-cappuccino" aria-hidden="true">
      <img width="1200" height="896" src={coldBrew} alt=""/>
      <strong>Cold brew</strong><span>45 puntos</span>
    </div>
    <Handset screen="wallet" />
    <div className="ap-widget ap-credit" aria-hidden="true">
      <Gift/><div><small>Puntos de Isabella</small><strong>39 de 45</strong></div>
      <div className="ap-credit-line" />
    </div>
    <div className="ap-widget ap-goal" aria-hidden="true">
      <div><Coffee/></div><span><strong>Tu próximo café</strong><small>Faltan 6 puntos</small></span>
    </div>
  </div>;
}

export function Invitation({ onLogin, onRegister }: Actions) {
  return <section className="ap-wrap ap-invite">
    <h2 className="ap-title">Crea tu programa de puntos hoy</h2>
    <div>
      <button type="button" onClick={onRegister}>Empezar gratis <ArrowUpRight size={16}/></button>
      <button type="button" onClick={onLogin}>Ya tengo cuenta</button>
    </div>
    <div className="ap-invite-photo"><Handset screen="login" /></div>
    <p>Empieza con 50 tarjetas digitales y cuatro premios para tu negocio.</p>
    <figure>Escanea con tu celular<img loading="lazy" src="/sites/fitpulse-mobile-app-framer-website-0879207a/root-8a5edab2/open.svg" alt="QR para abrir AuraPuntos" width="112" height="112"/></figure>
  </section>;
}
