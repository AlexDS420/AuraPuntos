import { useEffect, useRef, useState } from 'react';
import { Clock3, Coffee, Gift, ReceiptText, ScanQrCode, UserRoundPlus } from 'lucide-react';
import './Timeline.css';

const steps = [
  {
    icon: ScanQrCode,
    time: '9:00',
    title: 'Un QR en el mostrador',
    detail: 'Camila llega a Café Origen. Escanea el código con su celular y abre el programa de puntos en el navegador.',
  },
  {
    icon: UserRoundPlus,
    time: '9:01',
    title: 'Una tarjeta a su nombre',
    detail: 'En su primera visita, Camila se registró con su número. Hoy abre la misma tarjeta y ve que ya tiene 27 puntos.',
  },
  {
    icon: ReceiptText,
    time: '9:03',
    title: 'Tres puntos por su desayuno',
    detail: 'En Café Origen, cada S/ 5 suma un punto. El cajero registra la compra de S/ 15 y Camila recibe 3 puntos más.',
  },
  {
    icon: Gift,
    time: '9:04',
    title: 'Ya llegó a los 30 puntos',
    detail: 'Su tarjeta muestra el nuevo saldo. Camila elige el capuchino de la casa y solicita el canje desde su celular.',
  },
  {
    icon: Coffee,
    time: '9:08',
    title: 'Un capuchino de cortesía',
    detail: 'El equipo confirma el canje y entrega el café. Camila puede consultar el movimiento en su historial.',
  },
];

export function Timeline() {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);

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
          <span className="ap-tag"><Clock3 aria-hidden="true" />Cómo funciona</span>
          <h2 id="ap-visit-title" className="ap-title">Una visita con AuraPuntos</h2>
          <p>Así pasa Camila de escanear el QR de su cafetería a disfrutar de un café con sus puntos.</p>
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
              {steps.map(({ time, title, detail }, index) => (
                <li key={title} id={`ap-visit-step-${index}`} data-active={index === current}>
                  <time dateTime={`0${time}`}>{time} a. m.</time>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
