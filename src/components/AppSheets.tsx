import { levelWindow, rankName, LEVEL_TARGETS, maxLevel, REWARDS_PER_LEVEL, rewardLevelError } from '../utils/rewardLevels';
import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Eye,
  EyeOff,
  Gift,
  ImagePlus,
  KeyRound,
  Link2,
  Lock,
  RotateCcw,
  Settings,
  Store,
  Upload,
  X,
} from 'lucide-react';
import { getBusinessTypePreset } from '../data/seed';
import { LoyaltyState, Reward, TransactionType, ViewId } from '../types/loyalty';
import { getPlanDetails } from '../utils/plans';
import { compressImageFileToDataUrl } from '../utils/imageUpload';
import {
  calculatePurchaseRewards,
  parsePurchaseAmount,
  calculateRewardBudget,
  formatCurrency,
  formatDateTime,
  validateRegisterPasswordInput,
  validateRewardInput,
} from '../utils/loyaltyLogic';
import { SheetDestination } from '../hooks/useAppRouter';
import { BottomSheet } from './BottomSheet';
import {
  ThreeUIAnimatedText,
  ThreeUISparkleIcon,
} from './ThreeUIButtonContent';

const TX_TYPE_LABELS: Record<TransactionType, string> = {
  earn: 'Compra',
  redeem: 'Canje de premio',
  welcome: 'Regalo de bienvenida',
  adjust: 'Ajuste manual',
  reversal: 'Anulación',
};

function suggestedPoints(rewards: Reward[], level: number) {
  const peer = rewards.find(r => (r.minimumLevel ?? 1) === level);
  if (peer) return String(peer.pointsCost);
  // Keep a gap between neighbouring rewards so lower levels can be filled later.
  let lower = level;
  let upper = Number.MAX_SAFE_INTEGER;
  for (const reward of rewards) {
    const other = reward.minimumLevel ?? 1;
    if (other < level) lower = Math.max(lower, reward.pointsCost + level - other);
    if (other > level) upper = Math.min(upper, reward.pointsCost - other + level);
  }
  return String(Math.min(Math.max(lower, [30, 45, 60, 100, 125, 150, 200, 250, 300, 350][level - 1] ?? lower), Math.max(1, upper)));
}

