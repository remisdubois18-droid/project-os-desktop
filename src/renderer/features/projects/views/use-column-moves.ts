/**
 * D-373 (recette Windows du 16/12/2026) : déplacements de colonne au clavier ou au menu mis en file. Un appui arrivé avant
 * que le tableau ait relu le déplacement précédent se calculait sur l'ancien ordre et se perdait : chaque déplacement attend
 * le tableau relu (`latest`, renseigné à chaque rendu par l'écran) avant le suivant.
 */
import { useRef } from 'react';

export interface ColumnMovesLatest {
  /** Ordre des colonnes visibles du dernier rendu. */
  ids: readonly string[];
  /** Écriture en cours (l'écran refuse un autre geste). */
  busy: boolean;
  /** Déplacement d'une place, calculé sur l'ordre du dernier rendu ; `null` si réussi ou au bord, sinon la phrase d'échec.
   * `focus: false` : le focus reste où il est (fenêtre « Colonnes »). */
  move: (id: string, delta: -1 | 1, opts?: { focus?: boolean }) => Promise<string | null>;
}

export function useColumnMoves(): { latest: { current: ColumnMovesLatest | null }; moveByKey: (id: string, delta: -1 | 1, opts?: { focus?: boolean }) => Promise<boolean> } {
  const latest = useRef<ColumnMovesLatest | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** Attend que le tableau ait relu un autre ordre et ne soit plus occupé, 5 s au plus. */
  const settled = (before: readonly string[]) =>
    new Promise<void>((resolve) => {
      const until = Date.now() + 5_000;
      const look = () => {
        const l = latest.current;
        const changed = !!l && (l.ids.length !== before.length || l.ids.some((x, i) => x !== before[i]));
        if ((changed && !l.busy) || Date.now() > until) resolve();
        else window.setTimeout(look, 16);
      };
      look();
    });
  /** Vrai si le déplacement est écrit. Les boutons « Monter » / « Descendre » de la fenêtre « Colonnes » passent aussi par cette file
   * (D-383 : un deuxième appui pendant l'écriture du premier y était ignoré). */
  const moveByKey = (id: string, delta: -1 | 1, opts?: { focus?: boolean }): Promise<boolean> => {
    const run = async (): Promise<boolean> => {
      const l = latest.current;
      if (!l) return false;
      const before = l.ids;
      const atEdge = before.indexOf(id) === (delta < 0 ? 0 : before.length - 1);
      const failed = await l.move(id, delta, opts);
      // Déplacement écrit (et pas au bord) : le suivant attend l'ordre relu ; un échec ou le bord ne retient rien.
      if (failed !== null || atEdge) return false;
      await settled(before);
      return true;
    };
    const next = queue.current.then(run, run);
    queue.current = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };
  return { latest, moveByKey };
}
