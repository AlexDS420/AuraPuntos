import { useState } from 'react';
import { Gift } from 'lucide-react';
import type { Reward } from '../types/loyalty';

interface RewardCardProps {
  reward: Reward;
  memberLevel: number;
  memberPoints: number;
  hasPending: boolean;
  requestingReward?: string;
  onRequest: (rewardId: string) => void;
}

export function RewardCard({
  reward,
  memberLevel,
  memberPoints,
  hasPending,
  requestingReward,
  onRequest,
}: RewardCardProps) {
  const [failedImage, setFailedImage] = useState<string>();
  const missing = Math.max(0, reward.pointsCost - memberPoints);
  const locked = memberLevel !== (reward.minimumLevel ?? 1);
  const canRequest = !locked && !hasPending && !missing && !requestingReward;
  const progress = hasPending ? reward.pointsCost : Math.min(memberPoints, reward.pointsCost);
  const label = requestingReward === reward.id
    ? 'Solicitando…'
    : hasPending ? 'En espera de caja'
    : memberLevel > (reward.minimumLevel ?? 1) ? 'Elección vencida'
    : locked ? `Requiere nivel ${reward.minimumLevel}`
    : missing ? missing === 1 ? 'Falta 1 punto' : `Faltan ${missing} puntos`
    : 'Solicitar premio';

  return (
    <article className="surface-content group flex h-full flex-row items-start overflow-hidden md:flex-col md:items-stretch rounded-[22px]">
      <div className="relative mt-4 ml-3 grid size-14 shrink-0 rounded-2xl md:m-0 md:aspect-[4/3] md:h-auto md:w-full md:rounded-none place-items-center overflow-hidden bg-[var(--control)]">
        {reward.imageUrl && reward.imageUrl !== failedImage ? (
          <img
            src={reward.imageUrl}
            width="480"
            height="360"
            loading="lazy"
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setFailedImage(reward.imageUrl)}
            className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
          />
        ) : (
          <span className="grid size-12 place-items-center rounded-full bg-[var(--panel)] text-[var(--brand)] shadow-sm">
            <Gift className="size-5" aria-hidden="true" />
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-[12px] font-medium text-[var(--muted)]">
          <span className="truncate">Nivel {reward.minimumLevel ?? 1}</span>
          <span className="shrink-0 font-mono font-semibold text-[var(--ink)] tabular-nums">
            {reward.pointsCost} pts
          </span>
        </div>
        <h4 className="mt-1 text-base leading-snug text-[var(--ink)]">{reward.name}</h4>
        <p className="mt-1 mb-4 text-[13px] leading-relaxed text-[var(--muted)]">
          {reward.description}
        </p>

        <div className="mt-auto space-y-4">
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--line)]"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={reward.pointsCost}
            aria-label={`Progreso para ${reward.name}`}
          >
            <div
              className="h-full rounded-full bg-[var(--brand)] origin-left motion-safe:transition-transform motion-safe:duration-300"
              style={{ transform: `scaleX(${progress / reward.pointsCost})` }}
            />
          </div>
          <button
            type="button"
            disabled={!canRequest}
            aria-label={`${label} · ${reward.name}`}
            onClick={() => onRequest(reward.id)}
            className={canRequest ? 'ap-auth-next w-full' : 'ap-auth-back w-full'}
          >
            {label}
          </button>
        </div>
      </div>
    </article>
  );
}
