import { highestReached, rankName, purchasePoints, levelProgress, publishedRewards, claimedLevels } from '../utils/rewardLevels';
import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Pencil,
  QrCode,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { WHATSAPP_TEMPLATES } from '../data/seed';
import {
  LoyaltyState,
  Member,
  MemberSegmentFilter,
  WhatsAppTemplate,
} from '../types/loyalty';
import {
  buildCardUrl,
  computeMemberSegments,
  formatCurrency,
  formatRelativeDate,
  getNextRewardProgress,
  renderWhatsAppTemplate,
  sanitizePhoneForWhatsApp,
} from '../utils/loyaltyLogic';
import { getPlanDetails } from '../utils/plans';
import { GlassSegmentedControl } from './GlassSegmentedControl';
import { ScrollReveal } from './ScrollReveal';
import { ThreeUIAnimatedText } from './ThreeUIButtonContent';

interface MembersViewProps {
  state: LoyaltyState;
  onExportCsv?: () => Promise<void>;
  pushedMemberId: string | null;
  segmentFilter: MemberSegmentFilter;
  onChangeSegmentFilter: (segment: MemberSegmentFilter) => void;
  onPushMember: (memberId: string) => void;
  onPopMember: () => void;
  onOpenNewMemberSheet: () => void;
  onOpenEditMemberSheet: (memberId: string) => void;
  onOpenAdjustPointsSheet: (memberId: string) => void;
  onDeleteMember: (memberId: string) => void;
  onCopyText: (text: string, label: string) => void;
}

const SEGMENT_BADGE_LABELS: Partial<Record<MemberSegmentFilter, string>> = {
  regulars: 'Los de siempre (3+ visitas)',
  newcomers: 'Nuevos (menos de 3 visitas)',
  at_risk: 'En riesgo (14+ días sin volver)',
};

