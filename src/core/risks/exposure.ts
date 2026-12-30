/**
 * Coût probable des risques et réserve conseillée (D-570, UC-17). Fonctions pures, sans tirage au hasard.
 *
 * Chaque risque ouvert chiffré arrive ou n'arrive pas, avec la chance de son option de probabilité (`probabilityPercents`) ; les risques
 * sont tenus pour indépendants. La répartition du coût total est calculée exactement, risque après risque (chaque montant possible garde
 * sa chance), puis lue : « dans 80 % des cas, le coût des risques ne dépasse pas X ». Une opportunité compte en moins.
 * Le même calcul se fait avant et après traitement : après traitement, la probabilité et le coût qui restent, s'ils sont saisis.
 */
import type { RiskTypeConfig, RisksConfig } from '../contracts/api/risks';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType, stateCategory } from '../domain/method-model';
import { roundAmount } from '../finance/format';
import type { RaidConfig } from '../raid/config';
import { amountOf, isOpportunity } from './register';

/** Part des cas couverte par la réserve conseillée. */
export const RESERVE_CONFIDENCE = 0.8;
/** Au-delà, les montants possibles sont regroupés par pas égaux : l'écart reste sous un vingt-millième de l'étendue par risque. */
const MAX_POINTS = 6_000;

export interface ExposureLine {
  id: string;
  ref: string;
  title: string;
  opportunity: boolean;
  /** Chance en pour cent, coût ou gain (toujours positif) et coût probable signé (négatif : gain), avant traitement. */
  percent: number;
  cost: number;
  expected: number;
  /** Les mêmes après traitement ; égaux aux premiers si rien n'est saisi (`treated` faux). */
  percentAfter: number;
  costAfter: number;
  expectedAfter: number;
  treated: boolean;
  /** Coût du traitement ; `null` s'il n'est pas saisi. */
  treatmentCost: number | null;
  /** Ce que le traitement fait gagner en coût probable, moins son propre coût ; `null` sans coût de traitement ou sans « après ». */
  treatmentGain: number | null;
}

/** Répartition du coût total : coût probable (moyenne) et montants non dépassés dans 50, 80 et 90 % des cas. */
export interface CostSpread {
  expected: number;
  p50: number;
  p80: number;
  p90: number;
  /** Tous les risques et aucune opportunité ; toutes les opportunités et aucun risque. */
  worst: number;
  best: number;
}

export interface RiskExposure {
  /** Faux : la méthode ne règle ni coût ni chance chiffrée ; rien à montrer. */
  configured: boolean;
  lines: ExposureLine[];
  before: CostSpread;
  after: CostSpread;
  /** Réserve conseillée : montant non dépassé dans 80 % des cas, après traitement, jamais négatif. */
  reserve: number;
  /** Délai probable en jours (moyenne), avant traitement ; `null` si aucun risque ne donne de délai. */
  expectedDelay: number | null;
  /** Risques ouverts qui n'entrent pas dans le calcul : coût ou probabilité absents. */
  missing: { id: string; ref: string; title: string }[];
}

const EMPTY: CostSpread = { expected: 0, p50: 0, p80: 0, p90: 0, worst: 0, best: 0 };

/** Montant total et sa chance, par ordre croissant de montant (montants en centimes). */
type Spread = Map<number, number>;

function group(points: Spread): Spread {
  if (points.size <= MAX_POINTS) return points;
  let min = Infinity;
  let max = -Infinity;
  for (const v of points.keys()) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const step = (max - min) / (MAX_POINTS / 2);
  const bins = new Map<number, { p: number; sum: number }>();
  for (const [v, p] of points) {
    const k = Math.round((v - min) / step);
    const b = bins.get(k) ?? { p: 0, sum: 0 };
    b.p += p;
    b.sum += p * v;
    bins.set(k, b);
  }
  const out: Spread = new Map();
  for (const b of bins.values()) {
    const v = b.p > 0 ? Math.round(b.sum / b.p) : 0;
    if (b.p > 0) out.set(v, (out.get(v) ?? 0) + b.p);
  }
  return out;
}

/** Répartition du total de montants indépendants : `amount` signé, `percent` de 0 à 100. */
export function costSpread(risks: readonly { percent: number; amount: number }[]): CostSpread {
  if (risks.length === 0) return EMPTY;
  let points: Spread = new Map([[0, 1]]);
  let expected = 0;
  let worst = 0;
  let best = 0;
  for (const r of risks) {
    const chance = r.percent / 100;
    const cents = Math.round(r.amount * 100);
    expected += chance * cents;
    if (chance > 0) {
      if (cents > 0) worst += cents;
      else best += cents;
    }
    if (chance <= 0 || cents === 0) continue;
    const next: Spread = new Map();
    for (const [v, p] of points) {
      if (chance < 1) next.set(v, (next.get(v) ?? 0) + p * (1 - chance));
      next.set(v + cents, (next.get(v + cents) ?? 0) + p * chance);
    }
    points = group(next);
  }
  const sorted = [...points].sort((a, b) => a[0] - b[0]);
  const at = (share: number): number => {
    let sum = 0;
    // 1e-9 : une somme de chances qui vaut 0,8 à un arrondi binaire près atteint bien 80 %.
    for (const [v, p] of sorted) if ((sum += p) >= share - 1e-9) return v;
    return sorted.at(-1)![0];
  };
  const euros = (c: number) => roundAmount(c / 100);
  return { expected: euros(expected), p50: euros(at(0.5)), p80: euros(at(RESERVE_CONFIDENCE)), p90: euros(at(0.9)), worst: euros(worst), best: euros(best) };
}

