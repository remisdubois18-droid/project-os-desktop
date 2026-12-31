/**
 * Retour d'un planning que Project OS a écrit pour Microsoft Project (D-559 ; UC-06, UC-16) : noyau pur.
 *
 * L'export écrit sur chaque tâche deux champs texte personnalisés de Microsoft Project, gardés quand le planning y est modifié puis enregistré en XML :
 * la référence de l'élément, pour la personne, et son identifiant. L'identifiant est unique d'un projet à l'autre : le retrouver dans le projet prouve
 * que la tâche en vient. La référence seule ne le prouverait pas (chaque projet a son « A-1 »).
 *
 * L'export remplit aussi des dates que la fiche laisse vides : Microsoft Project veut un début et une fin. Au retour, seules les dates changées dans le
 * fichier sont reprises. Un quatrième champ garde le début posé en « Ne pas commencer avant », que personne n'a choisi. De même pour une tâche terminée sans dates réelles (`exportedProgress`) : un troisième champ garde celles que l'export a remplies.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { progressOf, shownPercent, suggestProgress, type ActualProgress } from '../domain/actual-progress';
import { dueKeyOf, startKeyOf } from '../domain/automation-dates';
import { isIsoDate } from '../domain/dates';
import { isMilestoneType } from '../domain/link-timing';
import { findType } from '../domain/method-model';
import type { TaskPause } from '../domain/task-pauses';
import { computeWbsRollups } from '../domain/wbs-rollup';
import { buildWbsTree } from '../domain/wbs-tree';
import { planningSpan } from '../domain/workday-spans';
import { pushTo } from '../domain/grouping';
import { normalizeLabel } from './convert';

/** Champs « Texte 1 » à « Texte 5 » des tâches (`PjCustomField` : pjCustomTaskText1 à pjCustomTaskText5). Relus par leur alias, jamais par leur numéro seul. */
export const PROJECT_OS_FIELDS = {
  ref: { fieldId: '188743731', name: 'Text1', alias: 'Référence Project OS' },
  id: { fieldId: '188743734', name: 'Text2', alias: 'Identifiant Project OS' },
  filledActuals: { fieldId: '188743737', name: 'Text3', alias: 'Dates réelles remplies par Project OS' },
  heldStart: { fieldId: '188743740', name: 'Text4', alias: 'Début posé par Project OS' },
  pauses: { fieldId: '188743743', name: 'Text5', alias: 'Interruptions Project OS' },
} as const;

/** Élément de Project OS d'où vient une tâche du fichier. */
export interface PlanningItemOrigin {
  ref: string;
  id: string;
  /** Début et fin réels que l'export a remplis (`actualDates`), que personne n'a saisis ; absent : aucun. */
  filledActuals?: string;
  /** Début que l'export a posé en « Ne pas commencer avant » ; absent : l'élément porte sa propre contrainte, ou est un parent. */
  heldStart?: string;
  /** Interruptions de la tâche (D-1557) ; absent : aucune. */
  pauses?: TaskPause[];
}

/** Colonnes de la table des tâches (`MSPDI_TASK_HEADERS`) qui portent la période et la personne d'une tâche. */
export const PLANNING_START_HEADER = 'Début';
export const PLANNING_END_HEADER = 'Fin';
export const PLANNING_PERSON_HEADER = 'Noms des ressources';

export interface Period {
  start: string;
  end: string;
}

/** Période écrite dans le fichier d'après les dates propres de l'élément ; un jalon (sans sous-élément) tient dans le jour de sa fin. */
export function exportedPeriod(def: MethodDefinition, item: Item, hasChildren: boolean): Period | null {
  const span = planningSpan(def, item);
  return span && !hasChildren && isMilestoneType(def, item.typeKey) ? { start: span.end, end: span.end } : span;
}

/** Début et fin réels en un texte, pour reconnaître au retour ceux que l'export a remplis. */
export const actualDates = (start: string | null, end: string | null): string => `${start ?? ''} ${end ?? ''}`;

/**
 * Avancement écrit dans le fichier. Une tâche terminée y est à 100 %, ce qui exige un début et une fin réels : ceux que personne n'a saisis reçoivent les
 * dates prévues, jamais après `today` (`suggestProgress`, la règle du formulaire de saisie). `filled` : ces dates, à marquer dans le fichier.
 */
export function exportedProgress(def: MethodDefinition, item: Item, planned: Period, today: string): ActualProgress & { filled: string | null } {
  const typed = progressOf(item);
  const p = suggestProgress({ ...typed, percentComplete: shownPercent(def, item) }, planned, today);
  return { ...p, filled: p.actualStart === typed.actualStart && p.actualEnd === typed.actualEnd ? null : actualDates(p.actualStart, p.actualEnd) };
}

