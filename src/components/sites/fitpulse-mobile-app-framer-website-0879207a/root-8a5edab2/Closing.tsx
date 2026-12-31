import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, CircleHelp, Gift, Plus } from 'lucide-react';
import { BUSINESS_TYPE_PRESETS } from '../../../../data/seed';
import { REWARD_EXAMPLES } from './catalog';
import { Wordmark, type Actions } from './Hero';
import './Closing.css';

const questions = [
  ['¿Qué es una tarjeta digital con QR?', 'Es la tarjeta de un cliente en tu negocio. Muestra sus puntos y sus visitas. Con el plan Inicial puedes registrar hasta 50 clientes con tarjeta.'],
  ['¿Hay que descargar una aplicación?', 'No. Tus clientes abren el enlace de tu negocio o escanean el QR y consultan su tarjeta en el navegador del celular.'],
  ['¿Cómo se calculan los puntos?', 'Tú eliges cuánto debe gastar el cliente por punto. Si defines S/ 5 por punto, una compra de S/ 25 suma 5 puntos.'],
  ['¿Puedo elegir los premios?', 'Sí. Recibes cuatro sugerencias según tu rubro. Puedes editar los nombres y los puntos necesarios para canjearlas.'],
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
        <p>Prueba estas ideas para una cafetería y elige qué ofrecer a tus clientes más frecuentes.</p>
      </div>
      <div className="ap-reward-pair" aria-live="polite">
        {[start, (start + 1) % count].map(i => {
          const image = REWARD_EXAMPLES[i];
          const reward = BUSINESS_TYPE_PRESETS.Café.rewards[i];
          return <article key={i}>
            <div><img loading="lazy" src={image.image} alt={image.alt}/></div>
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
        {[questions.slice(0,4),questions.slice(4)].map(group => <div key={group[0][0]}>
          {group.map(([question, answer]) => <details key={question}>
            <summary><Plus aria-hidden="true"/>{question}</summary><p>{answer}</p>
          </details>)}
        </div>)}
      </div>
    </div>
  </section>;
}

export function Contact({ children, onLogin, onRegister }: Actions & { children: ReactNode }) {
  return <footer className="ap-footer">
    <div className="ap-wrap">
      <section id="landing-contacto" tabIndex={-1}>
        <div>
          <Wordmark/>
          <h2 className="ap-title">Conversemos sobre tu negocio</h2>
          <p className="ap-description">Cuéntanos qué necesitas. Te ayudamos a elegir el plan y a configurar tus premios, sucursales y cajas.</p>
          <button type="button" className="ap-button" onClick={onRegister}>Crear cuenta gratis</button>
        </div>
        {children}
      </section>
      <nav aria-label="Enlaces de pie de página">
        <div><span>AuraPuntos</span><a href="#top">Inicio</a><a href="#landing-nosotros">Nosotros</a><a href="#landing-capacidades">Funciones</a></div>
        <div><span>Tu programa</span><a href="#landing-recorrido">Recorrido</a><a href="#landing-marca">Tu marca</a><a href="#landing-premios">Premios</a></div>
        <div><span>Recursos</span><a href="#landing-planes">Planes</a><a href="#landing-preguntas">Preguntas</a><a href="#landing-contacto">Contacto</a></div>
        <div><span>Mi negocio</span><button type="button" onClick={onRegister}>Crear cuenta</button><button type="button" onClick={onLogin}>Ingresar al panel</button></div>
      </nav>
      <p>© {new Date().getFullYear()} AuraPuntos. Todos los derechos reservados.</p>
      <svg viewBox="0 0 1200 248" aria-hidden="true">
        <text x="-6" y="210" textLength="1212" lengthAdjust="spacingAndGlyphs">AuraPuntos</text>
      </svg>
    </div>
  </footer>;
}
