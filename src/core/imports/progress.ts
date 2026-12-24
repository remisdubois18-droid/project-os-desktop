/**
 * Avancement réel et référence repris d'un planning importé (D-337, suite de D-333 ; UC-06, UC-16, UC-19) : noyau pur, sans base ni horloge (le jour
 * du poste est un paramètre). Appelé par `plan.ts` quand le réglage `keepProgress` est vrai ; sans lui, rien ne change (ni le plan ni l'empreinte).
 *
 * Colonnes lues par leur libellé (`MSPDI_TASK_HEADERS`, `MPX_TASK_FIELDS` 44 et 56 à 59) : « % achevé », « Début réel », « Fin réelle », « Début de
 * référence », « Fin de référence », et « Récapitulative » (une tâche récapitulative n'a pas d'avancement propre : il se calcule, comme dans Microsoft
 * Project et dans Project OS).
 *
 * Règles :
 * - avancement d'une ligne créée : écrit s'il n'est pas vide ; d'une ligne rapprochée : écrit s'il diffère de celui de l'élément (changement
 *   « Avancement » montré dans l'aperçu ; une ligne inchangée devient alors une mise à jour) ;
 * - pourcentage lu comme Microsoft Project l'écrit (nombre de 0 à 100, « % » permis), arrondi à l'entier ; une fin réelle sans pourcentage vaut 100 %
 *   (`suggestProgress`) ; le reste est contrôlé par les règles du noyau (`checkProgress`) au jour du poste : un avancement refusé n'est **pas repris**,
 *   la ligne est importée sans lui avec un avertissement qui dit pourquoi (jamais corrigé en silence) ;
 * - dates réelles remplies par notre export sur une tâche terminée (`exportedProgress`) et laissées telles quelles : personne ne les a saisies, elles ne
 *   sont jamais écrites. Dans le projet d'origine il n'y a rien à dire ; ailleurs, un avertissement le dit ;
 * - référence : début et fin de référence de chaque ligne gardée (créée, mise à jour, inchangée) ; une seule date sert aux deux ; dates inversées
 *   remises dans l'ordre (comme `planningSpan`).
 */
import type { ImportRowPreview } from '../contracts/api/imports';
import type { Item } from '../contracts/entities';
import { checkProgress, progressOf, suggestProgress, type ActualProgress } from '../domain/actual-progress';
import { formatDateFr, isIsoDate } from '../domain/dates';
import type { CsvTable } from './csv';
import { actualDates } from './planning-return';

export const PERCENT_HEADER = '% achevé';
export const ACTUAL_START_HEADER = 'Début réel';
export const ACTUAL_END_HEADER = 'Fin réelle';
export const BASELINE_START_HEADER = 'Début de référence';
export const BASELINE_END_HEADER = 'Fin de référence';
export const SUMMARY_HEADER = 'Récapitulative';

/** Libellé du changement montré dans l'aperçu d'une mise à jour. */
export const PROGRESS_CHANGE_LABEL = 'Avancement';
export const progressNotTaken = (why: string): string => `Avancement non repris : ${why}`;

/** Date lue : vide → `null` ; une vraie date de 2000 à 2999 → elle-même ; autre chose → `undefined` (illisible, signalé). */
const iso = (v: string | undefined): string | null | undefined => {
  const t = (v ?? '').trim();
  if (t === '') return null;
  return isIsoDate(t) && t >= '2000-01-01' && t <= '2999-12-31' ? t : undefined;
};
const unreadableDate = (label: string, v: string | undefined) => `la date « ${(v ?? '').trim().slice(0, 20)} » de la colonne « ${label} » n’est pas une date lisible (2000 à 2999).`;

/** Texte d'un avancement : « 40 %, début réel 04/01/2027 » ; « — » sans rien. */
export function progressText(p: ActualProgress): string {
  if (p.percentComplete === 0 && p.actualStart === null && p.actualEnd === null) return '—';
  return [`${p.percentComplete} %`, p.actualStart ? `début réel ${formatDateFr(p.actualStart)}` : null, p.actualEnd ? `fin réelle ${formatDateFr(p.actualEnd)}` : null].filter(Boolean).join(', ');
}

/** Lignes de la table qui portent l'avancement ou la référence ; `null` : la table n'en a aucune colonne. */
export function progressColumns(table: Pick<CsvTable, 'headers'>): { percent: number; start: number; end: number; bStart: number; bEnd: number; summary: number } | null {
  const at = (h: string) => table.headers.indexOf(h);
  const c = { percent: at(PERCENT_HEADER), start: at(ACTUAL_START_HEADER), end: at(ACTUAL_END_HEADER), bStart: at(BASELINE_START_HEADER), bEnd: at(BASELINE_END_HEADER), summary: at(SUMMARY_HEADER) };
  return c.percent < 0 && c.start < 0 && c.end < 0 && c.bStart < 0 && c.bEnd < 0 ? null : c;
}

