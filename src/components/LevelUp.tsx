import { useEffect, useMemo, useState } from 'react';
import { Sparkle } from 'lucide-react';
import type { Transaction } from '../types/loyalty';
import { rankName } from '../utils/rewardLevels';
import { BottomSheet } from './BottomSheet';
import './LevelUp.css';

interface LevelUpProps {
  transactions: Transaction[];
  businessId: string;
  memberId: string;
  level: number;
  paused: boolean;
  onView: () => void;
}

export function LevelUp({ transactions, businessId, memberId, level, paused, onView }: LevelUpProps) {
  const storageKey = 'aura:ascensos:' + JSON.stringify([businessId, memberId]);
  const [seen, setSeen] = useState<string[]>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      if (Array.isArray(value)) return value;
    } catch { /* Private browsing may block storage. */ }
    return [];
  });
  const announcements = useMemo(() => transactions.slice().reverse().flatMap(tx =>
    tx.memberId === memberId && tx.type === 'earn' && !tx.reversedById
      ? (tx.levelUps ?? []).filter(n => n <= level).map(n => ({ id: tx.id + ':' + n, n }))
      : []
  ), [transactions, memberId, level]);
  const pending = announcements.filter(a => !seen.includes(a.id));
  const current = paused ? undefined : pending[0];

  // Record only the ascension being displayed, so refreshing mid-sequence
  // still shows subsequent ranks without replaying this one.
  useEffect(() => {
    if (!current) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify([...seen, current.id]));
    } catch { /* In-memory dismissal remains available. */ }
  }, [storageKey, current, seen]);

  if (!current) return null;
  const dismiss = () => setSeen(previous => [...previous, current.id]);
  const more = pending.length > 1;
  return (
    <BottomSheet key={current.id} open title={`Nivel ${current.n} · ${rankName(current.n)}`} onClose={dismiss}>
      <div className="rank-up">
        <div className="rank-art" aria-hidden="true">
          <div className="rank-orbit"><Sparkle /><Sparkle /></div>
          <div className="rank-medal">{current.n}</div>
        </div>
        <h3>¡Felicidades, subiste de nivel!</h3>
        <p role="status">
          {current.n === level
            ? `Ahora eres ${rankName(level)}. Conservas tus puntos para elegir un premio de este nivel.`
            : `Alcanzaste el rango ${rankName(current.n)} y seguiste avanzando. Solo puedes elegir en tu nivel actual.`}
        </p>
        <button className="ap-auth-next w-full" type="button" onClick={() => {
          dismiss();
          if (!more) requestAnimationFrame(onView);
        }}>{more ? 'Ver siguiente ascenso' : 'Ver mi nivel'}</button>
      </div>
    </BottomSheet>
  );
}
