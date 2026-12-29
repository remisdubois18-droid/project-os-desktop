/**
 * Totaux de points par sprint, carnet hors sprint et vélocité (BAO-19, étape 2 ; UC-11, UC-16). Calcul PUR : entrée = définition,
 * bloc `modules.agile` lu, éléments visibles ; aucune base, aucune horloge, aucune exception, aucune écriture.
 * « Fait » et « annulé » se lisent par la catégorie de l'état (`stateCategory`), jamais par une clé d'état ; un élément annulé sort
 * des totaux (compté à part). Un sprint est « terminé » quand son état est de catégorie `done`. Dates du sprint : rôles `start` et
 * `due` (`roleDate`). Appartenance et points : ceux d'AUJOURD'HUI (la vélocité dit « d'après l'appartenance actuelle »).
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import { findType, roleDate, stateCategory } from '../domain/method-model';
import type { CarriedItem } from './carried';
import type { AgileConfig } from './config';

export interface SprintTotals {
  id: string;
  ref: string;
  title: string;
  start: string | null;
  end: string | null;
  category: StateCategory | null;
  /** État de catégorie `done`. */
  finished: boolean;
  /** Points des éléments du sprint, annulés exclus ; pour un sprint terminé, avec ce qu'il a laissé à sa clôture (`carried`). */
  committed: number;
  /** Points des éléments de catégorie `done`. */
  completed: number;
  remaining: number;
  /** Éléments du sprint (annulés exclus), dans l'ordre reçu. */
  items: Item[];
  /** Éléments du sprint (annulés exclus) sans points numériques. */
  withoutPoints: Item[];
  /** Éléments annulés rattachés au sprint (hors totaux). */
  cancelled: number;
  /** Éléments non finis qui ont quitté ce sprint à sa clôture ou après (D-710) ; vide si l'historique n'est pas lu. */
  carried: Item[];
}

export interface AgileSummary {
  sprints: SprintTotals[];
  /** Carnet hors sprint : éléments porteurs ni faits ni annulés, sans sprint. */
  backlog: { points: number; count: number; withoutPoints: number };
  /** Éléments (ni annulés) rattachés à un sprint absent des éléments reçus (copie partielle, sprint supprimé). */
  unlinked: { count: number; points: number };
  velocity: {
    /** Sprints terminés, du plus ancien au plus récent (date de fin). */
    sprints: SprintTotals[];
    /** Fenêtre déclarée par la méthode. */
    window: number;
    /** Sprints réellement pris dans la moyenne (≤ fenêtre). */
    counted: number;
    /** Moyenne des points faits des `counted` derniers sprints terminés ; `null` sans sprint terminé. */
    average: number | null;
  };
}

/** Un jour commun au plus (fin de l'un, début du suivant) n'est pas un chevauchement. */
const overlap = (a: SprintTotals, b: SprintTotals): boolean => !!a.start && !!a.end && !!b.start && !!b.end && a.start < b.end && b.start < a.end;
const live = (s: SprintTotals): boolean => s.category === 'todo' || s.category === 'active';
const refsOf = (list: readonly SprintTotals[]): string => list.map((s) => s.ref).join(', ');

/** Sprints ouverts qui se gênent (D-868) : plusieurs en cours, dates qui se croisent. Un avertissement, jamais un refus : des équipes peuvent avancer en parallèle. */
export function sprintConflicts(sprints: readonly SprintTotals[]): string[] {
  const open = sprints.filter(live);
  const active = open.filter((s) => s.category === 'active');
  const crossed = open.flatMap((a, i) => open.slice(i + 1).filter((b) => !(a.category === 'active' && b.category === 'active') && overlap(a, b)).map((b) => `${a.ref} et ${b.ref}`));
  return [
    ...(active.length > 1 ? [`${active.length} sprints sont en cours en même temps : ${refsOf(active)}.`] : []),
    ...(crossed.length > 0 ? [`Des sprints ont des dates qui se croisent : ${crossed.join(' ; ')}.`] : []),
  ];
}