export function MembersView({
  state,
  onExportCsv,
  pushedMemberId,
  segmentFilter,
  onChangeSegmentFilter,
  onPushMember,
  onPopMember,
  onOpenNewMemberSheet,
  onOpenEditMemberSheet,
  onOpenAdjustPointsSheet,
  onDeleteMember,
  onCopyText,
}: MembersViewProps) {
  const { features, limits } = getPlanDetails(state.config.plan);
  const atCapacity = limits.members !== null && state.members.length >= limits.members;
  const [search, setSearch] = useState('');
  const [desktopSelectedId, setDesktopSelectedId] = useState<string>(
    state.members[0]?.id ?? '',
  );
  const [templateId, setTemplateId] = useState<WhatsAppTemplate['id']>('near_reward');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const segments = computeMemberSegments(state.members);
  const regularsSet = new Set(segments.regulars.map((m) => m.id));
  const newcomersSet = new Set(segments.newcomers.map((m) => m.id));
  const atRiskSet = new Set(segments.atRisk.map((m) => m.id));

  const earned = React.useMemo(() => purchasePoints(state.transactions), [state.transactions]);
  const memberLevel = (id: string) => levelProgress(earned.get(id) ?? 0, state.config.plan).level;
  const published = publishedRewards(state.rewards);
  const eligible = (id: string) => {
    const claimed = claimedLevels(state, id);
    const level = memberLevel(id);
    if (claimed.has(level) || highestReached(state.transactions, id) > level) return [];
    return published.filter(r => r.minimumLevel === level);
  };
  const filtered = state.members.filter((m) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.code.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q);
    if (!matchesSearch) return false;

    if (segmentFilter === 'checked_in') return m.checkedIn;
    if (segmentFilter === 'whatsapp') return !features.whatsApp || m.whatsappOptIn;
    if (segmentFilter === 'near_reward') {
      const progress = getNextRewardProgress(m.points, eligible(m.id));
      return Boolean(progress.targetReward) && (progress.unlockedCount > 0 || progress.pointsMissing <= 10);
    }
    if (segmentFilter === 'regulars') return regularsSet.has(m.id);
    if (segmentFilter === 'newcomers') return newcomersSet.has(m.id);
    if (segmentFilter === 'at_risk') return atRiskSet.has(m.id);
    return true;
  });

  const activeMember: Member | undefined =
    state.members.find((m) => m.id === (pushedMemberId ?? desktopSelectedId)) ??
    filtered[0] ??
    state.members[0];

  const renderDetailContent = (member: Member, showBack: boolean) => {
    const activeTemplate =
      WHATSAPP_TEMPLATES.find((t) => t.id === templateId) ?? WHATSAPP_TEMPLATES[0];
    const renderedMessage = renderWhatsAppTemplate(
      activeTemplate.body,
      member,
      state.config,
      eligible(member.id),
    );
    const waHref = `https://wa.me/${sanitizePhoneForWhatsApp(
      member.phone,
    )}?text=${encodeURIComponent(renderedMessage)}`;
    const progress = getNextRewardProgress(member.points, eligible(member.id));

    return (
      <div className="space-y-4">
        {showBack && (
          <button
            type="button"
            onClick={() => {
              setConfirmDeleteId(null);
              onPopMember();
            }}
            className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Clientes
          </button>
        )}

        <div className="surface-content space-y-5 rounded-[24px] p-5">
          {/* Header summary */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="brand-fill flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold">
                {member.avatarUrl ? (
                  <img
                    src={member.avatarUrl}
                    alt={member.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  member.name
                    .split(/\s+/)
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()
                )}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-[18px] font-bold tracking-tight text-[#111113]">
                  {member.name}
                </h2>
                <p className="text-[12px] text-[#6e6e73] tabular-nums">
                  <span>Nivel {memberLevel(member.id)} · {rankName(memberLevel(member.id))} · {earned.get(member.id) ?? 0} XP · </span><span className="whitespace-nowrap font-mono">{member.code}</span>
                  {(member.phone || member.email) && (
                    <>
                      <span className="mx-1.5 hidden sm:inline">·</span>
                      <span className="block truncate sm:inline">
                        {member.phone || member.email}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onCopyText(
                  buildCardUrl(
                    state.config.qrBaseUrl,
                    member.code,
                    state.config.businessId,
                  ),
                  'Enlace de tarjeta QR',
                )
              }
              title="Copiar enlace de la tarjeta QR del cliente"
              className="btn-secondary inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              Copiar QR
            </button>
          </div>

          {/* Numeric stats */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="surface-inset rounded-[14px] p-3 text-center">
              <p className="text-[18px] font-bold text-[#111113] tabular-nums">
                {member.points}
              </p>
              <p className="text-[11px] text-[#6e6e73]">Puntos</p>
            </div>
            <div className="surface-inset rounded-[14px] p-3 text-center">
              <p className="text-[18px] font-bold text-[#111113] tabular-nums">
                {member.visits}
              </p>
              <p className="text-[11px] text-[#6e6e73]">Visitas</p>
            </div>
            <div className="surface-inset rounded-[14px] p-3 text-center">
              <p className="text-[15px] font-bold text-[#111113] tabular-nums">
                {formatCurrency(member.totalSpent, state.config.currencySymbol)}
              </p>
              <p className="text-[11px] text-[#6e6e73]">Gastado</p>
            </div>
          </div>

          <p className="text-[12px] text-[#6e6e73]">
            Última visita {formatRelativeDate(member.lastVisitAt)} ·{' '}
            {progress.unlockedCount > 0
              ? `${progress.unlockedCount} ${
                  progress.unlockedCount === 1 ? 'premio listo' : 'premios listos'
                }`
              : `Faltan ${progress.pointsMissing} pts para el próximo premio`}
          </p>

          {/* Action buttons opening native BottomSheets */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenEditMemberSheet(member.id)}
              className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[14px] text-[13px] font-semibold"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Editar datos
            </button>
            <button
              type="button"
              onClick={() => onOpenAdjustPointsSheet(member.id)}
              className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[14px] text-[13px] font-semibold"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Ajustar pts
            </button>
          </div>
        </div>

        {/* WhatsApp Templates */}
        <div className="surface-content space-y-3.5 rounded-[24px] p-5">
          {features.whatsApp && <>
          <h3 className="text-[14px] font-semibold text-[#111113]">
            Aviso por WhatsApp
          </h3>

          <div className="grid grid-cols-2 gap-2">
            {WHATSAPP_TEMPLATES.map((tpl) => {
              const active = templateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplateId(tpl.id)}
                  className={`min-h-[52px] cursor-pointer rounded-[14px] px-3 py-2 text-left text-xs transition-all ${
                    active
                      ? 'threeui-btn threeui-btn--active'
                      : 'btn-secondary'
                  }`}
                >
                  <span className="block font-semibold">{tpl.title}</span>
                  <span
                    className={`block text-[10px] ${
                      active ? 'opacity-80' : 'text-[#5c5c61]'
                    }`}
                  >
                    {tpl.timing}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="surface-inset rounded-[16px] p-3.5 text-[13px] leading-relaxed text-[#1d1d1f]">
            {renderedMessage}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onCopyText(renderedMessage, 'Mensaje')}
              className="btn-secondary inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[14px] text-[13px] font-semibold"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copiar
            </button>
            {member.phone && member.whatsappOptIn && (
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="btn-ink inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-[14px] text-[13px] font-semibold"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <ThreeUIAnimatedText text="WhatsApp" />
              </a>
            )}
          </div>
          </>}

          <button
            type="button"
            onClick={() =>
              onCopyText(
                buildCardUrl(
                  state.config.qrBaseUrl,
                  member.code,
                  state.config.businessId,
                ),
                'Enlace QR',
              )
            }
            className="btn-inactive-hover min-h-[44px] w-full cursor-pointer rounded-[12px] text-center text-[12px] font-semibold text-[#111113]"
          >
            Copiar enlace de tarjeta ({member.code})
          </button>
        </div>

        {/* Danger Zone */}
        <div className="surface-content rounded-[22px] p-4">
          {confirmDeleteId === member.id ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-red-700">¿Eliminar cliente?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMember(member.id);
                    setConfirmDeleteId(null);
                    onPopMember();
                  }}
                  className="min-h-[42px] cursor-pointer rounded-[10px] bg-red-700 px-3.5 text-xs font-semibold text-white"
                >
                  Sí, eliminar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="btn-secondary min-h-[42px] cursor-pointer rounded-[10px] px-3 text-xs font-semibold"
                >
                  No
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(member.id)}
              className="btn-inactive-hover flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] text-[13px] font-semibold text-red-700"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Eliminar cliente
            </button>
          )}
        </div>
      </div>
    );
  };

  // Mobile Push Stack Detail Screen (SwiftUI NavigationStack behavior)
  if (pushedMemberId) {
    const pushedMember = state.members.find((m) => m.id === pushedMemberId);
    if (pushedMember) {
      return (
        <div className="push-enter lg:hidden">
          {renderDetailContent(pushedMember, true)}
        </div>
      );
    }
  }

  return (
    <div className="space-y-5">
      {/* Large Title Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-0.5">
        <div>
          <p className="text-[12px] font-medium text-[#6e6e73] tabular-nums">
            {state.members.length}{limits.members !== null ? ` de ${limits.members}` : ''} registrados
            {features.whatsApp && ` · ${state.members.filter((m) => m.whatsappOptIn).length} con WhatsApp`}
          </p>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#111113] sm:text-[32px]">
            Clientes
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {onExportCsv && <button
            type="button"
            onClick={() => void onExportCsv()}
            aria-label="Exportar clientes en CSV"
            className="btn-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">CSV</span>
          </button>}

          {/* SINGLE ThreeUI glossy primary CTA */}
          <button
            type="button"
            onClick={onOpenNewMemberSheet}
            disabled={atCapacity}
            className="glass-tinted inline-flex min-h-[44px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <ThreeUIAnimatedText text="Nuevo" />
          </button>
        </div>
      </div>
      {atCapacity && <p className="text-sm text-zinc-700">Alcanzaste el límite de {limits.members} tarjetas. Puedes solicitar otro plan en Ajustes.</p>}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Directory List */}
        <ScrollReveal className="lg:col-span-7">
          <section className="space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <label htmlFor="members-search" className="sr-only">
                Buscar clientes
              </label>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c5c61]"
                aria-hidden="true"
              />
              <input
                id="members-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar nombre, código o teléfono"
                className="ios-input min-h-[44px] w-full rounded-[14px] pl-10 pr-4 text-[14px]"
              />
            </div>

            <div className="sm:w-[300px]">
              <GlassSegmentedControl
                ariaLabel="Filtrar clientes"
                size="sm"
                fullWidth
                value={
                  segmentFilter === 'checked_in' ||
                  segmentFilter === 'near_reward' ||
                  (features.whatsApp && segmentFilter === 'whatsapp')
                    ? segmentFilter
                    : 'all'
                }
                onChange={(val) => onChangeSegmentFilter(val)}
                options={[
                  { id: 'all', label: 'Todos' },
                  { id: 'checked_in', label: 'Caja' },
                  { id: 'near_reward', label: 'Cerca' },
                  ...(features.whatsApp ? [{ id: 'whatsapp' as const, label: 'WhatsApp' }] : []),
                ]}
              />
            </div>
          </div>

          {SEGMENT_BADGE_LABELS[segmentFilter] && (
            <div className="accent-tint-pill flex items-center justify-between gap-2 rounded-[14px] px-3.5 py-2 text-[12.5px] font-semibold">
              <span>Mostrando: {SEGMENT_BADGE_LABELS[segmentFilter]}</span>
              <button
                type="button"
                onClick={() => onChangeSegmentFilter('all')}
                className="cursor-pointer rounded-full bg-white/80 px-2.5 py-1 text-[11.5px] font-semibold text-[#111113] transition-colors hover:bg-white"
              >
                Ver todos
              </button>
            </div>
          )}

          <div className="surface-content overflow-hidden rounded-[22px]">
            {filtered.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[#6e6e73]">
                No hay clientes que coincidan con este filtro.
              </p>
            ) : (
              <ul className="divide-y divide-black/[0.075]">
                {filtered.map((m) => {
                  const isSelected = activeMember?.id === m.id;
                  const progress = getNextRewardProgress(m.points, eligible(m.id));
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setDesktopSelectedId(m.id);
                          setConfirmDeleteId(null);
                          if (window.innerWidth < 1024) {
                            onPushMember(m.id);
                          }
                        }}
                        className={`surface-row flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                          isSelected ? 'lg:bg-black/[0.04]' : ''
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold ${
                              m.checkedIn
                                ? 'brand-fill'
                                : 'bg-black/[0.06] text-[#3a3a3c]'
                            }`}
                          >
                            {m.avatarUrl ? (
                              <img
                                src={m.avatarUrl}
                                alt={m.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              m.name
                                .split(/\s+/)
                                .map((n) => n[0])
                                .slice(0, 2)
                                .join('')
                                .toUpperCase()
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold text-[#111113]">
                              {m.name}
                            </p>
                            <p className="truncate text-[12px] text-[#6e6e73] tabular-nums">
                              {m.checkedIn
                                ? 'En la caja'
                                : progress.unlockedCount > 0
                                ? `${progress.unlockedCount} ${
                                    progress.unlockedCount === 1
                                      ? 'premio listo'
                                      : 'premios listos'
                                  }`
                                : `Faltan ${progress.pointsMissing} pts`}{' '}
                              · {m.visits} vis.
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-[15px] font-bold text-[#111113] tabular-nums">
                            {m.points}
                          </span>
                          <ChevronRight className="h-4 w-4 text-[#c7c7cc]" aria-hidden="true" />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          </section>
        </ScrollReveal>

        {/* Desktop Split Detail Pane (hidden on mobile where push navigation handles detail) */}
        <ScrollReveal delayMs={70} className="hidden lg:col-span-5 lg:block">
          <aside>
            {activeMember ? (
              renderDetailContent(activeMember, false)
            ) : (
              <div className="surface-content rounded-[24px] p-8 text-center text-sm text-[#6e6e73]">
                Selecciona o registra un cliente.
              </div>
            )}
          </aside>
        </ScrollReveal>
      </div>
    </div>
  );
}
