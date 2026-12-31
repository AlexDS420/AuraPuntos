import React, { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Lock,
  Mail,
  Palette,
  Store,
  Trash2,
  User,
} from 'lucide-react';
import { BUSINESS_TYPE_PRESETS } from '../data/seed';
import { BusinessType } from '../types/loyalty';
import { compressLogoFileToDataUrl } from '../utils/imageUpload';
import { formatCurrency } from '../utils/loyaltyLogic';
import { DASHBOARD_PALETTES, normalizeAccentColor } from '../utils/paletteLogic';
import { GoogleSignInButton, useGoogleAuthEnabled } from './GoogleSignInButton';
import { BUSINESS_ICONS } from './LiquidCard';

const BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];

export type OwnerRegisterStep = 1 | 2 | 3;

export interface ConnectedGoogleProfile {
  accessToken: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

interface OwnerCustomizeFieldsProps {
  compact?: boolean;
  step: OwnerRegisterStep;
  onStepChange: (step: OwnerRegisterStep) => void;
  businessName: string;
  onChangeBusinessName: (value: string) => void;
  logoUrl: string;
  onChangeLogoUrl: (value: string) => void;
  ownerName: string;
  onChangeOwnerName: (value: string) => void;
  ownerRole: string;
  onChangeOwnerRole: (value: string) => void;
  accentColor: string;
  onChangeAccentColor: (value: string) => void;
  businessType: BusinessType;
  onChangeBusinessType: (value: BusinessType) => void;
  customBusinessType: string;
  onChangeCustomBusinessType: (value: string) => void;
  email: string;
  onChangeEmail: (value: string) => void;
  password: string;
  onChangePassword: (value: string) => void;
  confirmPassword: string;
  onChangeConfirmPassword: (value: string) => void;
  googleProfile?: ConnectedGoogleProfile | null;
  onGoogleConnect?: () => void;
  onGoogleDisconnect?: () => void;
  googleLoading?: boolean;
  onClearError?: () => void;
}

const STEP_META: Array<{ id: OwnerRegisterStep; short: string; label: string }> = [
  { id: 1, short: 'Paso 1', label: 'Giro' },
  { id: 2, short: 'Paso 2', label: 'Marca' },
  { id: 3, short: 'Paso 3', label: 'Acceso' },
];

export function OwnerCustomizeFields({
  compact = false,
  step,
  onStepChange,
  businessName,
  onChangeBusinessName,
  logoUrl,
  onChangeLogoUrl,
  ownerName,
  onChangeOwnerName,
  ownerRole,
  onChangeOwnerRole,
  accentColor,
  onChangeAccentColor,
  businessType,
  onChangeBusinessType,
  customBusinessType,
  onChangeCustomBusinessType,
  email,
  onChangeEmail,
  password,
  onChangePassword,
  confirmPassword,
  onChangeConfirmPassword,
  googleProfile,
  onGoogleConnect,
  onGoogleDisconnect,
  googleLoading = false,
  onClearError,
}: OwnerCustomizeFieldsProps) {
  const googleEnabled = useGoogleAuthEnabled();
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const normalizedColor = normalizeAccentColor(accentColor);
  const selectedPreset =
    BUSINESS_TYPE_PRESETS[businessType] ?? BUSINESS_TYPE_PRESETS['Otro tipo de negocio'];
  const StorePreviewIcon = BUSINESS_ICONS[selectedPreset.icon] ?? Store;
  const displayBusinessType =
    businessType === 'Otro tipo de negocio' && customBusinessType.trim()
      ? customBusinessType.trim()
      : businessType;

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    setUploadingLogo(true);
    try {
      const dataUrl = await compressLogoFileToDataUrl(file, 256);
      onChangeLogoUrl(dataUrl);
      onClearError?.();
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : 'No se pudo procesar la imagen del logo.',
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Stepper Header */}
      <nav aria-label="Pasos de registro" className="grid grid-cols-3 gap-2">
        {STEP_META.map((item) => {
          const isActive = step === item.id;
          const isCompleted = step > item.id;
          const canJump = isCompleted;
          return (
            <button
              key={item.id}
              type="button"
              disabled={!canJump && !isActive}
              onClick={() => {
                if (canJump) {
                  onStepChange(item.id);
                  onClearError?.();
                }
              }}
              aria-current={isActive ? 'step' : undefined}
              className={`flex flex-col items-start rounded-[14px] border px-3 py-2 text-left transition-all ${
                isActive
                  ? 'brand-fill border-[var(--brand-fill-edge)] shadow-sm'
                  : isCompleted
                  ? 'cursor-pointer border-black/10 bg-black/[0.03] text-[#111113] hover:bg-black/[0.06]'
                  : 'cursor-default border-black/[0.07] bg-white/60 text-[#6e6e73]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span
                  className={`text-[10px] font-bold uppercase tracking-[0.06em] ${
                    isActive ? 'opacity-80' : 'text-[#6e6e73]'
                  }`}
                >
                  {item.short}
                </span>
                {isCompleted ? (
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: normalizedColor }}
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: isActive ? normalizedColor : 'rgba(0,0,0,0.14)',
                    }}
                    aria-hidden="true"
                  />
                )}
              </div>
              <span className="mt-0.5 truncate text-[12.5px] font-bold leading-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* STEP 1: Tipo de negocio */}
      {step === 1 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-[#111113]">
                ¿Cuál es el tipo de tu negocio?
              </h3>
              <p className="text-[12px] text-[#5c5c61]">
                Configuramos premios y regla de puntos sugeridos para tu rubro.
              </p>
            </div>
            <span className="rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-semibold text-[#3a3a3c] tabular-nums">
              {formatCurrency(selectedPreset.spendPerPoint, 'S/')} = 1 pt · 4 premios
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Selecciona el tipo de negocio"
            className={`surface-inset grid grid-cols-2 gap-1.5 overflow-y-auto rounded-[16px] p-2 ${
              compact ? 'max-h-[260px]' : 'max-h-[280px] sm:grid-cols-3'
            }`}
          >
            {BUSINESS_TYPES.map((typeOption) => {
              const preset = BUSINESS_TYPE_PRESETS[typeOption];
              const Icon = BUSINESS_ICONS[preset.icon] ?? Store;
              const active = businessType === typeOption;
              return (
                <button
                  key={typeOption}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    onChangeBusinessType(typeOption);
                    onClearError?.();
                  }}
                  className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] px-2.5 py-1.5 text-left text-[12px] font-semibold leading-tight transition-all ${
                    active
                      ? 'threeui-btn threeui-btn--active'
                      : 'btn-secondary text-[#1d1d1f]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? '' : 'text-[#5c5c61]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="line-clamp-2">{typeOption}</span>
                </button>
              );
            })}
          </div>

          {businessType === 'Otro tipo de negocio' && (
            <div>
              <label
                htmlFor="reg-custom-business-type"
                className="block text-xs font-semibold text-[#3a3a3c]"
              >
                Especifica tu giro *
              </label>
              <input
                id="reg-custom-business-type"
                type="text"
                maxLength={60}
                value={customBusinessType}
                onChange={(e) => {
                  onChangeCustomBusinessType(e.target.value);
                  onClearError?.();
                }}
                placeholder="Ej. Óptica, Veterinaria, Taller, Papelería..."
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[14.5px]"
                required
              />
            </div>
          )}

          <p className="text-[11px] leading-snug text-[#6e6e73]">
            El giro quedará fijado al crear tu negocio para mantener tus reglas de premios ordenadas.
          </p>
        </div>
      )}

      {/* STEP 2: Color, logo y perfil de negocio */}
      {step === 2 && (
        <div className="space-y-4">
          {/* Live Brand Preview & Logo */}
          <div className="surface-inset space-y-3 rounded-[18px] p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#5c5c61]">
                Identidad y logo
              </p>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                style={{ backgroundColor: normalizedColor }}
              >
                {displayBusinessType}
              </span>
            </div>

            <div className="flex items-center gap-3.5">
              <div
                className="brand-fill flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[18px] shadow-sm"
                style={{ border: `2px solid ${normalizedColor}` }}
              >
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="Vista previa del logo"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <StorePreviewIcon className="h-7 w-7" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoFileChange}
                  className="sr-only"
                  aria-label="Subir logo de tu local"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="btn-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-[12px] font-semibold text-[#111113]"
                  >
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploadingLogo
                      ? 'Subiendo…'
                      : logoUrl
                      ? 'Cambiar logo'
                      : 'Subir logo'}
                  </button>
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeLogoUrl('');
                        setLogoError(null);
                      }}
                      aria-label="Quitar logo"
                      className="btn-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-[11px] px-2.5 text-[12px] font-semibold text-[#5c5c61] hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Quitar
                    </button>
                  )}
                </div>
                <p className="truncate text-[11px] text-[#6e6e73]">
                  {businessName.trim() || 'Nombre de tu local'} · PNG, JPG o WebP (opcional)
                </p>
              </div>
            </div>

            {logoError && (
              <p role="alert" className="text-[12px] font-medium text-red-700">
                {logoError}
              </p>
            )}
          </div>

          {/* Paleta de color */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3a3a3c]">
                <Palette className="h-3.5 w-3.5 text-[#5c5c61]" aria-hidden="true" />
                Color de tu panel
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#5c5c61]">
                {normalizedColor.toUpperCase()}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {DASHBOARD_PALETTES.map((palette) => {
                const active = normalizedColor === palette.hex.toLowerCase();
                return (
                  <button
                    key={palette.id}
                    type="button"
                    onClick={() => {
                      onChangeAccentColor(palette.hex);
                      onClearError?.();
                    }}
                    aria-label={`Paleta ${palette.label}`}
                    aria-pressed={active}
                    title={palette.label}
                    className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold transition-all ${
                      active
                        ? 'brand-fill border-[var(--brand-fill-edge)] shadow-sm'
                        : 'border-black/10 bg-white text-[#1d1d1f] hover:bg-black/[0.04]'
                    }`}
                  >
                    <span
                      className="flex h-3.5 w-3.5 items-center justify-center rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: palette.hex }}
                      aria-hidden="true"
                    >
                      {active && <Check className="h-2.5 w-2.5 text-white" />}
                    </span>
                    <span>{palette.label}</span>
                  </button>
                );
              })}

              <label
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-black/12 bg-white px-2.5 text-[11.5px] font-semibold text-[#1d1d1f] hover:bg-black/[0.04]"
                title="Elegir color personalizado"
              >
                <input
                  type="color"
                  value={normalizedColor}
                  onChange={(e) => {
                    onChangeAccentColor(e.target.value);
                    onClearError?.();
                  }}
                  aria-label="Color personalizado"
                  className="h-4 w-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
                />
                <span>Personalizado</span>
              </label>
            </div>
          </div>

          {/* Perfil del negocio y dueño */}
          <div className="space-y-3">
            <div>
              <label htmlFor="reg-business-name" className="block text-xs font-medium text-[#3a3a3c]">
                Nombre del local *
              </label>
              <div className="relative mt-1.5">
                <Store
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c5c61]"
                  aria-hidden="true"
                />
                <input
                  id="reg-business-name"
                  type="text"
                  maxLength={60}
                  value={businessName}
                  onChange={(e) => {
                    onChangeBusinessName(e.target.value);
                    onClearError?.();
                  }}
                  placeholder="Ej. Studio Esmeralda, Café Central..."
                  className="ios-input min-h-[46px] w-full rounded-[14px] pl-10 pr-4 text-[14.5px]"
                  required
                />
              </div>
            </div>

            <div className={`grid grid-cols-1 gap-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
              <div>
                <label htmlFor="reg-owner-name" className="block text-xs font-medium text-[#3a3a3c]">
                  Tu nombre (perfil) *
                </label>
                <div className="relative mt-1.5">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c5c61]"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-owner-name"
                    type="text"
                    maxLength={60}
                    autoComplete="name"
                    value={ownerName}
                    onChange={(e) => {
                      onChangeOwnerName(e.target.value);
                      onClearError?.();
                    }}
                    placeholder="Ej. Lucía Gómez"
                    className="ios-input min-h-[46px] w-full rounded-[14px] pl-10 pr-4 text-[14.5px]"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-owner-role" className="block text-xs font-medium text-[#3a3a3c]">
                  Cargo en el perfil (opcional)
                </label>
                <input
                  id="reg-owner-role"
                  type="text"
                  maxLength={40}
                  value={ownerRole}
                  onChange={(e) => {
                    onChangeOwnerRole(e.target.value);
                    onClearError?.();
                  }}
                  placeholder="Dueño, Fundadora, Gerente..."
                  className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[14.5px]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Acceso (Gmail o correo y contraseña) */}
      {step === 3 && (
        <div className="space-y-4">
          {/* Summary chip from steps 1 & 2 */}
          <div className="surface-inset flex items-center gap-3 rounded-[16px] p-3">
            <div
              className="brand-fill flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[12px]"
              style={{ border: `2px solid ${normalizedColor}` }}
            >
              {logoUrl ? (
                <img src={logoUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <StorePreviewIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-bold text-[#111113]">
                {businessName.trim() || 'Tu negocio'}
              </p>
              <p className="truncate text-[11.5px] text-[#5c5c61]">
                {displayBusinessType} · {ownerName.trim() || 'Dueño'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStepChange(2)}
              className="btn-secondary shrink-0 cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-semibold text-[#111113]"
            >
              Editar
            </button>
          </div>

          {googleProfile ? (
            <div className="space-y-3 rounded-[16px] border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div className="flex items-center gap-3">
                {googleProfile.photoURL ? (
                  <img
                    src={googleProfile.photoURL}
                    alt={googleProfile.displayName}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white">
                    {googleProfile.email.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-bold text-emerald-900">
                    Cuenta de Gmail conectada
                  </p>
                  <p className="truncate text-[12.5px] text-emerald-800">{googleProfile.email}</p>
                </div>
                {onGoogleDisconnect && (
                  <button
                    type="button"
                    onClick={onGoogleDisconnect}
                    className="cursor-pointer rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 shadow-sm hover:bg-emerald-100"
                  >
                    Cambiar
                  </button>
                )}
              </div>
              <p className="text-[11.5px] text-emerald-800">
                No necesitas crear contraseña. Tu acceso quedará vinculado a esta cuenta de Gmail.
              </p>
            </div>
          ) : (
            <>
              {onGoogleConnect && googleEnabled && (
                <div className="space-y-3">
                  <GoogleSignInButton
                    label="Registrarme con Gmail"
                    enabled
                    onClick={onGoogleConnect}
                    loading={googleLoading}
                  />
                  <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73]">
                    <span className="h-px flex-1 bg-black/[0.08]" aria-hidden="true" />
                    <span>o con correo y contraseña</span>
                    <span className="h-px flex-1 bg-black/[0.08]" aria-hidden="true" />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="reg-owner-email" className="block text-xs font-medium text-[#3a3a3c]">
                  Correo electrónico de acceso *
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6e73]"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-owner-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => {
                      onChangeEmail(e.target.value);
                      onClearError?.();
                    }}
                    placeholder="dueno@tunegocio.com"
                    className="ios-input min-h-[46px] w-full rounded-[14px] pl-10 pr-4 text-[14.5px]"
                    required
                  />
                </div>
              </div>

              <div className={`grid grid-cols-1 gap-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
                <div>
                  <label htmlFor="reg-owner-password" className="block text-xs font-medium text-[#3a3a3c]">
                    Contraseña *
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6e73]"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-owner-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        onChangePassword(e.target.value);
                        onClearError?.();
                      }}
                      placeholder="Mínimo 8 caracteres"
                      className="ios-input min-h-[46px] w-full rounded-[14px] pl-10 pr-11 text-[14.5px]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] hover:bg-black/[0.06] hover:text-[#111113]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-owner-confirm-password"
                    className="block text-xs font-medium text-[#3a3a3c]"
                  >
                    Confirmar contraseña *
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6e6e73]"
                      aria-hidden="true"
                    />
                    <input
                      id="reg-owner-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        onChangeConfirmPassword(e.target.value);
                        onClearError?.();
                      }}
                      placeholder="Repite tu contraseña"
                      className="ios-input min-h-[46px] w-full rounded-[14px] pl-10 pr-11 text-[14.5px]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? 'Ocultar confirmación' : 'Mostrar confirmación'
                      }
                      className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] hover:bg-black/[0.06] hover:text-[#111113]"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          <p className="text-[11px] leading-snug text-[#6e6e73]">
            Tu negocio se creará como un espacio independiente con sus propios clientes, premios y código QR.
          </p>
        </div>
      )}
    </div>
  );
}
