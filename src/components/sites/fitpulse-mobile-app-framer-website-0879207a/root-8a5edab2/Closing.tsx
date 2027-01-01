import { AgencySignature } from '../../../AgencySignature';
import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, CircleHelp, Gift, Plus, LogIn, PanelsTopLeft, Sparkles } from 'lucide-react';
import { BUSINESS_TYPE_PRESETS } from '../../../../data/seed';
import { REWARD_EXAMPLES } from './catalog';
import type { Actions } from './Hero';
import './Closing.css';

const questions = [
  ['¿Qué es una tarjeta digital con QR?', 'Es la tarjeta de un cliente en tu negocio. Muestra sus puntos y sus visitas. Con el plan Inicial puedes registrar hasta 50 clientes con tarjeta.'],
  ['¿Hay que descargar una aplicación?', 'No. Tus clientes abren el enlace de tu negocio o escanean el QR y consultan su tarjeta en el navegador del celular.'],
  ['¿Cómo se calculan los puntos?', 'Tú eliges cuánto debe gastar el cliente por punto. Si defines S/ 5 por punto, una compra de S/ 25 suma 5 puntos.'],
  ['¿Puedo elegir los premios?', 'Sí. Configura un premio por nivel y elige cuántos puntos cuesta. Puedes ofrecer hasta 5 premios en Inicial y hasta 10 en Negocio y Multi-sucursal.'],
  ['¿Cómo calculo cuánto invertir en premios?', 'Ingresa tu venta promedio, su costo y el costo real de cada premio. Elige cuánto de tu margen destinar a premios. La calculadora estima cuánto debe gastar el cliente por punto. Guarda la regla y en Caja solo tendrás que ingresar el importe de la compra.'],
  ['¿Cómo suben de nivel mis clientes?', 'Los puntos que ganan con sus compras les permiten subir de nivel. Al canjear un premio baja el saldo disponible y conservan su progreso. Puedes asignar un nivel mínimo a cada premio.'],
  ['¿Qué sucede cuando vence el plan?', 'Si no lo renuevas, tu negocio vuelve al plan Inicial. Conservas el historial y los saldos de tus clientes. El plan Inicial permite hasta 5 niveles y los planes de pago permiten hasta 10.'],
  ['¿Los datos de mi negocio son privados?', 'Cada negocio tiene sus propios clientes, premios, movimientos y ajustes. El saldo de un cliente en tu local es independiente del que tenga en otro negocio.'],
  ['¿Qué pasa al llegar a 50 clientes?', 'Puedes seguir atendiendo a los clientes registrados. Para emitir más tarjetas, solicita el plan Negocio o Multi-sucursal.'],
  ['¿Cómo solicito otro plan?', 'Elige el plan que te interesa y envía el formulario. El equipo de AuraPuntos se pondrá en contacto contigo para coordinar el cambio.'],
  ['¿Puedo usar varias cajas?', 'Con Multi-sucursal puedes crear varias sucursales y cajas con clave, dar acceso a tu equipo con PIN y consultar las métricas de cada local.'],
];

export function Rewards() {
  const [start, setStart] = useState(0);
  const count = REWARD_EXAMPLES.length;
  const move = (step: number) => setStart(index => (index + count + step) % count);
  return <section className="ap-section ap-rewards" id="landing-premios" aria-labelledby="landing-premios-title">
    <div className="ap-wrap">
      <div className="ap-intro">
        <span className="ap-tag"><Gift/>Premios</span>
        <h2 id="landing-premios-title" className="ap-title">Una razón para volver</h2>
        <p>Elige qué ofrecer a tus clientes más frecuentes con estas ideas para una cafetería.</p>
      </div>
      <div className="ap-reward-pair" aria-live="polite">
        {[start, (start + 1) % count].map(i => {
          const image = REWARD_EXAMPLES[i];
          const reward = BUSINESS_TYPE_PRESETS.Café.rewards[i];
          return <article key={i}>
            <div><img width="1200" height="896" loading="lazy" src={image.image} alt={image.alt}/></div>
            <span><b>Cafetería</b> {reward.pointsCost} puntos</span>
            <h3>{reward.name}</h3>
            <p className="ap-description">{reward.description}</p>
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
        {[questions.slice(0,5),questions.slice(5)].map(group => <div key={group[0][0]}>
          {group.map(([question, answer]) => <details key={question}>
            <summary><Plus aria-hidden="true"/>{question}</summary><p>{answer}</p>
          </details>)}
        </div>)}
      </div>
    </div>
  </section>;
}

export function Contact({ children, onLogin, onRegister }: Actions & { children: ReactNode }) {
  return <>
    <section className="ap-wrap ap-contact" id="landing-contacto" tabIndex={-1} aria-labelledby="ap-contact-title">
      <div>
        <h2 className="ap-title" id="ap-contact-title">Conversemos sobre tu negocio</h2>
        <p className="ap-description">Cuéntanos qué necesitas. Te ayudamos a elegir el plan y a configurar tus premios, sucursales y cajas.</p>
        <p>Déjanos tu correo o WhatsApp para que podamos responderte.</p>
      </div>
      {children}
    </section>
    <footer className="ap-footer">
      <div className="ap-footer-cta">
        <h2>Convierte cada compra en una próxima visita</h2>
        <button className="ap-join" type="button" onClick={onRegister}><Sparkles aria-hidden="true"/>Crear cuenta gratis<span className="sr-only"> en AuraPuntos</span></button>
        <div>
          <button type="button" onClick={onLogin}><LogIn size={18} aria-hidden="true"/>Ingresar</button>
          <a href="#landing-planes"><PanelsTopLeft size={18} aria-hidden="true"/>Ver planes</a>
        </div>
        <p>Empieza con 50 tarjetas digitales gratis.</p>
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
  </>;
}
