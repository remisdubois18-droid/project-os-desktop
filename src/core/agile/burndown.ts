/**
 * Burndown d'un sprint (BAO-19, étape 3 ; UC-11, UC-16). Calcul PUR : aucune base, aucune horloge (la date du jour est un
 * paramètre), aucune écriture, aucune date déplacée (même principe que `step-durations.ts`).
 * - Jours : du début (rôle `start`) à la fin (rôle `due`) du sprint, jours de travail de l'équipe si un calendrier est fourni
 *   (`isWorkday`), sinon jours calendaires.
 * - Périmètre : éléments et points ACTUELS du sprint (question 1 de la fiche, proposition (a)), annulés aujourd'hui exclus.
 *   Un sprint terminé garde ce qu'il a laissé à sa clôture (`carried`, D-710) : ces éléments comptent restants jusqu'au bout, même finis plus tard.
 * - Restant d'un jour : points des éléments dont l'état, à la fin de ce jour, n'est ni de catégorie `done` ni `cancelled`. L'état
 *   d'un jour est celui du dernier changement de `state` survenu ce jour-là ou avant, quelle que soit l'action (transition,
 *   migration, retour arrière de migration, état de création) ; un élément supprimé ce jour-là ne compte pas. Sans changement
 *   antérieur connu, l'état d'avant le premier changement lu ; sans aucun changement, l'état actuel. Une clé d'état que la
 *   définition actuelle ne connaît plus est comptée restante et signalée (`unknownStates`).
 * - Heure d'un événement : UTC, convertie en jour LOCAL par `toIsoDate(new Date(at))`, jamais par découpe du texte.
 * - Jours après la date du jour : `null` (rien n'est dessiné, jamais 0).
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays, isIsoDate, toIsoDate } from '../domain/dates';
import { findType, findWorkflow, roleDate, stateCategory } from '../domain/method-model';
import type { CarriedItem } from './carried';
import type { AgileConfig } from './config';
import { pointsOf } from './sprints';

/** Ce que le calcul lit d'un événement d'historique (`HistoryEvent` de `history.list`, genre `item`). */
export interface BurndownEvent {
  seq: number;
  at: string;
  entityId: string;
  action: string;
  changes: readonly { field: string; before?: unknown; after?: unknown }[];
  data: unknown;
}

export interface BurndownDay {
  date: string;
  /** Points restants à la fin du jour ; `null` pour un jour futur. */
  remaining: number | null;
  /** Ligne idéale : du total (premier jour) à zéro (dernier jour). */
  ideal: number;
}

export interface BurndownInput {
  def: MethodDefinition;
  config: AgileConfig;
  sprint: Item;
  /** Éléments actuels du projet (le sprint et ses éléments en font partie). */
  items: readonly Item[];
  /** Événements de genre `item` du projet, dans n'importe quel ordre (triés ici par jour local, puis par `seq`). */
  events: readonly BurndownEvent[];
  /** Éléments que le sprint terminé a laissés à sa clôture. */
  carried?: readonly CarriedItem[];
  /** Date du jour (AAAA-MM-JJ, locale). */
  today: string;
  /** Jours de travail de l'équipe ; `null` : jours calendaires. */
  isWorkday: ((iso: string) => boolean) | null;
}

export interface BurndownResult {
  status: 'ok' | 'no-dates' | 'invalid-dates' | 'no-days';
  start: string | null;
  end: string | null;
  calendar: 'workdays' | 'calendar';
  days: BurndownDay[];
  /** Total des points du périmètre actuel. */
  total: number;
  /** Éléments comptés (avec points). */
  counted: number;
  /** Éléments du sprint sans points (hors calcul). */
  withoutPoints: number;
  /** Clés d'état rencontrées que la définition actuelle ne connaît plus (comptées restantes). */
  unknownStates: string[];
}

/** Garde-fou : un sprint de plus de dix ans n'est pas dessiné jour par jour. */
const MAX_DAYS = 3700;

const roundPoints = (n: number): number => Math.round(n * 100) / 100;

export interface Timeline {
  /** Changements d'état (jour local, état après), par jour puis seq croissants. */
  states: { day: string; before: unknown; after: unknown }[];
  /** Suppressions et restaurations (jour local, supprimé après), par jour puis seq croissants. */
  presence: { day: string; deleted: boolean }[];
}

