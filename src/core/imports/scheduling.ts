/**
 * Contrainte de date et date limite reprises d'un planning Microsoft Project (D-559 ; UC-06, UC-16) : noyau pur. Codes du format XML de projet
 * (`ConstraintType` 0 à 7, `ConstraintDate`, `Deadline`), écrits par `mspdi-writer.ts` et lus par `mspdi.ts`.
 *
 * « Ne pas commencer avant » la date de début de la tâche n'est pas repris : Microsoft Project la pose seul dès qu'une date est saisie, et notre export
 * la pose sur chaque tâche pour la garder à sa place. La reprendre donnerait une contrainte à toutes les tâches.
 */
import type { ImportRowPreview } from '../contracts/api/imports';
import type { Item } from '../contracts/entities';
import { formatDateFr } from '../domain/dates';
import { halvesText, sameHalves, type DayHalves } from '../domain/day-halves';
import { checkScheduling, CONSTRAINT_LABELS, needsDate, schedulingOf, storedScheduling, type ConstraintType, type TaskConstraint, type TaskScheduling } from '../domain/task-constraint';
import { pausesText } from '../domain/task-pauses';
import type { CsvTable } from './csv';

/** Code du format → contrainte ; 0 (dès que possible) : aucune. */
const BY_CODE: readonly (ConstraintType | null)[] = [null, 'alap', 'mso', 'mfo', 'snet', 'snlt', 'fnet', 'fnlt'];
export const constraintCode = (type: ConstraintType): number => BY_CODE.indexOf(type);

export function constraintFromFile(code: string, date: string | null, start: string | null): TaskConstraint | null {
  const type = /^[0-7]$/.test(code) ? BY_CODE[Number(code)] : null;
  if (!type) return null;
  if (!needsDate(type)) return { type, date: null };
  if (date === null || (type === 'snet' && date === start)) return null;
  return { type, date };
}

export const SCHEDULING_CHANGE_LABEL = 'Dates imposées';
/** « Finir au plus tard le 12/03/2029, date limite le 15/03/2029 » ; « — » sans rien. */
export function schedulingText(s: TaskScheduling): string {
  const c = s.constraint;
  const parts = [c ? `${CONSTRAINT_LABELS[c.type]}${c.date ? ` ${formatDateFr(c.date)}` : ''}` : null, s.deadline ? `date limite le ${formatDateFr(s.deadline)}` : null, s.halves ? halvesText(s.halves) : null, s.pauses?.length ? pausesText(s.pauses) : null];
  return parts.filter(Boolean).join(', ') || '—';
}

const NONE: TaskScheduling = { constraint: null, deadline: null };
type Row = ImportRowPreview & { scheduling?: TaskScheduling; parentIndex?: number; point?: boolean; halves?: DayHalves };

/**
 * Pose `scheduling` sur chaque ligne qui change quelque chose. Une case vide du fichier n'efface jamais ce qui est déjà saisi. `heldAt(i)` : début que notre
 * export a posé en « Ne pas commencer avant » sur cette ligne ; une tâche repoussée dans Microsoft Project garde cette contrainte, que personne n'a choisie.
 * `dated(i)` : la ligne reprend les dates du fichier, donc aussi ses demi-journées (D-1368) ; des heures de journée entière effacent celles d'avant.
 */
export function assignScheduling(rows: Row[], table: CsvTable, current: (itemId: string) => Item | undefined, hasChildren: (itemId: string) => boolean, heldAt: (index: number) => string | null, dated: (index: number) => boolean = () => true): void {
  const read = table.planningScheduling;
  const times = table.planningHalves;
  if (!read && !times) return;
  const parents = new Set(rows.flatMap((r) => (r.parentIndex === undefined ? [] : [r.parentIndex])));
  rows.forEach((row, i) => {
    delete row.scheduling;
    const found = read?.[i] ?? NONE;
    if (row.status !== 'create' && row.status !== 'update' && row.status !== 'unchanged') return;
    const matched = row.status === 'create' ? undefined : row.match?.itemId;
    const item = matched === undefined ? undefined : current(matched);
    const before = schedulingOf(item ?? {});
    // Une tâche parente suit ses sous-tâches : elle garde une date limite, jamais une contrainte.
    const parent = parents.has(i) || (matched !== undefined && hasChildren(matched));
    const held = before.constraint === null && found.constraint?.type === 'snet' && found.constraint.date === heldAt(i);
    // Une tâche parente et un jalon n'ont pas de début l'après-midi ; un jalon repris comme une tâche tient sa journée.
    const told = parent || !dated(i) || (table.planningMarks?.[i]?.milestone && !row.point) ? null : (times?.[i] ?? null);
    if (told) row.halves = row.point ? { start: false, end: told.end } : told;
    const halves = sameHalves(row.halves ?? before.halves, before.halves) ? before.halves : row.halves;
    const pauses = parent || row.point || !dated(i) ? before.pauses : (found.pauses ?? before.pauses);
    const after: TaskScheduling = { constraint: parent || held ? before.constraint : (found.constraint ?? before.constraint), deadline: found.deadline ?? before.deadline, ...(halves ? { halves } : {}), ...(pauses?.length ? { pauses } : {}) };
    if (JSON.stringify(after) === JSON.stringify(before)) return;
    const verdict = checkScheduling(after);
    if (!verdict.ok) {
      row.warningDetails.push({ code: 'method_rule', message: `Dates imposées non reprises : ${verdict.message}` });
      row.warnings = row.warningDetails.map((w) => w.message);
      return;
    }
    row.scheduling = after;
    if (row.status === 'create') return;
    row.changes.push({ label: SCHEDULING_CHANGE_LABEL, before: schedulingText(before), after: schedulingText(storedScheduling(after)) });
    if (row.status === 'unchanged') {
      row.status = 'update';
      row.decision = 'update';
    }
  });
}
