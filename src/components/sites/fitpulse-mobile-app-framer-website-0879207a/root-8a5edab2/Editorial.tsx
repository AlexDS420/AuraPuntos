import { ChartNoAxesColumn, Star, Ticket } from 'lucide-react';
import { BUSINESS_ICONS } from '../../../LiquidCard';
import { Handset } from './Handset';
import {
  HERO_COUNTER_IMAGE, PREVIEW_INDUSTRIES, REWARD_EXAMPLES,
  RUBRO_CAFE_IMAGE as cafe, RUBRO_BARBER_IMAGE as barber, RUBRO_BAKERY_IMAGE as bakery,
} from './catalog';
import './Editorial.css';

const introduction = 'Tu equipo registra la compra en caja. AuraPuntos calcula los puntos y el cliente ve su nuevo saldo en el celular.';
const [latte, coldBrew, cake, brunch] = REWARD_EXAMPLES.map(item => item.image);
const gallery = [
  [cake, barber], [coldBrew, bakery, brunch], [cafe], [latte], [HERO_COUNTER_IMAGE],
  [bakery], [brunch, barber, cake], [cafe, coldBrew],
];

export function Intro({ onChoose }: { onChoose: (id: string) => void }) {
  return <>
    <section className="ap-wrap ap-local" aria-labelledby="ap-local-title">
      <div className="ap-intro">
        <h2 className="ap-title" id="ap-local-title">¿Cómo se vería tu tarjeta?</h2>
        <p>Elige tu rubro para ver la tarjeta que recibirían tus clientes.</p>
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
            <p>Para un local con una caja protegida por clave.</p>
          </div>
        </div>
        <div className="ap-fact-reward">
          <img width="1200" height="896" loading="lazy" src={brunch} alt="" />
          <div>
            <strong>5</strong>
            <small>Niveles de premios</small>
            <p>Ofrece 3 opciones por nivel. Cada cliente puede canjear una sola vez en cada nivel.</p>
          </div>
        </div>
        <div className="ap-fact-qr">
          <small>Tarjetas digitales</small>
          <strong>Hasta 50</strong>
          <p>Cada cliente muestra su QR en caja y consulta su saldo en el celular.</p>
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
      <span className="ap-tag"><ChartNoAxesColumn aria-hidden="true" />Ejemplo de cafetería</span>
      <h2 className="ap-title" id="ap-impact-title">¿Canjear ahora<br />o seguir sumando?</h2>
      <p>Tras cuatro visitas a Café Miraflores, Fabiola tiene 39 puntos. Puede pedir un capuchino o guardar sus puntos para un cold brew.</p>
    </div>
    <div className="ap-results">
      <div className="ap-result-phone">
        <Handset screen="owner" />
        <h3>Lo que ve el dueño</h3>
        <p>Consulta cuánto vendiste hoy y cuántos puntos entregó tu equipo.</p>
      </div>
      <div className="ap-result-progress">
        <h3>87 %</h3>
        <b>De la meta para el cold brew</b>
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
        <p>Si lo pide ahora, le quedan 9 puntos y conserva su nivel.</p>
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
