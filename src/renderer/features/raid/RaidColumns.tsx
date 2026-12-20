/**
 * Colonnes des tableaux du RAID (audit du 18/12/2026, VIS-08, chantier C8) : au plus six colonnes visibles d'office, choisies par
 * ordre d'importance (référence, titre, état, colonnes clés de la section, personne, date, type, puis le reste). Les autres restent
 * dans le tableau, masquées, et s'affichent par « Colonnes… ». Le choix est gardé sur ce poste, par section (préférence d'affichage,
 * aucune donnée du projet).
 */
import { useState } from 'react';
import { plural } from '../../components/text';

/** Une colonne candidate : `prio` petit = plus important. */
export interface RaidColumn {
  head: string;
  prio: number;
}

/** Nombre de colonnes visibles d'office. */
export const RAID_VISIBLE_MAX = 6;

/** Index des colonnes visibles d'office : les `max` plus importantes (à égalité, l'ordre du tableau). */
export function defaultShown(cols: readonly RaidColumn[], max = RAID_VISIBLE_MAX): Set<number> {
  const order = cols.map((c, i) => ({ i, p: c.prio })).sort((a, b) => a.p - b.p || a.i - b.i);
  return new Set(order.slice(0, max).map((x) => x.i));
}

const KEY = 'raid.colonnes.';

function readChoice(section: string): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(KEY + section);
    const v: unknown = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' ? (v as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function writeChoice(section: string, choice: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(KEY + section, JSON.stringify(choice));
  } catch {
    /* Stockage du poste indisponible : le choix vaut pour cet affichage seulement. */
  }
}

/** Colonnes visibles d'une section : choix gardé sur le poste, sinon les six plus importantes. */
export function useRaidColumns(section: string, cols: readonly RaidColumn[]) {
  const [choice, setChoice] = useState<Record<string, boolean>>(() => (typeof window === 'undefined' ? {} : readChoice(section)));
  const base = defaultShown(cols);
  const shown = new Set(cols.map((_, i) => i).filter((i) => choice[cols[i]!.head] ?? base.has(i)));
  const toggle = (head: string, on: boolean) => {
    const next = { ...choice, [head]: on };
    setChoice(next);
    writeChoice(section, next);
  };
  const reset = () => {
    setChoice({});
    writeChoice(section, {});
  };
  return { shown, toggle, reset, changed: Object.keys(choice).length > 0 };
}

/** « Colonnes… » : liste repliée des colonnes à cocher, sous le titre de la section. */
export function RaidColumnsChoice({ section, cols, columns }: { section: string; cols: readonly RaidColumn[]; columns: ReturnType<typeof useRaidColumns> }) {
  const hidden = cols.length - columns.shown.size;
  if (cols.length <= RAID_VISIBLE_MAX && !columns.changed) return null;
  return (
    <details className="raid-columns" data-raid-colonnes={section}>
      <summary>Colonnes…{hidden > 0 ? ` (${plural(hidden, 'masquée', 'masquées')})` : ''}</summary>
      <fieldset>
        <legend className="sr-only">Colonnes affichées</legend>
        {cols.map((c, i) =>
          i < 2 ? null : (
            <label key={c.head} className="raid-check">
              <input type="checkbox" checked={columns.shown.has(i)} onChange={(e) => columns.toggle(c.head, e.target.checked)} /> {c.head}
            </label>
          ),
        )}
        {columns.changed && (
          <button type="button" className="link-button" onClick={columns.reset}>
            Revenir aux colonnes de départ
          </button>
        )}
      </fieldset>
    </details>
  );
}
