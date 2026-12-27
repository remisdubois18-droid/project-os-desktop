/**
 * Suite d'une liste courte, montrée sur place (audit du 27/12/2026, UX-02, D-641) : « … et 1 autre » était un texte qu'on ne pouvait
 * pas ouvrir. Le bouton reste à sa place une fois la liste ouverte : le focus n'est pas perdu, et le même bouton la replie.
 */
import { useState, type ReactNode } from 'react';
import { plural } from './text';

export function moreWords(hidden: number): string {
  return hidden === 1 ? 'Voir l’autre' : `Voir les ${plural(hidden, 'autre', 'autres')}`;
}

/** Lignes à montrer et, s'il en reste, la ligne du bouton. `what` : ce que la liste contient, pour les lecteurs d'écran. */
export function useMoreRows<T>(rows: readonly T[], max: number, what: string): { shown: readonly T[]; more: ReactNode } {
  const [open, setOpen] = useState(false);
  if (rows.length <= max) return { shown: rows, more: null };
  return {
    shown: open ? rows : rows.slice(0, max),
    more: (
      <li className="more-rows">
        <button type="button" className="link-button small" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? 'Réduire la liste' : moreWords(rows.length - max)}
          <span className="sr-only"> ({what})</span>
        </button>
      </li>
    ),
  };
}

/** Même suite, posée dans une liste déjà ouverte (`ul`) : pour une carte qui rend tôt selon ses données. */
export function MoreRows<T>({ rows, max, what, line }: { rows: readonly T[]; max: number; what: string; line: (row: T, index: number) => ReactNode }) {
  const { shown, more } = useMoreRows(rows, max, what);
  return (
    <>
      {shown.map(line)}
      {more}
    </>
  );
}
