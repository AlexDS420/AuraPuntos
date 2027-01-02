import { useState, type ComponentProps } from 'react';
import {
  BriefcaseBusiness, Check, CheckCircle2, ChevronRight, Eye, EyeOff, Lock, Mail,
  Palette, Pipette, Store, User, type LucideIcon,
} from 'lucide-react';
import { BUSINESS_TYPE_PRESETS } from '../data/seed';
import type { BusinessType } from '../types/loyalty';
import { formatCurrency } from '../utils/loyaltyLogic';
import { DASHBOARD_PALETTES, normalizeAccentColor } from '../utils/paletteLogic';
import { GoogleSignInButton } from './GoogleSignInButton';
import { BUSINESS_ICONS } from './LiquidCard';
import './OwnerCustomizeFields.css';

const BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_PRESETS) as BusinessType[];
const STEPS = [
  { id: 1, label: 'Giro' },
  { id: 2, label: 'Marca' },
  { id: 3, label: 'Acceso' },
] as const;

export type OwnerRegisterStep = (typeof STEPS)[number]['id'];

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

type StepProps = Pick<OwnerCustomizeFieldsProps, 'step' | 'compact' | 'onStepChange'>;

function Progress({ step, compact, onStepChange }: StepProps) {
  return (
    <nav aria-label="Pasos de registro" className={compact ? 'grid grid-cols-3 gap-2' : 'ap-reg-progress'}>
      {STEPS.map(({ id, label }) => {
        const completed = id < step;
        const current = id === step;
        return (
          <button
            key={id}
            type="button"
            disabled={!completed}
            onClick={() => onStepChange(id)}
            aria-current={current ? 'step' : undefined}
            aria-label={`Paso ${id} de 3, ${label}${completed ? ', volver' : ''}`}
            className={compact ? `flex flex-col items-start rounded-[14px] border px-3 py-2 text-left ${
              current ? 'brand-fill border-[var(--brand-fill-edge)] shadow-sm'
                : completed ? 'cursor-pointer border-black/10 bg-black/[0.03] text-[#111113] hover:bg-black/[0.06]'
                : 'border-black/[0.07] bg-white/60 text-[#6e6e73]'
            }` : undefined}
          >
            {compact ? (
              <span className="flex w-full items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-[0.06em]">
                Paso {id}
                {completed ? <CheckCircle2 size={14} aria-hidden="true" />
                  : <span className="size-2 rounded-full bg-current opacity-40" aria-hidden="true" />}
              </span>
            ) : (
              <span className="ap-reg-index" aria-hidden="true">
                {completed ? <Check size={14} strokeWidth={2.6} /> : id}
              </span>
            )}
            <span className={compact ? 'mt-0.5 text-[12.5px] font-bold leading-tight' : undefined}>{label}</span>
            {!compact && id !== 3 && <ChevronRight size={15} aria-hidden="true" />}
          </button>
        );
      })}
    </nav>
  );
}

interface FieldProps extends ComponentProps<'input'> {
  id: string;
  label: string;
  icon: LucideIcon;
  compact?: boolean;
  confirmation?: boolean;
}

