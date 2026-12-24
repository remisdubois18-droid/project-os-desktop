/**
 * Évolution des risques dans le temps (D-570, UC-17) : l'état de chaque risque à une date passée est retrouvé en défaisant, du plus
 * récent au plus ancien, les changements écrits dans l'historique après cette date. Rien n'est enregistré de plus. Fonctions pures.
 */
import type { RisksConfig, RiskTrendPoint } from '../contracts/api/risks';
import type { HistoryEvent, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType, stateCategory } from '../domain/method-model';
import { applyFormulas } from '../domain/expressions';
import { computeExposure } from './exposure';
import type { RaidConfig } from '../raid/config';
import { computeRiskRegister } from './register';

/** Élément tel qu'il était à l'instant `at` ; `null` s'il n'existait pas encore. `events` : les siens, du plus récent au plus ancien. */
export function itemAsOf(item: Item, events: readonly HistoryEvent[], at: string): Item | null {
  if (item.createdAt > at) return null;
  let { title, state, phase, deletedAt } = item;
  const fields = { ...item.fields };
  for (const e of events) {
    if (e.at <= at) break;
    if (e.action === 'deleted') deletedAt = null;
    else if (e.action === 'restored') deletedAt = e.at;
    for (const c of e.changes) {
      if (c.field === 'title') title = typeof c.before === 'string' ? c.before : title;
      else if (c.field === 'state') state = typeof c.before === 'string' ? c.before : null;
      else if (c.field === 'phase') phase = typeof c.before === 'string' ? c.before : null;
      else if (c.field.startsWith('fields.')) {
        const key = c.field.slice('fields.'.length);
        if (c.before === undefined || c.before === null) delete fields[key];
        else fields[key] = c.before as Item['fields'][string];
      }
    }
  }
  return { ...item, title, state, phase, deletedAt, fields };
}

/** Fins des `months` derniers mois pleins, puis aujourd'hui. */
export function trendDates(today: string, months: number): string[] {
  const [y, m] = today.split('-').map(Number) as [number, number];
  const out: string[] = [];
  for (let k = months; k >= 1; k--) out.push(new Date(Date.UTC(y, m - k, 0)).toISOString().slice(0, 10));
  return [...out.filter((d) => d < today), today];
}

export interface TrendInput {
  def: MethodDefinition;
  risks: RisksConfig;
  raid: RaidConfig | null;
  /** Risques du projet, supprimés compris (un risque supprimé hier était ouvert le mois dernier). */
  items: readonly Item[];
  /** Événements de ces risques, du plus récent au plus ancien. */
  events: readonly HistoryEvent[];
  dates: readonly string[];
  /** Instant de la fin d'une date civile (fuseau du poste). */
  endOf: (date: string) => string;
}

export function computeRiskTrend({ def, risks, raid, items, events, dates, endOf }: TrendInput): RiskTrendPoint[] {
  const types = new Set(risks.types.map((t) => t.typeKey));
  const mine = items.filter((i) => types.has(i.typeKey) && !i.copy);
  const byItem = new Map<string, HistoryEvent[]>();
  for (const e of events) {
    const list = byItem.get(e.entityId);
    if (list) list.push(e);
    else byItem.set(e.entityId, [e]);
  }
  const points = dates.map((date): RiskTrendPoint => {
    const at = endOf(date);
    const then = mine
      .map((i) => itemAsOf(i, byItem.get(i.id) ?? [], at))
      .filter((i): i is Item => !!i && !i.deletedAt)
      .map((i) => ({ ...i, fields: applyFormulas(findType(def, i.typeKey)?.fields ?? [], i.fields, i.title) }));
    const open = then.filter((i) => !['done', 'cancelled'].includes(stateCategory(def, i.typeKey, i.state) ?? ''));
    const byLevel: Record<string, number> = Object.fromEntries(risks.levels.map((l) => [l.key, 0]));
    let unrated = 0;
    let opportunities = 0;
    for (const t of risks.types) {
      for (const r of computeRiskRegister(def, { config: risks, source: 'method', issues: [] }, open, { typeKey: t.typeKey, scope: 'all' }).rows) {
        if (r.opportunity) opportunities++;
        else if (r.level) byLevel[r.level.key] = (byLevel[r.level.key] ?? 0) + 1;
        else unrated++;
      }
    }
    const exposure = computeExposure(def, risks, raid, open);
    return { date, byLevel, unrated, open: open.length - opportunities, opportunities, expected: exposure.configured ? exposure.after.expected : null };
  });
  // Un projet récent n'a pas d'histoire : la courbe commence au premier mois où un risque existait.
  const first = points.findIndex((p) => p.open + p.opportunities > 0);
  return first < 0 ? [] : points.slice(first);
}
