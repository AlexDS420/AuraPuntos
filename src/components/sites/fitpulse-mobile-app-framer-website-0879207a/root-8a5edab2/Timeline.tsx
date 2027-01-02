import { useEffect, useRef, useState } from 'react';
import { Check, Coffee, Gift, ReceiptText, Star, Trophy, WalletCards } from 'lucide-react';
import { REWARD_EXAMPLES } from './catalog';
import './Timeline.css';

const choices = ['Capuchino', 'Cold brew', 'Torta'];
const steps = [
  { icon: WalletCards, label: 'Nivel 2', title: 'A tres puntos de subir',
    detail: 'Fabiola lleva 42 puntos por sus compras en Café Origen. Al llegar a 45, desbloquea el nivel 3.' },
  { icon: ReceiptText, label: '+3 puntos', title: 'Un desayuno de S/ 15',
    detail: 'El café da un punto por cada S/ 5. Al registrar el desayuno en caja, Fabiola llega a 45 puntos.' },
  { icon: Gift, label: 'Nivel 3', title: '¿Qué premio elegirías?',
    detail: 'En este ejemplo, las tres opciones cuestan 30 puntos cada una. Elige una para Fabiola.' },
  { icon: Coffee, label: 'Canje', title: 'Una sola elección',
    detail: 'Al pedir su premio, Fabiola ya no puede elegir otro del mismo nivel. El equipo confirma la entrega en caja.' },
  { icon: Trophy, label: 'Rumbo al nivel 4', title: 'El progreso se conserva',
    detail: 'A Fabiola le quedan 15 puntos de saldo. Sus 45 puntos por compras siguen contando para llegar al nivel 4 y descubrir tres opciones nuevas a los 75 puntos.' },
];

export function Timeline() {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);

  const [choice, setChoice] = useState<number>();

  useEffect(() => {
    const container = track.current;
    const scene = stage.current;
    if (!container || !scene) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const bounds = container.getBoundingClientRect();
      const travel = bounds.height - scene.offsetHeight;
      if (travel <= 0) return;
      // Each step is active while its zone intersects the middle of the sticky scene.
      const zone = Math.floor(((scene.offsetHeight / 2 - bounds.top) / bounds.height) * steps.length);
      setCurrent(Math.max(0, Math.min(steps.length - 1, zone)));
    };

    const queueUpdate = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(queueUpdate);
    resize.observe(container);
    resize.observe(scene);
    window.addEventListener('scroll', queueUpdate, { passive: true });
    update();
    return () => {
      window.removeEventListener('scroll', queueUpdate);
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  const goTo = (index: number) => {
    if (!track.current || !stage.current) return;
    const bounds = track.current.getBoundingClientRect();
    const travel = bounds.height - stage.current.offsetHeight;
    if (travel <= 0) return;
    window.scrollTo({
      top: window.scrollY + bounds.top + (index / (steps.length - 1)) * travel,
      behavior: 'smooth',
    });
  };

  return (
    <section className="ap-section ap-timeline" id="landing-flujo" aria-labelledby="ap-visit-title">
      <div className="ap-wrap">
        <div className="ap-intro">
          <span className="ap-tag"><Star aria-hidden="true" />Cómo funciona</span>
          <h2 id="ap-visit-title" className="ap-title">Tres premios, una elección</h2>
          <p>Cada nivel ofrece tres premios. Tu cliente puede canjear solo uno por nivel, una única vez.</p>
        </div>
        <div className="ap-visit-track" ref={track}>
          <div className="ap-visit-stage" ref={stage}>
            <div className="ap-visit-graphic">
              <div className="ap-visit-controls" role="group" aria-label="Pasos de la visita">
                {steps.map(({ icon: Icon, title }, index) => {
                  const offset = index - current;
                  return (
                    <button
                      key={title}
                      type="button"
                      aria-label={`Paso ${index + 1}. ${title}`}
                      aria-current={offset === 0 ? 'step' : undefined}
                      aria-controls={`ap-visit-step-${index}`}
                      data-distance={Math.abs(offset)}
                      style={{ top: `${50 + offset * (151 / 724) * 100}%` }}
                      onClick={() => goTo(index)}
                    >
                      <Icon strokeWidth={1.7} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
              <svg className="ap-visit-curve" viewBox="0 0 223 1441" aria-hidden="true">
                <defs>
                  <linearGradient id="ap-visit-fade" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="white" stopOpacity="0" />
                    <stop offset=".5" stopColor="white" />
                    <stop offset="1" stopColor="white" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M212 0V1441" stroke="white" strokeOpacity=".32" strokeWidth="16" />
                <path
                  d="M211.558 .082L214.12 251.614C214.245 263.904 213.33 276.182 211.386 288.317L204.073 333.958C187.872 435.072 138.021 527.76 62.589 597.019C-9.732 663.421 -10.268 777.321 61.424 844.401L65.365 848.088C142.855 920.594 193.421 1017.27 208.778 1122.27L212.084 1144.87C213.564 1155 214.257 1165.22 214.157 1175.45L211.558 1440.08"
                  stroke="url(#ap-visit-fade)" strokeWidth="16" fill="none"
                />
                <circle cy="720.5" cx="8" r="32" fill="black" fillOpacity=".12" />
                <circle cy="720.5" cx="8" r="12" fill="white" />
              </svg>
            </div>
            <ol className="ap-visit-steps">
              {steps.map(({ label, title, detail }, index) => (
                <li key={title} id={`ap-visit-step-${index}`} data-active={index === current}>
                  <span className="ap-level-label">{label}</span>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                  {index === 2 && (
                    <div className="ap-level-picker" role="group" aria-label="Ejemplo de canje del nivel 3">
                      {choices.map((name, i) => (
                        <button key={name} type="button" aria-pressed={choice === i}
                          disabled={choice !== undefined && choice !== i}
                          onClick={() => setChoice(i)}>
                          <img src={REWARD_EXAMPLES[i].image} width="1200" height="896" loading="lazy" alt="" />
                          <span>{name}</span>
                          {choice === i && <Check aria-hidden="true" />}
                        </button>
                      ))}
                      <p role="status">{choice === undefined ? 'Elige 1 de 3' : `${choices[choice]} · Nivel 3 canjeado`}</p>
                    </div>
                  )}
                  {index === 3 && (
                    <div className="ap-level-receipt">
                      <span>{choice === undefined ? "Premio de ejemplo" : choices[choice]}</span><b>−30 puntos</b>
                      <span>Nuevo saldo</span><b>15 puntos</b>
                    </div>
                  )}
                  {index === 4 && <progress aria-label="Progreso hacia el nivel 4" value={45} max={75} />}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