interface AppSheetsProps {
  sheet: SheetDestination | null;
  state: LoyaltyState;
  onClose: () => void;
  onRegisterMember: (input: {
    name: string;
    phone: string;
    password?: string;
    email?: string;
    birthday?: string;
    whatsappOptIn: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateMember: (
    memberId: string,
    updates: {
      name: string;
      phone: string;
      email?: string;
      birthday?: string;
      whatsappOptIn: boolean;
    },
  ) => Promise<{ ok: boolean; error?: string }>;
  onAdjustPoints: (
    memberId: string,
    delta: number,
    reason: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onAwardPoints: (
    memberId: string,
    amount: number,
    note?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onAddReward: (reward: Omit<Reward, 'id'>) => Promise<{ ok: boolean; error?: string }>;
  onUpdateReward: (
    rewardId: string,
    updates: Partial<Omit<Reward, 'id'>>,
  ) => Promise<{ ok: boolean; error?: string }>;
  onReverseTransaction: (transactionId: string) => Promise<{ ok: boolean; error?: string }>;
  onCreatePromo: (input: {
    title: string;
    rewardName: string;
    description?: string;
    imageUrl?: string;
    totalQuota: number | null;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAddBranch: (input: {
    name: string;
    address?: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAddRegister: (
    branchId: string,
    name: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onUnlockRegister: (
    registerId: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onSetRegisterPassword: (
    registerId: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onSwitchToSetRegisterPassword: (registerId: string) => void;
  onAddStaff: (input: {
    name: string;
    role: 'Dueño' | 'Cajero';
    pin: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateStaffPin: (staffId: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  onSelectTab: (tab: ViewId) => void;
}

export function AppSheets({
  sheet,
  state,
  onClose,
  onRegisterMember,
  onUpdateMember,
  onAdjustPoints,
  onAwardPoints,
  onAddReward,
  onUpdateReward,
  onReverseTransaction,
  onCreatePromo,
  onAddBranch,
  onAddRegister,
  onUnlockRegister,
  onSetRegisterPassword,
  onSwitchToSetRegisterPassword,
  onAddStaff,
  onUpdateStaffPin,
  onSelectTab,
}: AppSheetsProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [birthday, setBirthday] = useState('');
  const canUseWhatsApp = getPlanDetails(state.config.plan).features.whatsApp;
  const [optIn, setOptIn] = useState(false);
  const [pointsCost, setPointsCost] = useState('40');
  const [minimumLevel, setMinimumLevel] = useState(1);
  const [description, setDescription] = useState('');
  const [rewardImageUrl, setRewardImageUrl] = useState('');
  const [showImageUrlInput, setShowImageUrlInput] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [delta, setDelta] = useState('5');
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('15000');
  const [note, setNote] = useState('Consumo en barra');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoRewardName, setPromoRewardName] = useState('');
  const [promoQuota, setPromoQuota] = useState('30');
  const [promoUnlimitedQuota, setPromoUnlimitedQuota] = useState(false);
  const [promoImageUrl, setPromoImageUrl] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [customerPassword, setCustomerPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [submittingSheet, setSubmittingSheet] = useState(false);
  const [staffRole, setStaffRole] = useState<'Dueño' | 'Cajero'>('Cajero');
  const [staffPin, setStaffPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmReverse, setConfirmReverse] = useState(false);
  const [dirty, setDirty] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const promoFileInputRef = useRef<HTMLInputElement | null>(null);

  const businessPreset = getBusinessTypePreset(state.config.type);
  const stateRef = useRef(state);
  stateRef.current = state;
  const sheetKey = sheet ? JSON.stringify(sheet) : '';

  useLayoutEffect(() => {
    setError(null);
    setDirty(false);
    setConfirmReverse(false);
    setUploadingImage(false);
    setShowImageUrlInput(false);

    if (!sheet) return;
    const latestState = stateRef.current;

    if (sheet.type === 'newMember') {
      setName('');
      setPhone('');
      setCustomerPassword('');
      setEmail('');
      setBirthday('');
      setOptIn(false);
    } else if (sheet.type === 'editMember') {
      const m = latestState.members.find((item) => item.id === sheet.memberId);
      setName(m?.name ?? '');
      setPhone(m?.phone ?? '');
      setEmail(m?.email ?? '');
      setBirthday(m?.birthday ?? '');
      setOptIn(m?.whatsappOptIn ?? false);
    } else if (sheet.type === 'adjustPoints') {
      setDelta('5');
      setReason('');
    } else if (sheet.type === 'newReward') {
      setName('');
      setDescription('');
      setPointsCost(suggestedPoints(latestState.rewards, sheet.level));
      setMinimumLevel(sheet.level);
      setRewardImageUrl('');
    } else if (sheet.type === 'editReward') {
      const r = latestState.rewards.find((item) => item.id === sheet.rewardId);
      setName(r?.name ?? '');
      setDescription(r?.description ?? '');
      setPointsCost(String(r?.pointsCost ?? 40));
      setMinimumLevel(r?.minimumLevel ?? 1);
      setRewardImageUrl(r?.imageUrl ?? '');
    } else if (sheet.type === 'awardSheet') {
      const preset = getBusinessTypePreset(latestState.config.type);
      const suggestedAmount = preset.quickAmounts[2] ?? preset.quickAmounts[0] ?? 15000;
      setAmount(String(suggestedAmount));
      setNote(preset.defaultPurchaseNote);
    } else if (sheet.type === 'newPromo') {
      setPromoTitle('');
      setPromoRewardName('');
      setDescription('');
      setPromoQuota('30');
      setPromoUnlimitedQuota(false);
      setPromoImageUrl('');
    } else if (sheet.type === 'newBranch') {
      setName('');
      setBranchAddress('');
      setRegPassword('');
      setRegPasswordConfirm('');
      setShowRegPassword(false);
      setSubmittingSheet(false);
    } else if (sheet.type === 'newRegister') {
      const branchRegs = latestState.registers.filter((r) => r.branchId === sheet.branchId);
      setName(`Caja ${branchRegs.length + 1}`);
      setRegPassword('');
      setRegPasswordConfirm('');
      setShowRegPassword(false);
      setSubmittingSheet(false);
    } else if (
      sheet.type === 'openRegisterPrompt' ||
      sheet.type === 'setRegisterPassword'
    ) {
      setRegPassword('');
      setRegPasswordConfirm('');
      setShowRegPassword(false);
      setSubmittingSheet(false);
    } else if (sheet.type === 'newStaff') {
      setName('');
      setStaffRole('Cajero');
      setStaffPin('');
    } else if (sheet.type === 'editStaffPin') {
      setStaffPin('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetKey]);

  if (!sheet) return null;

  if (sheet.type === 'newMember') {
    return (
      <BottomSheet
        open
        title="Nuevo cliente"
        subtitle={`Recibe +${state.config.welcomePoints} pts de bienvenida`}
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            setSubmittingSheet(true);
            const res = await onRegisterMember({
              name,
              phone,
              password: customerPassword || undefined,
              email,
              birthday,
              whatsappOptIn: canUseWhatsApp && optIn,
            });
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'Revisa los datos ingresados.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="sheet-new-name" className="block text-xs font-medium text-[#3a3a3c]">
              Nombre completo *
            </label>
            <input
              id="sheet-new-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
              placeholder="Ej. Valeria Gómez"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="sheet-new-phone" className="block text-xs font-medium text-[#3a3a3c]">
              WhatsApp *
            </label>
            <input
              id="sheet-new-phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setDirty(true);
              }}
              placeholder="+51 999 123 456"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
          </div>

          <div>
            <label htmlFor="sheet-new-customer-password" className="block text-xs font-medium text-[#3a3a3c]">
              Contraseña del cliente (opcional)
            </label>
            <input
              id="sheet-new-customer-password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              maxLength={128}
              value={customerPassword}
              onChange={(e) => {
                setCustomerPassword(e.target.value);
                setDirty(true);
              }}
              aria-describedby="sheet-new-customer-password-help"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
            <p id="sheet-new-customer-password-help" className="mt-1 text-xs text-[#5c5c61]">
              El cliente puede crearla aquí para consultar sus puntos desde su celular.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sheet-new-email" className="block text-xs font-medium text-[#3a3a3c]">
                Correo (opcional)
              </label>
              <input
                id="sheet-new-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setDirty(true);
                }}
                placeholder="nombre@correo.com"
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              />
            </div>

            <div>
              <label htmlFor="sheet-new-bday" className="block text-xs font-medium text-[#3a3a3c]">
                Cumpleaños (opcional)
              </label>
              <input
                id="sheet-new-bday"
                type="date"
                value={birthday}
                onChange={(e) => {
                  setBirthday(e.target.value);
                  setDirty(true);
                }}
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              />
            </div>
          </div>

          {(canUseWhatsApp || optIn) && <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[14px] bg-black/[0.04] px-3.5 text-sm text-[#111113]">
            <input
              type="checkbox"
              checked={optIn}
              onChange={(e) => {
                setOptIn(e.target.checked);
                setDirty(true);
              }}
              className="h-4 w-4 rounded accent-[#111113]"
            />
            Autoriza avisos de premios por WhatsApp
          </label>}

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSheet}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold"
          >
            <ThreeUIAnimatedText text="Guardar cliente" />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'editMember') {
    const member = state.members.find((m) => m.id === sheet.memberId);
    if (!member) return null;
    return (
      <BottomSheet
        open
        title="Editar cliente"
        subtitle={`${member.code} · ${member.points} pts`}
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            setSubmittingSheet(true);
            const res = await onUpdateMember(member.id, {
              name,
              phone,
              email,
              birthday,
              whatsappOptIn: canUseWhatsApp ? optIn : member.whatsappOptIn && optIn,
            });
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'Revisa los datos.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="sheet-edit-name" className="block text-xs font-medium text-[#3a3a3c]">
              Nombre completo *
            </label>
            <input
              id="sheet-edit-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
          </div>

          <div>
            <label htmlFor="sheet-edit-phone" className="block text-xs font-medium text-[#3a3a3c]">
              WhatsApp *
            </label>
            <input
              id="sheet-edit-phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setDirty(true);
              }}
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sheet-edit-email" className="block text-xs font-medium text-[#3a3a3c]">
                Correo
              </label>
              <input
                id="sheet-edit-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setDirty(true);
                }}
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              />
            </div>

            <div>
              <label htmlFor="sheet-edit-bday" className="block text-xs font-medium text-[#3a3a3c]">
                Cumpleaños
              </label>
              <input
                id="sheet-edit-bday"
                type="date"
                value={birthday}
                onChange={(e) => {
                  setBirthday(e.target.value);
                  setDirty(true);
                }}
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              />
            </div>
          </div>

          {(canUseWhatsApp || optIn) && <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[14px] bg-black/[0.04] px-3.5 text-sm text-[#111113]">
            <input
              type="checkbox"
              checked={optIn}
              onChange={(e) => {
                setOptIn(e.target.checked);
                setDirty(true);
              }}
              className="h-4 w-4 rounded accent-[#111113]"
            />
            Autoriza avisos por WhatsApp
          </label>}

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSheet}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold"
          >
            <ThreeUIAnimatedText text="Guardar cambios" />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'adjustPoints') {
    const member = state.members.find((m) => m.id === sheet.memberId);
    if (!member) return null;
    const numericDelta = Math.round(Number(delta) || 0);
    const previewBalance = Math.max(0, member.points + numericDelta);

    return (
      <BottomSheet
        open
        title="Ajustar puntos"
        subtitle={`${member.name} · Saldo actual ${member.points} pts`}
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            setSubmittingSheet(true);
            const res = await onAdjustPoints(member.id, Number(delta), reason);
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'No se pudo aplicar el ajuste.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="sheet-adj-delta" className="block text-xs font-medium text-[#3a3a3c]">
              Puntos (+ sumar / - descontar)
            </label>
            <input
              id="sheet-adj-delta"
              type="number"
              step={1}
              value={delta}
              onChange={(e) => {
                setDelta(e.target.value);
                setDirty(true);
              }}
              className="ios-input mt-1.5 min-h-[52px] w-full rounded-[14px] px-4 text-2xl font-bold tabular-nums"
            />
            <div className="mt-2.5 flex flex-wrap gap-2">
              {[-10, -5, 5, 10, 20].map((preset) => {
                const active = Number(delta) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setDelta(String(preset));
                      setDirty(true);
                    }}
                    className={`min-h-[42px] cursor-pointer rounded-[12px] px-3.5 text-xs font-semibold tabular-nums ${
                      active
                        ? 'threeui-btn threeui-btn--active text-white'
                        : 'btn-secondary'
                    }`}
                  >
                    <span>{preset > 0 ? `+${preset}` : preset}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="sheet-adj-reason" className="block text-xs font-medium text-[#3a3a3c]">
              Motivo obligatorio (auditoría) *
            </label>
            <input
              id="sheet-adj-reason"
              type="text"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setDirty(true);
              }}
              placeholder="Ej. Bono de cumpleaños o corrección de recibo"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
          </div>

          <div className="surface-inset flex items-center justify-between rounded-[16px] px-4 py-3 text-sm">
            <span className="text-[#6e6e73]">Nuevo saldo proyectado</span>
            <span className="text-lg font-bold text-[#111113] tabular-nums">
              {previewBalance} pts
            </span>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSheet}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold"
          >
            <ThreeUIAnimatedText text="Aplicar ajuste" />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'awardSheet') {
    const member = state.members.find((m) => m.id === sheet.memberId);
    if (!member) return null;
    const numericAmount = parsePurchaseAmount(amount);
    const { points: earned, xp } = calculatePurchaseRewards(numericAmount, state.config);

    return (
      <BottomSheet
        open
        title={`Cobrar a ${member.name.split(' ')[0]}`}
        subtitle={`${member.code} · Saldo actual ${member.points} pts`}
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet || earned <= 0) return;
            setSubmittingSheet(true);
            const res = await onAwardPoints(
              member.id,
              numericAmount,
              note.trim() || businessPreset.defaultPurchaseNote,
            );
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'No se pudo sumar puntos.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="sheet-award-amount" className="block text-xs font-medium text-[#3a3a3c]">
              Valor de la compra ({state.config.currencyCode})
            </label>
            <input
              id="sheet-award-amount"
              type="text"
              inputMode="decimal"
              aria-invalid={Boolean(amount && !numericAmount)}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setDirty(true);
              }}
              className="ios-input mt-1.5 min-h-[54px] w-full rounded-[14px] px-4 text-2xl font-bold tabular-nums"
              autoFocus
            />
              {amount && !numericAmount && (
                <p role="alert" className="mt-1 text-sm text-red-700">Escribe un importe positivo con hasta dos decimales, por ejemplo 12,50.</p>
              )}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {businessPreset.quickAmounts.map((preset) => {
                const active = numericAmount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAmount(String(preset));
                      setDirty(true);
                    }}
                    className={`min-h-[42px] cursor-pointer rounded-[12px] px-3 text-xs font-semibold tabular-nums ${
                      active
                        ? 'threeui-btn threeui-btn--active text-white'
                        : 'btn-secondary'
                    }`}
                  >
                    <span>{formatCurrency(preset, state.config.currencySymbol)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="sheet-award-note" className="block text-xs font-medium text-[#3a3a3c]">
              Nota o recibo (opcional)
            </label>
            <input
              id="sheet-award-note"
              type="text"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setDirty(true);
              }}
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
          </div>

          <div className="surface-inset flex items-center justify-between rounded-[16px] px-4 py-3.5">
            <div>
              <p className="text-xs text-[#6e6e73]">
                Puntos a sumar{state.config.doublePointsActive ? ' (2×)' : ''}
              </p>
              <p className="text-2xl font-bold text-[#111113] tabular-nums">
                +{earned} pts
              </p>
              <p className="text-sm tabular-nums">+{xp} XP</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#6e6e73]">Nuevo saldo</p>
              <p className="text-lg font-bold text-[#111113] tabular-nums">
                {member.points + earned} pts
              </p>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSheet || earned <= 0}
            className="glass-tinted inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-semibold"
          >
            {earned > 0 && <ThreeUISparkleIcon className="h-4 w-4" />}
            {earned > 0 ? (
              <ThreeUIAnimatedText text={`Sumar ${earned} pts a ${member.name.split(' ')[0]}`} />
            ) : (
              <span>Sumar {earned} pts a {member.name.split(' ')[0]}</span>
            )}
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'newReward' || sheet.type === 'editReward') {
    const isEditing = sheet.type === 'editReward';
    const editingReward = isEditing
      ? state.rewards.find((r) => r.id === sheet.rewardId)
      : undefined;
    if (isEditing && !editingReward) return null;

    const limit = maxLevel(state.config.plan);
    const full = (level: number) => state.rewards.filter(
      r => r.id !== editingReward?.id && (r.minimumLevel ?? 1) === level,
    ).length >= REWARDS_PER_LEVEL;
    const previewPts = Number(pointsCost) || 0;
    const levelError = rewardLevelError(state, { name, minimumLevel, pointsCost: previewPts }, editingReward?.id);
    const nameError = levelError && !rewardLevelError(state, { minimumLevel, pointsCost: previewPts }, editingReward?.id);
    const budget = calculateRewardBudget(
      previewPts,
      state.config.spendPerPoint,
      state.config.rewardReservePercent,
      state.config.pointsPerBlock,
    );

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      setError(null);
      setUploadingImage(true);
      try {
        const compressed = await compressImageFileToDataUrl(file);
        setRewardImageUrl(compressed);
        setDirty(true);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar la imagen del premio.',
        );
      } finally {
        setUploadingImage(false);
      }
    };

    return (
      <BottomSheet
        open
        title={isEditing ? 'Editar premio' : 'Nuevo premio'}
        subtitle={`Tres premios por nivel · Hasta ${limit} niveles`}
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            const check = validateRewardInput({ name, pointsCost: previewPts });
            if (!check.valid) {
              setError(check.error ?? 'Revisa los datos.');
              return;
            }
            if (levelError) {
              e.currentTarget.querySelector<HTMLInputElement>(nameError ? '#sheet-rew-name' : '#sheet-rew-pts')?.focus();
              return;
            }
            const cleanImage = rewardImageUrl.trim() || undefined;
            if (isEditing && editingReward) {
              setSubmittingSheet(true);
              const res = await onUpdateReward(editingReward.id, {
                name: name.trim(),
                description:
                  description.trim() ||
                  'Premio disponible para canje desde la tarjeta digital.',
                pointsCost: Math.round(previewPts),
                minimumLevel,
                levelLabel: `Nivel ${minimumLevel}`,
                estimatedCost: budget.reservedBudget,
                imageUrl: cleanImage,
              });
              setSubmittingSheet(false);
              if (!res.ok) {
                setError(res.error ?? 'No se pudo actualizar el premio.');
                return;
              }
            } else {
              setSubmittingSheet(true);
              const res = await onAddReward({
                name: name.trim(),
                description:
                  description.trim() ||
                  'Premio disponible para canje desde la tarjeta digital.',
                pointsCost: Math.round(previewPts),
                minimumLevel,
                levelLabel: `Nivel ${minimumLevel}`,
                estimatedCost: budget.reservedBudget,
                imageUrl: cleanImage,
                active: true,
              });
              setSubmittingSheet(false);
              if (!res.ok) {
                setError(res.error ?? 'No se pudo crear el premio.');
                return;
              }
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          {/* Reward photo uploader & preview */}
          <div>
            <span className="block text-xs font-medium text-[#3a3a3c]">
              Imagen del premio (opcional)
            </span>
            <input
              ref={fileInputRef}
              id="sheet-rew-file"
              type="file"
              accept="image/*"
              onChange={handleFileSelect}
              className="sr-only"
            />
            <div className="surface-inset mt-1.5 flex items-center gap-3.5 rounded-[16px] p-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Seleccionar imagen del premio"
                className="relative flex h-20 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[12px] bg-black/[0.06] text-[#6e6e73] transition-opacity hover:opacity-85"
              >
                {rewardImageUrl ? (
                  <img
                    src={rewardImageUrl}
                    alt={name || 'Vista previa del premio'}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 px-2 text-center">
                    <ImagePlus className="h-5 w-5" aria-hidden="true" />
                    <span className="text-[10px] font-medium">Sin foto</span>
                  </div>
                )}
              </button>

              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-[12px] leading-snug text-[#6e6e73]">
                  Sube una foto desde tu celular o galería. Se optimiza automáticamente.
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[10px] px-3 text-[12px] font-semibold text-[#111113]"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploadingImage
                      ? 'Procesando...'
                      : rewardImageUrl
                      ? 'Cambiar foto'
                      : 'Adjuntar foto'}
                  </button>

                  {rewardImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setRewardImageUrl('');
                        setDirty(true);
                      }}
                      className="btn-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-[10px] px-2.5 text-[12px] font-medium text-red-700"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Quitar
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowImageUrlInput((v) => !v)}
                    className="btn-inactive-hover inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-[10px] px-2.5 text-[11px] font-medium text-[#5c5c61] hover:text-[#111113]"
                  >
                    <Link2 className="h-3 w-3" aria-hidden="true" />
                    {showImageUrlInput ? 'Ocultar enlace' : 'Usar enlace'}
                  </button>
                </div>
              </div>
            </div>

            {showImageUrlInput && (
              <input
                id="sheet-rew-image-url"
                type="url"
                value={rewardImageUrl.startsWith('data:') ? '' : rewardImageUrl}
                onChange={(e) => {
                  setRewardImageUrl(e.target.value);
                  setDirty(true);
                }}
                placeholder="https://tu-sitio.com/foto-premio.jpg"
                className="ios-input mt-2 min-h-[42px] w-full rounded-[12px] px-3.5 text-[13px]"
              />
            )}
          </div>

          <div>
            <label htmlFor="sheet-rew-name" className="block text-xs font-medium text-[#3a3a3c]">
              Nombre del premio *
            </label>
            <input
              id="sheet-rew-name"
              aria-invalid={!!nameError}
              aria-describedby={nameError ? "sheet-rew-help" : undefined}
              required
              minLength={2}
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
                setDirty(true);
              }}
              placeholder={`Ej. ${businessPreset.sampleReward}`}
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sheet-rew-pts" className="block text-xs font-medium text-[#3a3a3c]">
                Puntos *
              </label>
              <input
                id="sheet-rew-pts"
                required
                aria-describedby="sheet-rew-help"
                aria-invalid={!!levelError}
                type="number"
                inputMode="numeric"
                min={1}
                value={pointsCost}
                onChange={(e) => {
                  setPointsCost(e.target.value);
                  setError(null);
                  setDirty(true);
                }}
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px] font-semibold tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="sheet-rew-level" className="block text-xs font-medium text-[#3a3a3c]">
                Nivel de canje
              </label>
              <select
                id="sheet-rew-level"
                value={minimumLevel}
                aria-describedby="sheet-rew-help"
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (!isEditing && pointsCost === suggestedPoints(state.rewards, minimumLevel)) {
                    setPointsCost(suggestedPoints(state.rewards, next));
                  }
                  setMinimumLevel(next);
                  setDirty(true);
                  setError(null);
                }}
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              >
                {minimumLevel > limit && <option disabled value={minimumLevel}>Fuera del plan</option>}
                {LEVEL_TARGETS.slice(0, limit).map((target, index) => (
                  <option key={target} value={index + 1} disabled={full(index + 1)}>
                    Nivel {index + 1} · {rankName(index + 1)}{full(index + 1) ? ' · Completo' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p id="sheet-rew-help" aria-live="polite" className="text-sm text-[var(--muted)]">
            {levelError && <span className="mb-1 block font-medium text-red-700">{levelError}</span>}
            Solo en {rankName(minimumLevel)} ({levelWindow(minimumLevel, state.config.plan)}).
            {' '}El canje requiere {previewPts} {previewPts === 1 ? 'punto' : 'puntos'} de saldo.
            {minimumLevel < limit && previewPts >= LEVEL_TARGETS[minimumLevel] && (
              <span className="block font-semibold">Con este costo, el cliente necesitaría puntos extra para canjear antes de subir de nivel.</span>
            )}
          </p>

          <div>
            <label htmlFor="sheet-rew-desc" className="block text-xs font-medium text-[#3a3a3c]">
              Descripción
            </label>
            <input
              id="sheet-rew-desc"
              type="text"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setDirty(true);
              }}
              placeholder="Describe qué incluye este premio para el cliente."
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
          </div>

          <div className="surface-inset flex flex-wrap items-center gap-2 justify-between rounded-[16px] px-4 py-3 text-xs text-[#6e6e73] tabular-nums">
            <span>
              Compra meta:{' '}
              <strong className="text-[#111113]">
                {formatCurrency(budget.customerSpend, state.config.currencySymbol)}
              </strong>
            </span>
            <span>
              Reserva:{' '}
              <strong className="text-[#111113]">
                {formatCurrency(budget.reservedBudget, state.config.currencySymbol)}
              </strong>
            </span>
          </div>

          {state.config.profitability && editingReward?.pointsCost !== previewPts && (
            <p className="text-sm text-[var(--muted)]">Después de guardar, revisa tus costos en Ajustes → Reglas.</p>
          )}
          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={uploadingImage || submittingSheet}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold"
          >
            <ThreeUIAnimatedText text={submittingSheet ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Guardar premio'} />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'transactionDetail') {
    const tx = state.transactions.find((t) => t.id === sheet.txId);
    if (!tx) return null;
    const canReverse = tx.type !== 'reversal' && !tx.reversedById;

    return (
      <BottomSheet
        open
        title="Detalle del movimiento"
        subtitle={formatDateTime(tx.createdAt)}
        onClose={onClose}
      >
        <div className="space-y-4">
          <div className="surface-inset flex items-center justify-between rounded-[18px] px-4 py-4">
            <div>
              <p className="text-xs text-[#6e6e73]">Variación de puntos</p>
              <p
                className={`mt-0.5 text-3xl font-bold tabular-nums ${
                  tx.pointsDelta >= 0 ? 'text-[#111113]' : 'text-[#6e6e73]'
                }`}
              >
                {tx.pointsDelta >= 0 ? `+${tx.pointsDelta}` : tx.pointsDelta} pts
              </p>
            </div>
            {tx.reversedById && (
              <span className="rounded-lg bg-black/10 px-2.5 py-1 text-xs font-semibold text-[#111113]">
                Anulado
              </span>
            )}
          </div>

          <dl className="divide-y divide-black/[0.08] rounded-[18px] border border-black/[0.08] bg-white px-4 text-sm">
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-[#6e6e73]">Cliente</dt>
              <dd className="font-semibold text-[#111113]">{tx.memberName}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-[#6e6e73]">Tipo</dt>
              <dd className="font-medium text-[#111113]">{TX_TYPE_LABELS[tx.type]}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-[#6e6e73]">Monto</dt>
              <dd className="font-medium text-[#111113] tabular-nums">
                {tx.amountSpent !== 0
                  ? formatCurrency(tx.amountSpent, state.config.currencySymbol)
                  : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-[#6e6e73]">Referencia</dt>
              <dd className="max-w-[60%] text-right text-[#3a3a3c]">{tx.note}</dd>
            </div>
          </dl>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {canReverse && (
            <div className="pt-1">
              {confirmReverse ? (
                <div className="space-y-2.5 rounded-[16px] border border-red-200 bg-red-50 p-3.5">
                  <p className="text-xs font-medium text-red-900">
                    Se creará un asiento inverso para compensar el saldo de {tx.memberName}.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={submittingSheet}
                      onClick={async () => {
                        if (submittingSheet) return;
                        setSubmittingSheet(true);
                        const result = await onReverseTransaction(tx.id);
                        if (!result.ok) setError(result.error ?? "No se pudo anular el movimiento.");
                        setSubmittingSheet(false);
                        if (result.ok) onClose();
                      }}
                      className="min-h-[44px] flex-1 cursor-pointer rounded-[12px] bg-red-700 px-4 text-sm font-semibold text-white"
                    >
                      {submittingSheet ? 'Anulando…' : 'Confirmar anulación'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setConfirmReverse(false); setError(null); }}
                      className="min-h-[44px] cursor-pointer rounded-[12px] bg-white px-4 text-sm font-medium text-[#111113] ring-1 ring-black/10"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReverse(true)}
                  className="btn-secondary flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] text-sm font-semibold text-red-700"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Anular este movimiento
                </button>
              )}
            </div>
          )}
        </div>
      </BottomSheet>
    );
  }

  if (sheet.type === 'newPromo') {
    const handlePromoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setError(null);
      setUploadingImage(true);
      try {
        const compressed = await compressImageFileToDataUrl(file);
        setPromoImageUrl(compressed);
        setDirty(true);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'No se pudo cargar la imagen.',
        );
      } finally {
        setUploadingImage(false);
      }
    };

    return (
      <BottomSheet
        open
        title="Crear regalo con cupo"
        subtitle="Define cuántos cupos estarán disponibles para reservar"
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            setSubmittingSheet(true);
            const res = await onCreatePromo({
              title: promoTitle,
              rewardName: promoRewardName,
              description,
              imageUrl: promoImageUrl || undefined,
              totalQuota: promoUnlimitedQuota && state.config.plan === 'multisucursal'
                ? null
                : Number(promoQuota) || 0,
            });
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'Revisa los datos.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <span className="block text-xs font-medium text-[#3a3a3c]">
              Foto del regalo (opcional)
            </span>
            <input
              ref={promoFileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePromoFile}
              className="sr-only"
            />
            <div className="surface-inset mt-1.5 flex items-center gap-3 rounded-[16px] p-3">
              <button
                type="button"
                onClick={() => promoFileInputRef.current?.click()}
                className="flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[12px] bg-black/[0.06] text-[#5c5c61]"
              >
                {promoImageUrl ? (
                  <img
                    src={promoImageUrl}
                    alt="Vista previa"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImagePlus className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => promoFileInputRef.current?.click()}
                  className="btn-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[10px] px-3 text-[12px] font-semibold"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {uploadingImage
                    ? 'Procesando...'
                    : promoImageUrl
                    ? 'Cambiar foto'
                    : 'Subir foto'}
                </button>
                {promoImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPromoImageUrl('');
                      setDirty(true);
                    }}
                    className="btn-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-[10px] px-2.5 text-[12px] text-red-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Quitar
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="promo-title" className="block text-xs font-medium text-[#3a3a3c]">
              Título de la promoción *
            </label>
            <input
              id="promo-title"
              type="text"
              value={promoTitle}
              onChange={(e) => {
                setPromoTitle(e.target.value);
                setDirty(true);
              }}
              placeholder="Ej. Los primeros 30 se llevan capuchino"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="promo-reward" className="block text-xs font-medium text-[#3a3a3c]">
                Qué se llevan *
              </label>
              <input
                id="promo-reward"
                type="text"
                value={promoRewardName}
                onChange={(e) => {
                  setPromoRewardName(e.target.value);
                  setDirty(true);
                }}
                placeholder={`Ej. ${businessPreset.sampleReward}`}
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              />
            </div>

            <div>
              <label htmlFor="promo-quota" className="block text-xs font-medium text-[#3a3a3c]">
                Cupo total *
              </label>
              <input
                id="promo-quota"
                type="number"
                inputMode="numeric"
                min={1}
                max={500}
                value={promoQuota}
                disabled={promoUnlimitedQuota && state.config.plan === 'multisucursal'}
                onChange={(e) => {
                  setPromoQuota(e.target.value);
                  setDirty(true);
                }}
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px] font-bold tabular-nums disabled:opacity-50"
              />
              {state.config.plan === 'multisucursal' && (
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12px] font-medium text-[#3a3a3c]">
                  <input
                    type="checkbox"
                    checked={promoUnlimitedQuota}
                    onChange={(event) => {
                      setPromoUnlimitedQuota(event.target.checked);
                      setDirty(true);
                    }}
                    className="h-4 w-4 accent-[#b91431]"
                  />
                  Sin límite de reservas
                </label>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="promo-desc" className="block text-xs font-medium text-[#3a3a3c]">
              Detalle corto (opcional)
            </label>
            <input
              id="promo-desc"
              type="text"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setDirty(true);
              }}
              placeholder="Ej. Válido para retiro presencial esta semana"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={uploadingImage}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold"
          >
            <ThreeUIAnimatedText text="Publicar promoción" />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'newBranch') {
    return (
      <BottomSheet
        open
        title="Agregar sucursal"
        subtitle="Se creará con una caja principal protegida con contraseña"
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            const pwCheck = validateRegisterPasswordInput(regPassword, regPasswordConfirm);
            if (!pwCheck.ok) {
              setError(pwCheck.error ?? 'Crea una contraseña válida para la caja principal.');
              return;
            }
            setError(null);
            setSubmittingSheet(true);
            const res = await onAddBranch({
              name,
              address: branchAddress,
              password: regPassword,
            });
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'Revisa los datos.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="branch-name" className="block text-xs font-medium text-[#3a3a3c]">
              Nombre de la sucursal *
            </label>
            <input
              id="branch-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
              placeholder="Ej. Local Miraflores"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="branch-addr" className="block text-xs font-medium text-[#3a3a3c]">
              Dirección (opcional)
            </label>
            <input
              id="branch-addr"
              type="text"
              value={branchAddress}
              onChange={(e) => {
                setBranchAddress(e.target.value);
                setDirty(true);
              }}
              placeholder="Av. Larco 450"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
          </div>

          <div className="space-y-3 rounded-[16px] bg-black/[0.03] p-3.5">
            <p className="text-[12px] font-semibold text-[#111113]">
              Contraseña de la caja principal *
            </p>
            <div>
              <label htmlFor="branch-reg-pw" className="block text-xs font-medium text-[#3a3a3c]">
                Contraseña (mínimo 4 caracteres)
              </label>
              <div className="relative mt-1">
                <input
                  id="branch-reg-pw"
                  type={showRegPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={regPassword}
                  onChange={(e) => {
                    setRegPassword(e.target.value);
                    setDirty(true);
                    if (error) setError(null);
                  }}
                  placeholder="••••••••"
                  className="ios-input min-h-[46px] w-full rounded-[14px] pl-3.5 pr-11 text-[15px]"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPassword((prev) => !prev)}
                  aria-label={showRegPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] hover:bg-black/[0.06]"
                >
                  {showRegPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="branch-reg-pw2" className="block text-xs font-medium text-[#3a3a3c]">
                Confirmar contraseña
              </label>
              <input
                id="branch-reg-pw2"
                type={showRegPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={regPasswordConfirm}
                onChange={(e) => {
                  setRegPasswordConfirm(e.target.value);
                  setDirty(true);
                  if (error) setError(null);
                }}
                placeholder="Repite la contraseña"
                className="ios-input mt-1 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              />
            </div>
            <p className="text-[11px] text-[#6e6e73]">
              La caja no se abrirá sin esta contraseña.
            </p>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSheet}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold disabled:opacity-60"
          >
            <ThreeUIAnimatedText text={submittingSheet ? 'Guardando...' : 'Guardar sucursal'} />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'newRegister') {
    const branch = state.branches.find((b) => b.id === sheet.branchId);
    return (
      <BottomSheet
        open
        title="Agregar caja"
        subtitle={branch ? `Sucursal: ${branch.name}` : undefined}
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            const pwCheck = validateRegisterPasswordInput(regPassword, regPasswordConfirm);
            if (!pwCheck.ok) {
              setError(pwCheck.error ?? 'Crea una contraseña válida para esta caja.');
              return;
            }
            setError(null);
            setSubmittingSheet(true);
            const res = await onAddRegister(sheet.branchId, name, regPassword);
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'Revisa los datos.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="reg-name" className="block text-xs font-medium text-[#3a3a3c]">
              Nombre de la caja *
            </label>
            <input
              id="reg-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
              placeholder="Ej. Caja barra"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              autoFocus
            />
          </div>

          <div className="space-y-3 rounded-[16px] bg-black/[0.03] p-3.5">
            <p className="text-[12px] font-semibold text-[#111113]">
              Contraseña de apertura *
            </p>
            <div>
              <label htmlFor="reg-pw" className="block text-xs font-medium text-[#3a3a3c]">
                Crea la contraseña (mínimo 4 caracteres)
              </label>
              <div className="relative mt-1">
                <input
                  id="reg-pw"
                  type={showRegPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={regPassword}
                  onChange={(e) => {
                    setRegPassword(e.target.value);
                    setDirty(true);
                    if (error) setError(null);
                  }}
                  placeholder="••••••••"
                  className="ios-input min-h-[46px] w-full rounded-[14px] pl-3.5 pr-11 text-[15px]"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPassword((prev) => !prev)}
                  aria-label={showRegPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] hover:bg-black/[0.06]"
                >
                  {showRegPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="reg-pw2" className="block text-xs font-medium text-[#3a3a3c]">
                Confirmar contraseña
              </label>
              <input
                id="reg-pw2"
                type={showRegPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={regPasswordConfirm}
                onChange={(e) => {
                  setRegPasswordConfirm(e.target.value);
                  setDirty(true);
                  if (error) setError(null);
                }}
                placeholder="Repite la contraseña"
                className="ios-input mt-1 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              />
            </div>
            <p className="text-[11px] text-[#6e6e73]">
              El dueño deberá ingresar esta contraseña cada vez que abra la caja.
            </p>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSheet}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold disabled:opacity-60"
          >
            <ThreeUIAnimatedText text={submittingSheet ? 'Creando...' : 'Crear caja'} />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'openRegisterPrompt') {
    const reg = state.registers.find((r) => r.id === sheet.registerId);
    if (!reg) return null;
    const branch = state.branches.find((b) => b.id === reg.branchId);
    const hasPassword = Boolean(reg.hasPassword ?? reg.passwordHash);

    return (
      <BottomSheet
        open
        title={hasPassword ? `Abrir ${reg.name}` : `Configura ${reg.name}`}
        subtitle={branch ? `Sucursal: ${branch.name}` : undefined}
        onClose={onClose}
      >
        {!hasPassword ? (
          <div className="space-y-4">
            <div className="rounded-[16px] border border-amber-200 bg-amber-50 p-4 text-[13.5px] leading-relaxed text-amber-900">
              Ninguna caja puede abrirse sin contraseña. Primero crea una clave para{' '}
              <strong>{reg.name}</strong> y luego podrás abrirla.
            </div>
            <button
              type="button"
              onClick={() => onSwitchToSetRegisterPassword(reg.id)}
              className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[16px] px-5 text-[15px] font-semibold"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <ThreeUIAnimatedText text="Crear contraseña para esta caja" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (submittingSheet) return;
              if (!regPassword) {
                setError('Ingresa la contraseña de la caja.');
                return;
              }
              setError(null);
              setSubmittingSheet(true);
              const res = await onUnlockRegister(reg.id, regPassword);
              setSubmittingSheet(false);
              if (!res.ok) {
                setError(res.error ?? 'Contraseña de caja incorrecta.');
                return;
              }
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center gap-3 rounded-[16px] bg-black/[0.035] px-4 py-3 text-[13px] text-[#3a3a3c]">
              <Lock className="h-4 w-4 shrink-0 text-[#111113]" aria-hidden="true" />
              <span>Ingresa la contraseña creada para esta caja para poder abrirla.</span>
            </div>

            <div>
              <label htmlFor="open-reg-pw" className="block text-xs font-medium text-[#3a3a3c]">
                Contraseña de {reg.name} *
              </label>
              <div className="relative mt-1.5">
                <input
                  id="open-reg-pw"
                  type={showRegPassword ? 'text' : 'password'}
                  autoComplete="off"
                  value={regPassword}
                  onChange={(e) => {
                    setRegPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Escribe la contraseña"
                  className="ios-input min-h-[48px] w-full rounded-[14px] pl-3.5 pr-11 text-[15px]"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowRegPassword((prev) => !prev)}
                  aria-label={showRegPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] hover:bg-black/[0.06]"
                >
                  {showRegPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submittingSheet}
              className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold disabled:opacity-60"
            >
              <ThreeUIAnimatedText text={submittingSheet ? 'Verificando...' : 'Abrir caja'} />
            </button>
          </form>
        )}
      </BottomSheet>
    );
  }

  if (sheet.type === 'setRegisterPassword') {
    const reg = state.registers.find((r) => r.id === sheet.registerId);
    if (!reg) return null;
    const isReplacing = Boolean(reg.hasPassword ?? reg.passwordHash);

    return (
      <BottomSheet
        open
        title={isReplacing ? `Cambiar contraseña · ${reg.name}` : `Crear contraseña · ${reg.name}`}
        subtitle="Se pedirá cada vez que abras esta caja"
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            const pwCheck = validateRegisterPasswordInput(regPassword, regPasswordConfirm);
            if (!pwCheck.ok) {
              setError(pwCheck.error ?? 'Revisa la contraseña.');
              return;
            }
            setError(null);
            setSubmittingSheet(true);
            const res = await onSetRegisterPassword(reg.id, regPassword);
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'No se pudo guardar la contraseña.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="set-reg-pw" className="block text-xs font-medium text-[#3a3a3c]">
              Nueva contraseña (mínimo 4 caracteres) *
            </label>
            <div className="relative mt-1.5">
              <input
                id="set-reg-pw"
                type={showRegPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={regPassword}
                onChange={(e) => {
                  setRegPassword(e.target.value);
                  setDirty(true);
                  if (error) setError(null);
                }}
                placeholder="••••••••"
                className="ios-input min-h-[48px] w-full rounded-[14px] pl-3.5 pr-11 text-[15px]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowRegPassword((prev) => !prev)}
                aria-label={showRegPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5c5c61] hover:bg-black/[0.06]"
              >
                {showRegPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="set-reg-pw2" className="block text-xs font-medium text-[#3a3a3c]">
              Confirmar contraseña *
            </label>
            <input
              id="set-reg-pw2"
              type={showRegPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={regPasswordConfirm}
              onChange={(e) => {
                setRegPasswordConfirm(e.target.value);
                setDirty(true);
                if (error) setError(null);
              }}
              placeholder="Repite la contraseña"
              className="ios-input mt-1.5 min-h-[48px] w-full rounded-[14px] px-3.5 text-[15px]"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSheet}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold disabled:opacity-60"
          >
            <ThreeUIAnimatedText
              text={submittingSheet ? 'Guardando...' : 'Guardar contraseña'}
            />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'newStaff') {
    return (
      <BottomSheet
        open
        title="Agregar al equipo"
        subtitle="El PIN sirve para abrir la caja en el mostrador"
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            setSubmittingSheet(true);
            const res = await onAddStaff({ name, role: staffRole, pin: staffPin });
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'Revisa los datos.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="staff-name" className="block text-xs font-medium text-[#3a3a3c]">
              Nombre completo *
            </label>
            <input
              id="staff-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
              placeholder="Ej. Camila Torres"
              className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px]"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="staff-role" className="block text-xs font-medium text-[#3a3a3c]">
                Rol
              </label>
              <select
                id="staff-role"
                value={staffRole}
                onChange={(e) => {
                  setStaffRole(e.target.value as 'Dueño' | 'Cajero');
                  setDirty(true);
                }}
                className="ios-input mt-1.5 min-h-[46px] w-full cursor-pointer rounded-[14px] px-3.5 text-[14px]"
              >
                <option value="Cajero">Cajero</option>
                <option value="Dueño">Dueño</option>
              </select>
            </div>

            <div>
              <label htmlFor="staff-pin" className="block text-xs font-medium text-[#3a3a3c]">
                PIN (4 a 8 dígitos) *
              </label>
              <input
                id="staff-pin"
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={staffPin}
                onChange={(e) => {
                  setStaffPin(e.target.value);
                  setDirty(true);
                }}
                placeholder="1234"
                className="ios-input mt-1.5 min-h-[46px] w-full rounded-[14px] px-3.5 text-[15px] tabular-nums"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSheet}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold"
          >
            <ThreeUIAnimatedText text="Guardar integrante" />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'editStaffPin') {
    const person = state.staffMembers.find((s) => s.id === sheet.staffId);
    if (!person) return null;
    return (
      <BottomSheet
        open
        title={`Cambiar PIN de ${person.name.split(' ')[0]}`}
        subtitle={person.role === 'Dueño' ? 'También actualiza el PIN principal de caja' : 'Solo acceso a caja'}
        dirty={dirty}
        onClose={onClose}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (submittingSheet) return;
            setSubmittingSheet(true);
            const res = await onUpdateStaffPin(person.id, staffPin);
            setSubmittingSheet(false);
            if (!res.ok) {
              setError(res.error ?? 'Revisa el PIN.');
              return;
            }
            setDirty(false);
            onClose();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="edit-staff-pin" className="block text-xs font-medium text-[#3a3a3c]">
              Nuevo PIN (4 a 8 dígitos) *
            </label>
            <input
              id="edit-staff-pin"
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={staffPin}
              onChange={(e) => {
                setStaffPin(e.target.value);
                setDirty(true);
              }}
              placeholder="••••"
              className="ios-input mt-1.5 min-h-[48px] w-full rounded-[14px] px-3.5 text-center text-[20px] tracking-[0.28em] tabular-nums"
              autoFocus
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSheet}
            className="glass-tinted inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[16px] px-5 text-[15px] font-semibold"
          >
            <ThreeUIAnimatedText text="Guardar PIN" />
          </button>
        </form>
      </BottomSheet>
    );
  }

  if (sheet.type === 'moreMenu') {
    const items: Array<{ id: ViewId; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
      { id: 'rewards', label: 'Premios', desc: 'Editar catálogo y fotos', icon: Gift },
      { id: 'registers', label: 'Cajas y equipo', desc: 'QR por caja, sucursales y PINs', icon: Store },
      { id: 'settings', label: 'Ajustes', desc: 'Reglas del programa y cartel QR', icon: Settings },
    ];
    return (
      <BottomSheet open title="Más secciones" onClose={onClose}>
        <div className="divide-y divide-black/[0.075] overflow-hidden rounded-[20px] border border-black/[0.08] bg-white">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onClose();
                }}
                className="surface-row flex min-h-[62px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <div className="flex items-center gap-3">
                  <span className="brand-icon-box flex h-10 w-10 items-center justify-center rounded-full">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#111113]">{item.label}</p>
                    <p className="text-[12px] text-[#5c5c61]">{item.desc}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#8e8e93]" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </BottomSheet>
    );
  }

  return null;
}
