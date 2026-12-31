import React from 'react';
import {
  Building2,
  DoorClosed,
  DoorOpen,
  KeyRound,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { LoyaltyState } from '../types/loyalty';
import { buildRegisterStationUrl } from '../utils/loyaltyLogic';
import { getPlanDetails } from '../utils/plans';
import { QrCodeSvg } from './QrCodeSvg';
import { ScrollReveal } from './ScrollReveal';
import { ThreeUIAnimatedText } from './ThreeUIButtonContent';

interface RegistersTeamViewProps {
  state: LoyaltyState;
  unlockedRegisterId: string | null;
  onOpenPlans: () => void;
  onOpenNewBranchSheet: () => void;
  onToggleBranchOpen: (branchId: string, isOpen: boolean) => void;
  onOpenNewRegisterSheet: (branchId: string) => void;
  onRequestOpenRegister: (registerId: string) => void;
  onCloseRegister: (registerId: string) => void;
  onOpenSetRegisterPassword: (registerId: string) => void;
  onGoToCashier: () => void;
  onOpenNewStaffSheet: () => void;
  onOpenEditStaffPinSheet: (staffId: string) => void;
  onRemoveStaff: (staffId: string) => void;
}

export function RegistersTeamView({
  state,
  unlockedRegisterId,
  onOpenPlans,
  onOpenNewBranchSheet,
  onToggleBranchOpen,
  onOpenNewRegisterSheet,
  onRequestOpenRegister,
  onCloseRegister,
  onOpenSetRegisterPassword,
  onGoToCashier,
  onOpenNewStaffSheet,
  onOpenEditStaffPinSheet,
  onRemoveStaff,
}: RegistersTeamViewProps) {
  const { features, limits } = getPlanDetails(state.config.plan);
  const hasBranchSpace = limits.branches === null || state.branches.length < limits.branches;
  const hasRegisterSpace = limits.registers === null || state.registers.length < limits.registers;
  const addRegister = (branchId: string) => hasRegisterSpace ? onOpenNewRegisterSheet(branchId) : onOpenPlans();
  const sendRegisterLink = (registerCode: string, registerName: string, branchName: string) => {
    const url = buildRegisterStationUrl(
      state.config.qrBaseUrl,
      registerCode,
      state.config.businessId,
    );
    const msg = `Hola, aquí puedes abrir ${registerName} (${branchName}) en ${state.config.name}: ${url}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="no-print px-0.5">
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#111113] sm:text-[34px]">
          Sucursales, cajas y equipo
        </h1>
        <p className="mt-0.5 text-[13px] font-medium text-[#5c5c61]">
          Abre y cierra tus sucursales y cajas. Ninguna caja se abre sin su contraseña.
        </p>
      </div>

      {/* Sucursales y cajas */}
      <section className="space-y-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-0.5">
          <div>
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#111113]">
              Tus sucursales y cajas
            </h2>
            <p className="text-[12.5px] text-[#5c5c61]">
              {state.branches.length}{' '}
              {state.branches.length === 1 ? 'sucursal' : 'sucursales'} ·{' '}
              {state.registers.length}{' '}
              {state.registers.length === 1 ? 'caja' : 'cajas'}
            </p>
          </div>
          <button
            type="button"
            onClick={hasBranchSpace ? onOpenNewBranchSheet : onOpenPlans}
            className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full px-4 text-[13px] font-semibold text-[#111113]"
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            {hasBranchSpace ? 'Agregar sucursal' : 'Ver plan Multi-sucursal'}
          </button>
        </div>

        <div className="space-y-5">
          {state.branches.map((branch, branchIdx) => {
            const branchRegisters = state.registers.filter(
              (r) => r.branchId === branch.id,
            );
            const openCount = branchRegisters.filter((r) => r.isOpen).length;
            const branchIsOpen = Boolean(branch.isOpen) || openCount > 0;

            return (
              <ScrollReveal key={branch.id} delayMs={Math.min(branchIdx * 40, 120)}>
                <article className="surface-content overflow-hidden rounded-[26px]">
                  {/* Branch header bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.075] bg-black/[0.02] px-5 py-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="brand-icon-box flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
                          <Building2 className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h3 className="truncate text-[17px] font-bold tracking-tight text-[#111113]">
                          {branch.name}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                            branchIsOpen
                              ? 'accent-tint-pill'
                              : 'bg-black/[0.06] text-[#3a3a3c]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              branchIsOpen ? 'bg-[var(--accent-primary)]' : 'bg-[#6e6e73]'
                            }`}
                            aria-hidden="true"
                          />
                          {branchIsOpen ? 'Sucursal abierta' : 'Sucursal cerrada'}
                        </span>
                      </div>
                      <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-[#5c5c61]">
                        {branch.address && (
                          <>
                            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{branch.address}</span>
                            <span>·</span>
                          </>
                        )}
                        <span className="tabular-nums">
                          {openCount} de {branchRegisters.length}{' '}
                          {branchRegisters.length === 1 ? 'caja abierta' : 'cajas abiertas'}
                        </span>
                      </p>
                    </div>

                    <div className="no-print flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleBranchOpen(branch.id, !branchIsOpen)}
                        className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition-all ${
                          branchIsOpen
                            ? 'btn-secondary text-[#111113]'
                            : 'glass-tinted'
                        }`}
                      >
                        {branchIsOpen ? (
                          <>
                            <DoorClosed className="h-4 w-4" aria-hidden="true" />
                            Cerrar sucursal
                          </>
                        ) : (
                          <>
                            <DoorOpen className="h-4 w-4" aria-hidden="true" />
                            Abrir sucursal
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => addRegister(branch.id)}
                        className="btn-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold text-[#111113]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Agregar caja
                      </button>
                    </div>
                  </div>

                  {/* Registers list inside branch */}
                  {branchRegisters.length === 0 ? (
                    <div className="p-6 text-center">
                      <p className="text-sm text-[#5c5c61]">
                        Esta sucursal aún no tiene cajas creadas.
                      </p>
                      <button
                        type="button"
                        onClick={() => addRegister(branch.id)}
                        className="btn-secondary mt-3 inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#111113]"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Crear primera caja
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-black/[0.075]">
                      {branchRegisters.map((reg) => {
                        const hasPassword = Boolean(reg.hasPassword ?? reg.passwordHash);
                        const isUnlockedHere = unlockedRegisterId === reg.id && reg.isOpen;
                        const stationUrl = buildRegisterStationUrl(
                          state.config.qrBaseUrl,
                          reg.code,
                          state.config.businessId,
                        );

                        return (
                          <div
                            key={reg.id}
                            className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start"
                          >
                            {/* Compact QR placard */}
                            <div className="flex flex-col items-center gap-2 sm:shrink-0">
                              <div className="brand-fill rounded-[20px] p-2 shadow-[0_8px_20px_-10px_rgba(0,0,0,0.28)]">
                                <QrCodeSvg
                                  value={stationUrl}
                                  size={92}
                                  label={`QR de ${reg.name}`}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => window.print()}
                                className="no-print btn-inactive-hover inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-[#111113]"
                              >
                                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                Imprimir
                              </button>
                            </div>

                            {/* Register info & actions */}
                            <div className="min-w-0 flex-1 space-y-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                                    reg.isOpen
                                      ? 'accent-tint-pill'
                                      : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      reg.isOpen ? 'bg-[var(--accent-primary)]' : 'bg-amber-500'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  {reg.isOpen ? 'Abierta' : 'Cerrada'}
                                </span>

                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                                    hasPassword
                                      ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                                      : 'bg-red-50 text-red-700 ring-1 ring-red-200'
                                  }`}
                                >
                                  {hasPassword ? (
                                    <>
                                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                      Con contraseña
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="h-3 w-3" aria-hidden="true" />
                                      Sin contraseña
                                    </>
                                  )}
                                </span>

                                <span className="text-[15px] font-bold text-[#111113]">
                                  {reg.name}
                                </span>
                                <span className="font-mono text-[11px] font-medium text-[#6e6e73]">
                                  {reg.code}
                                </span>
                              </div>

                              <p className="text-[13px] leading-relaxed text-[#5c5c61]">
                                {!hasPassword
                                  ? 'Crea una contraseña para poder abrir esta caja de forma segura.'
                                  : 'Lista para cobrar con puntos reales. Se requiere su contraseña para abrirla.'}
                              </p>

                              <div className="no-print flex flex-wrap items-center gap-2 pt-0.5">
                                {isUnlockedHere ? (
                                  <button
                                    type="button"
                                    onClick={onGoToCashier}
                                    className="glass-tinted inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-5 text-[13px] font-semibold"
                                  >
                                    <DoorOpen className="h-4 w-4" aria-hidden="true" />
                                    <ThreeUIAnimatedText text="Ir a caja" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onRequestOpenRegister(reg.id)}
                                    className="glass-tinted inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-5 text-[13px] font-semibold"
                                  >
                                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                    <ThreeUIAnimatedText
                                      text={hasPassword ? 'Abrir caja' : 'Crear clave y abrir'}
                                    />
                                  </button>
                                )}

                                {reg.isOpen && (
                                  <button
                                    type="button"
                                    onClick={() => onCloseRegister(reg.id)}
                                    className="btn-secondary inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#111113]"
                                  >
                                    <DoorClosed className="h-4 w-4" aria-hidden="true" />
                                    Cerrar caja
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => onOpenSetRegisterPassword(reg.id)}
                                  className="btn-secondary inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#111113]"
                                >
                                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                                  {hasPassword ? 'Cambiar contraseña' : 'Crear contraseña'}
                                </button>

                                {features.whatsApp && <button
                                  type="button"
                                  onClick={() =>
                                    sendRegisterLink(reg.code, reg.name, branch.name)
                                  }
                                  className="btn-inactive-hover inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold text-[#111113]"
                                >
                                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                                  Enviar enlace
                                </button>}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* Equipo */}
      <ScrollReveal delayMs={90}>
        <section className="no-print space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#111113]">
                Equipo
              </h2>
              <span className="text-[12.5px] text-[#5c5c61]">
                PIN de referencia del personal
              </span>
            </div>

            <button
              type="button"
              onClick={features.team ? onOpenNewStaffSheet : onOpenPlans}
              className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full px-4 text-[13px] font-semibold text-[#111113]"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {features.team ? 'Agregar a alguien' : 'Ver plan Multi-sucursal'}
            </button>
          </div>

          <div className="surface-content divide-y divide-black/[0.075] overflow-hidden rounded-[22px]">
            {state.staffMembers.map((person) => {
              const initials = person.name
                .split(' ')
                .map((w) => w[0])
                .slice(0, 2)
                .join('')
                .toUpperCase();
              const isOwner = person.role === 'Dueño';

              return (
                <div
                  key={person.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="brand-icon-box flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold">
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-bold text-[#111113]">
                        {person.name}
                        {isOwner && (
                          <>
                            {' '}
                            <span className="text-[12px] font-medium text-[#5c5c61]">
                              tú
                            </span>
                          </>
                        )}
                      </p>
                      <p className="text-[12px] text-[#5c5c61]">
                        {isOwner ? 'Dueño · entra al panel' : 'Cajero · solo caja'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => features.team ? onOpenEditStaffPinSheet(person.id) : onOpenPlans()}
                      className="btn-secondary inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold text-[#111113]"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      Cambiar PIN
                    </button>

                    {!isOwner && (
                      <button
                        type="button"
                        onClick={() => onRemoveStaff(person.id)}
                        aria-label={`Quitar a ${person.name}`}
                        className="btn-inactive-hover inline-flex min-h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-full text-[#5c5c61] hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
