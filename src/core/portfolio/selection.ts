/**
 * Choix des projets sous un budget et une charge (D-576) — calcul pur et reproductible. Il cherche, parmi les projets et demandes
 * laissés en « automatique », l'ensemble de plus fort score total qui tient dans les limites, une fois comptés ceux que la personne
 * impose. Ce qui manque (score, coût, charge) n'est jamais inventé : l'élément reste dehors et l'écran dit pourquoi. Deux devises ne
 * s'additionnent pas. Le résultat est une proposition, jamais une décision.
 */
import { sameMoney } from './currency';
import type { PortfolioSelection, SelectionCandidate, SelectionEntry, SelectionKind, SelectionMode } from '../contracts/api/portfolio-selection';
import { withUnit } from '../domain/spacing';
import { plural } from '../domain/text';
import { formatAmount, formatMoney, roundAmount, sumAmounts } from '../finance/format';

export type SelectionLimits = Pick<PortfolioSelection, 'budget' | 'currency' | 'loadDays' | 'entries'>;

/** Pourquoi un élément est retenu ou non. */
export type SelectionReason = 'forced_in' | 'best' | 'forced_out' | 'no_score' | 'other_currency' | 'no_cost' | 'no_load' | 'no_value' | 'over_budget' | 'over_load' | 'better_mix';

export const SELECTION_REASON_LABELS: Record<SelectionReason, string> = {
  forced_in: 'Retenu par vous',
  best: 'Meilleur score dans les limites',
  forced_out: 'Écarté par vous',
  no_score: 'Notes incomplètes',
  other_currency: 'Coût dans une autre devise',
  no_cost: 'Coût à renseigner',
  no_load: 'Charge à renseigner',
  no_value: 'Score nul',
  over_budget: 'Coûte plus que ce qui reste',
  over_load: 'Demande plus de jours que ce qui reste',
  better_mix: 'Un autre ensemble rapporte plus',
};

export const SELECTION_MODE_LABELS: Record<SelectionMode, string> = { auto: 'Automatique', in: 'Toujours retenir', out: 'Toujours écarter' };

export interface SelectionRow {
  kind: SelectionKind;
  id: string;
  ref: string | null;
  name: string;
  mode: SelectionMode;
  kept: boolean;
  reason: SelectionReason;
  score: number | null;
  /** Coût compté dans la devise de l'essai ; null : inconnu ou dans une autre monnaie. */
  cost: number | null;
  /**
   * Coût et devise d'origine quand la devise n'est pas celle de l'essai. Avec un `cost`, la monnaie est la même et seule la base de TVA
   * diffère (« € HT » dans un essai en « € ») : le coût est compté tel quel, et l'essai le dit (D-1220).
   */
  foreign: { cost: number; currency: string } | null;
  costTyped: boolean;
  /** Demande d'origine qui donne le coût, tant que le budget du projet est vide. */
  costFrom?: string;
  loadDays: number | null;
  loadTyped: boolean;
}

export interface SelectionOutcome {
  rows: SelectionRow[];
  kept: number;
  cost: number;
  loadDays: number;
  /** Éléments retenus (imposés) dont le coût ou la charge manque : le total est un minimum. */
  keptWithoutCost: number;
  keptWithoutLoad: number;
  /** Somme des scores retenus, et de tous les éléments notés. */
  score: number;
  scoreAll: number;
  overBudget: boolean;
  overLoad: boolean;
  /** Faux si la recherche a été arrêtée à sa borne : bon ensemble, peut-être pas le meilleur. */
  exact: boolean;
}

/** Nombre de combinaisons examinées au plus : au-delà, la meilleure trouvée est rendue, et dite telle (`exact`). */
const MAX_STEPS = 200_000;
/** Écart toléré entre deux totaux de scores ; les coûts et les jours se comparent en centièmes entiers, sans écart. */
const EPS = 1e-9;
/** Centièmes entiers : une suite de soustractions sur des nombres à virgule finirait sous zéro et fausserait la recherche. */
const hundredths = (n: number): number => (Number.isFinite(n) ? Math.round(roundAmount(n) * 100) : n);

interface Option {
  key: string;
  value: number;
  cost: number;
  load: number;
}

/**
 * Séparation et évaluation : options rangées par score rapporté à leur part des limites, borne haute = remplissage fractionnaire de
 * chaque limite (la plus basse des deux). À score égal, l'ensemble le moins cher. Coûts, charges et limites en centièmes entiers.
 */
