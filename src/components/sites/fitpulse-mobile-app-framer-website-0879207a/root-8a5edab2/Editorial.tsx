import { ChartNoAxesColumn, Star, Ticket } from 'lucide-react';
import { BUSINESS_ICONS } from '../../../LiquidCard';
import { Handset } from './Handset';
import {
  HERO_COUNTER_IMAGE, PREVIEW_INDUSTRIES, REWARD_EXAMPLES,
  RUBRO_CAFE_IMAGE as cafe, RUBRO_BARBER_IMAGE as barber, RUBRO_BAKERY_IMAGE as bakery,
} from './catalog';
import './Editorial.css';

const introduction = 'Con AuraPuntos, cada compra cuenta. Tú eliges los premios y tus clientes ven cuánto les falta para canjearlos.';
const [latte, coldBrew, cake, brunch] = REWARD_EXAMPLES.map(item => item.image);
const gallery = [
  [cake, barber], [coldBrew, bakery, brunch], [cafe], [latte], [HERO_COUNTER_IMAGE],
  [bakery], [brunch, barber, cake], [cafe, coldBrew],
];

export function Intro({ onChoose }: { onChoose: (id: string) => void }) {
  return <>
    <section className="ap-wrap ap-local" aria-labelledby="ap-local-title">
      <div className="ap-intro">
        <h2 className="ap-title" id="ap-local-title">Para negocios como el tuyo</h2>
        <p>Elige tu rubro para ver cómo se suman puntos y qué premios puedes ofrecer.</p>
      </div>
      <ul>
        {PREVIEW_INDUSTRIES.map(({ id, icon, businessType }) => {
          const Icon = BUSINESS_ICONS[icon];
          return <li key={id}>
            <button type="button" onClick={() => onChoose(id)}>
              <Icon aria-hidden="true" />{businessType}
            </button>
          </li>;
        })}
      </ul>
    </section>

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
          <img width="1200" height="896" loading="lazy" src={cafe} alt="" />
          <strong><Star fill="currentColor" aria-hidden="true" />S/ 0</strong>
          <div>
            <small>Plan gratuito</small>
            <p>Empieza en una sucursal con una caja protegida por clave.</p>
          </div>
        </div>
        <div className="ap-fact-reward">
          <img width="1200" height="896" loading="lazy" src={brunch} alt="" />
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
      <h2 className="ap-title" id="ap-impact-title">Cuatro visitas,<br />un premio listo</h2>
      <p>En Café Miraflores, Fabiola suma puntos con cada compra y el equipo sigue las ventas en tiempo real.</p>
    </div>
    <div className="ap-results">
      <div className="ap-result-phone">
        <Handset screen="owner" />
        <h3>El día en caja</h3>
        <p>El equipo consulta las ventas, las compras y los puntos emitidos desde su panel.</p>
      </div>
      <div className="ap-result-progress">
        <h3>87 %</h3>
        <b>Del camino al siguiente premio</b>
        <p>A Fabiola le faltan 6 puntos para un cold brew de vainilla.</p>
        <div aria-hidden="true">39 <span>de 45 puntos</span></div>
      </div>
      <div className="ap-result-history">
        <ol aria-label="Saldo acumulado después de cada visita">
          {[9, 18, 30, 39].map((value, i) => (
            <li key={value} style={{ bottom: 2.8 * value }}>
              {value} pts<span>Visita {i + 1}</span>
            </li>
          ))}
        </ol>
        <h3>4 visitas</h3>
        <p>El historial muestra cuánto sumó en cada compra.</p>
      </div>
      <div className="ap-result-photo">
        <img width="1200" height="896" loading="lazy" src={latte} alt="" />
        <h3>30 puntos por un capuchino</h3>
        <p>Fabiola ya puede pedirlo desde su tarjeta y recogerlo en caja.</p>
      </div>
    </div>
  </section>;
}

export function Gallery() {
  return <div className="ap-wrap ap-photo-strip" aria-hidden="true">
    {gallery.map((column, i) => (
      <div key={i}>
        {column.map(src => <img width={src === HERO_COUNTER_IMAGE ? 1376 : 1200} height={src === HERO_COUNTER_IMAGE ? 768 : 896} key={src} src={src} loading="lazy" alt="" />)}
      </div>
    ))}
  </div>;
}
