/**
 * Ce qui est entré dans un sprint ou une version en cours de route, et ce qui en est sorti (D-1066 ; UC-16). Calcul PUR, lu dans
 * l'historique : aucune donnée de plus à garder. On compare ce que le sprint contient aujourd'hui à ce qu'il contenait à la fin d'un jour.
 * Les points sont ceux d'aujourd'hui, comme dans tous les totaux. Un élément mis à la corbeille n'est plus dans le projet : il n'est pas compté.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { toIsoDate } from '../domain/dates';
import { pushTo } from '../domain/grouping';
import { stateCategory } from '../domain/method-model';
import type { BurndownEvent } from './burndown';
import type { AgileConfig, AgileItemConfig } from './config';
import { carrierOf } from './plan';
import { pointsOf } from './sprints';

export interface ScopeChange {
  added: { count: number; points: number };
  removed: { count: number; points: number };
}

const round = (n: number): number => Math.round(n * 100) / 100;

/**
 * Valeur d'un champ (ou du statut) à la fin d'un jour : celle d'avant le premier changement qui a suivi, sinon celle d'aujourd'hui (`now`).
 * `events` : historique des éléments depuis ce jour au moins, dans n'importe quel ordre.
 */
export function pastValues(events: readonly BurndownEvent[]): (item: Pick<Item, 'id'>, name: string, day: string, now: unknown) => unknown {
  const changes = new Map<string, { day: string; at: string; seq: number; field: string; before: unknown }[]>();
  for (const e of events) {
    if (e.action === 'created') continue;
    for (const c of e.changes) pushTo(changes, e.entityId, { day: toIsoDate(new Date(e.at)), at: e.at, seq: e.seq, field: c.field, before: c.before });
  }
  for (const list of changes.values()) list.sort((a, b) => a.at.localeCompare(b.at) || a.seq - b.seq);
  return (item, name, day, now) => {
    const next = changes.get(item.id)?.find((c) => c.field === name && c.day > day);
    return next ? next.before : now;
  };
}

/**
 * `field` : le champ qui range dans un sprint, ou dans une version. `containers` : pour chacun, le jour dont la fin sert de départ.
 * `events` : historique des éléments depuis le plus ancien de ces jours au moins, dans n'importe quel ordre.
 */
export function scopeChanges(def: MethodDefinition, config: AgileConfig, items: readonly Item[], events: readonly BurndownEvent[], field: (c: AgileItemConfig) => string | undefined, containers: ReadonlyMap<string, string>): Map<string, ScopeChange> {
  const out = new Map<string, ScopeChange>([...containers.keys()].map((id) => [id, { added: { count: 0, points: 0 }, removed: { count: 0, points: 0 } }]));
  if (out.size === 0) return out;
  const valueAfter = pastValues(events);
  for (const it of items) {
    const cfg = carrierOf(config, it);
    const key = cfg && field(cfg);
    if (!cfg || key === undefined || it.deletedAt) continue;
    const points = pointsOf(it, cfg.pointsField) ?? 0;
    const live = (state: unknown): boolean => stateCategory(def, it.typeKey, typeof state === 'string' ? state : null) !== 'cancelled';
    for (const [id, day] of containers) {
      const inside = it.fields[key] === id && live(it.state);
      const existed = toIsoDate(new Date(it.createdAt)) <= day;
      const was = existed && valueAfter(it, `fields.${key}`, day, it.fields[key]) === id && live(valueAfter(it, 'state', day, it.state));
      if (inside === was) continue;
      const side = inside ? out.get(id)!.added : out.get(id)!.removed;
      side.count += 1;
      side.points = round(side.points + points);
    }
  }
  return out;
}
