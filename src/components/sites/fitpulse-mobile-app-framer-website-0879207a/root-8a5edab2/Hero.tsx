import { useState } from 'react';
import { ArrowUpRight, Coffee, Gift, Pause, Play } from 'lucide-react';
import { Handset, PhoneMask } from './Handset';
import { LANDING_PLANS } from '../../../../utils/landingLogic';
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
        <a className="ap-button secondary" href="#landing-recorrido"><Play size={12} fill="currentColor" aria-hidden="true"/>Ver demo</a>
      </div>
    </div>
    <div className="ap-stage" role="img" aria-label="Ejemplo de Café Origen. Camila tiene 27 de 30 puntos, 4 visitas y le faltan 3 puntos para su capuchino.">
      <Handset />
      <div className="ap-widget ap-credit" aria-hidden="true">
        <Gift/><div><small>Puntos de Camila</small><strong>27 de 30</strong></div>
        <div className="ap-credit-line" />
      </div>
      <div className="ap-widget ap-goal" aria-hidden="true">
        <div><Coffee/></div><span><strong>Tu próximo café</strong><small>Faltan 3 puntos</small></span>
      </div>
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