function bestSubset(options: readonly Option[], budget: number, load: number, maxSteps: number): { keys: Set<string>; exact: boolean } {
  const part = (used: number, limit: number) => (Number.isFinite(limit) && limit > 0 ? used / limit : 0);
  const weight = (o: Option) => part(o.cost, budget) + part(o.load, load);
  const fits = options.filter((o) => o.cost <= budget && o.load <= load);
  const list = [...fits].sort((a, b) => b.value * (weight(a) + EPS) - a.value * (weight(b) + EPS) || a.cost - b.cost || a.key.localeCompare(b.key));
  const byRatio = (use: (o: Option) => number) => list.map((_, i) => i).sort((i, j) => list[j]!.value * (use(list[i]!) + EPS) - list[i]!.value * (use(list[j]!) + EPS));
  const costOrder = byRatio((o) => o.cost);
  const loadOrder = byRatio((o) => o.load);
  const fill = (order: readonly number[], from: number, room: number, use: (o: Option) => number): number => {
    if (!Number.isFinite(room)) return Infinity;
    let left = room;
    let total = 0;
    for (const i of order) {
      if (i < from) continue;
      const o = list[i]!;
      const u = use(o);
      if (u <= left) {
        total += o.value;
        left -= u;
      } else return total + (o.value * left) / u;
    }
    return total;
  };
  const rest = new Array<number>(list.length + 1).fill(0);
  for (let i = list.length - 1; i >= 0; i -= 1) rest[i] = rest[i + 1]! + list[i]!.value;

  let best = { value: 0, cost: 0, picks: [] as number[] };
  let steps = 0;
  // Pile explicite : la profondeur ne dépend pas du nombre d'éléments. L'option « prendre » est explorée la première.
  const stack: { i: number; value: number; cost: number; load: number; picks: readonly number[] }[] = [{ i: 0, value: 0, cost: 0, load: 0, picks: [] }];
  while (stack.length > 0 && steps < maxSteps) {
    const n = stack.pop()!;
    steps += 1;
    if (n.value > best.value + EPS || (Math.abs(n.value - best.value) <= EPS && n.cost < best.cost)) best = { value: n.value, cost: n.cost, picks: [...n.picks] };
    if (n.i >= list.length) continue;
    const bound = n.value + Math.min(rest[n.i]!, fill(costOrder, n.i, budget - n.cost, (o) => o.cost), fill(loadOrder, n.i, load - n.load, (o) => o.load));
    if (bound < best.value - EPS || (bound <= best.value + EPS && n.cost >= best.cost)) continue;
    const o = list[n.i]!;
    stack.push({ ...n, i: n.i + 1 });
    if (n.cost + o.cost <= budget && n.load + o.load <= load) stack.push({ i: n.i + 1, value: n.value + o.value, cost: n.cost + o.cost, load: n.load + o.load, picks: [...n.picks, n.i] });
  }
  const keys = new Set(best.picks.map((i) => list[i]!.key));
  const exact = stack.length === 0;
  if (!exact) {
    // Recherche arrêtée à sa borne : ce qui tient encore est ajouté, pour que rien ne reste dehors sans raison.
    let cost = best.cost;
    let used = best.picks.reduce((n, i) => n + list[i]!.load, 0);
    for (const o of list) {
      if (keys.has(o.key) || cost + o.cost > budget || used + o.load > load) continue;
      keys.add(o.key);
      cost += o.cost;
      used += o.load;
    }
  }
  return { keys, exact };
}

export const selectionKey = (x: { kind: SelectionKind; id: string }): string => `${x.kind}:${x.id}`;

/** Projets d'un essai que cet ordinateur ne compte pas, clos ou absents : reçu d'un autre administrateur (D-543), l'essai n'a pas ici le même résultat. */
export function uncountedProjects(entries: readonly SelectionEntry[], candidates: readonly SelectionCandidate[]): number {
  const here = new Set(candidates.map(selectionKey));
  return entries.filter((e) => e.kind === 'project' && !here.has(selectionKey(e))).length;
}
export const uncountedText = (n: number): string =>
  `${plural(n, 'projet de cet essai ne compte pas : il est clos, ou absent de cet ordinateur', 'projets de cet essai ne comptent pas : ils sont clos, ou absents de cet ordinateur')}.`;

