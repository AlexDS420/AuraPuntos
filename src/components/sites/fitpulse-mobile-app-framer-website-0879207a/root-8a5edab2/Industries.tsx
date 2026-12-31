import { useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Store } from 'lucide-react';
import './Industries.css';

import type { PREVIEW_INDUSTRIES } from './catalog';

type IndustriesProps = {
  items: typeof PREVIEW_INDUSTRIES;
  onChoose: (id: string) => void;
};

const rewards: Record<string, string> = {
  cafe: 'Premia a tus clientes habituales con un capuchino de la casa.',
  barberia: 'Cada corte suma puntos para un perfilado de barba.',
  panaderia: 'Convierte las compras de cada mañana en un croissant de regalo.',
};

export function Industries({ items: industries, onChoose }: IndustriesProps) {
  const items = industries.filter(item => item.imageUrl);
  const [{ index, direction }, setSlide] = useState({ index: 1, direction: 0 });
  const touch = useRef<{ x: number; y: number } | null>(null);
  const count = items.length;
  if (!count) return null;

  function move(step: number) {
    setSlide((current) => ({
      index: (current.index + step + count) % count,
      direction: step,
    }));
  }

  const active = index % count;
  const positions = count > 2 ? [-1, 0, 1] : [0];

  return (
    <section id="landing-negocios" className="ap-section ap-industries" aria-labelledby="ap-industries-title">
      <div className="ap-wrap">
        <div className="ap-intro">
          <span className="ap-tag"><Store aria-hidden="true" /> Negocios</span>
          <h2 className="ap-title" id="ap-industries-title">Así se ve en tu negocio</h2>
          <p>Elige un negocio de ejemplo y descubre cómo verían tus clientes su tarjeta de puntos.</p>
        </div>
        <div
          className="ap-industries-track"
          onTouchStart={({ touches }) => {
            const point = touches[0];
            touch.current = touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
          }}
          onTouchCancel={() => { touch.current = null; }}
          onTouchEnd={({ changedTouches }) => {
            const start = touch.current;
            touch.current = null;
            if (!start || count === 1) return;
            const dx = changedTouches[0].clientX - start.x;
            const dy = changedTouches[0].clientY - start.y;
            if (Math.abs(dx) > Math.max(48, Math.abs(dy))) move(dx < 0 ? 1 : -1);
          }}
        >
          {positions.map((position) => {
            const item = items[(active + position + count) % count];
            return (
              <button
                type="button"
                key={item.id}
                className="ap-industry"
                data-position={position}
                data-enter={direction !== 0 && direction === position}
                onClick={() => onChoose(item.id)}
                aria-label={`Ver la tarjeta de ${item.businessName}, ${item.businessType}`}
              >
                <img src={item.imageUrl} alt={item.imageAlt} width="428" height="620" loading="lazy" />
                <span className="ap-industry-open"><ArrowUpRight aria-hidden="true" /></span>
                <span className="ap-industry-reward">{rewards[item.id] ?? 'Premia a tus clientes por volver.'}</span>
                <span className="ap-industry-name">{item.businessName}</span>
                <span className="ap-industry-label">{item.businessType}</span>
              </button>
            );
          })}
        </div>
        {count > 1 && (
          <div className="ap-industries-controls">
            <button type="button" className="ap-button secondary" aria-label="Negocio anterior" onClick={() => move(-1)}>
              <ChevronLeft aria-hidden="true" size={22} strokeWidth={1.5} />
            </button>
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              {items[active].businessName}, {active + 1} de {count}
            </span>
            <button type="button" className="ap-button secondary" aria-label="Negocio siguiente" onClick={() => move(1)}>
              <ChevronRight aria-hidden="true" size={22} strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
