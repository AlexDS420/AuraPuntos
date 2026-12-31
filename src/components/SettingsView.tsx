import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  ImagePlus,
  Moon,
  Palette,
  Printer,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react';
import { BUSINESS_TYPE_PRESETS, CARD_THEMES } from '../data/seed';
import {
  AppAspectMode,
  BusinessConfig,
  BusinessType,
  CardThemeId,
  LoyaltyState,
} from '../types/loyalty';
import { compressLogoFileToDataUrl } from '../utils/imageUpload';
import {
  buildCustomerPortalUrl,
  buildRegisterUrl,
  calculateRewardBudget,
  formatCurrency,
} from '../utils/loyaltyLogic';
import {
  DASHBOARD_PALETTES,
  getContrastTextHex,
  normalizeAccentColor,
  normalizeAspectMode,
} from '../utils/paletteLogic';
import { LiquidCard } from './LiquidCard';
import { QrCodeSvg } from './QrCodeSvg';
import { GlassSegmentedControl } from './GlassSegmentedControl';
import { ScrollReveal } from './ScrollReveal';
import { ThreeUIAnimatedText } from './ThreeUIButtonContent';
import { getPlanDetails } from '../utils/plans';
import { PlanSettings } from './PlanSettings';

interface SettingsViewProps {
  state: LoyaltyState;
  ownerToken: string;
  initialTab?: SettingsTab;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateConfig: (partial: Partial<BusinessConfig>) => Promise<{ ok: boolean; error?: string }>;
  onApplySuggestedRewards: (businessType: BusinessType) => void;
  onCopyText: (text: string, label: string) => void;
}

type SettingsTab = 'brand' | 'qr' | 'plan' | 'profile';

