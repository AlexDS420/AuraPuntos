import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CircleCheck, CircleDollarSign, Sparkles } from 'lucide-react';
import {
  LANDING_PLANS,
  getPlanDisplayPrice,
  type LandingBillingCycle,
  type LandingPlanId,
} from '../../../../utils/landingLogic';
import './Pricing.css';

const audiences = ['Todos', 'Gratis', 'De pago'] as const;

export type Audience = typeof audiences[number];

interface PricingProps {
  audience: Audience;
  setAudience: (audience: Audience) => void;
  cycle: LandingBillingCycle;
  setCycle: (cycle: LandingBillingCycle) => void;
  onSelect: (id: LandingPlanId) => void;
}

export function Pricing({ onSelect, audience, setAudience, cycle, setCycle }: PricingProps) {
  const track = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);
  const plans = LANDING_PLANS.filter(({ id }) =>
    audience === 'Todos' || (audience === 'Gratis' ? id === 'inicial' : id !== 'inicial'),
  );

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const updateEdges = () => {
      setAtStart(el.scrollLeft <= 1);
      setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
    };
    const observer = new ResizeObserver(updateEdges);
    observer.observe(el);
    el.addEventListener('scroll', updateEdges);
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', updateEdges);
    };
  }, [audience]);

  const move = (direction: -1 | 1) => {
    const el = track.current;
    if (!el) return;
    const origin = el.getBoundingClientRect().left;
    const offsets = Array.from(el.children, (card) => card.getBoundingClientRect().left - origin);
    // The final snap may be closer than one card width when two cards fit in part.
    if (direction < 0) offsets.reverse();
    const offset = offsets.find((distance) => distance * direction > 1);
    if (offset !== undefined) el.scrollBy({ left: offset });
  };

  return (
    <section className="ap-section ap-pricing" id="landing-planes" aria-labelledby="ap-pricing-title">
      <div className="ap-wrap">
        <div className="ap-intro">
          <span className="ap-tag"><CircleDollarSign aria-hidden="true" />Suscripciones</span>
          <h2 className="ap-title" id="ap-pricing-title">Planes y precios</h2>
          <p>¿Cuántos clientes tienes y cuántas cajas usas? Compara lo que incluye cada plan.</p>
        </div>
        <div className="ap-price-filters">
          <div role="group" aria-label="Filtrar planes">
            {audiences.map((option) => (
              <button type="button" key={option} aria-pressed={audience === option}
                onClick={() => setAudience(option)}>
                {option}
              </button>
            ))}
          </div>
          {audience !== 'Gratis' && (
            <div role="group" aria-label="Frecuencia de pago">
              <button type="button" aria-pressed={cycle === 'monthly'} onClick={() => setCycle('monthly')}>
                Mensual
              </button>
              <button type="button" aria-pressed={cycle === 'annual'} onClick={() => setCycle('annual')}>
                Anual <span aria-hidden="true">Ahorra 2 meses</span>
              </button>
            </div>
          )}
        </div>
        <div key={audience} ref={track} id="ap-plan-list" className="ap-plan-list"
          role="region" aria-label="Planes disponibles" data-count={plans.length}>
          {plans.map((plan) => {
            const { priceText, periodText, annualSavingsPen } = getPlanDisplayPrice(plan, cycle);
            return (
              <article key={plan.id} id={'ap-plan-' + plan.id} tabIndex={-1} className={plan.featured ? 'ap-plan ap-plan-featured' : 'ap-plan'}>
                {plan.featured && (
                  <span className="ap-plan-badge"><Sparkles size={16} aria-hidden="true" />Clientes ilimitados</span>
                )}
                <div className="ap-plan-body">
                  <div className="ap-plan-head">
                    <h3>{plan.name}</h3>
                    <div className="ap-plan-amount">
                      <strong>{priceText}</strong>
                      <span>{periodText}</span>
                    </div>
                    <button type="button" className="ap-button" onClick={() => onSelect(plan.id)}>
                      {plan.ctaLabel}
                      {plan.id === 'inicial' && <span className="sr-only"> con el plan Inicial</span>}
                    </button>
                  </div>
                  <div className="ap-plan-details">
                    <p>{plan.tagline}</p>
                    <div>
                      <p className="ap-plan-caption">Incluye</p>
                      <ul>
                        {plan.features.map((feature) => (
                          <li key={feature}>
                            <CircleCheck aria-hidden="true" strokeWidth={1.4} size={20} />
                            {feature}
                          </li>
                        ))}
                      </ul>
                    </div>
                    {cycle === 'annual' && annualSavingsPen > 0 && (
                      <p className="ap-plan-saving">Equivale a unos S/ {plan.annualMonthlyEquivalentPen} al mes. Ahorras S/ {annualSavingsPen} frente a 12 pagos mensuales.</p>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <p className="ap-plan-note">Puedes crear tu cuenta gratis o consultar por un plan de pago. Enviar la consulta no genera ningún cobro.</p>
        {(!atStart || !atEnd) && (
          <div className="ap-plan-arrows">
            <button type="button" aria-label="Plan anterior" aria-controls="ap-plan-list"
              disabled={atStart} onClick={() => move(-1)}>
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Plan siguiente" aria-controls="ap-plan-list"
              disabled={atEnd} onClick={() => move(1)}>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
