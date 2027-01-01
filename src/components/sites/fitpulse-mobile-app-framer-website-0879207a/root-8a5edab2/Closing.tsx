import { AgencySignature } from '../../../AgencySignature';
import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, CircleHelp, Gift, Plus, LogIn, PanelsTopLeft, Sparkles } from 'lucide-react';
import { BUSINESS_TYPE_PRESETS } from '../../../../data/seed';
import { REWARD_EXAMPLES } from './catalog';
import type { Actions } from './Hero';
import './Closing.css';

const questions = [
  ['¿Cómo empiezo gratis?', 'Crea la cuenta de tu negocio, elige tus premios y coloca tu QR en el mostrador. El plan Inicial incluye una caja, hasta 50 clientes y 5 niveles de premios.'],
  ['¿Mis clientes necesitan descargar una aplicación?', 'No. Escanean el QR de tu negocio o abren tu enlace y se registran en el navegador del celular. En la siguiente visita pueden mostrar su tarjeta digital en caja.'],
  ['¿Cuántos puntos recibe el cliente por compra?', 'Tú defines la regla. Si das 1 punto por cada S/ 5, una compra de S/ 27 suma 5 puntos. Con puntos dobles suma 10. Las compras menores de S/ 5 no suman puntos en este ejemplo.'],
  ['¿Cómo sé cuánto puedo invertir en premios?', 'La calculadora usa tu venta promedio, los costos variables y el costo de cada premio. Si vendes S/ 40 y tus costos variables son S/ 24, te quedan S/ 16 antes de gastos fijos. Si destinas el 10 % de ese margen a premios, tu presupuesto estimado es S/ 1,60 por venta.'],
  ['¿Tengo que calcular los puntos en cada venta?', 'No. En Ajustes puedes guardar el gasto por punto que sugiere la calculadora. En caja, identifica al cliente e ingresa el monto. AuraPuntos calcula los puntos por ti.'],
  ['¿Puedo elegir los premios de cada nivel?', 'Sí. Asigna un premio por nivel y aumenta los puntos necesarios para cada canje. Inicial admite hasta 5 premios. Negocio y Multi-sucursal admiten hasta 10.'],
  ['¿El cliente pierde su nivel cuando canjea?', 'No. Los puntos que gana con sus compras determinan su nivel. Al canjear un premio, el cliente conserva su nivel y paga con su saldo de puntos.'],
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
        <h2 id="landing-premios-title" className="ap-title">Un premio por nivel</h2>
        <p>En una cafetería puedes empezar con un capuchino y reservar un desayuno para dos para los niveles más altos.</p>
      </div>
      <div className="ap-reward-pair" aria-live="polite">
        {[start, (start + 1) % count].map(i => {
          const image = REWARD_EXAMPLES[i];
          const reward = BUSINESS_TYPE_PRESETS.Café.rewards[i];
          return <article key={i}>
            <div><img width="1200" height="896" loading="lazy" src={image.image} alt={image.alt}/></div>
            <span><b>Nivel {i + 1}</b> {reward.pointsCost} puntos</span>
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
  return <>
    <section className="ap-wrap ap-contact" id="landing-contacto" tabIndex={-1} aria-labelledby="ap-contact-title">
      <div>
        <h2 className="ap-title" id="ap-contact-title">¿Qué plan te conviene?</h2>
        <p className="ap-description">Cuéntanos cuántos locales y cajas tienes. Te ayudamos a elegir un plan y a resolver tus dudas sobre los premios.</p>
        <p>Déjanos tu correo o WhatsApp para que podamos responderte.</p>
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
  </>;
}
