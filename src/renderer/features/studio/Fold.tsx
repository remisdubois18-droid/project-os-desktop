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

/**
 * Rangs ouverts après un changement de la liste : l'élément ouvert est suivi où qu'il aille (monté, descendu, retrait d'un autre, geste
 * annulé). Ouvert au moment où il est ajouté, il a un rang que la liste d'avant n'avait pas : il reste ouvert. Modifié sur place, il est un nouvel objet au même rang : il reste ouvert. Introuvable : replié, jamais un voisin à sa place.
 */
export function followOpen<T>(before: readonly T[], after: readonly T[], ranks: readonly number[]): number[] {
  return ranks.flatMap((r) => {
    if (r >= before.length) return r < after.length ? [r] : [];
    const at = after.indexOf(before[r]!);
    if (at >= 0) return [at];
    return before.length === after.length && !before.includes(after[r]!) ? [r] : [];
  });
}

/** Blocs ouverts d'une liste, repliés au départ. */
export function useFolds<T>(list: readonly T[]) {
  const [state, setState] = useState<{ list: readonly T[]; ranks: readonly number[] }>({ list, ranks: [] });
  let { ranks } = state;
  if (list.length !== state.list.length || list.some((x, i) => x !== state.list[i])) {
    ranks = followOpen(state.list, list, ranks);
    setState({ list, ranks });
  }
  return {
    isOpen: (rank: number) => ranks.includes(rank),
    toggle: (rank: number, open: boolean) => setState((s) => (s.ranks.includes(rank) === open ? s : { ...s, ranks: open ? [...s.ranks, rank] : s.ranks.filter((x) => x !== rank) })),
  };
}