export function timelines(events: readonly BurndownEvent[], ids: ReadonlySet<string>): Map<string, Timeline> {
  const out = new Map<string, Timeline>();
  // Tri par JOUR local, puis par seq : une opération reçue tard d'un autre poste garde son heure d'origine sous un seq local plus
  // grand ; le seq seul ne donne pas l'ordre des dates (relance 1). Le seq départage les changements d'un même jour.
  const dated = events.filter((e) => ids.has(e.entityId)).map((e) => ({ e, day: toIsoDate(new Date(e.at)) }));
  dated.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.e.seq - b.e.seq));
  for (const { e, day } of dated) {
    const t = out.get(e.entityId) ?? { states: [], presence: [] };
    out.set(e.entityId, t);
    if (e.action === 'created') {
      const state = (e.data as { state?: unknown } | null)?.state;
      t.states.push({ day, before: undefined, after: state ?? null });
    } else if (e.action === 'deleted' || e.action === 'restored') {
      t.presence.push({ day, deleted: e.action === 'deleted' });
    }
    for (const c of e.changes) if (c.field === 'state' && e.action !== 'created') t.states.push({ day, before: c.before, after: c.after });
  }
  return out;
}

/** État à la fin du jour `day` : dernier changement ce jour-là ou avant ; sinon l'état d'avant le premier changement ; sinon l'état actuel. */
export function stateAt(t: Timeline | undefined, day: string, current: string | null): unknown {
  if (!t || t.states.length === 0) return current;
  let last: unknown = undefined;
  let found = false;
  for (const s of t.states) {
    if (s.day > day) continue;
    last = s.after;
    found = true;
  }
  return found ? last : t.states[0]!.before === undefined ? t.states[0]!.after : t.states[0]!.before;
}

function deletedAt(t: Timeline | undefined, day: string): boolean {
  if (!t || t.presence.length === 0) return false;
  let found: boolean | null = null;
  for (const p of t.presence) if (p.day <= day) found = p.deleted;
  // Sans événement ce jour-là ou avant : supprimé si le premier événement connu est une restauration.
  return found ?? !t.presence[0]!.deleted;
}

export function computeBurndown(input: BurndownInput): BurndownResult {
  const { def, config, sprint, items, events, today, isWorkday } = input;
  const sprintType = findType(def, sprint.typeKey);
  const start = roleDate(sprintType, sprint.fields, 'start');
  const end = roleDate(sprintType, sprint.fields, 'due');
  const calendar = isWorkday ? 'workdays' : 'calendar';
  const base = { start, end, calendar, days: [], total: 0, counted: 0, withoutPoints: 0, unknownStates: [] } as const;
  if (!start || !end) return { ...base, status: 'no-dates', days: [], unknownStates: [] };
  if (end < start) return { ...base, status: 'invalid-dates', days: [], unknownStates: [] };

  const carriers = new Map(config.items.map((c) => [c.typeKey, c]));
  const scope: { item: Item; points: number; leftOn?: string }[] = [];
  let withoutPoints = 0;
  for (const it of items) {
    const cfg = carriers.get(it.typeKey);
    if (!cfg || it.fields[cfg.sprintField] !== sprint.id) continue;
    if (stateCategory(def, it.typeKey, it.state) === 'cancelled') continue;
    const points = pointsOf(it, cfg.pointsField);
    if (points === null) withoutPoints += 1;
    else scope.push({ item: it, points });
  }
  for (const { item, at } of input.carried ?? []) {
    const points = pointsOf(item, carriers.get(item.typeKey)?.pointsField ?? '');
    if (points === null) withoutPoints += 1;
    else scope.push({ item, points, leftOn: toIsoDate(new Date(at)) });
  }
  const total = roundPoints(scope.reduce((n, s) => n + s.points, 0));

  const dates: string[] = [];
  for (let d = start, guard = 0; d <= end && guard < MAX_DAYS; d = addDays(d, 1), guard += 1) if (!isWorkday || isWorkday(d)) dates.push(d);
  if (dates.length === 0) return { ...base, status: 'no-days', total, counted: scope.length, withoutPoints, days: [], unknownStates: [] };

  const lines = timelines(events, new Set(scope.map((s) => s.item.id)));
  const unknown = new Set<string>();
  const n = dates.length;
  const days = dates.map((date, i): BurndownDay => {
    const ideal = n === 1 ? 0 : roundPoints((total * (n - 1 - i)) / (n - 1));
    if (!isIsoDate(today) || date > today) return { date, remaining: null, ideal };
    let remaining = 0;
    for (const { item, points, leftOn } of scope) {
      // Parti du sprint sans être fini : ce qu'il devient ailleurs ne regarde plus ce sprint.
      if (leftOn !== undefined && date >= leftOn) {
        remaining += points;
        continue;
      }
      const t = lines.get(item.id);
      if (deletedAt(t, date)) continue;
      const raw = stateAt(t, date, item.state);
      const state = typeof raw === 'string' ? raw : null;
      const category = stateCategory(def, item.typeKey, state);
      if (category === null && state !== null && findWorkflow(def, item.typeKey)) unknown.add(state);
      if (category === 'done' || category === 'cancelled') continue;
      remaining += points;
    }
    return { date, remaining: roundPoints(remaining), ideal };
  });
  return { status: 'ok', start, end, calendar, days, total, counted: scope.length, withoutPoints, unknownStates: [...unknown].sort() };
}
