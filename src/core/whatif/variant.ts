/**
 * Variante du planning (D-1050, UC-16) : le projet vu avec les dates et les dépendances essayées, et ce qui l'en sépare. Noyau pur. Tout ce que la
 * variante n'a pas changé se lit dans le projet d'aujourd'hui.
 */
import type { DependencyType, Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { halvesChange, halvesOf, sameHalves, WHOLE_DAYS, withHalves, type DayHalves, type HalvesChange } from '../domain/day-halves';
import { findType } from '../domain/method-model';
import { effectiveTiming } from '../domain/link-timing';
import { planningSpan } from '../domain/workday-spans';
import type { VariantContent } from './model';

export const LINK_KIND = 'depends_on';

type Dates = Record<string, string | null>;
const dateOf = (item: Item, key: string): string | null => {
  const v = item.fields[key];
  return typeof v === 'string' ? v : null;
};

/** Champ qui porte une date du planning, d'après la méthode. */
export function isPlanDate(def: MethodDefinition, item: Item, key: string): boolean {
  const roles = findType(def, item.typeKey)?.roles;
  return key === roles?.start || key === roles?.due || key === roles?.date;
}

/** L'élément avec les dates de la variante ; le même objet s'il n'y est pas changé. */
export function overlayItem(item: Item, content: VariantContent): Item {
  const own = content.items[item.id];
  return own ? withHalves({ ...item, fields: { ...item.fields, ...own.dates } }, own.halves) : item;
}

export function overlayLinks(real: readonly Link[], content: VariantContent, projectId: string): Link[] {
  const removed = new Set(content.removed);
  const kept = real.flatMap((l) => {
    if (removed.has(l.id)) return [];
    const change = content.changed[l.id];
    return [change ? withTiming(l, { type: change.dependencyType ?? l.dependencyType, lag: change.lagDays ?? l.lagDays }) : l];
  });
  const pairs = new Set(kept.map(pairOf));
  const added = content.added
    .filter((a) => !pairs.has(pairOf(a)))
    .map((a): Link => withTiming({ id: a.id, projectId, fromId: a.fromId, toId: a.toId, kind: LINK_KIND, createdAt: '', createdBy: '' }, { type: a.dependencyType, lag: a.lagDays }));
  return [...kept, ...added];
}

const pairOf = (l: { fromId: string; toId: string }): string => `${l.fromId} ${l.toId}`;

/** Lien avec ce type et ce décalage, absents quand ils valent le défaut (comme les liens du projet). */
export function withTiming(link: Link, t: { type?: DependencyType | undefined; lag?: number | undefined }): Link {
  const { dependencyType: _type, lagDays: _lag, ...rest } = link;
  const e = effectiveTiming(t);
  return { ...rest, ...(e.type !== 'fs' ? { dependencyType: e.type } : {}), ...(e.lag !== 0 ? { lagDays: e.lag } : {}) };
}

/** Variante où `item` (tel que dans le projet) porte ces dates ; une date revenue à celle du projet n'est plus un changement. */
export function setDates(content: VariantContent, item: Item, fields: Dates): VariantContent {
  const dates: Dates = { ...content.items[item.id]?.dates };
  const was: Dates = { ...content.items[item.id]?.was };
  for (const [key, value] of Object.entries(fields)) {
    if (value === dateOf(item, key)) {
      delete dates[key];
      delete was[key];
    } else {
      if (!(key in dates)) was[key] = dateOf(item, key);
      dates[key] = value;
    }
  }
  return withItem(content, item.id, { ...content.items[item.id], dates, was });
}

/** Variante où `item` porte ces demi-journées (D-1368) ; revenues à celles du projet, elles ne sont plus un changement. */
export function setHalves(content: VariantContent, item: Item, halves: DayHalves): VariantContent {
  const { halves: _halves, halvesWas, dates = {}, was = {} } = content.items[item.id] ?? {};
  const now = halvesOf(item) ?? WHOLE_DAYS;
  return withItem(content, item.id, { dates, was, ...(sameHalves(now, halves) ? {} : { halves, halvesWas: halvesWas ?? now }) });
}

function withItem(content: VariantContent, id: string, own: VariantContent['items'][string]): VariantContent {
  const { [id]: _own, ...others } = content.items;
  return { ...content, items: Object.keys(own.dates).length > 0 || own.halves ? { ...others, [id]: own } : others };
}

export function addLink(content: VariantContent, real: readonly Link[], a: VariantContent['added'][number]): VariantContent {
  // Un lien du projet retiré puis remis avec le même type : le retrait est oublié, rien n'est ajouté.
  const back = real.find((l) => pairOf(l) === pairOf(a) && content.removed.includes(l.id));
  if (!back) return { ...content, added: [...content.added, a] };
  return setTiming({ ...content, removed: content.removed.filter((id) => id !== back.id) }, real, back.id, effectiveTiming({ type: a.dependencyType, lag: a.lagDays }));
}

export function removeLink(content: VariantContent, linkId: string): VariantContent {
  if (content.added.some((a) => a.id === linkId)) return { ...content, added: content.added.filter((a) => a.id !== linkId) };
  const { [linkId]: _change, ...changed } = content.changed;
  return { ...content, changed, removed: content.removed.includes(linkId) ? content.removed : [...content.removed, linkId] };
}

export function setTiming(content: VariantContent, real: readonly Link[], linkId: string, to: { type: DependencyType; lag: number }): VariantContent {
  const timing = { dependencyType: to.type, lagDays: to.lag };
  if (content.added.some((a) => a.id === linkId)) return { ...content, added: content.added.map((a) => (a.id === linkId ? { ...a, ...timing } : a)) };
  const { [linkId]: _change, ...changed } = content.changed;
  const own = real.find((l) => l.id === linkId);
  const now = effectiveTiming({ type: own?.dependencyType, lag: own?.lagDays });
  return { ...content, changed: now.type === to.type && now.lag === to.lag ? changed : { ...changed, [linkId]: timing } };
}

export interface Span {
  start: string;
  end: string;
}
export type VariantChange =
  | { key: string; kind: 'dates'; itemId: string; from: Span | null; to: Span | null; now: Dates; fields: Dates; /** Demi-journées changées (D-1368). */ halves?: HalvesChange; /** Dates changées dans le projet depuis l'essai. */ stale: boolean }
  | { key: string; kind: 'link-added'; pred: string; succ: string; to: { type: DependencyType; lag: number } }
  | { key: string; kind: 'link-removed'; linkId: string; pred: string; succ: string; from: { type: DependencyType; lag: number } }
  | { key: string; kind: 'link-changed'; linkId: string; pred: string; succ: string; from: { type: DependencyType; lag: number }; to: { type: DependencyType; lag: number } };

/** Ce qui sépare la variante du projet d'aujourd'hui, les dates d'abord, dans l'ordre du planning ; ce qui a disparu du projet n'y est plus. */
export function variantChanges(def: MethodDefinition, items: readonly Item[], links: readonly Link[], content: VariantContent): VariantChange[] {
  const out: VariantChange[] = [];
  for (const item of items) {
    const own = content.items[item.id];
    if (!own) continue;
    const fields = Object.fromEntries(Object.entries(own.dates).filter(([k, v]) => v !== dateOf(item, k)));
    const { halves } = own.halves ? halvesChange(item, own.halves) : {};
    if (Object.keys(fields).length === 0 && !halves) continue;
    const now = Object.fromEntries(Object.keys(fields).map((k) => [k, dateOf(item, k)]));
    const stale = Object.keys(fields).some((k) => (own.was[k] ?? null) !== now[k]) || (halves !== undefined && !sameHalves(own.halvesWas, halves.before));
    out.push({ key: `d:${item.id}`, kind: 'dates', itemId: item.id, from: planningSpan(def, item), to: planningSpan(def, overlayItem(item, content)), now, fields, ...(halves ? { halves } : {}), stale });
  }
  out.sort((a, b) => (a.kind === 'dates' && b.kind === 'dates' ? (a.to?.start ?? '').localeCompare(b.to?.start ?? '') : 0));
  const present = new Set(items.map((i) => i.id));
  const removed = new Set(content.removed);
  const pairs = new Set(links.filter((l) => !removed.has(l.id)).map(pairOf));
  for (const a of content.added) {
    if (pairs.has(pairOf(a)) || !present.has(a.fromId) || !present.has(a.toId)) continue;
    out.push({ key: `a:${a.id}`, kind: 'link-added', pred: a.toId, succ: a.fromId, to: effectiveTiming({ type: a.dependencyType, lag: a.lagDays }) });
  }
  for (const l of links) {
    const from = effectiveTiming({ type: l.dependencyType, lag: l.lagDays });
    const at = { linkId: l.id, pred: l.toId, succ: l.fromId, from };
    const change = content.changed[l.id];
    if (removed.has(l.id)) out.push({ key: `r:${l.id}`, kind: 'link-removed', ...at });
    else if (change) {
      const to = effectiveTiming({ type: change.dependencyType ?? from.type, lag: change.lagDays ?? from.lag });
      if (to.type !== from.type || to.lag !== from.lag) out.push({ key: `c:${l.id}`, kind: 'link-changed', ...at, to });
    }
  }
  return out;
}

/** Variante sans les changements repris dans le projet. */
export function withoutChanges(content: VariantContent, taken: readonly VariantChange[]): VariantContent {
  const items = { ...content.items };
  const changed = { ...content.changed };
  const links = new Set<string>();
  for (const t of taken) {
    if (t.kind === 'dates') delete items[t.itemId];
    else if (t.kind === 'link-changed') delete changed[t.linkId];
    else links.add(t.key.slice(2));
  }
  return { items, changed, added: content.added.filter((a) => !links.has(a.id)), removed: content.removed.filter((id) => !links.has(id)) };
}

/**
 * Reprise annulée : la variante porte de nouveau ces changements. Ce qu'elle a reçu entre-temps l'emporte. `relinked` : nouvel identifiant d'un lien du projet
 * retiré puis remis.
 */
export function withChanges(content: VariantContent, back: readonly VariantChange[], relinked: ReadonlyMap<string, string>): VariantContent {
  const items = { ...content.items };
  const changed = { ...content.changed };
  const added = [...content.added];
  const removed = new Set(content.removed);
  for (const t of back) {
    if (t.kind === 'dates') {
      const own = items[t.itemId];
      items[t.itemId] = { dates: { ...t.fields, ...own?.dates }, was: { ...own?.was, ...t.now }, ...(t.halves ? { halves: own?.halves ?? t.halves.after, halvesWas: t.halves.before } : own?.halves ? { halves: own.halves, halvesWas: own.halvesWas } : {}) };
    }
    else if (t.kind === 'link-removed') removed.add(relinked.get(t.linkId) ?? t.linkId);
    else if (t.kind === 'link-changed') {
      if (!removed.has(t.linkId)) changed[t.linkId] ??= { dependencyType: t.to.type, lagDays: t.to.lag };
    } else if (!added.some((a) => a.fromId === t.succ && a.toId === t.pred)) added.push({ id: t.key.slice(2), fromId: t.succ, toId: t.pred, dependencyType: t.to.type, lagDays: t.to.lag });
  }
  return { items, changed, added, removed: [...removed] };
}
