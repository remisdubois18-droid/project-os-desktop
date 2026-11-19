/**
 * Modèle d'écran de la feuille de temps (BAO-4, UC-18) — fonctions pures, sans appel ni horloge : ce que la personne a tapé dans la
 * grille, les cases à enregistrer (seulement celles qui changent), les totaux affichés. Le serveur décide et calcule tout le reste.
 */
import type { TimesheetCell, TimesheetWeek, TimesheetWeekRow } from '../../../core/contracts/api/timesheets';
import { roundAmount } from '../../../core/finance/format';
import { TIME_QUANTITY_MAX } from '../../../core/timesheets';

/** Ce que la personne a tapé, par case (`élément|jour`) ; une case absente garde la valeur enregistrée. */
export type Draft = ReadonlyMap<string, string>;

export const cellKey = (itemId: string, day: string): string => `${itemId}|${day}`;

/** Texte d'une case → quantité ; vide : `null` (aucun temps) ; texte qui n'est pas un nombre positif ou nul borné : `'invalid'`. */
export function parseQuantity(text: string): number | null | 'invalid' {
  const t = text.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return 'invalid';
  const n = Number(t);
  return Number.isFinite(n) && n <= TIME_QUANTITY_MAX ? roundAmount(n) : 'invalid';
}

/** Quantité enregistrée → texte de la case (virgule décimale) ; aucune : vide. */
export function quantityText(q: number | null | undefined): string {
  return q === null || q === undefined || q === 0 ? '' : String(roundAmount(q)).replace('.', ',');
}

const saved = (row: Pick<TimesheetWeekRow, 'cells'>, day: string): number | null => row.cells.find((c: TimesheetCell) => c.day === day)?.quantity ?? null;

/** Texte affiché d'une case : ce qui a été tapé, sinon la valeur enregistrée. */
export function cellText(row: TimesheetWeekRow, day: string, draft: Draft): string {
  return draft.get(cellKey(row.itemId, day)) ?? quantityText(saved(row, day));
}

/** Valeur comptée d'une case (une saisie invalide ne compte pas). */
function cellValue(row: TimesheetWeekRow, day: string, draft: Draft): number {
  const typed = draft.get(cellKey(row.itemId, day));
  if (typed === undefined) return saved(row, day) ?? 0;
  const q = parseQuantity(typed);
  return q === 'invalid' || q === null ? 0 : q;
}

export const rowTotal = (row: TimesheetWeekRow, days: readonly string[], draft: Draft): number => roundAmount(days.reduce((n, d) => n + cellValue(row, d, draft), 0));
export const dayTotal = (rows: readonly TimesheetWeekRow[], day: string, draft: Draft): number => roundAmount(rows.reduce((n, r) => n + cellValue(r, day, draft), 0));

export interface DraftChanges {
  /** Cases à enregistrer : seulement celles dont la valeur change (`null` retire le temps). */
  entries: { itemId: string; day: string; quantity: number | null }[];
  /** Cases dont le texte n'est pas un nombre admis. */
  invalid: string[];
}

/** Compare la saisie à la semaine enregistrée : rien n'est envoyé pour une case inchangée (0 et vide valent « aucun temps »). */
export function draftChanges(week: Pick<TimesheetWeek, 'rows' | 'days'>, draft: Draft): DraftChanges {
  const entries: DraftChanges['entries'] = [];
  const invalid: string[] = [];
  for (const row of week.rows) {
    for (const day of week.days) {
      const key = cellKey(row.itemId, day);
      const typed = draft.get(key);
      if (typed === undefined) continue;
      const q = parseQuantity(typed);
      if (q === 'invalid') {
        invalid.push(key);
        continue;
      }
      const next = q === null || q === 0 ? null : q;
      if (next !== saved(row, day)) entries.push({ itemId: row.itemId, day, quantity: next });
    }
  }
  return { entries, invalid };
}

/** Écart dit en toutes lettres, jamais par la seule couleur : « + 1 (au-delà du prévu) », « − 6 (en deçà du prévu) », « 0 ». */
export function varianceText(variance: number | null, format: (n: number) => string): string {
  if (variance === null) return '—';
  if (variance === 0) return '0';
  return variance > 0 ? `+ ${format(variance)} (au-delà du prévu)` : `− ${format(-variance)} (en deçà du prévu)`;
}
