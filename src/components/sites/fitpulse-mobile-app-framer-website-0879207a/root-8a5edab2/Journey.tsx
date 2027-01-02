import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Palette, Smartphone, Star } from 'lucide-react';
import type { AppAspectMode } from '../../../../types/loyalty';
import { BUSINESS_TYPE_PRESETS } from '../../../../data/seed';
import { Device, ScreenTheme } from './Handset';
import { DASHBOARD_PALETTES } from '../../../../utils/paletteLogic';
import { PREVIEW_INDUSTRIES } from './catalog';
import './Journey.css';

const pages = [
  ['Mi tarjeta', 'Fabiola abre su tarjeta y muestra su QR o su código en caja.'],
  ['Premios', 'Fabiola puede pedir uno de los tres premios de su nivel actual. Al subir, esas opciones vencen.'],
  ['Caja', 'Tu equipo identifica a Fabiola e ingresa el importe. Caja calcula los puntos según tu regla.'],
  ['Mi progreso', 'Cada compra suma experiencia (XP). Al subir de nivel, Fabiola recibe una felicitación con su nuevo rango.'],
  ['Canje', 'Fabiola solicita el premio desde su tarjeta. Tu equipo confirma la entrega en caja.'],
];
const steps = [
  ['Elige un negocio', 'Elige un rubro para ver un ejemplo de tarjeta y premio.'],
  ['Elige tu paleta', 'El color que elijas aparecerá en los detalles de la tarjeta.'],
  ['Cambia el aspecto', 'Compara los modos Dark y Color con la misma paleta.'],
  ['Revisa tu tarjeta', 'Así verá tu cliente sus puntos y el avance hacia su próximo premio.'],
];