export interface PlanningReturn {
  /** Élément du projet reconnu pour chaque ligne ; `null` : tâche nouvelle, ou d'un autre fichier. */
  items: (Item | null)[];
  /** Éléments reconnus : aucune autre ligne ne s'en rapproche. */
  ids: ReadonlySet<string>;
  /** Lignes venues de Project OS mais sans élément à elles : tâche copiée, ou élément supprimé depuis. */
  notes: ReadonlyMap<number, string>;
}

/** Reconnaît les tâches du fichier. Une tâche copiée dans Microsoft Project porte l'identifiant de l'original : la ligne du même titre, sinon la première, le garde. */
export function planningReturn(origins: readonly (PlanningItemOrigin | null)[] | undefined, existing: readonly Item[], titleOf: (row: number) => string): PlanningReturn {
  const byId = new Map(existing.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  const rowsOf = new Map<string, number[]>();
  (origins ?? []).forEach((o, row) => {
    if (o) pushTo(rowsOf, o.id, row);
  });
  const items: (Item | null)[] = (origins ?? []).map(() => null);
  const notes = new Map<number, string>();
  const ids = new Set([...rowsOf.keys()].filter((id) => byId.has(id)));
  for (const [id, rows] of ids.size ? rowsOf : []) {
    const item = byId.get(id);
    const own = item && (rows.find((r) => normalizeLabel(titleOf(r)) === normalizeLabel(item.title)) ?? rows[0]!);
    for (const row of rows) {
      if (item && row === own) items[row] = item;
      else {
        const ref = origins![row]!.ref;
        notes.set(row, item ? `Tâche copiée de ${ref} dans le fichier : elle est importée comme une nouvelle tâche.` : `${ref} a été supprimé de ce projet depuis l’export : la tâche serait créée à nouveau.`);
      }
    }
  }
  return { items, ids, notes };
}

/** Éléments dont la barre est celle de leurs sous-éléments datés, avec cette période (règle du Gantt et de l'export). */
export function followedPeriods(def: MethodDefinition, items: readonly Item[]): ReadonlyMap<string, Period> {
  const rollups = computeWbsRollups(def, buildWbsTree(items).roots).byId;
  return new Map([...rollups].flatMap(([id, r]) => (r.dates ? [[id, r.dates] as const] : [])));
}

/** Ce que le fichier dit d'une tâche ; `null` : cellule vide, ou colonne que la personne n'importe pas. */
export interface ReturnedTask {
  start: string | null;
  end: string | null;
  person: string | null;
  /** Tâche récapitulative : ses dates sont calculées par Microsoft Project. */
  summary: boolean;
  /** Dates réelles que l'export a remplies : Microsoft Project ramène une tâche finie à ses dates réelles, sans que personne ne l'ait déplacée. */
  filledActuals?: string | undefined;
}

/**
 * Dates et personne à écrire sur un élément reconnu, sous les champs de son propre type. Une tâche qui a des sous-tâches suit leurs dates : les siennes,
 * calculées, ne se recopient pas sur la fiche. `computed` : période de l'élément d'après ses sous-éléments, `null` s'il n'en suit aucun.
 */
export function returnedFields(def: MethodDefinition, item: Item, task: ReturnedTask, own: { hasChildren: boolean; computed: Period | null }): { values: Record<string, string>; note: string | null } {
  const dates = returnedDates(def, item, own.hasChildren, task);
  const assignee = findType(def, item.typeKey)?.roles?.assignee;
  const person: Record<string, string> = assignee && task.person ? { [assignee]: task.person } : {};
  const { computed } = own;
  if (!computed && !task.summary) return { values: { ...dates, ...person }, note: null };
  const moved = !task.summary && Object.keys(dates).length > 0 && ((task.start ?? computed?.start) !== computed?.start || (task.end ?? computed?.end) !== computed?.end);
  return { values: person, note: moved ? 'Dates non reprises : cette tâche a des sous-tâches, ses dates se calculent depuis elles.' : null };
}

/**
 * Dates à écrire d'après la période du fichier : rien si c'est celle que l'export avait écrite. Un élément qui n'a qu'une date garde l'autre vide tant
 * que la tâche tient dans un jour ; au-delà, il faut les deux pour dire sa période.
 */
function returnedDates(def: MethodDefinition, item: Item, hasChildren: boolean, read: Pick<ReturnedTask, 'start' | 'end' | 'filledActuals'>): Record<string, string> {
  const type = findType(def, item.typeKey);
  const was = exportedPeriod(def, item, hasChildren);
  const start = read.start ?? was?.start;
  const end = read.end ?? was?.end;
  if ((was && was.start === start && was.end === end) || read.filledActuals === actualDates(read.start, read.end)) return {};
  const startKey = startKeyOf(type);
  const endKey = dueKeyOf(type);
  const dated = (key: string | null) => key !== null && isIsoDate(item.fields[key]);
  const both = start !== end || (!dated(startKey) && !dated(endKey));
  return {
    ...(startKey && read.start && (both || dated(startKey)) ? { [startKey]: read.start } : {}),
    ...(endKey && read.end && (both || dated(endKey) || !startKey) ? { [endKey]: read.end } : {}),
  };
}