/** Les mêmes, vus du sprint montré. Préparer le suivant pendant qu'un sprint avance est l'usage : seules les dates croisées sont alors dites. */
export function sprintConflictsOf(sprint: SprintTotals, sprints: readonly SprintTotals[]): string[] {
  const others = sprints.filter((s) => s.id !== sprint.id && live(s));
  const active = others.filter((s) => s.category === 'active');
  const together = sprint.category === 'active' && active.length > 0;
  const crossed = others.filter((s) => !(together && s.category === 'active') && overlap(sprint, s));
  return [
    ...(together ? [`${refsOf(active)} ${active.length > 1 ? 'sont aussi en cours' : 'est aussi en cours'}.`] : []),
    ...(crossed.length > 0 ? [`Ses dates croisent celles de ${refsOf(crossed)}.`] : []),
  ];
}

/** Points numériques d'un élément, ou `null`. */
export function pointsOf(item: Item, field: string): number | null {
  const v = item.fields[field];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

const cmpDate = (a: string | null, b: string | null): number => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1);
const cmpRef = (a: string, b: string): number => a.localeCompare(b, 'fr', { numeric: true });

export function computeSprints(def: MethodDefinition, config: AgileConfig, items: readonly Item[], carried?: ReadonlyMap<string, readonly CarriedItem[]>): AgileSummary {
  const sprintType = findType(def, config.sprintType);
  const carriers = new Map(config.items.map((c) => [c.typeKey, c]));
  const sprints = new Map<string, SprintTotals>();
  for (const it of items) {
    if (it.typeKey !== config.sprintType) continue;
    const category = stateCategory(def, it.typeKey, it.state);
    sprints.set(it.id, {
      id: it.id, ref: it.ref, title: it.title,
      start: roleDate(sprintType, it.fields, 'start'), end: roleDate(sprintType, it.fields, 'due'),
      category, finished: category === 'done',
      committed: 0, completed: 0, remaining: 0, items: [], withoutPoints: [], cancelled: 0, carried: [],
    });
  }
  const backlog = { points: 0, count: 0, withoutPoints: 0 };
  const unlinked = { count: 0, points: 0 };
  for (const it of items) {
    const cfg = carriers.get(it.typeKey);
    if (!cfg) continue;
    const category = stateCategory(def, it.typeKey, it.state);
    const points = pointsOf(it, cfg.pointsField);
    const ref = it.fields[cfg.sprintField];
    const sprintId = typeof ref === 'string' && ref !== '' ? ref : null;
    if (sprintId === null) {
      if (category === 'done' || category === 'cancelled') continue;
      backlog.count += 1;
      if (points === null) backlog.withoutPoints += 1;
      else backlog.points += points;
      continue;
    }
    const s = sprints.get(sprintId);
    if (!s) {
      if (category === 'cancelled') continue;
      unlinked.count += 1;
      unlinked.points += points ?? 0;
      continue;
    }
    if (category === 'cancelled') {
      s.cancelled += 1;
      continue;
    }
    s.items.push(it);
    if (points === null) {
      s.withoutPoints.push(it);
      continue;
    }
    s.committed += points;
    if (category === 'done') s.completed += points;
  }
  const list = [...sprints.values()].sort((a, b) => cmpDate(a.start, b.start) || cmpDate(a.end, b.end) || cmpRef(a.ref, b.ref));
  for (const s of list) {
    if (s.finished) {
      s.carried = (carried?.get(s.id) ?? []).map((c) => c.item);
      for (const it of s.carried) s.committed += pointsOf(it, carriers.get(it.typeKey)?.pointsField ?? '') ?? 0;
    }
    s.remaining = s.committed - s.completed;
  }
  const finished = list.filter((s) => s.finished).sort((a, b) => cmpDate(a.end, b.end) || cmpDate(a.start, b.start) || cmpRef(a.ref, b.ref));
  const last = finished.slice(-config.velocityWindow);
  const average = last.length ? last.reduce((sum, s) => sum + s.completed, 0) / last.length : null;
  return { sprints: list, backlog, unlinked, velocity: { sprints: finished, window: config.velocityWindow, counted: last.length, average } };
}