function usePanels(count: number) {
  const [active, setActive] = useState(0);
  const panels = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const desktop = matchMedia('(min-width:810px)');
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!desktop.matches || !panels.current) return;
      const rect = panels.current.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) return;
      const pos = Math.floor((innerHeight / 2 - rect.top) * count / rect.height);
      setActive(Math.max(0, Math.min(count - 1, pos)));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [count]);
  function choose(index: number) {
    const next = (index + count) % count;
    setActive(next);
    if (matchMedia('(min-width:810px)').matches) {
      panels.current?.children[next]?.scrollIntoView({
        block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
  }
  return { active, panels, choose };
}

const screens = [
  ['wallet', 'Tarjeta con saldo, visitas y código QR'],
  ['catalog', 'Premios disponibles e historial de movimientos'],
  ['cash', 'Caja del negocio con ventas, puntos emitidos y registro de compras'],
  ['progress', 'Progreso hacia el siguiente premio'],
  ['redeem', 'Premio desbloqueado con la opción de solicitarlo'],
] as const;

export function Journey() {
  const { active, panels, choose } = usePanels(pages.length);
  return <section className="ap-section ap-journey" id="landing-recorrido" aria-labelledby="landing-journey-title">
    <div className="ap-wrap">
      <div className="ap-intro">
        <span className="ap-tag"><Smartphone/>Recorrido</span>
        <h2 className="ap-title" id="landing-journey-title">Del mostrador al celular</h2>
        <p>Así se conectan la tarjeta de tu cliente y la caja de tu negocio en cada visita.</p>
      </div>
      <div className="ap-panels">
        <nav aria-label="Vistas del sistema">
          {pages.map(([label], i) => <button type="button" key={label} onClick={() => choose(i)} aria-current={active === i}>
            0{i+1} {label}
          </button>)}
        </nav>
        <div className="ap-slides" ref={panels}>
          {pages.map(([label, desc], i) => <figure key={label} data-current={active === i}>
            <b>0{i+1} {label}</b>
            <div className="ap-slide-body">
              <Device screen={screens[i][0]} alt={screens[i][1]} />
            </div>
            <figcaption>{desc}</figcaption>
          </figure>)}
        </div>
        <div className="ap-mobile-pager">
          <button type="button" aria-label="Vista anterior" onClick={() => choose(active - 1)}><ChevronLeft/></button>
          <span aria-live="polite">{pages[active][0]} · {active + 1} / {pages.length}</span>
          <button type="button" aria-label="Vista siguiente" onClick={() => choose(active + 1)}><ChevronRight/></button>
        </div>
      </div>
    </div>
  </section>;
}

interface CustomizerProps {
  industry: string;
  onChoose: (id: string) => void;
  accent: string;
  onAccent: (color: string) => void;
  aspect: AppAspectMode;
  onAspect: (value: AppAspectMode) => void;
  children: (finalStep: boolean) => ReactNode;
}

export function BrandPreview({ industry, onChoose, accent, onAccent, aspect, onAspect, children }: CustomizerProps) {
  const screenTheme = useContext(ScreenTheme);
  const { active, panels, choose } = usePanels(steps.length);
  const example = PREVIEW_INDUSTRIES.find(item => item.id === industry) ?? PREVIEW_INDUSTRIES[0];
  const preset = BUSINESS_TYPE_PRESETS[example.businessType];
  const industryPicker = (label: string) => (
    <select className="ap-industry-picker" aria-label={label} value={industry}
      onChange={event => onChoose(event.target.value)}>
      {PREVIEW_INDUSTRIES.map(item => <option key={item.id} value={item.id}>{item.businessType}</option>)}
    </select>
  );
  const controls = [
    <div className="ap-business-choices">
      {industryPicker('Giro del negocio')}
      <p><Star aria-hidden="true" />1 punto por cada S/ {preset.spendPerPoint}</p>
      <ul aria-label="Premios sugeridos">
        {preset.rewards.map(reward => <li key={reward.name}>
          {reward.name}<span>{reward.pointsCost} puntos</span>
        </li>)}
      </ul>
    </div>,
    <div className="ap-swatches" role="group" aria-label="Colores de marca">
      {DASHBOARD_PALETTES.slice(0, 6).map(color => <button key={color.hex} type="button" onClick={() => onAccent(color.hex)}
        aria-label={'Color ' + color.label} aria-pressed={accent.toLowerCase() === color.hex.toLowerCase()} style={{background: color.hex}}/>)}
    </div>,
    <div className="ap-looks" role="group" aria-label="Aspecto de la tarjeta">
      {(['dark','color'] as const).map(mode => <button type="button" key={mode} aria-pressed={aspect === mode} onClick={() => onAspect(mode)}>
        {mode === 'dark' ? 'Dark' : 'Color'}
      </button>)}
    </div>,
  ];
  return <section className="ap-section ap-brand" id="landing-marca">
    <div className="ap-wrap ap-panels">
      <div className="ap-customize">
        <span className="ap-tag"><Palette/>Personalización</span>
        <h2 className="ap-title">Tu tarjeta con los colores de tu negocio</h2>
        <p className="ap-description">Elige tu rubro y personaliza la tarjeta que verán tus clientes.</p>
        <div className="ap-step-buttons">
          {steps.map(([title, copy], i) => <button key={title} type="button" onClick={() => choose(i)} aria-current={active === i}>
            {title}<span>{copy}</span>
          </button>)}
        </div>
      </div>
      <div ref={panels} className="ap-slides" id="ap-brand-preview">
        {steps.map(([title], i) => <div key={title} className="ap-brand-slide">
          <div className="ap-preview-window" data-theme={screenTheme}>
            <h3>{title}</h3>
            {i === 0 ? controls[0] : <>
              {i === 3 && industryPicker('Giro de la tarjeta')}
              {children(i === 3)}
              {i < 3 ? controls[i] : <>{controls[1]}{controls[2]}<a href="#landing-recorrido">Ver cómo funciona</a></>}
            </>}
          </div>
        </div>)}
      </div>
    </div>
  </section>;
}
