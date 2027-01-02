import { purchaseRule } from './purchaseRule';
import { useState } from 'react';
import { Calculator } from 'lucide-react';
import type { BusinessConfig, LoyaltyState } from '../types/loyalty';
import { calculatePurchaseRewards, formatCurrency } from '../utils/loyaltyLogic';
import { activePrizes, needsRateReview, recommendRate } from '../utils/profitability';

interface Props {
  state: LoyaltyState;
  onSave: (partial: Partial<BusinessConfig>) => Promise<{ ok: boolean; error?: string }>;
}

export function ProfitabilityCalculator({ state, onSave }: Props) {
  const { profitability: saved, currencySymbol } = state.config;
  const rewards = activePrizes(state);
  const money = (value: number) => formatCurrency(value, currencySymbol);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const value = (key: string) => draft[key] ?? String(
    key === 'ticket' ? saved?.ticket ?? '' :
    key === 'variableCost' ? saved?.variableCost ?? '' :
    key === 'marginPercent' ? saved?.marginPercent ?? 10 :
    saved?.costs[key] ?? ''
  );
  const amount = (key: string) => /^\d+(?:[.,]\d{1,2})?$/.test(value(key))
    ? Number(value(key).replace(',', '.')) : NaN;
  const ticket = amount('ticket');
  const result = recommendRate(state, {
    ticket,
    variableCost: amount('variableCost'),
    marginPercent: amount('marginPercent'),
    costs: Object.fromEntries(rewards.map(r => [r.id, amount(r.id)])),
  });
  const example = (doublePointsActive: boolean) => {
    if ('error' in result) return '';
    const { points, xp } = calculatePurchaseRewards(ticket, { ...state.config, spendPerPoint: result.spendPerPoint, doublePointsActive });
    return `${points} pts y ${xp} XP`;
  };
  const field = (key: string, label: string, placeholder: string) => (
    <label key={key} className="block min-w-0 text-xs font-medium text-[#3a3a3c]">
      <span className="block break-words">{label}</span>
      <input
        inputMode={key === 'marginPercent' ? 'numeric' : 'decimal'}
        required
        value={value(key)}
        placeholder={placeholder}
        onChange={e => {
          setDraft({ ...draft, [key]: e.target.value });
          setError('');
          setSuccess(false);
        }}
        className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-base tabular-nums"
      />
    </label>
  );

  return (
    <form id="profitability" className="surface-content scroll-mt-24 space-y-4 rounded-[24px] p-5 text-[13px] leading-relaxed text-[#5c5c61] sm:p-6"
      onSubmit={async e => {
        e.preventDefault();
        if (saving || 'error' in result) return;
        setSaving(true);
        setSuccess(false);
        setError('');
        try {
          const response = await onSave({ profitability: result.profitability });
          if (response.ok) setSuccess(true);
          else setError(response.error ?? 'No se pudo guardar. Inténtalo de nuevo.');
        } catch {
          setError('Revisa tu conexión y vuelve a guardar.');
        } finally {
          setSaving(false);
        }
      }}
    >
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold text-[#111113]">
          <Calculator size={18} aria-hidden="true" /> Calculadora de rentabilidad
        </h2>
        <p className="mt-1">Define cuánto de tu margen destinar a premios. En Caja solo tendrás que ingresar la compra.</p>
      </div>
      <p className="surface-inset rounded-2xl p-3 font-medium text-[#111113]">
        Regla actual · {purchaseRule({ ...state.config, doublePointsActive: false })} sin campaña
        {needsRateReview(state) && <span className="mt-1 block">La configuración cambió. Revisa los costos y vuelve a aplicar la regla.</span>}
      </p>
      <fieldset disabled={saving} className="grid min-w-0 grid-cols-2 gap-3">
        {field('ticket', 'Ticket promedio (' + currencySymbol + ')', '50')}
        {field('variableCost', 'Costo variable (' + currencySymbol + ')', '30')}
        <p className="col-span-2">Incluye insumos, comisiones y mano de obra por venta. Usa promedios del mismo período.</p>
        <div className="col-span-2">{field('marginPercent', 'Porcentaje del margen para premios (%)', '10')}</div>
      </fieldset>
      {rewards.length > 0 && (
        <fieldset disabled={saving} className="min-w-0">
          <legend className="font-semibold text-[#111113]">Costo real de cada premio ({currencySymbol})</legend>
          <div className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
            {rewards.map(r => field(r.id, 'Nivel ' + (r.minimumLevel ?? 1) + ' · ' + r.name + ' · ' + r.pointsCost + ' pts', '0,00'))}
          </div>
        </fieldset>
      )}
      <div aria-live="polite" className="surface-inset space-y-2 rounded-[18px] p-4 tabular-nums">
        {'error' in result ? <p>{result.error}</p> : (
          <>
            <p className="font-medium">Regla recomendada</p>
            <p className="text-xl font-bold tracking-tight text-[#111113]">{purchaseRule({ ...state.config, spendPerPoint: result.spendPerPoint, doublePointsActive: false })}</p>
            <p>De {money(result.margin)} de margen por venta, reservas hasta {money(result.budget)}. Quedan {money(result.margin - result.budget)} antes de gastos fijos.</p>
            <p>Con {money(ticket)} sumas {example(false)} o {example(true)} con 2×.</p>
            <p className="break-words">La referencia es {result.limitingReward}, el premio de mayor costo por punto. Si la compra es menor que {money(result.spendPerPoint)}, no suma puntos.</p>
          </>
        )}
      </div>
      <p>Estimación con canje total y campañas 2×. Los bonos de bienvenida, referidos y saldos previos requieren una reserva aparte. Revisa la regla si cambian tus costos o premios.</p>
      <button type="submit" disabled={saving || 'error' in result}
        className="threeui-btn threeui-btn--active min-h-[46px] w-full rounded-full px-3 text-sm font-semibold disabled:opacity-60">
        {saving ? 'Guardando…' : 'Guardar y aplicar en Caja'}
      </button>
      {error && <p role="alert">{error}</p>}
      {success && !needsRateReview(state) && <p role="status">Regla guardada en Caja.</p>}
    </form>
  );
}