export function solveSelection(limits: SelectionLimits, candidates: readonly SelectionCandidate[], maxSteps = MAX_STEPS): SelectionOutcome {
  const entries = new Map(limits.entries.map((e) => [selectionKey(e), e]));
  const rows = candidates.map((c): SelectionRow => {
    const e = entries.get(selectionKey(c));
    const typed = e?.cost ?? null;
    const same = c.currency === limits.currency;
    const near = sameMoney(c.currency, limits.currency);
    return {
      kind: c.kind,
      id: c.id,
      ref: c.ref,
      name: c.name,
      mode: e?.mode ?? 'auto',
      kept: false,
      reason: 'better_mix',
      score: c.score,
      cost: typed ?? (near ? c.cost : null),
      foreign: typed === null && !same && c.cost !== null ? { cost: c.cost, currency: c.currency } : null,
      costTyped: typed !== null,
      ...(typed === null && c.costFrom !== undefined ? { costFrom: c.costFrom } : {}),
      loadDays: e?.loadDays ?? c.loadDays,
      loadTyped: (e?.loadDays ?? null) !== null,
    };
  });
  const budget = limits.budget ?? Infinity;
  const load = limits.loadDays ?? Infinity;
  const forced = rows.filter((r) => r.mode === 'in');
  const usedCost = sumAmounts(forced.map((r) => r.cost ?? 0));
  const usedLoad = sumAmounts(forced.map((r) => r.loadDays ?? 0));
  const free: SelectionRow[] = [];
  for (const r of rows) {
    if (r.mode === 'in') Object.assign(r, { kept: true, reason: 'forced_in' });
    else if (r.mode === 'out') r.reason = 'forced_out';
    else if (r.score === null) r.reason = 'no_score';
    // Sans limite de budget, un coût absent n'empêche rien ; avec une limite, il ne peut pas être compté.
    else if (r.foreign && r.cost === null && limits.budget !== null) r.reason = 'other_currency';
    else if (r.cost === null && limits.budget !== null) r.reason = 'no_cost';
    else if (r.loadDays === null && limits.loadDays !== null) r.reason = 'no_load';
    else if (r.score <= 0) r.reason = 'no_value';
    else free.push(r);
  }
  const roomCost = Math.max(0, hundredths(budget) - hundredths(usedCost));
  const roomLoad = Math.max(0, hundredths(load) - hundredths(usedLoad));
  const found = bestSubset(free.map((r) => ({ key: selectionKey(r), value: r.score!, cost: hundredths(r.cost ?? 0), load: hundredths(r.loadDays ?? 0) })), roomCost, roomLoad, maxSteps);
  for (const r of free) if (found.keys.has(selectionKey(r))) Object.assign(r, { kept: true, reason: 'best' });
  const out = outcomeOf(limits, rows, found.exact);
  for (const r of free) if (!r.kept) r.reason = sumAmounts([out.cost, r.cost ?? 0]) > roundAmount(budget) ? 'over_budget' : sumAmounts([out.loadDays, r.loadDays ?? 0]) > roundAmount(load) ? 'over_load' : 'better_mix';
  return out;
}

/** Totaux d'un essai d'après ses lignes ; repris tels quels quand une ligne est effacée d'un essai déjà gardé. */
export function outcomeOf(limits: Pick<SelectionLimits, 'budget' | 'loadDays'>, rows: SelectionRow[], exact: boolean): SelectionOutcome {
  const kept = rows.filter((r) => r.kept);
  const cost = sumAmounts(kept.map((r) => r.cost ?? 0));
  const loadDays = sumAmounts(kept.map((r) => r.loadDays ?? 0));
  const total = (list: readonly SelectionRow[]) => list.reduce((n, r) => n + (r.score ?? 0), 0);
  return {
    rows,
    kept: kept.length,
    cost,
    loadDays,
    keptWithoutCost: kept.filter((r) => r.cost === null).length,
    keptWithoutLoad: kept.filter((r) => r.loadDays === null).length,
    score: total(kept),
    scoreAll: total(rows),
    overBudget: limits.budget !== null && cost > roundAmount(limits.budget),
    overLoad: limits.loadDays !== null && loadDays > roundAmount(limits.loadDays),
    exact,
  };
}

/* ------------------------------------------------------------------ Courbe et répartition */

export interface CurvePoint {
  budget: number;
  /** Part du score total en pour cent, sans arrondi : l'écran arrondit une seule fois, comme le résumé. */
  score: number;
  kept: number;
}

/**
 * Ce que rapporte chaque budget : du coût des éléments imposés au coût de tout ce qui est chiffré, en `steps` paliers égaux, plus le
 * budget de l'essai. Les autres limites et les choix imposés ne changent pas. Vide si rien n'est chiffré.
 */
