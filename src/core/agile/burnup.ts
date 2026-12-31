/**
 * Travail fait et travail prévu d'une version, au fil des jours (D-1550 ; UC-16). Calcul PUR, lu dans l'historique : aucune donnée de plus à
 * garder, la date du jour est un paramètre.
 *
 * - Prévu : points des éléments rangés dans la version à la fin du jour, annulés exclus. La courbe monte quand on ajoute du travail.
 * - Fait : parmi eux, les points de ceux qui sont terminés à la fin du jour.
 * - Les points sont ceux d'aujourd'hui, comme dans tous les totaux de l'écran. Un élément mis à la corbeille n'est pas compté.
 * - De la création de la version à aujourd'hui ; une version livrée ou annulée s'arrête à sa fin, ou au dernier changement qui l'a suivie. Le
 *   dernier point est donc toujours égal au tableau des versions.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { staysOf, type FlowCard } from '../domain/board-flow';
import { addDays, dayNumber, localDay } from '../domain/dates';
import { stateCategory } from '../domain/method-model';
import { pushTo } from '../domain/grouping';
import { withoutUndoneMoves } from '../domain/undone-moves';
import type { BurndownEvent } from './burndown';
import type { AgileConfig } from './config';
import { carrierOf } from './plan';
import { pastValues } from './scope-changes';
import { pointsOf } from './sprints';
import { versionOf } from './versions';

export interface FlowItem extends FlowCard {
  typeKey: string;
}

/** Statuts passés des éléments, tels que les mesures du Kanban les lisent : sans les passages annulés, un statut renommé restant le même. */
export function flowItems(items: readonly Item[], events: readonly BurndownEvent[]): FlowItem[] {
  const steps = new Map<string, FlowCard['steps']>();
  const key = (v: unknown) => (typeof v === 'string' ? v : null);
  for (const e of withoutUndoneMoves(events)) {
    const change = e.action === 'created' ? undefined : e.changes.find((c) => c.field === 'state');
    if (!change) continue;
    pushTo(steps, e.entityId, { at: e.at, from: key(change.before), to: key(change.after), renamed: e.action === 'migrated' || e.action === 'migration_reverted' });
  }
  return items.filter((i) => !i.deletedAt).map((i) => ({ itemId: i.id, typeKey: i.typeKey, createdAt: i.createdAt, state: i.state, steps: steps.get(i.id) ?? [] }));
}

export interface BurnupPoint {
  date: string;
  planned: number;
  done: number;
}

export interface Burnup {
  /** Du premier au dernier jour ; un jour sur plusieurs quand la version dure (`burnupDates`). */
  points: BurnupPoint[];
  /** Éléments de la version, annulés exclus, qui n'ont pas de points : la courbe ne les compte pas. */
  withoutPoints: number;
}

/** Une courbe se lit avec une trentaine de points. */
const MAX_POINTS = 31;

/** Jours dessinés : tous, puis un par semaine, puis un toutes les deux semaines et ainsi de suite. Le premier et le dernier y sont toujours. */
export function burnupDates(first: string, last: string): string[] {
  const length = dayNumber(last) - dayNumber(first) + 1;
  const step = length <= MAX_POINTS ? 1 : 7 * Math.ceil(length / 7 / MAX_POINTS);
  const dates: string[] = [];
  for (let d = last; d > first; d = addDays(d, -step)) dates.push(d);
  return [...dates, first].reverse();
}

export interface BurnupInput {
  def: MethodDefinition;
  config: AgileConfig;
  version: Item;
  /** Éléments actuels du projet. */
  items: readonly Item[];
  /** Historique des éléments depuis la création de la version au moins, dans n'importe quel ordre. */
  events: readonly BurndownEvent[];
  today: string;
}

export function computeBurnup({ def, config, version, items, events, today }: BurnupInput): Burnup {
  const kept = withoutUndoneMoves(events);
  const valueAt = pastValues(kept);
  const everIn = new Set<string>();
  for (const e of kept) for (const c of e.changes) if (c.before === version.id || c.after === version.id) everIn.add(e.entityId);
  const scope = items.flatMap((item) => {
    const cfg = carrierOf(config, item);
    if (!cfg?.versionField || item.deletedAt || (versionOf(config, item) !== version.id && !everIn.has(item.id))) return [];
    return [{ item, field: cfg.versionField, points: pointsOf(item, cfg.pointsField), born: localDay(item.createdAt) }];
  });
  const flows = new Map(flowItems([version, ...scope.map((s) => s.item)], events).map((f) => [f.itemId, staysOf(f).map((s) => ({ state: s.state, day: localDay(s.from) }))]));
  const categoryAt = (item: Item, day: string) => stateCategory(def, item.typeKey, flows.get(item.id)!.findLast((s) => s.day <= day)?.state ?? null);

  const first = localDay(version.createdAt);
  let last = today;
  const now = stateCategory(def, version.typeKey, version.state);
  if (now === 'done' || now === 'cancelled') {
    const stays = flows.get(version.id)!;
    const ended = stays[stays.findLastIndex((s) => stateCategory(def, version.typeKey, s.state) !== now) + 1]!.day;
    // Un élément parti dans une autre version ne prolonge plus celle-ci.
    const byId = new Map(scope.map((s) => [s.item.id, s]));
    const moves = kept.flatMap((e) => {
      const s = byId.get(e.entityId);
      if (!s) return [];
      const day = localDay(e.at);
      const inside = () => valueAt(s.item, `fields.${s.field}`, day, s.item.fields[s.field]) === version.id;
      return e.changes.some((c) => (c.field === `fields.${s.field}` ? c.before === version.id || c.after === version.id : c.field === 'state' && inside())) ? [day] : [];
    });
    last = [ended, ...scope.filter((s) => valueAt(s.item, `fields.${s.field}`, s.born, s.item.fields[s.field]) === version.id).map((s) => s.born), ...moves].reduce((a, b) => (a > b ? a : b));
  }
  if (last > today) last = today;
  const round = (n: number): number => Math.round(n * 100) / 100;
  const points = burnupDates(first < last ? first : last, last).map((date): BurnupPoint => {
    let [planned, done] = [0, 0];
    for (const { item, field, points: worth, born } of scope) {
      if (worth === null || born > date || valueAt(item, `fields.${field}`, date, item.fields[field]) !== version.id) continue;
      const category = categoryAt(item, date);
      if (category === 'cancelled') continue;
      planned += worth;
      if (category === 'done') done += worth;
    }
    return { date, planned: round(planned), done: round(done) };
  });
  const withoutPoints = scope.filter((s) => s.points === null && versionOf(config, s.item) === version.id && stateCategory(def, s.item.typeKey, s.item.state) !== 'cancelled').length;
  return { points, withoutPoints };
}
