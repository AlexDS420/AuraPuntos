import { Bell, Coffee, Gift, Home, Menu, QrCode, Star, User } from 'lucide-react';
import latte from '../../../../assets/images/reward_cappuccino_1798573003601.jpg';
import cake from '../../../../assets/images/reward_coffee_cake_1798573005216.jpg';
import './Handset.css';

// Original device coordinates in the 1440 × 945 stage. The cutouts keep fingers above the screen.
export function PhoneMask() {
  return <svg width="0" height="0" aria-hidden="true" style={{position: 'absolute'}}>
    <defs>
      <clipPath id="ap-screen" clipPathUnits="objectBoundingBox">
        <path transform="scale(.0030395 .001445)" d="M0 50 Q0 0 53 0 L280 0 Q329 0 329 50 V278 Q302 281 302 301 Q301 343 329 346 L329 371 Q313 373 316 398 L329 446 V494 Q311 497 316 520 L329 550 V643 Q329 692 278 692 H51 Q0 692 0 645Z"/>
      </clipPath>
    </defs>
  </svg>;
}

export function Handset() {
  return (
    <div className="ap-hand" aria-hidden="true">
      <div className="ap-display">
        <div className="ap-island" />
        <div className="ap-appbar"><Coffee /><b>Café Origen</b><Bell /><Menu /></div>
        <small>Mi tarjeta digital</small>
        <strong>Hola, Camila</strong>
        <div className="ap-wallet">
          <span><Star /> MIS PUNTOS</span>
          <b>27 <small>/ 30</small></b>
          <small>Faltan 3 para tu café</small>
          <div className="ap-meter"><Gift /></div>
        </div>
        <div className="ap-app-row">Mis premios <small>Ver todos</small></div>
        <div className="ap-perks">
          {[latte, cake].map((src, i) => (
            <div key={src}>
              <img width="1200" height="896" loading="lazy" src={src} alt="" />
              <b>{i ? 'Café y torta' : 'Capuchino'}</b>
              <span>{i ? '60' : '30'} puntos</span>
            </div>
          ))}
        </div>
        <div className="ap-app-row">Mis visitas <small>4 visitas</small></div>
        <div className="ap-dock"><Home/><Gift/><QrCode/><User/></div>
      </div>
    </div>
  );
}