export function budgetCurve(limits: SelectionLimits, candidates: readonly SelectionCandidate[], steps = 10): CurvePoint[] {
  const all = solveSelection({ ...limits, budget: null }, candidates, 1).rows.filter((r) => r.mode !== 'out' && r.cost !== null && (r.mode === 'in' || (r.score ?? 0) > 0));
  const low = sumAmounts(all.filter((r) => r.mode === 'in').map((r) => r.cost!));
  const high = sumAmounts(all.map((r) => r.cost!));
  if (high <= low) return [];
  const budgets = new Set(Array.from({ length: steps + 1 }, (_, i) => Math.round(low + ((high - low) * i) / steps)));
  budgets.delete(Math.round(high));
  budgets.add(high);
  const own = limits.budget;
  if (own !== null && own >= low && own <= high) {
    // Le budget de l'essai prend la place du point voisin : deux points presque égaux feraient croire à un palier.
    for (const b of [...budgets]) if (b !== low && b !== high && Math.abs(b - own) < (high - low) / steps / 2) budgets.delete(b);
    budgets.add(own);
  }
  return [...budgets]
    .sort((a, b) => a - b)
    .map((budget) => {
      const o = solveSelection({ ...limits, budget }, candidates, 20_000);
      return { budget, score: (scoreShare(o) ?? 0) * 100, kept: o.kept };
    });
}

/** Part du score retenu sur le score de tout ce qui est noté, de 0 à 1 ; `null` : rien n'est noté. */
export const scoreShare = (o: Pick<SelectionOutcome, 'score' | 'scoreAll'>): number | null => (o.scoreAll > 0 ? o.score / o.scoreAll : null);

/** Un total auquel il manque un chiffre est un minimum : « (1 sans coût) », vide sinon. */
export const lacking = (n: number, what: 'coût' | 'charge'): string => (n > 0 ? ` (${n} sans ${what})` : '');

/** « Dont 1 coût en € HT, compté tel quel : l’essai est en €. » (D-1220) ; vide : aucun. */
export function asIsText(currency: string, rows: readonly SelectionRow[]): string {
  const from = rows.filter((r) => r.kept && r.cost !== null && r.foreign !== null).map((r) => r.foreign!.currency);
  if (from.length === 0) return '';
  return `Dont ${plural(from.length, 'coût', 'coûts')} en ${[...new Set(from)].sort((a, b) => a.localeCompare(b, 'fr')).join(' ou en ')}, ${from.length > 1 ? 'comptés tels quels' : 'compté tel quel'} : l’essai est en ${currency}.`;
}

/** Coût d'une ligne avec sa devise : celle d'origine, tant que la personne ne l'a pas écrit elle-même ; `null` : pas de coût. */
export const rowCostText = (r: Pick<SelectionRow, 'cost' | 'foreign' | 'costFrom'>, currency: string): string | null =>
{
  const [cost, unit] = r.foreign ? [r.foreign.cost, r.foreign.currency] : [r.cost, currency];
  return cost === null ? null : `${withUnit(formatMoney(cost), unit)}${r.costFrom ? ` (d’après ${r.costFrom})` : ''}`;
};

/** Texte proposé pour l'arbitrage. Aucun nom : ils sont dans les lignes, d'où un projet effacé peut être retiré. */
export function decisionText(s: Pick<PortfolioSelection, 'budget' | 'currency' | 'loadDays'>, o: SelectionOutcome): string {
  const money = (n: number) => `${formatMoney(n)} ${s.currency}`;
  // Les jours ne se disent que s'ils limitent l'essai, comme à l'écran.
  const days = s.loadDays === null ? '' : `, ${formatAmount(o.loadDays)} j${lacking(o.keptWithoutLoad, 'charge')} sur ${formatAmount(s.loadDays)}`;
  return `${plural(o.kept, 'élément retenu', 'éléments retenus')} sur ${o.rows.length}, pour ${money(o.cost)}${lacking(o.keptWithoutCost, 'coût')}${s.budget !== null ? ` sur un budget de ${money(s.budget)}` : ''}${days}. ${asIsText(s.currency, o.rows)}`.trim();
}

/** Ordre d'affichage : retenus d'abord, puis le meilleur score ; sans score à la fin. */
export function displayOrder(rows: readonly SelectionRow[]): SelectionRow[] {
  return [...rows].sort((a, b) => Number(b.kept) - Number(a.kept) || (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name, 'fr'));
}
