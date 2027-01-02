import { useState } from 'react';
import type { BusinessConfig } from '../types/loyalty';
import { purchaseRule } from './purchaseRule';

type Rule = Required<Pick<BusinessConfig, 'spendPerPoint' | 'pointsPerBlock' | 'xpPerBlock'>>;

interface Props {
  config: BusinessConfig;
  onSave: (rule: Rule) => Promise<{ ok: boolean; error?: string }>;
}

export function PurchaseRuleEditor({ config, onSave }: Props) {
  const [draft, setDraft] = useState<Partial<Record<keyof Rule, string>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const value = (key: keyof Rule) => draft[key] ?? String(config[key] ?? 1);
  const money = value('spendPerPoint');
  const points = value('pointsPerBlock');
  const xp = value('xpPerBlock');
  const rule = {
    spendPerPoint: Number(money.replace(',', '.')),
    pointsPerBlock: Number(points),
    xpPerBlock: Number(xp),
  };
  const valid = /^\d+([.,]\d{1,2})?$/.test(money) && rule.spendPerPoint >= 1 && rule.spendPerPoint <= 99999999 &&
    [points, xp].every(v => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 10000);
  const changed = Object.keys(rule).some(k => rule[k as keyof Rule] !== config[k as keyof Rule]);
  const field = (key: keyof Rule, label: string) => (
    <label className={'block min-w-0 text-xs font-medium text-[#3a3a3c]' + (key === 'spendPerPoint' ? ' col-span-2 sm:col-span-1' : '')}>
      {label}
      <input
        id={key === 'spendPerPoint' ? 'cfg-rate' : 'cfg-' + key}
        className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-base tabular-nums"
        required inputMode={key === 'spendPerPoint' ? 'decimal' : 'numeric'}
        aria-describedby="cfg-rule-help"
        value={value(key)}
        onChange={e => {
          setDraft({ ...draft, [key]: e.target.value });
          setSaved(false);
          setError('');
        }}
      />
    </label>
  );

  return (
    <form className="space-y-3 sm:col-span-2" onSubmit={async event => {
      event.preventDefault();
      if (!valid || saving || !changed) return;
      setSaving(true);
      setError('');
      try {
        const result = await onSave(rule);
        if (result.ok) {
          setDraft({});
          setSaved(true);
        } else setError(result.error ?? 'No se pudo guardar la regla.');
      } catch {
        setError('Revisa tu conexión y vuelve a guardar.');
      } finally {
        setSaving(false);
      }
    }}>
      <fieldset disabled={saving}>
        <legend className="text-sm font-semibold text-[#111113]">Puntos y experiencia por compra</legend>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {field('spendPerPoint', 'Por cada (' + config.currencyCode + ')')}
          {field('pointsPerBlock', 'Puntos')}
          {field('xpPerBlock', 'Experiencia (XP)')}
        </div>
      </fieldset>
      <p className="text-[13px] leading-relaxed text-[#3a3a3c]" id="cfg-rule-help" aria-live="polite">
        {valid ? <>Al guardar, Caja dará {purchaseRule({ ...config, ...rule, doublePointsActive: false })} completos en una compra. La campaña 2× duplicará solo los puntos.</>
          : 'Ingresa un monto entre 1 y 99 999 999 con hasta dos decimales. Los puntos y la XP deben ser enteros entre 1 y 10 000.'}
      </p>
      <button type="submit" disabled={saving || !valid || !changed} className="btn-secondary min-h-[44px] rounded-[11px] px-4 text-xs font-semibold text-[#111113] disabled:opacity-50">
        {saving ? 'Guardando…' : 'Guardar puntos y XP'}
      </button>
      {error && <p className="text-sm" role="alert">{error}</p>}
      {saved && !changed && <p className="text-sm" role="status">Regla guardada en Caja.</p>}
    </form>
  );
}