function Field({ id, label, icon: Icon, compact, confirmation, type = 'text', ...input }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const password = type === 'password';
  const VisibilityIcon = visible ? EyeOff : Eye;
  return (
    <div className={compact ? '' : 'ap-field'}>
      <label htmlFor={id} className={compact ? 'block text-xs font-medium text-[#3a3a3c]' : undefined}>
        {label}
        {compact && input.required && ' *'}
      </label>
      <div className={compact ? 'relative mt-1.5' : 'ap-input'}>
        <Icon
          size={compact ? 16 : 18}
          className={compact ? 'pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5c5c61]' : undefined}
          aria-hidden="true"
        />
        <input
          name={id}
          {...input}
          id={id}
          type={password && visible ? 'text' : type}
          className={compact ? `ios-input min-h-[46px] w-full rounded-[14px] pl-10 text-[14.5px] ${password ? 'pr-11' : 'pr-4'}` : undefined}
        />
        {password && (
          <button
            type="button"
            className={compact ? 'absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] hover:bg-black/[0.06]' : undefined}
            onClick={() => setVisible(!visible)}
            aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${confirmation ? 'confirmación' : 'contraseña'}`}
          >
            <VisibilityIcon size={compact ? 16 : 18} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

// Restoring an earlier step should reveal the selected category inside its own list.
function revealSelection(list: HTMLDivElement | null) {
  const selected = list?.querySelector<HTMLInputElement>('input:checked');
  if (list && selected) {
    const bounds = selected.getBoundingClientRect();
    list.scrollTop += bounds.top - list.getBoundingClientRect().top - (list.clientHeight - bounds.height) / 2;
  }
}

function BusinessPicker({ businessType, compact, onChangeBusinessType, customBusinessType, onChangeCustomBusinessType, onClearError }: OwnerCustomizeFieldsProps) {
  const preset = BUSINESS_TYPE_PRESETS[businessType];
  return (
    <>
      <div className="ap-reg-intro">
        <h2>¿Qué tipo de negocio tienes?</h2>
        <p>Empieza con cuatro niveles y tres premios por nivel. Podrás editar las opciones según tu negocio.</p>
      </div>
      <div
        ref={revealSelection}
        role="radiogroup"
        aria-label="Selecciona el tipo de negocio"
        className={compact ? 'surface-inset grid max-h-[260px] grid-cols-2 gap-1.5 overflow-y-auto rounded-[16px] p-2' : 'ap-reg-types'}
      >
        {BUSINESS_TYPES.map(type => {
          const Icon = BUSINESS_ICONS[BUSINESS_TYPE_PRESETS[type].icon] ?? Store;
          const selected = type === businessType;
          return (
            <label
              key={type}
              className={compact ? `ap-reg-option rounded-[12px] px-2.5 py-1.5 text-[12px] font-semibold ${
                selected ? 'threeui-btn threeui-btn--active' : 'btn-secondary text-[#1d1d1f]'
              }` : 'ap-reg-option'}
            >
              <input
                name="register-business-type"
                type="radio"
                value={type}
                checked={selected}
                onChange={() => { onChangeBusinessType(type); onClearError?.(); }}
              />
              <Icon className={compact ? 'size-3.5' : 'size-[17px]'} aria-hidden="true" />
              <span>{type}</span>
              {!compact && selected && <Check size={15} strokeWidth={2.6} aria-hidden="true" />}
            </label>
          );
        })}
      </div>
      {businessType === 'Otro tipo de negocio' && (
        <Field
          compact={compact}
          icon={Store}
          id="reg-custom-business-type"
          label="Especifica tu giro"
          maxLength={60}
          value={customBusinessType}
          onChange={e => { onChangeCustomBusinessType(e.target.value); onClearError?.(); }}
          placeholder="Ej. Óptica, veterinaria o taller"
          required
        />
      )}
      <p className="ap-reg-note" aria-live="polite" aria-atomic="true">
        <strong>{formatCurrency(preset.spendPerPoint, 'S/')} = 1 punto.</strong>{' '}
        El giro quedará fijo al crear tu negocio.
      </p>
    </>
  );
}

function BrandFields({ compact, businessName, onChangeBusinessName, ownerName, onChangeOwnerName, ownerRole, onChangeOwnerRole, accentColor, onChangeAccentColor, onClearError }: OwnerCustomizeFieldsProps) {
  const color = normalizeAccentColor(accentColor);
  const palette = DASHBOARD_PALETTES.find(item => item.hex === color);
  const changeColor = (hex: string) => { onChangeAccentColor(hex); onClearError?.(); };
  return (
    <>
      <Field
        compact={compact} icon={Store} id="reg-business-name" label="Nombre del local"
        maxLength={60} autoComplete="organization" value={businessName}
        onChange={e => { onChangeBusinessName(e.target.value); onClearError?.(); }}
        placeholder="Ej. Café Central" required
      />
      <div className="ap-reg-pair">
        <Field
          compact={compact} icon={User} id="reg-owner-name" label="Tu nombre"
          maxLength={60} autoComplete="name" value={ownerName}
          onChange={e => { onChangeOwnerName(e.target.value); onClearError?.(); }}
          placeholder="Ej. Lucía Gómez" required
        />
        <Field
          compact={compact} icon={BriefcaseBusiness} id="reg-owner-role" label="Cargo (opcional)"
          maxLength={40} autoComplete="organization-title" value={ownerRole}
          onChange={e => { onChangeOwnerRole(e.target.value); onClearError?.(); }}
          placeholder="Ej. Gerente"
        />
      </div>
      <div role="group" aria-label="Color de tu panel">
        <div className="ap-reg-color-label">
          {compact && <Palette size={14} aria-hidden="true" />}
          Color de tu panel
          <span>{palette?.label ?? color.toUpperCase()}</span>
        </div>
        <div className="ap-reg-swatches">
          {DASHBOARD_PALETTES.map(item => (
            <button
              key={item.id}
              type="button"
              aria-label={`Paleta ${item.label}`}
              aria-pressed={item === palette}
              onClick={() => changeColor(item.hex)}
              title={item.label}
            >
              <span style={{ backgroundColor: item.hex }} aria-hidden="true">
                {item === palette && <Check size={16} strokeWidth={3} />}
              </span>
              {compact && item.label}
            </button>
          ))}
          <label className="ap-reg-custom-color" data-custom={!palette} title="Elegir color personalizado">
            <input
              type="color" value={color} aria-label="Color personalizado"
              onChange={e => changeColor(e.target.value)}
            />
            <span style={!palette ? { backgroundColor: color } : undefined}>
              <Pipette size={16} aria-hidden="true" />
            </span>
            {compact && 'Personalizado'}
          </label>
        </div>
      </div>
      <p className="ap-reg-note">Empiezas con el plan Inicial gratis. Podrás añadir tu logo con el plan Negocio.</p>
    </>
  );
}

function AccessFields({
  compact, businessName, businessType, customBusinessType, ownerName, accentColor,
  googleProfile, onGoogleConnect, onGoogleDisconnect, googleLoading,
  email, onChangeEmail, password, onChangePassword, confirmPassword,
  onChangeConfirmPassword, onStepChange, onClearError,
}: OwnerCustomizeFieldsProps) {
  const StoreIcon = BUSINESS_ICONS[BUSINESS_TYPE_PRESETS[businessType].icon] ?? Store;
  const typeLabel = businessType === 'Otro tipo de negocio' ? customBusinessType.trim() : businessType;
  return (
    <>
      <div className={compact ? 'ap-reg-summary surface-inset' : 'ap-reg-summary'}>
        <span className="ap-reg-store" style={{ borderColor: normalizeAccentColor(accentColor) }}>
          <StoreIcon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <strong>{businessName.trim()}</strong>
          <p>{typeLabel} · {ownerName.trim()}</p>
        </div>
        <button type="button" onClick={() => onStepChange(2)}>Editar</button>
      </div>

      {googleProfile ? (
        <>
          <div className="ap-reg-summary">
            {googleProfile.photoURL ? (
              <img src={googleProfile.photoURL} alt="" width="40" height="40" referrerPolicy="no-referrer" />
            ) : (
              <CheckCircle2 size={22} aria-hidden="true" />
            )}
            <div>
              <strong>Cuenta de Gmail conectada</strong>
              <p>{googleProfile.email}</p>
            </div>
            {onGoogleDisconnect && <button type="button" onClick={onGoogleDisconnect}>Cambiar</button>}
          </div>
          <p className="ap-reg-note">Usarás esta cuenta de Gmail para entrar a tu panel.</p>
        </>
      ) : (
        <>
          {onGoogleConnect && (
            <>
              <GoogleSignInButton
                label="Registrarme con Gmail" enabled onClick={onGoogleConnect} loading={googleLoading}
              />
              <div className={compact ? 'text-center text-[12px] text-[#5c5c61]' : 'ap-auth-or'}>
                o con correo y contraseña
              </div>
            </>
          )}
          <Field
            compact={compact} icon={Mail} id="reg-owner-email" label="Correo electrónico de acceso"
            type="email" autoComplete="username" value={email}
            onChange={e => { onChangeEmail(e.target.value); onClearError?.(); }}
            placeholder="dueno@tunegocio.com" required
          />
          <div className="ap-reg-pair">
            <Field
              compact={compact} icon={Lock} id="reg-owner-password" label="Contraseña"
              type="password" autoComplete="new-password" value={password}
              onChange={e => { onChangePassword(e.target.value); onClearError?.(); }}
              placeholder="8 caracteres o más" required
            />
            <Field
              compact={compact} icon={Lock} id="reg-owner-confirm-password" label="Confirmar contraseña"
              type="password" autoComplete="new-password" value={confirmPassword} confirmation
              onChange={e => { onChangeConfirmPassword(e.target.value); onClearError?.(); }}
              placeholder="Repítela aquí" required
            />
          </div>
          <p className="ap-reg-note">Tu negocio tendrá sus propios clientes, premios y código QR.</p>
        </>
      )}
    </>
  );
}

export function OwnerCustomizeFields(props: OwnerCustomizeFieldsProps) {
  const { compact = false, step, onStepChange, onClearError } = props;
  return (
    <div className="ap-registration" data-compact={compact}>
      <Progress compact={compact} step={step} onStepChange={id => { onStepChange(id); onClearError?.(); }} />
      <div key={step} className="ap-reg-content">
        {step === 1 && <BusinessPicker {...props} />}
        {step === 2 && <BrandFields {...props} />}
        {step === 3 && <AccessFields {...props} />}
      </div>
    </div>
  );
}
