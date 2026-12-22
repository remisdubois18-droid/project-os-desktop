/**
 * Bloc repliable des réglages avancés (V-18, audit du 21/12/2026) : une fiche montre d'abord une ligne par passage, par contrôle ou par
 * groupe de réglages ; un clic ouvre celui qu'on veut modifier. Le contenu reste dans la page : un problème de la méthode mène toujours à
 * son champ, qui s'ouvre tout seul (`focus.ts`).
 */
import { useState, type ReactNode } from 'react';
import { FoldAlerts } from '../../components/fold-alerts';

export function Fold({
  title,
  detail,
  alerts = 0,
  open,
  onToggle,
  children,
}: {
  title: ReactNode;
  /** Ce que contient le bloc, en quelques mots. */
  detail?: string | undefined;
  /** V-19 : points à corriger dans le bloc, dits sur sa ligne de titre. */
  alerts?: number;
  /** Ouverture suivie par l'écran (`useFolds`) ; sans elle, le bloc la garde lui-même, replié au départ. */
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details className="studio-details studio-fold" {...(onToggle ? { open: open === true, onToggle: (e) => e.target === e.currentTarget && onToggle(e.currentTarget.open) } : {})}>
      <summary>
        {title}
        {detail && <span className="muted small"> · {detail}</span>}
        <FoldAlerts count={alerts} />
      </summary>
      {children}
    </details>
  );
}

/** Rangs ouverts d'une liste : ils suivent l'élément quand on le monte, le descend ou le retire. */
export function useFolds() {
  const [ranks, setRanks] = useState<readonly number[]>([]);
  return {
    isOpen: (rank: number) => ranks.includes(rank),
    toggle: (rank: number, open: boolean) => setRanks((r) => (r.includes(rank) === open ? r : open ? [...r, rank] : r.filter((x) => x !== rank))),
    moved: (rank: number, delta: number) => setRanks((r) => r.map((x) => (x === rank ? rank + delta : x === rank + delta ? rank : x))),
    removed: (rank: number) => setRanks((r) => r.filter((x) => x !== rank).map((x) => (x > rank ? x - 1 : x))),
  };
}
