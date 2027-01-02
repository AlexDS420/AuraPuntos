import { AgencySignature } from '../../../AgencySignature';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, CircleHelp, Mail, Gift, Plus, LogIn, PanelsTopLeft, Sparkles } from 'lucide-react';
import { REWARD_EXAMPLES } from './catalog';
import type { Actions } from './Hero';
import './Closing.css';

export const agencyEmail = 'hola@ds8.agency';
const agencyPhone = '+51 977 568 915';
const planMessage = 'Hola, DS8 Agency. Quisiera información sobre los planes de AuraPuntos y saber cuál me conviene para mi negocio.';
const whatsapp = 'https://wa.me/' + agencyPhone.replace(/\D/g, '') + '?text=' + encodeURIComponent(planMessage);

function WhatsAppIcon() {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
    <path fillRule="evenodd" d="M12 1a11 11 0 0 0-9.5 16.56L1 23l5.6-1.46A11 11 0 1 0 12 1Zm0 2a9 9 0 1 1-5.1 16.42l-3.05.8.82-2.96A9 9 0 0 1 12 3Z"/>
    <path d="M8.1 6.7c-.5 0-1.7 1.2-1.7 2.8 0 2.6 3.9 7.3 8.1 8 1.5.25 3.2-.72 3.35-2.26.04-.44-.06-.6-.38-.76l-2.55-1.22c-.37-.16-.6-.1-.8.17l-1 1.22a8.4 8.4 0 0 1-3.92-3.5l.82-1.08c.23-.3.26-.54.1-.92L9.15 7c-.14-.32-.46-.3-1.05-.3Z"/>
  </svg>;
}

const questions = [
  ['¿Cómo empiezo gratis?', 'Crea la cuenta de tu negocio, elige tus premios y coloca tu QR en el mostrador. El plan Inicial incluye una caja, hasta 50 clientes y 5 niveles de premios.'],
  ['¿Mis clientes necesitan descargar una aplicación?', 'No. Escanean el QR de tu negocio o abren tu enlace y se registran en el navegador del celular. En la siguiente visita pueden mostrar su tarjeta digital en caja.'],
  ['¿Cuántos puntos y cuánta experiencia recibe el cliente?', 'En Ajustes eliges el monto, los puntos y la experiencia (XP). Si das 2 puntos y 3 XP por cada S/ 5, una compra de S/ 27 suma 10 puntos y 15 XP. Con la campaña 2× suma 20 puntos y mantiene los 15 XP.'],
  ['¿Cómo sé cuánto puedo invertir en premios?', 'La calculadora usa tu venta promedio, los costos variables y el costo de cada premio. Si vendes S/ 40 y tus costos variables son S/ 24, te quedan S/ 16 antes de gastos fijos. Si destinas el 10 % de ese margen a premios, tu presupuesto estimado es S/ 1,60 por venta.'],
  ['¿Tengo que calcular los puntos en cada venta?', 'No. En Ajustes puedes guardar el monto de compra que sugiere la calculadora. En caja, identifica al cliente e ingresa el monto. AuraPuntos calcula los puntos por ti.'],
  ['¿Puedo elegir los premios de cada nivel?', 'Sí. Activa tres premios para publicar un nivel. Cada cliente elige uno y solo puede canjear una vez en ese nivel. Inicial incluye hasta 5 niveles y los planes Negocio y Multi-sucursal, hasta 10.'],
  ['¿El cliente pierde su nivel cuando canjea?', 'No. La experiencia se acumula con las compras. El canje descuenta puntos del saldo y conserva la experiencia y el rango.'],
  ['¿Puedo pedir un premio de un nivel anterior?', 'Solo puedes elegir uno de los tres premios de tu nivel actual. Al subir de nivel, las opciones anteriores vencen. Si ya pediste un premio, Caja puede entregártelo aunque hayas subido.'],
  ['¿Qué pasa si llego a 50 clientes?', 'Puedes seguir atendiendo a tus clientes actuales. Para registrar más, elige Negocio si usas una caja o Multi-sucursal si necesitas varias.'],
  ['¿Puedo usar la misma tarjeta en varios locales?', 'Con Multi-sucursal, cada cliente usa su propio saldo en todos tus locales. Puedes asignar un PIN a cada cajero y revisar las ventas por sucursal.'],
  ['¿Qué pasa si mi cliente se registra en otro negocio?', 'Puede usar el mismo teléfono y correo. Cada negocio tiene su propia tarjeta para ese cliente, con saldo, premios e historial independientes.'],
  ['¿Cómo contrato un plan de pago?', 'Elige la frecuencia de pago y el plan. El formulario nos envía tu consulta para coordinar la activación. Enviarlo no genera ningún cobro.'],
  ['¿Qué pasa si vence mi plan de pago?', 'Tu negocio vuelve al plan Inicial. Conservas el historial y los saldos. Los premios de los niveles 6 al 10 quedan guardados y vuelven a estar disponibles cuando recuperas un plan de pago.'],
];