/**
 * Avancement lu d'une ligne ; `null` : rien à reprendre (tâche récapitulative, ou cellules d'avancement absentes ou toutes vides : une ligne vide
 * n'efface jamais l'avancement déjà saisi) ; `{ why }` : pourcentage ou date illisible.
 */
export function readProgressCells(cells: readonly string[], c: NonNullable<ReturnType<typeof progressColumns>>): ActualProgress | null | { why: string } {
  if (c.summary >= 0 && /^(oui|yes|1|true)$/i.test((cells[c.summary] ?? '').trim())) return null;
  const cell = (i: number) => (i >= 0 ? (cells[i] ?? '').trim() : '');
  if (cell(c.percent) === '' && cell(c.start) === '' && cell(c.end) === '') return null;
  const raw = cell(c.percent).replace(/\s*%$/, '').replace(',', '.');
  const n = raw === '' ? 0 : Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 100) return { why: `le pourcentage achevé « ${raw.slice(0, 20)} » n’est pas un nombre de 0 à 100.` };
  const actualStart = iso(cell(c.start));
  if (actualStart === undefined) return { why: unreadableDate(ACTUAL_START_HEADER, cell(c.start)) };
  const actualEnd = iso(cell(c.end));
  if (actualEnd === undefined) return { why: unreadableDate(ACTUAL_END_HEADER, cell(c.end)) };
  const read: ActualProgress = { percentComplete: Math.round(n), actualStart, actualEnd };
  // Fin réelle sans pourcentage : 100 % (comme Microsoft Project) ; rien d'autre n'est proposé (aucune date inventée).
  return suggestProgress(read, null, '9999-12-31');
}

type Row = ImportRowPreview & { progress?: ActualProgress; reference?: { start: string; end: string }; parentIndex?: number };

/**
 * Pose `progress` et `reference` sur chaque ligne (création, mise à jour, inchangée) ; une ligne inchangée dont l'avancement diffère devient une mise à
 * jour. `current(id)` : l'élément rapproché. Rend le nombre de lignes qui portent une référence.
 */
export function assignProgress(rows: Row[], table: CsvTable, current: (itemId: string) => Item | undefined, today: string, hasChildren: (itemId: string) => boolean = () => false): number {
  const c = progressColumns(table);
  if (!c) return 0;
  let referenceRows = 0;
  // Lignes qui deviennent parentes par l'import (BAO-2) : leur avancement se calcule, comme celui d'un élément qui a déjà des sous-éléments.
  const plannedParents = new Set(rows.flatMap((r) => (r.parentIndex === undefined ? [] : [r.parentIndex])));
  rows.forEach((row, i) => {
    delete row.progress;
    delete row.reference;
    if (row.status !== 'create' && row.status !== 'update' && row.status !== 'unchanged') return;
    const cells = table.rows[i]!.cells;
    // Date de référence illisible : ignorée (comme une cellule vide ; la ligne n'a alors pas de référence si les deux le sont).
    const bs = (c.bStart >= 0 ? iso(cells[c.bStart]) : null) ?? null;
    const be = (c.bEnd >= 0 ? iso(cells[c.bEnd]) : null) ?? null;
    if (bs || be) {
      const s = bs ?? be!;
      const e = be ?? bs!;
      row.reference = s <= e ? { start: s, end: e } : { start: e, end: s };
      referenceRows += 1;
    }
    const read = readProgressCells(cells, c);
    if (read === null) return;
    const warn = (message: string) => {
      row.warningDetails.push({ code: 'method_rule', message });
      row.warnings = row.warningDetails.map((w) => w.message);
    };
    if ('why' in read) return warn(progressNotTaken(read.why));
    const matched = row.status === 'create' ? undefined : row.match?.itemId;
    const origin = table.planningOrigins?.[i];
    if (origin?.filledActuals === actualDates(read.actualStart, read.actualEnd)) {
      if (matched !== origin.id) warn(progressNotTaken('la tâche était terminée dans Project OS sans dates réelles saisies ; le fichier porte ses dates prévues.'));
      return;
    }
    if (plannedParents.has(i) || (matched !== undefined && hasChildren(matched))) {
      return warn(progressNotTaken('cette tâche a des sous-tâches : son avancement se calcule depuis elles.'));
    }
    const verdict = checkProgress(read, today);
    if (!verdict.ok) return warn(progressNotTaken(verdict.message));
    const item = row.status === 'create' ? undefined : row.match ? current(row.match.itemId) : undefined;
    const before = progressOf(item ?? {});
    const same = before.percentComplete === read.percentComplete && before.actualStart === read.actualStart && before.actualEnd === read.actualEnd;
    if (same) return;
    row.progress = read;
    if (row.status !== 'create') {
      row.changes.push({ label: PROGRESS_CHANGE_LABEL, before: progressText(before), after: progressText(read) });
      if (row.status === 'unchanged') {
        row.status = 'update';
        row.decision = 'update';
      }
    }
  });
  return referenceRows;
}
