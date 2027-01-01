import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Mail,
  Phone,
  Store,
  Trash2,
  User,
} from 'lucide-react';
import {
  BusinessIconKey,
  CustomerBusinessMembership,
  Member,
} from '../types/loyalty';
import { compressLogoFileToDataUrl } from '../utils/imageUpload';
import { getContrastTextHex } from '../utils/paletteLogic';
import { BottomSheet } from './BottomSheet';
import { BUSINESS_ICONS } from './LiquidCard';
import { ThreeUIAnimatedText, ThreeUISparkleIcon } from './ThreeUIButtonContent';

interface CustomerProfileSheetProps {
  open: boolean;
  member: Member;
  businessId: string;
  businessName: string;
  allowWhatsApp: boolean;
  businessType: string;
  businessIcon: BusinessIconKey;
  businessLogoUrl?: string;
  accentColor: string;
  aspectMode: 'dark' | 'color';
  unlockedRewardsCount: number;
  memberships?: CustomerBusinessMembership[];
  membershipsLoading?: boolean;
  onSwitchBusiness?: (
    businessId: string,
    cardCode: string,
    businessName?: string,
  ) => void;
  onClose: () => void;
  onSave: (updates: {
    name: string;
    phone: string;
    email?: string;
    avatarUrl?: string | null;
    whatsappOptIn: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
}

export function CustomerProfileSheet({
  open,
  member,
  businessId,
  businessName,
  allowWhatsApp,
  businessType,
  businessIcon,
  businessLogoUrl,
  accentColor,
  aspectMode,
  unlockedRewardsCount,
  memberships,
  membershipsLoading = false,
  onSwitchBusiness,
  onClose,
  onSave,
  onChangePassword,
}: CustomerProfileSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(member.name);
  const [email, setEmail] = useState(member.email ?? '');
  const [phone, setPhone] = useState(member.phone ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string>(member.avatarUrl ?? '');
  const [whatsappOptIn, setWhatsappOptIn] = useState(member.whatsappOptIn);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const resolvedMemberships = useMemo<CustomerBusinessMembership[]>(() => {
    if (memberships && memberships.length > 0) {
      return memberships;
    }
    return [
      {
        businessId,
        businessName,
        businessType,
        businessIcon,
        logoUrl: businessLogoUrl,
        accentColor,
        aspectMode,
        memberId: member.id,
        cardCode: member.code,
        points: member.points,
        visits: member.visits,
        unlockedRewardsCount,
        isCurrent: true,
      },
    ];
  }, [
    memberships,
    businessId,
    businessName,
    businessType,
    businessIcon,
    businessLogoUrl,
    accentColor,
    aspectMode,
    member.id,
    member.code,
    member.points,
    member.visits,
    unlockedRewardsCount,
  ]);

  const otherBusinessesCount = resolvedMemberships.filter((m) => !m.isCurrent).length;

  const isDirty =
    name.trim() !== member.name ||
    email.trim() !== (member.email ?? '') ||
    phone.trim() !== (member.phone ?? '') ||
    avatarUrl !== (member.avatarUrl ?? '') ||
    whatsappOptIn !== member.whatsappOptIn;

  const initials = (name.trim() || member.name)
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressLogoFileToDataUrl(file, 256);
      setAvatarUrl(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo procesar la foto de perfil.',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadingPhoto) return;
    setError(null);
    setSaving(true);
    try {
      const res = await onSave({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        avatarUrl: avatarUrl || null,
        whatsappOptIn,
      });
      if (!res.ok) {
        setError(res.error ?? 'Revisa tus datos antes de guardar.');
        return;
      }
      onClose();
    } catch {
      setError('No se pudo guardar tu perfil. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingPassword) return;
    setPasswordError(null);
    setPasswordSuccess(false);
    if (newPassword.length < 4 || newPassword.length > 64) {
      setPasswordError('La nueva contraseña debe tener entre 4 y 64 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('Las contraseñas nuevas no coinciden.');
      return;
    }
    setSavingPassword(true);
    try {
      const result = await onChangePassword(currentPassword, newPassword);
      if (!result.ok) {
        setPasswordError(result.error ?? 'No se pudo cambiar la contraseña.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordSuccess(true);
    } catch {
      setPasswordError('No se pudo actualizar tu contraseña. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      title="Mi perfil"
      subtitle="Consulta tu tarjeta y actualiza los datos de tu cuenta."
      dirty={isDirty || !!(currentPassword || newPassword || confirmNewPassword)}
      onClose={onClose}
    >
      <div className="space-y-5">
        {/* Negocios registrados en AuraPuntos */}
        <section aria-label="Negocios donde estás registrado" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-bold tracking-[-0.01em] text-[var(--ink)]">
                {otherBusinessesCount > 0
                  ? `Tus negocios en AuraPuntos (${resolvedMemberships.length})`
                  : 'Negocio registrado'}
              </h3>
              <p className="text-[11.5px] text-[var(--muted)]">
                {membershipsLoading
                  ? 'Consultando tu tarjeta…'
                  : otherBusinessesCount > 0
                  ? 'Elige un negocio para ver sus movimientos, puntos y premios.'
                  : 'Tus puntos y visitas en este negocio.'}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {resolvedMemberships.map((biz) => {
              const BizIcon = BUSINESS_ICONS[biz.businessIcon] ?? Store;
              const statsText = `${biz.points} pts · ${biz.visits} ${
                biz.visits === 1 ? 'visita' : 'visitas'
              }`;

              if (biz.isCurrent || !onSwitchBusiness) {
                return (
                  <div
                    key={biz.businessId}
                    className="surface-inset flex items-center justify-between gap-3 rounded-[16px] border border-[var(--line)] px-3.5 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[13px] border border-[var(--line)]"
                        style={{
                          backgroundColor: biz.logoUrl ? '#ffffff' : biz.accentColor,
                          color: biz.logoUrl ? '#111113' : getContrastTextHex(biz.accentColor),
                        }}
                      >
                        {biz.logoUrl ? (
                          <img
                            src={biz.logoUrl} width="44" height="44"
                            alt={biz.businessName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <BizIcon className="h-5 w-5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                            {biz.businessName}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink)]">
                            <Check className="h-2.5 w-2.5" aria-hidden="true" />
                            Actual
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11.5px] text-[var(--muted)]">
                          {biz.businessType} · <span className="font-mono">{biz.cardCode}</span>
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-[13px] font-bold text-[var(--ink)] tabular-nums">
                        {biz.points} pts
                      </p>
                      <p className="text-[11px] text-[var(--muted)] tabular-nums">
                        {biz.visits} {biz.visits === 1 ? 'visita' : 'visitas'}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={biz.businessId}
                  type="button"
                  onClick={() => {
                    onSwitchBusiness(biz.businessId, biz.cardCode, biz.businessName);
                    onClose();
                  }}
                  aria-label={`Cambiar a ${biz.businessName}, ${statsText}`}
                  className="btn-secondary flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 rounded-[16px] px-3.5 py-3 text-left transition-colors hover:border-black/20"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[13px] border border-[var(--line)]"
                      style={{
                        backgroundColor: biz.logoUrl ? '#ffffff' : biz.accentColor,
                        color: biz.logoUrl ? '#111113' : getContrastTextHex(biz.accentColor),
                      }}
                    >
                      {biz.logoUrl ? (
                        <img
                          src={biz.logoUrl} width="44" height="44"
                          alt={biz.businessName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <BizIcon className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                        {biz.businessName}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-[var(--muted)]">
                        {biz.businessType} · <span className="font-mono">{biz.cardCode}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <div className="text-right">
                      <p className="text-[13px] font-bold text-[var(--ink)] tabular-nums">
                        {biz.points} pts
                      </p>
                      <p className="text-[11px] font-medium text-[var(--ink)]">
                        Ver movimientos
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[var(--ink)]" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <form onSubmit={handleSubmit} className="space-y-4 border-t border-[var(--line)] pt-4" noValidate>
          {/* Foto de perfil */}
          <div className="surface-inset flex items-center gap-4 rounded-[18px] p-4">
            <div className="relative h-16 w-16 shrink-0">
              <div className="brand-fill flex h-16 w-16 items-center justify-center overflow-hidden rounded-full text-lg font-bold ring-2 ring-[var(--accent-primary)]">
                {avatarUrl ? (
                  <img
                    src={avatarUrl} width="64" height="64"
                    alt={name || member.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{initials || 'CL'}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                aria-label="Cambiar foto de perfil"
                className="accent-solid absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full shadow-md ring-2 ring-white transition-transform hover:scale-105"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoChange}
                hidden
                aria-label="Subir foto de perfil"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-[12px] font-semibold text-[var(--ink)]"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  {uploadingPhoto ? 'Subiendo…' : avatarUrl ? 'Cambiar foto' : 'Subir foto'}
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    aria-label="Quitar foto de perfil"
                    className="btn-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-[11px] px-2.5 text-[12px] font-semibold text-[var(--muted)] hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Quitar
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[var(--muted)]">JPG, PNG o WebP · Código {member.code}</p>
            </div>
          </div>

          {/* Nombre */}
          <div>
            <label htmlFor="profile-name" className="block text-xs font-semibold text-[var(--ink)]">
              Nombre completo *
            </label>
            <div className="relative mt-1.5">
              <User
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                aria-hidden="true"
              />
              <input
                id="profile-name"
                type="text"
                autoComplete="name"
                maxLength={60}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Tu nombre"
                className="ios-input min-h-[48px] w-full rounded-[14px] pl-10 pr-4 text-[15px]"
                required
              />
            </div>
          </div>

          {/* Correo */}
          <div>
            <label htmlFor="profile-email" className="block text-xs font-semibold text-[var(--ink)]">
              Correo electrónico
            </label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                aria-hidden="true"
              />
              <input
                id="profile-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="tu@correo.com"
                className="ios-input min-h-[48px] w-full rounded-[14px] pl-10 pr-4 text-[15px]"
              />
            </div>
          </div>

          {/* WhatsApp */}
          <div>
            <label htmlFor="profile-phone" className="block text-xs font-semibold text-[var(--ink)]">
              WhatsApp {member.googleAuth ? '(opcional)' : '*'}
            </label>
            <div className="relative mt-1.5">
              <Phone
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                aria-hidden="true"
              />
              <input
                id="profile-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="999 123 456"
                className="ios-input min-h-[48px] w-full rounded-[14px] pl-10 pr-4 text-[15px] tabular-nums"
              />
            </div>
            <p className="mt-1 text-[11px] text-[var(--muted)]">
              Si no es de Perú, escríbelo con + y el código del país.
            </p>
          </div>

          {(allowWhatsApp || member.whatsappOptIn) && <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-[14px] bg-[var(--soft)] px-3.5 py-2.5 text-[12.5px] leading-snug text-[var(--ink)]">
            <input
              type="checkbox"
              checked={whatsappOptIn}
              onChange={(e) => setWhatsappOptIn(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--action)]"
            />
            <span>
              Recibir avisos por WhatsApp de <strong>{businessName}</strong> sobre mis puntos y
              premios disponibles.
            </span>
          </label>}

          {error && (
            <p
              role="alert"
              className="rounded-[13px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || uploadingPhoto}
            className="glass-tinted inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-semibold disabled:opacity-60"
          >
            <ThreeUISparkleIcon className="h-4 w-4" />
            <ThreeUIAnimatedText text={saving ? 'Guardando…' : 'Guardar cambios'} />
          </button>
        </form>

        <form onSubmit={handlePasswordChange} noValidate aria-label="Cambiar contraseña" className="space-y-3 border-t border-[var(--line)] pt-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--ink)]">Contraseña de tu cuenta</h3>
            <p className="mt-1 text-[11.5px] text-[var(--muted)]">Si aún no tenías contraseña, deja vacío el campo de contraseña actual.</p>
          </div>
          <div>
            <label htmlFor="customer-current-password" className="block text-xs font-semibold text-[var(--ink)]">Contraseña actual</label>
            <input id="customer-current-password" type="password" autoComplete="current-password" maxLength={64} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[14px]" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="customer-new-password" className="block text-xs font-semibold text-[var(--ink)]">Nueva contraseña</label>
              <input id="customer-new-password" type="password" autoComplete="new-password" minLength={4} maxLength={64} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[14px]" />
            </div>
            <div>
              <label htmlFor="customer-confirm-password" className="block text-xs font-semibold text-[var(--ink)]">Repite la nueva contraseña</label>
              <input id="customer-confirm-password" type="password" autoComplete="new-password" minLength={4} maxLength={64} value={confirmNewPassword} onChange={(event) => setConfirmNewPassword(event.target.value)} className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[14px]" />
            </div>
          </div>
          {passwordError && <p role="alert" className="rounded-[13px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800">{passwordError}</p>}
          {passwordSuccess && <p role="status" className="rounded-[13px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-medium text-emerald-800">Contraseña actualizada correctamente.</p>}
          <button
            type="submit"
            disabled={savingPassword}
            className="btn-secondary inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-[14px] px-4 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {savingPassword ? 'Guardando…' : 'Actualizar contraseña'}
          </button>
        </form>
      </div>
    </BottomSheet>
  );
}