export function Rewards() {
  const [start, setStart] = useState(0);
  const count = REWARD_EXAMPLES.length;
  const move = (step: number) => setStart(index => (index + count + step) % count);
  return <section className="ap-section ap-rewards" id="landing-premios" aria-labelledby="landing-premios-title">
    <div className="ap-wrap">
      <div className="ap-intro">
        <span className="ap-tag"><Gift/>Premios</span>
        <h2 id="landing-premios-title" className="ap-title">Premios para distintos gustos</h2>
        <p>Combina tres opciones en cada nivel. En una cafetería puedes ofrecer bebidas y postres, y reservar un brunch para los niveles más altos.</p>
      </div>
      <div className="ap-reward-pair" aria-live="polite">
        {[start, (start + 1) % count].map(i => {
          const image = REWARD_EXAMPLES[i];
          return <article key={i}>
            <div><img width="1200" height="896" loading="lazy" src={image.image} alt={image.alt}/></div>
            <span><b>Nivel {i === 3 ? 4 : 3}</b> {i === 3 ? 100 : 60} puntos</span>
            <h3>{image.name}</h3>
            <p className="ap-description">{image.detail}</p>
          </article>;
        })}
      </div>
      <div className="ap-reward-pager">
        <button type="button" aria-label="Premio anterior" onClick={() => move(-1)}><ChevronLeft/></button>
        <button type="button" aria-label="Premio siguiente" onClick={() => move(1)}><ChevronRight/></button>
      </div>
    </div>
  </section>;
}

export function FAQ() {
  return <section id="landing-preguntas" className="ap-section ap-faq" aria-labelledby="ap-questions">
    <div className="ap-wrap">
      <div className="ap-intro">
        <span className="ap-tag"><CircleHelp/>Ayuda</span>
        <h2 className="ap-title" id="ap-questions">Preguntas frecuentes</h2>
        <p>Resuelve tus dudas sobre las tarjetas, los premios y los planes para tu negocio.</p>
      </div>
      <div className="ap-answers">
        {[questions.slice(0,6),questions.slice(6)].map(group => <div key={group[0][0]}>
          {group.map(([question, answer]) => <details key={question}>
            <summary><Plus aria-hidden="true"/>{question}</summary><p>{answer}</p>
          </details>)}
        </div>)}
      </div>
    </div>
  </section>;
}

export function Contact({ children, onLogin, onRegister }: Actions & { children: ReactNode }) {
  const contact = useRef<HTMLElement>(null);
  const [showWidget, setShowWidget] = useState(true);
  useEffect(() => {
    if (!contact.current || !('IntersectionObserver' in window)) return;
    // The contact section has its own WhatsApp link. Keep the form clear.
    const observer = new IntersectionObserver(([entry]) => {
      setShowWidget(!entry.isIntersecting);
    }, { rootMargin: '0px 0px 84px' });
    observer.observe(contact.current);
    return () => observer.disconnect();
  }, []);
  return <>
    <section ref={contact} className="ap-wrap ap-contact" id="landing-contacto" tabIndex={-1} aria-labelledby="ap-contact-title">
      <div>
        <h2 className="ap-title" id="ap-contact-title">¿Qué plan te conviene?</h2>
        <p className="ap-description">DS8 Agency gestiona AuraPuntos. Cuéntanos cuántos locales y cajas tienes y te ayudaremos a elegir un plan.</p>
        <address className="ap-agency">
          <a href={'mailto:' + agencyEmail}><Mail size={21} aria-hidden="true" />{agencyEmail}</a>
          <a href={whatsapp} target="_blank" rel="noopener noreferrer"><WhatsAppIcon />{agencyPhone}</a>
        </address>
        <p>Si prefieres el formulario, indica tu correo o WhatsApp para recibir una respuesta.</p>
      </div>
      {children}
    </section>
    <footer className="ap-footer">
      <div className="ap-footer-cta">
        <h2>Crea la tarjeta de puntos de tu negocio</h2>
        <button className="ap-join" type="button" onClick={onRegister}><Sparkles aria-hidden="true"/>Crear cuenta gratis<span className="sr-only"> en AuraPuntos</span></button>
        <div>
          <button type="button" onClick={onLogin}><LogIn size={18} aria-hidden="true"/>Ingresar</button>
          <a href="#landing-planes"><PanelsTopLeft size={18} aria-hidden="true"/>Ver planes</a>
        </div>
        <p>Empieza gratis con hasta 50 clientes.</p>
      </div>
      <div className="ap-footer-links">
        <nav aria-label="Enlaces del pie de página">
          <a href="#top">Inicio</a>
          <a href="#landing-premios">Premios</a>
          <a href="#landing-preguntas">Preguntas frecuentes</a>
          <a href="#landing-contacto">Contacto</a>
        </nav>
        <div className="ap-credits">
          <AgencySignature />
        </div>
      </div>
    </footer>
    {showWidget && <a className="ap-whatsapp" href={whatsapp} target="_blank" rel="noopener noreferrer"
      aria-label="Consultar planes de AuraPuntos por WhatsApp con DS8 Agency (abre una pestaña nueva)">
      <WhatsAppIcon /><span>WhatsApp</span>
    </a>}
  </>;
}