export function SettingsView({
  state,
  ownerToken,
  initialTab = 'brand',
  onChangePassword,
  onUpdateConfig,
  onApplySuggestedRewards,
  onCopyText,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const canUseLogo = getPlanDetails(state.config.plan).features.customLogo;
  const [logoError, setLogoError] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandError, setBrandError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<keyof BusinessConfig, string>>>({});
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const businessPreset =
    BUSINESS_TYPE_PRESETS[state.config.type] ??
    BUSINESS_TYPE_PRESETS['Otro tipo de negocio'];

  const previewMember =
    state.members.find((m) => m.id === state.activeMemberId) ?? state.members[0];

  const registerUrl = buildRegisterUrl(
    state.config.qrBaseUrl,
    state.config.businessId,
  );
  const customerPortalUrl = buildCustomerPortalUrl(
    state.config.qrBaseUrl,
    state.config.businessId,
  );
  const currentAccent = normalizeAccentColor(state.config.accentColor);
  const currentAspect: AppAspectMode = normalizeAspectMode(state.config.aspectMode);
  const accentInk = getContrastTextHex(currentAccent);
  const name = drafts.name ?? state.config.name;
  const shortDescription = drafts.shortDescription ?? state.config.shortDescription ?? '';
  const hasBrandChanges = name !== state.config.name || shortDescription !== (state.config.shortDescription ?? '');

  const saveBrand = async () => {
    if (savingBrand || !hasBrandChanges) return;
    if (!name.trim()) {
      setBrandError('Escribe el nombre de tu negocio.');
      return;
    }
    setBrandError(null);
    setSavingBrand(true);
    try {
      const result = await onUpdateConfig({
        ...(drafts.name !== undefined ? { name: name.trim() } : {}),
        ...(drafts.shortDescription !== undefined ? { shortDescription: shortDescription.trim() } : {}),
      });
      if (result.ok) setDrafts((current) => ({ ...current, name: undefined, shortDescription: undefined }));
      else setBrandError(result.error ?? 'No se pudo guardar la identidad. Intenta nuevamente.');
    } finally {
      setSavingBrand(false);
    }
  };

  const editSetting = <K extends keyof BusinessConfig>(
    key: K,
    parse: (value: string) => BusinessConfig[K],
  ) => ({
    value: drafts[key] ?? String(state.config[key] ?? ''),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setDrafts((current) => ({ ...current, [key]: value }));
    },
    onBlur: async (event: React.FocusEvent<HTMLInputElement>) => {
      const raw = event.target.value;
      if (raw === String(state.config[key] ?? '')) return;
      const result = await onUpdateConfig({ [key]: parse(raw) });
      if (result.ok) {
        setDrafts((current) => current[key] === raw ? { ...current, [key]: undefined } : current);
      }
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') event.currentTarget.blur();
    },
  });

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    setUploadingLogo(true);
    try {
      const dataUrl = await compressLogoFileToDataUrl(file, 256);
      const result = await onUpdateConfig({ logoUrl: dataUrl });
      if (!result.ok) setLogoError(result.error ?? 'No se pudo guardar el logo.');
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : 'No se pudo cargar el logo.',
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Large Title Header + Segmented Control */}
      <div className="no-print flex flex-col gap-3 px-0.5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[12px] font-medium text-[#6e6e73]">
            Reglas del programa, cartel QR y plan
          </p>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#111113] sm:text-[32px]">
            Ajustes
          </h1>
        </div>

        <div className="sm:w-[360px]">
          <GlassSegmentedControl
            ariaLabel="Secciones de ajustes"
            fullWidth
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { id: 'brand', label: 'Reglas' },
              { id: 'qr', label: 'Cartel QR' },
              { id: 'profile', label: 'Mi perfil' },
              { id: 'plan', label: 'Plan' },
            ]}
          />
        </div>
      </div>

      {activeTab === 'plan' && <PlanSettings state={state} token={ownerToken} />}

      {activeTab === 'profile' && (
        <section className="surface-content mx-auto max-w-[680px] space-y-5 rounded-[24px] p-5 sm:p-6">
          <div>
            <h2 className="text-[18px] font-semibold text-[#111113]">Mi perfil</h2>
            <p className="mt-1 text-[13px] text-[#5c5c61]">Actualiza la contraseña de acceso de tu cuenta.</p>
          </div>
          <div className="grid gap-3 rounded-[16px] bg-black/[0.035] p-4 text-[13px] sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold text-[#6e6e73]">Dueño</p>
              <p className="mt-1 font-medium text-[#111113]">{state.config.ownerName || 'Dueño'}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#6e6e73]">Negocio</p>
              <p className="mt-1 font-medium text-[#111113]">{state.config.name}</p>
            </div>
          </div>
          <form
            className="space-y-4 border-t border-black/[0.08] pt-4"
            onSubmit={async (event) => {
              event.preventDefault();
              setPasswordError(null);
              setPasswordSuccess(false);
              if (newPassword.length < 8 || newPassword.length > 128) {
                setPasswordError('La nueva contraseña debe tener entre 8 y 128 caracteres.');
                return;
              }
              if (newPassword !== confirmNewPassword) {
                setPasswordError('Las contraseñas nuevas no coinciden.');
                return;
              }
              setSavingPassword(true);
              const result = await onChangePassword(currentPassword, newPassword);
              setSavingPassword(false);
              if (!result.ok) {
                setPasswordError(result.error ?? 'No se pudo cambiar la contraseña.');
                return;
              }
              setCurrentPassword('');
              setNewPassword('');
              setConfirmNewPassword('');
              setPasswordSuccess(true);
            }}
          >
            <p className="text-[12px] text-[#6e6e73]">Si tu cuenta se creó con Google y aún no tiene contraseña, deja este campo vacío.</p>
            <div>
              <label htmlFor="owner-current-password" className="block text-xs font-semibold text-[#3a3a3c]">Contraseña actual (si ya tienes una)</label>
              <input id="owner-current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[14px]" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="owner-new-password" className="block text-xs font-semibold text-[#3a3a3c]">Nueva contraseña</label>
                <input id="owner-new-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[14px]" required />
              </div>
              <div>
                <label htmlFor="owner-confirm-password" className="block text-xs font-semibold text-[#3a3a3c]">Repite la nueva contraseña</label>
                <input id="owner-confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmNewPassword} onChange={(event) => setConfirmNewPassword(event.target.value)} className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[14px]" required />
              </div>
            </div>
            {passwordError && <p role="alert" className="rounded-[13px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800">{passwordError}</p>}
            {passwordSuccess && <p role="status" className="rounded-[13px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-medium text-emerald-800">Contraseña actualizada correctamente.</p>}
            <button type="submit" disabled={savingPassword} className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] px-4 text-[14px] font-semibold disabled:opacity-60">
              {savingPassword ? 'Guardando…' : 'Actualizar contraseña'}
            </button>
          </form>
        </section>
      )}

      {/* TAB 1: BRAND & RULES */}
      {activeTab === 'brand' && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <ScrollReveal className="lg:col-span-7">
            <section className="surface-content space-y-5 rounded-[24px] p-5 sm:p-6">
              <h2 className="text-[16px] font-semibold text-[#111113]">
                Reglas del programa
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <div className="surface-inset flex flex-col gap-3 rounded-[16px] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className="brand-fill flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[16px]"
                        style={{ border: `2px solid ${currentAccent}` }}
                      >
                        {state.config.logoUrl ? (
                          <img
                            src={state.config.logoUrl}
                            alt={`Logo de ${state.config.name}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Store className="h-6 w-6" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-semibold text-[#111113]">
                          Logo del negocio
                        </p>
                        <p className="text-[11px] text-[#6e6e73]">
                          {canUseLogo ? 'Visible en tu panel, cartel QR y tarjeta de clientes.' : 'Disponible en Negocio y Multi-sucursal.'}
                        </p>
                      </div>
                    </div>

                    {canUseLogo ? <div className="flex items-center gap-2">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="sr-only"
                        aria-label="Cambiar logo del negocio"
                      />
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={() => logoInputRef.current?.click()}
                        className="btn-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-[12px] font-semibold text-[#111113]"
                      >
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        {uploadingLogo
                          ? 'Subiendo…'
                          : state.config.logoUrl
                          ? 'Cambiar logo'
                          : 'Subir logo'}
                      </button>
                      {state.config.logoUrl && (
                        <button
                          type="button"
                          onClick={() => onUpdateConfig({ logoUrl: '' })}
                          className="btn-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-[11px] px-2.5 text-[12px] font-semibold text-[#5c5c61] hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Quitar
                        </button>
                      )}
                    </div> : <button type="button" className="btn-secondary min-h-11 rounded-xl px-3 text-sm font-semibold" onClick={() => setActiveTab('plan')}>Ver planes</button>}
                  </div>
                  {logoError && (
                    <p role="alert" className="mt-1.5 text-[12px] font-medium text-red-700">
                      {logoError}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cfg-name" className="block text-xs font-medium text-[#3a3a3c]">
                    Nombre del negocio
                  </label>
                  <input
                    id="cfg-name"
                    type="text"
                    value={name}
                    maxLength={100}
                    disabled={savingBrand}
                    onChange={(e) => {
                      const value = e.target.value;
                      setDrafts((current) => ({ ...current, name: value }));
                    }}
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-[14px]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cfg-short-description" className="block text-xs font-medium text-[#3a3a3c]">
                    Descripción corta de la página
                  </label>
                  <input
                    id="cfg-short-description"
                    type="text"
                    maxLength={160}
                    value={shortDescription}
                    disabled={savingBrand}
                    onChange={(e) => {
                      const value = e.target.value;
                      setDrafts((current) => ({ ...current, shortDescription: value }));
                    }}
                    placeholder="Ej.: Hamburguesas artesanales y premios para clientes frecuentes"
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-[14px]"
                  />
                  <p className="mt-1 text-[11px] text-[#6e6e73]">
                    Se muestra en el título y la descripción de esta página para tu negocio.
                  </p>
                  {brandError && <p role="alert" className="mt-2 text-xs text-red-700">{brandError}</p>}
                  <button
                    type="button"
                    onClick={saveBrand}
                    disabled={savingBrand || !hasBrandChanges}
                    className="btn-secondary mt-3 min-h-[40px] rounded-[11px] px-4 text-xs font-semibold text-[#111113] disabled:opacity-50"
                  >
                    {savingBrand ? 'Guardando…' : 'Guardar nombre y descripción'}
                  </button>
                </div>

                <div className="sm:col-span-2">
                  <div className="surface-inset flex flex-col gap-2.5 rounded-[16px] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-[#111113]">
                        Giro del negocio:{' '}
                        {state.config.type === 'Otro tipo de negocio' &&
                        state.config.customBusinessType?.trim()
                          ? state.config.customBusinessType.trim()
                          : state.config.type}
                      </p>
                      <p className="truncate text-[11px] text-[#6e6e73] tabular-nums">
                        Configurado al crear tu acceso · Regla sugerida{' '}
                        {formatCurrency(businessPreset.spendPerPoint, state.config.currencySymbol)} = 1 pt
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplySuggestedRewards(state.config.type)}
                      className="btn-secondary inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[11px] px-3.5 text-[12px] font-semibold text-[#111113]"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Restaurar 4 premios
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="cfg-rate" className="block text-xs font-medium text-[#3a3a3c]">
                    Gasto para 1 punto ({state.config.currencySymbol} · {state.config.currencyCode})
                  </label>
                  <input
                    id="cfg-rate"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    {...editSetting('spendPerPoint', (value) => Math.max(1, Number(value) || 5))}
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-[14px] tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="cfg-welcome" className="block text-xs font-medium text-[#3a3a3c]">
                    Puntos de bienvenida
                  </label>
                  <input
                    id="cfg-welcome"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={50}
                    {...editSetting('welcomePoints', (value) => Math.min(50, Math.max(0, Number(value) || 0)))}
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-[14px] tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="cfg-reserve" className="block text-xs font-medium text-[#3a3a3c]">
                    Reserva para premios (%)
                  </label>
                  <input
                    id="cfg-reserve"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={30}
                    {...editSetting('rewardReservePercent', (value) => Math.min(30, Math.max(1, Number(value) || 5)))}
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-[14px] tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="cfg-pin" className="block text-xs font-medium text-[#3a3a3c]">
                    PIN de caja
                  </label>
                  <input
                    id="cfg-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    {...editSetting('cashierPin', (value) => value)}
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-[14px] tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cfg-qrurl" className="block text-xs font-medium text-[#3a3a3c]">
                    URL pública (para los códigos QR)
                  </label>
                  <input
                    id="cfg-qrurl"
                    type="url"
                    {...editSetting('qrBaseUrl', (value) => value.trim())}
                    placeholder="https://tu-dominio.com/puntos"
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 font-mono text-[13px]"
                  />
                </div>

                <div>
                  <label htmlFor="cfg-owner" className="block text-xs font-medium text-[#3a3a3c]">
                    Nombre del dueño (perfil)
                  </label>
                  <input
                    id="cfg-owner"
                    type="text"
                    {...editSetting('ownerName', (value) => value.trim())}
                    placeholder="Ej. Alex"
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-[14px]"
                  />
                </div>

                <div>
                  <label htmlFor="cfg-owner-role" className="block text-xs font-medium text-[#3a3a3c]">
                    Cargo del perfil
                  </label>
                  <input
                    id="cfg-owner-role"
                    type="text"
                    maxLength={40}
                    {...editSetting('ownerRole', (value) => value.trim())}
                    placeholder="Dueño, Fundadora..."
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 text-[14px]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cfg-location" className="block text-xs font-medium text-[#3a3a3c]">
                    Enlace de ubicación (Cómo llegar)
                  </label>
                  <input
                    id="cfg-location"
                    type="url"
                    {...editSetting('locationUrl', (value) => value.trim())}
                    placeholder="https://maps.google.com/?q=..."
                    className="ios-input mt-1.5 min-h-[44px] w-full rounded-[14px] px-3.5 font-mono text-[13px]"
                  />
                </div>
              </div>

              {/* Aspecto / Tema de AuraPuntos (Dark vs Color) */}
              <div className="space-y-2.5 border-t border-black/[0.075] pt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-[#3a3a3c]">
                    Aspecto de AuraPuntos
                  </p>
                  <span className="text-[11px] font-medium text-[#5c5c61]">
                    {currentAspect === 'color' ? 'Versión Color activa' : 'Versión Dark activa'}
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Aspecto de AuraPuntos"
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  {(
                    [
                      {
                        id: 'dark' as AppAspectMode,
                        title: 'Dark',
                        desc: 'Rellenos oscuros con detalles en tu color.',
                        icon: Moon,
                      },
                      {
                        id: 'color' as AppAspectMode,
                        title: 'Color',
                        desc: 'Reemplaza los rellenos oscuros por tu color.',
                        icon: Palette,
                      },
                    ] as const
                  ).map((option) => {
                    const selected = currentAspect === option.id;
                    const Icon = option.icon;
                    const isColorOpt = option.id === 'color';
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onUpdateConfig({ aspectMode: option.id })}
                        className={`flex cursor-pointer flex-col gap-3 rounded-[18px] border p-3.5 text-left transition-all ${
                          selected
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-tint-soft)] shadow-[0_6px_18px_-10px_var(--accent-glow-48)]'
                            : 'border-black/10 bg-white hover:border-black/25 hover:bg-black/[0.02]'
                        }`}
                      >
                        {/* Live mini preview bar */}
                        <div
                          className="flex h-11 w-full items-center justify-between rounded-[12px] border px-3"
                          style={{
                            background: isColorOpt
                              ? currentAccent
                              : 'linear-gradient(180deg, #242426 0%, #1b1b1d 100%)',
                            borderColor: isColorOpt
                              ? 'rgba(255,255,255,0.28)'
                              : currentAccent,
                            color: isColorOpt ? accentInk : '#ffffff',
                          }}
                          aria-hidden="true"
                        >
                          <span className="flex items-center gap-1.5 text-[11.5px] font-bold">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor: isColorOpt ? accentInk : currentAccent,
                              }}
                            />
                            AuraPuntos
                          </span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor: isColorOpt
                                ? accentInk === '#111113'
                                  ? 'rgba(17,17,19,0.12)'
                                  : 'rgba(255,255,255,0.2)'
                                : 'rgba(255,255,255,0.12)',
                            }}
                          >
                            Botón
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#111113]">
                              <Icon className="h-3.5 w-3.5 text-[#5c5c61]" aria-hidden="true" />
                              <span>{option.title}</span>
                            </p>
                            <p className="mt-0.5 text-[11.5px] leading-snug text-[#5c5c61]">
                              {option.desc}
                            </p>
                          </div>
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              selected
                                ? 'accent-solid border-transparent'
                                : 'border-black/20 bg-white'
                            }`}
                            aria-hidden="true"
                          >
                            {selected && <Check className="h-3 w-3" />}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3a3a3c]">
                    <Palette className="h-3.5 w-3.5 text-[#5c5c61]" aria-hidden="true" />
                    Paleta de color del dashboard
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#5c5c61]">
                    {currentAccent.toUpperCase()}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {DASHBOARD_PALETTES.map((palette) => {
                    const active = currentAccent === palette.hex.toLowerCase();
                    return (
                      <button
                        key={palette.id}
                        type="button"
                        onClick={() => onUpdateConfig({ accentColor: palette.hex })}
                        className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[12.5px] font-semibold transition-all ${
                          active
                            ? 'brand-fill border-[var(--brand-fill-edge)]'
                            : 'border-black/10 bg-white text-[#1d1d1f] hover:bg-black/[0.04]'
                        }`}
                      >
                        <span
                          className="flex h-3.5 w-3.5 items-center justify-center rounded-full ring-1 ring-black/15"
                          style={{ backgroundColor: palette.hex }}
                          aria-hidden="true"
                        >
                          {active && (
                            <Check
                              className="h-2.5 w-2.5"
                              style={{ color: getContrastTextHex(palette.hex) }}
                            />
                          )}
                        </span>
                        <span>{palette.label}</span>
                      </button>
                    );
                  })}

                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-black/12 bg-white px-3.5 text-[12.5px] font-semibold text-[#1d1d1f] hover:bg-black/[0.04]">
                    <input
                      type="color"
                      value={currentAccent}
                      onChange={(e) => onUpdateConfig({ accentColor: e.target.value })}
                      aria-label="Color personalizado del dashboard"
                      className="h-4 w-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
                    />
                    <span>Personalizado</span>
                  </label>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#3a3a3c]">Acabado de la tarjeta</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  {(Object.keys(CARD_THEMES) as CardThemeId[]).map((themeId) => {
                    const spec = CARD_THEMES[themeId];
                    const active = state.config.theme === themeId;
                    return (
                      <button
                        key={themeId}
                        type="button"
                        onClick={() => onUpdateConfig({ theme: themeId })}
                        className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[12px] px-3.5 text-[13px] font-semibold transition-all ${
                          active
                            ? 'threeui-btn threeui-btn--active'
                            : 'btn-secondary'
                        }`}
                      >
                        <span
                          className={`h-3 w-3 rounded-full ring-1 ${
                            active ? 'ring-white/40' : 'ring-black/15'
                          }`}
                          style={{
                            backgroundColor:
                              themeId === 'grafito' && currentAspect === 'color'
                                ? currentAccent
                                : spec.barHex,
                          }}
                          aria-hidden="true"
                        />
                        <span>
                          {themeId === 'grafito' && currentAspect === 'color'
                            ? 'Tu color'
                            : spec.label}
                        </span>
                        {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 border-t border-black/[0.075] pt-4">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px] text-[#1d1d1f]">
                  <input
                    type="checkbox"
                    checked={state.config.requirePinInCashier}
                    onChange={(e) =>
                      onUpdateConfig({ requirePinInCashier: e.target.checked })
                    }
                    className="h-4 w-4 rounded accent-[#111113]"
                  />
                  Bloquear pantalla de caja con PIN
                </label>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px] text-[#1d1d1f]">
                  <input
                    type="checkbox"
                    checked={state.config.doublePointsActive}
                    onChange={(e) =>
                      onUpdateConfig({ doublePointsActive: e.target.checked })
                    }
                    className="h-4 w-4 rounded accent-[#111113]"
                  />
                  Activar campaña de puntos dobles (2×)
                </label>
              </div>
            </section>
          </ScrollReveal>

          <div className="space-y-4 lg:col-span-5">
            {previewMember && (
              <ScrollReveal delayMs={60}>
                <LiquidCard
                  config={state.config}
                  member={previewMember}
                  rewards={state.rewards}
                  compact
                />
              </ScrollReveal>
            )}
            <ScrollReveal delayMs={120}>
              <div className="surface-content rounded-[22px] p-5 text-[13px] leading-relaxed text-[#6e6e73]">
                <p className="font-semibold text-[#111113]">Reserva financiera estimada</p>
                {(() => {
                  const sample = calculateRewardBudget(
                    30,
                    state.config.spendPerPoint,
                    state.config.rewardReservePercent,
                  );
                  return (
                    <p className="mt-1 tabular-nums">
                      Con 30 puntos, un cliente compró{' '}
                      <strong className="text-[#111113]">
                        {formatCurrency(sample.customerSpend, state.config.currencySymbol)}
                      </strong>
                      . Con reserva del{' '}
                      <strong className="text-[#111113]">
                        {state.config.rewardReservePercent}%
                      </strong>
                      , destinas{' '}
                      <strong className="text-[#111113]">
                        {formatCurrency(sample.reservedBudget, state.config.currencySymbol)}
                      </strong>{' '}
                      al regalo.
                    </p>
                  );
                })()}
              </div>
            </ScrollReveal>
          </div>
        </div>
      )}

      {/* TAB 2: PRINTABLE QR COUNTER STAND */}
      {activeTab === 'qr' && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <ScrollReveal className="lg:col-span-6">
            <div className="print-card surface-content flex flex-col items-center rounded-[28px] p-7 text-center">
              {state.config.logoUrl && (
                <img
                  src={state.config.logoUrl}
                  alt={`Logo de ${state.config.name}`}
                  className="mb-3 h-16 w-16 rounded-2xl border border-black/10 object-cover shadow-sm"
                />
              )}
              <p className="text-[13px] font-semibold tracking-[-0.01em] text-[#5c5c61]">
                Club de puntos
              </p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#111113] sm:text-3xl">
                {state.config.name}
              </h2>
              <p className="mt-2 max-w-xs text-[13px] text-[#6e6e73]">
                {businessPreset.registerPrompt}
              </p>

              <div className="mt-6">
                <QrCodeSvg value={registerUrl} size={190} label="QR de registro de clientes" />
              </div>

              <p className="mt-5 max-w-full break-words font-mono text-[11px] leading-snug text-[#6e6e73]">
                {registerUrl.includes('?') ? (
                  <>
                    <span>{registerUrl.split('?')[0]}</span>
                    <wbr />
                    <span>?{registerUrl.split('?')[1]}</span>
                  </>
                ) : (
                  registerUrl
                )}
              </p>
              <p className="mt-2 text-xs font-semibold text-[#111113] tabular-nums">
                {formatCurrency(state.config.spendPerPoint, state.config.currencySymbol)} = 1 punto · +
                {state.config.welcomePoints} pts al registrarte
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delayMs={70} className="lg:col-span-6">
            <section className="no-print surface-content space-y-5 rounded-[24px] p-6">
              <div>
                <h2 className="text-[17px] font-semibold text-[#111113]">
                  Cartel QR para mostrador y mesas
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[#6e6e73]">
                  Al escanear este código, el cliente abre únicamente el registro de su tarjeta (sin ver la caja ni otros clientes).
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {/* SINGLE ThreeUI glossy primary CTA */}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="glass-tinted inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-5 text-[14px] font-semibold"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  <ThreeUIAnimatedText text="Imprimir cartel" />
                </button>

                <button
                  type="button"
                  onClick={() => onCopyText(registerUrl, 'Enlace de registro')}
                  className="btn-secondary inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-4 text-[14px] font-semibold"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copiar enlace
                </button>
              </div>

              <div className="space-y-2 rounded-[16px] border border-black/[0.08] bg-black/[0.025] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[#111113]">
                    URL pública del cliente (ver negocio, premios y promos)
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopyText(customerPortalUrl, 'URL del portal cliente')}
                    className="btn-inactive-hover inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-[#111113]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copiar
                  </button>
                </div>
                <p className="break-all font-mono text-[11.5px] leading-snug text-[#5c5c61]">
                  {customerPortalUrl}
                </p>
              </div>
            </section>
          </ScrollReveal>
        </div>
      )}
    </div>
  );
}