const percentOf = (cfg: RiskTypeConfig, item: Item, field: string): number | null => {
  const v = item.fields[field];
  const p = typeof v === 'string' ? cfg.probabilityPercents?.[v] : undefined;
  return p ?? null;
};

type Exposed = Pick<RiskExposure, 'configured' | 'lines' | 'expectedDelay' | 'missing'>;

/** Somme des montants tels qu'ils sont affichés : le total d'un tableau est celui de ses lignes (RCD-16). */
const sumOf = (lines: readonly ExposureLine[], key: 'expected' | 'expectedAfter') => roundAmount(lines.reduce((n, l) => n + l[key], 0));

/** Une ligne par risque ouvert et chiffré, sans la répartition du total. */
function exposed(def: MethodDefinition, risks: RisksConfig | null, raid: RaidConfig | null, items: readonly Item[]): Exposed {
  const types = new Map((risks?.types ?? []).filter((t) => t.costField && t.probabilityPercents && findType(def, t.typeKey)).map((t) => [t.typeKey, t]));
  const lines: ExposureLine[] = [];
  const missing: RiskExposure['missing'] = [];
  let delay: number | null = null;
  for (const it of items) {
    const cfg = types.get(it.typeKey);
    if (!cfg || it.deletedAt || it.copy) continue;
    const category = stateCategory(def, it.typeKey, it.state);
    if (category === 'done' || category === 'cancelled') continue;
    const opportunity = isOpportunity(cfg, it.fields);
    const sign = opportunity ? -1 : 1;
    const percent = percentOf(cfg, it, cfg.probabilityField);
    const days = amountOf(it.fields, cfg.delayField);
    if (percent !== null && days !== null) delay = (delay ?? 0) + (sign * percent * days) / 100;
    const cost = amountOf(it.fields, cfg.costField);
    if (percent === null || cost === null) {
      missing.push({ id: it.id, ref: it.ref, title: it.title });
      continue;
    }
    const review = raid?.riskReviews?.find((r) => r.typeKey === it.typeKey);
    const percentLeft = review?.residualProbabilityField ? percentOf(cfg, it, review.residualProbabilityField) : null;
    const costLeft = amountOf(it.fields, cfg.residualCostField);
    const treated = percentLeft !== null || costLeft !== null;
    const percentAfter = percentLeft ?? percent;
    const costAfter = costLeft ?? cost;
    const expected = roundAmount((sign * percent * cost) / 100);
    const expectedAfter = roundAmount((sign * percentAfter * costAfter) / 100);
    const treatmentCost = amountOf(it.fields, cfg.treatmentCostField);
    lines.push({
      id: it.id,
      ref: it.ref,
      title: it.title,
      opportunity,
      percent,
      cost,
      expected,
      percentAfter,
      costAfter,
      expectedAfter,
      treated,
      treatmentCost,
      treatmentGain: treated && treatmentCost !== null ? roundAmount(expected - expectedAfter - treatmentCost) : null,
    });
  }
  lines.sort((a, b) => Math.abs(b.expectedAfter) - Math.abs(a.expectedAfter) || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
  return { configured: types.size > 0, lines, expectedDelay: delay === null ? null : Math.round(delay * 10) / 10, missing };
}

/** Retard possible de chaque risque ouvert qui a une chance et un délai (chance de 0 à 1 ; délai négatif : une opportunité). */
export function openDelays(def: MethodDefinition, risks: RisksConfig | null, items: readonly Item[]): { id: string; chance: number; days: number }[] {
  const types = new Map((risks?.types ?? []).filter((t) => t.delayField && t.probabilityPercents).map((t) => [t.typeKey, t]));
  return items.flatMap((it) => {
    const cfg = types.get(it.typeKey);
    const category = stateCategory(def, it.typeKey, it.state);
    if (!cfg || it.deletedAt || it.copy || category === 'done' || category === 'cancelled') return [];
    const percent = percentOf(cfg, it, cfg.probabilityField);
    const days = amountOf(it.fields, cfg.delayField);
    return percent && days ? [{ id: it.id, chance: percent / 100, days: isOpportunity(cfg, it.fields) ? -days : days }] : [];
  });
}

/** Coût probable après traitement seul (évolution mois par mois) ; `null` : la méthode ne le suit pas. */
export function expectedCost(def: MethodDefinition, risks: RisksConfig | null, raid: RaidConfig | null, items: readonly Item[]): number | null {
  const x = exposed(def, risks, raid, items);
  return x.configured ? sumOf(x.lines, 'expectedAfter') : null;
}

/** Coût probable des risques ouverts (à faire ou en cours) de tous les types réglés par la méthode. */
export function computeExposure(def: MethodDefinition, risks: RisksConfig | null, raid: RaidConfig | null, items: readonly Item[]): RiskExposure {
  const x = exposed(def, risks, raid, items);
  const { lines } = x;
  const spread = (percent: 'percent' | 'percentAfter', cost: 'cost' | 'costAfter') => costSpread(lines.map((l) => ({ percent: l[percent], amount: l.opportunity ? -l[cost] : l[cost] })));
  const after = { ...spread('percentAfter', 'costAfter'), expected: sumOf(lines, 'expectedAfter') };
  return {
    ...x,
    before: { ...spread('percent', 'cost'), expected: sumOf(lines, 'expected') },
    after,
    // Peu de risques, tous improbables : le montant suffisant 8 fois sur 10 peut être nul ; jamais moins que la moyenne.
    reserve: Math.max(0, after.p80, after.expected),
  };
}
