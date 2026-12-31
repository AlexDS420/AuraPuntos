import {
  ChartNoAxesColumn, Coffee, Croissant, IceCreamCone, Scissors, ShoppingBag,
  Star, Store, Ticket, Utensils,
} from 'lucide-react';
import { Handset } from './Handset';
import { HERO_COUNTER_IMAGE, PREVIEW_INDUSTRIES, REWARD_EXAMPLES } from './catalog';
import './Editorial.css';

const introduction = 'Con AuraPuntos, cada compra cuenta. Tú eliges los premios y tus clientes ven cuánto les falta para canjearlos.';
const [cafe, barber, bakery] = PREVIEW_INDUSTRIES.map(item => item.imageUrl);
const [latte, coldBrew, cake, brunch] = REWARD_EXAMPLES.map(item => item.image);
const gallery = [
  [cake, barber], [coldBrew, bakery, brunch], [cafe], [latte], [HERO_COUNTER_IMAGE],
  [bakery], [brunch, barber, cake], [cafe, coldBrew],
];

export function Intro() {
  return <>
    <div className="ap-wrap ap-local">
      <span className="ap-tag"><Store aria-hidden="true" />Para negocios como el tuyo</span>
      <ul>
        <li><Coffee />Cafeterías</li>
        <li><Scissors />Barberías</li>
        <li><Croissant />Panaderías</li>
        <li><IceCreamCone />Heladerías</li>
        <li><Utensils />Restaurantes</li>
        <li><ShoppingBag />Tiendas</li>
      </ul>
    </div>

    <section className="ap-wrap ap-section ap-about" id="landing-nosotros" aria-labelledby="ap-about-title">
      <div className="ap-intro">
        <span className="ap-tag"><Ticket aria-hidden="true" />Plan Inicial</span>
        <h2 className="ap-title" id="ap-about-title">
          {introduction.split(' ').map((word, index, words) => (
            <span key={index} style={{ animationRangeStart: 10 + 32 * index / words.length + '%',
                                      animationRangeEnd: 16 + 32 * index / words.length + '%' }}>
              {word}{' '}
            </span>
          ))}
        </h2>
      </div>
      <div className="ap-facts">
        <div className="ap-fact-price">
          <img loading="lazy" src={cafe} alt="" />
          <strong><Star fill="currentColor" aria-hidden="true" />S/ 0</strong>
          <div>
            <small>Plan gratuito</small>
            <p>Empieza en una sucursal con una caja protegida por clave.</p>
          </div>
        </div>
        <div className="ap-fact-reward">
          <img loading="lazy" src={brunch} alt="" />
          <div>
            <strong>4</strong>
            <small>Premios iniciales</small>
            <p>Te sugerimos cuatro premios según tu tipo de negocio.</p>
          </div>
        </div>
        <div className="ap-fact-qr">
          <small>Tarjetas digitales</small>
          <strong>Hasta 50</strong>
          <p>Cada cliente tiene su propio QR para sumar puntos en caja.</p>
        </div>
        <div className="ap-fact-look">
          <strong>2</strong>
          <small>Estilos de tarjeta<br />Dark y Color</small>
        </div>
      </div>
    </section>
  </>;
}

export function Impact() {
  return <section className="ap-wrap ap-section ap-impact" id="landing-impacto" aria-labelledby="ap-impact-title">
    <div className="ap-intro">
      <span className="ap-tag"><ChartNoAxesColumn aria-hidden="true" />Ejemplo</span>
      <h2 className="ap-title" id="ap-impact-title">Un capuchino<br />a tres puntos</h2>
      <p>Así ve Camila su progreso en Café Origen, donde cada S/ 5 de consumo suma un punto.</p>
    </div>
    <div className="ap-results">
      <div className="ap-result-phone">
        <Handset />
        <h3>27 puntos en su tarjeta</h3>
        <p>Camila revisa su saldo desde el celular antes de pedir su desayuno.</p>
      </div>
      <div className="ap-result-progress">
        <h3>90 %</h3>
        <b>Del camino al premio</b>
        <p>Con una compra de S/ 15, Camila alcanza la meta de 30 puntos.</p>
        <div aria-hidden="true">27 <span>de 30 puntos</span></div>
      </div>
      <div className="ap-result-history">
        <ol aria-label="Saldo acumulado después de cada visita">
          {[9, 13, 21, 27].map((value, i) => (
            <li key={value} style={{ bottom: 4 * value }}>
              {value} pts<span>Visita {i + 1}</span>
            </li>
          ))}
        </ol>
        <h3>4 visitas</h3>
        <p>El historial muestra cuánto sumó en cada compra.</p>
      </div>
      <div className="ap-result-photo">
        <img loading="lazy" src={latte} alt="" />
        <h3>30 puntos por un capuchino</h3>
        <p>Cuando llegue a la meta, podrá pedir el canje en caja.</p>
      </div>
    </div>
  </section>;
}

export function Gallery() {
  return <div className="ap-wrap ap-photo-strip" aria-hidden="true">
    {gallery.map((column, i) => (
      <div key={i}>
        {column.map(src => <img key={src} src={src} loading="lazy" alt="" />)}
      </div>
    ))}
  </div>;
}
