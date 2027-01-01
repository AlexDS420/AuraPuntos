import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Gift, Palette, QrCode, Smartphone, Star } from 'lucide-react';
import type { AppAspectMode, LoyaltyState } from '../../../../types/loyalty';
import { BUSINESS_TYPE_PRESETS } from '../../../../data/seed';
import { BUSINESS_ICONS } from '../../../LiquidCard';
import { DASHBOARD_PALETTES } from '../../../../utils/paletteLogic';
import { PREVIEW_INDUSTRIES, REWARD_EXAMPLES } from './catalog';
import './Journey.css';

const pages = [
  ['Mi tarjeta', 'Cada cliente lleva su tarjeta en el celular, con su saldo y sus visitas.'],
  ['Premios', 'Los puntos necesarios para cada premio están a la vista.'],
  ['Caja', 'Tu equipo registra la compra y suma los puntos desde la caja.'],
  ['Mi progreso', 'El cliente sabe cuántos puntos le faltan para el siguiente premio.'],
  ['Canje', 'El cliente elige su premio y el equipo confirma la entrega en caja.'],
];
const steps = [
  ['Elige un negocio', 'Elige tu giro para probar las reglas de puntos y los premios sugeridos.'],
  ['Prueba tu paleta', 'El color que elijas aparecerá en los detalles de la tarjeta.'],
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

type PreviewImage = { src: string; width: number; height: number };

interface Demo {
  sample: LoyaltyState;
  card: PreviewImage | null;
  cashier: PreviewImage | null;
}

function PhoneScreen({ sample, card, index }: Pick<Demo, 'sample' | 'card'> & { index: number }) {
  const { members: [member], rewards, config } = sample;
  const next = rewards.find(reward => reward.pointsCost > member.points) ?? rewards[rewards.length - 1];
  const industry = PREVIEW_INDUSTRIES.find(item => item.businessType === config.type);
  const Icon = BUSINESS_ICONS[industry?.icon ?? 'store'];
  const cover = (name: string, photo?: string) => (
    <div className="ap-cover" style={{backgroundColor: config.accentColor}}>
      {photo ? <img width="1200" height="896" src={photo} alt="" loading="lazy"/> : <Icon aria-hidden="true" />}
      <span>{name}</span>
    </div>
  );
  return <div className="ap-device">
    <div className="ap-screen">
      <small>{config.name}</small>
      <strong>{index === 0 ? 'Hola, ' + member.name.split(' ')[0] : pages[index][0]}</strong>
      {index === 0 && <>
        {card ? <div className="landing-journey-shot-frame"><img {...card} alt={'Tarjeta de ' + config.name} /></div>
          : <div className="ap-balance"><Star/> {member.points} puntos</div>}
        <div className="ap-stats"><span><b>{member.points}</b>Puntos</span><span><b>{member.visits}</b>Visitas</span></div>
        {cover(config.name, industry?.imageUrl)}
      </>}
      {index === 1 && <>{rewards.map((reward, i) => <div className="ap-sample-perk" key={reward.id}>
        {config.type === 'Café' && REWARD_EXAMPLES[i]
          ? <img width="1200" height="896" src={REWARD_EXAMPLES[i].image} alt="" loading="lazy" />
          : <span className="ap-perk-level" aria-hidden="true">{i + 1}</span>}
        <span>{reward.name}<small>{reward.pointsCost} puntos</small></span>
      </div>)}</>}
      {index === 3 && <>
        <div className="ap-progress" style={{backgroundImage: 'conic-gradient(var(--lime) ' + Math.min(100, member.points * 100 / next.pointsCost) + '%, #ffffff26 0)'}}>
          <div><Gift/>{member.points} / {next.pointsCost}</div>
        </div>
        <b>{next.name}</b>
        <p>{member.points >= next.pointsCost ? '¡Puedes canjearlo!' : 'Te faltan ' + (next.pointsCost - member.points) + ' puntos'}</p>
      </>}
      {index === 4 && <>
        {cover(rewards[0].name, config.type === 'Café' ? REWARD_EXAMPLES[0].image : undefined)}
        <div className="ap-balance"><QrCode/> {rewards[0].pointsCost} puntos</div>
        <p>Ejemplo de canje en caja</p>
      </>}
    </div>
  </div>;
}

export function Journey({ sample, card, cashier }: Demo) {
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
              {i === 2 ? <div className="ap-register-shot landing-journey-shot-frame">
                {cashier ? <img {...cashier} alt={'Caja de ' + sample.config.name} /> :
                  <div><strong>Caja de {sample.config.name}</strong><p>Por cada S/ {sample.config.spendPerPoint} de compra, tu cliente recibe un punto.</p></div>}
              </div> : <PhoneScreen sample={sample} card={card} index={i}/>}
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
  children: ReactNode;
}

export function BrandPreview({ industry, onChoose, accent, onAccent, aspect, onAspect, children }: CustomizerProps) {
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
      {industryPicker('Giro del negocio de ejemplo')}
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
    <div className="ap-looks" role="group" aria-label="Probar versión de aspecto">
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
        <p className="ap-description">Cambia el rubro y prueba tu estilo antes de crear una cuenta.</p>
        <div className="ap-step-buttons">
          {steps.map(([title, copy], i) => <button key={title} type="button" onClick={() => choose(i)} aria-current={active === i}>
            {title}<span>{copy}</span>
          </button>)}
        </div>
      </div>
      <div ref={panels} className="ap-slides" id="ap-brand-preview">
        {steps.map(([title], i) => <div key={title} className="ap-brand-slide">
          <div className="ap-preview-window">
            <h3>{title}</h3>
            {i === 0 ? controls[0] : <>
              {i === 3 ? <>{industryPicker('Giro de la tarjeta')}{children}</> : <div className="ap-style-sample" style={{background: aspect === 'dark' ? '#1b1b1d' : accent}}>
                <Star fill={accent} style={{background: "white", borderRadius: 16, padding: 8}} />{example.businessName}
              </div>}
              {i < 3 ? controls[i] : <>{controls[1]}{controls[2]}<a href="#landing-recorrido">Ver el recorrido actualizado</a></>}
            </>}
          </div>
        </div>)}
      </div>
    </div>
  </section>;
}
