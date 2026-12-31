/**
 * Les gestes du Gantt dans une variante (D-1050, UC-16), sans React : dates et dépendances seulement ; tout autre geste est refusé d'une phrase, et rien ne part
 * vers le projet.
 */
import type { Item, Link } from '../../../../core/contracts/entities';
import type { DayHalves } from '../../../../core/domain/day-halves';
import { effectiveTiming } from '../../../../core/domain/link-timing';
import { pushTo } from '../../../../core/domain/grouping';
import type { VariantContent } from '../../../../core/whatif/model';
import { addLink, overlayLinks, removeLink, setDates, setHalves, setTiming } from '../../../../core/whatif/variant';
import type { Atomic, GanttCall } from '../gantt/gantt-write';

export const ONLY_DATES = 'une variante essaie des dates et des dépendances seulement ; pour le reste, revenez au planning du projet.';

export const VARIANT_READONLY = 'Vous pouvez lire cette variante, pas la changer.';

export interface PlanDesk {
  call: GanttCall;
  atomic: Atomic<GanttCall>;
  links: () => Promise<Link[]>;
  /** Éléments dont la variante change les dates. */
  changed: ReadonlySet<string>;
  /** Droit de changer la variante. */
  writable: boolean;
  /** Change quand la variante a été relue d'ailleurs. */
  epoch: number;
}

export interface VariantDeskStore {
  content: VariantContent;
  /** Champ de date du planning ; tout autre champ est refusé, même vidé. */
  isDate: (item: Item, key: string) => boolean;
  /** Vrai élément du projet. */
  realItem: (id: string) => Item | undefined;
  realLinks: () => Promise<Link[]>;
  /** Révision montrée au Gantt : elle doit monter à chaque geste, sans quoi il garderait l'élément d'avant. */
  bump: (id: string) => void;
  shown: (item: Item) => Item;
  save: (content: VariantContent) => Promise<void>;
  newId: () => string;
}

const refuse = (message: string): never => {
  throw Object.assign(new Error(message), { code: 'VALIDATION' });
};

/** Les appels du Gantt, servis par la variante. Sans React, pour les essais. */
export function variantCalls(projectId: string, store: VariantDeskStore): Pick<PlanDesk, 'call' | 'atomic' | 'links'> {
  let inBatch = false;
  const commit = async (next: VariantContent) => {
    const before = store.content;
    store.content = next;
    if (inBatch) return;
    try {
      await store.save(next);
    } catch (e) {
      store.content = before;
      throw e;
    }
  };
  const item = (id: string): Item => store.realItem(id) ?? refuse('l’élément n’est plus dans le projet.');
  const links = async () => overlayLinks(await store.realLinks(), store.content, projectId);
  const methods: Record<string, (p: never) => Promise<unknown>> = {
    'items.get': async (p: { id: string }) => store.shown(item(p.id)),
    'items.update': async (p: { id: string; fields: Record<string, unknown> }) => {
      const real = item(p.id);
      if (Object.keys(p.fields).some((key) => !store.isDate(real, key))) refuse(ONLY_DATES);
      await commit(setDates(store.content, real, p.fields as Record<string, string | null>));
      store.bump(p.id);
      return store.shown(real);
    },
    'items.setScheduling': async (p: { id: string; halves: DayHalves }) => {
      if (Object.keys(p).some((key) => key !== 'id' && key !== 'halves')) refuse(ONLY_DATES);
      const real = item(p.id);
      await commit(setHalves(store.content, real, p.halves));
      store.bump(p.id);
      return store.shown(real);
    },
    'links.list': links,
    'links.create': async (p: { fromId: string; toId: string } & Pick<Link, 'dependencyType' | 'lagDays'>) => {
      const id = store.newId();
      const { fromId, toId, dependencyType, lagDays } = p;
      if (loops(await links(), fromId, toId)) refuse('cette dépendance ferait une boucle.');
      await commit(addLink(store.content, await store.realLinks(), { id, fromId, toId, ...(dependencyType ? { dependencyType } : {}), ...(lagDays ? { lagDays } : {}) }));
      return (await links()).find((l) => l.fromId === fromId && l.toId === toId);
    },
    'links.delete': async (p: { id: string }) => {
      await commit(removeLink(store.content, p.id));
      return null;
    },
    'links.update': async (p: { id: string } & Pick<Link, 'dependencyType' | 'lagDays'>) => {
      const now = (await links()).find((l) => l.id === p.id) ?? refuse('la dépendance n’existe plus.');
      const was = effectiveTiming({ type: now.dependencyType, lag: now.lagDays });
      await commit(setTiming(store.content, await store.realLinks(), p.id, { type: p.dependencyType ?? was.type, lag: p.lagDays ?? was.lag }));
      return (await links()).find((l) => l.id === p.id);
    },
  };
  const served = (async (method: string, params: never) => (methods[method] ?? (() => refuse(ONLY_DATES)))(params)) as unknown as GanttCall;
  const atomic: Atomic<GanttCall> = async (work) => {
    const before = store.content;
    inBatch = true;
    try {
      const r = await work(served);
      inBatch = false;
      if (store.content !== before) await store.save(store.content);
      return r;
    } catch (e) {
      store.content = before;
      throw e;
    } finally {
      inBatch = false;
    }
  };
  return { call: served, atomic, links };
}

/** `fromId` attend `toId` : une boucle si `toId` attend déjà `fromId`, de proche en proche. */
function loops(links: readonly Link[], fromId: string, toId: string): boolean {
  const next = new Map<string, string[]>();
  for (const l of links) pushTo(next, l.fromId, l.toId);
  const seen = new Set<string>();
  const todo = [toId];
  while (todo.length > 0) {
    const id = todo.pop()!;
    if (id === fromId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    todo.push(...(next.get(id) ?? []));
  }
  return false;
}
