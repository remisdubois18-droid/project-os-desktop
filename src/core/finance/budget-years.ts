/**
 * BAO-8, sous-étape 4c-1 (D-269, D-270, D-271) — plusieurs années d'une ligne budgétaire : calcul **pur**, sans écran ni
 * branchement (4c-2 le lira dans `computeBudget`).
 *
 * - Années de la ligne : de l'année de sa date (`budgetLineDate`) à celle de sa fin (`endDateField`) ; sans fin, ou fin avant
 *   le début, une seule année. Une année se lit sur les quatre premiers caractères de la date (`yearOf`), jamais par `Date`.
 * - Répartition prévue (`plannedSplitField`, champ `text`) : liste « année : montant » séparée par « ; » ou des retours à la
 *   ligne ; un montant peut finir par le signe « € » (D-271, réponse 22) ; une liste illisible (année non numérique, montant
 *   négatif ou mal écrit, plus de deux décimales, année hors des années de la ligne, année répétée) n'est pas devinée. Sur une
 *   ligne sans date, les années viennent de la répartition elle-même (1900 à 2199 ; réponse 23). Dès qu'une répartition est
 *   lisible, le prévu non couvert va dans « Non réparti », quelle que soit la durée de la ligne (réponse 24) ; jamais négatif,
 *   jamais partagé à parts égales.
 * - Paiement prévu (`plannedDateField`, D-571) : le prévu sans répartition va à son année, et cette année est admise dans une
 *   répartition. Le commandé et le payé ne le lisent jamais.
 * - Payé et commandé par année : une commande compte à l'année de sa `date`, une facture au payé de l'année de sa `paidDate`
 *   (même hors des années de la ligne) ; une facture sans date de paiement n'entre dans aucun payé par année et n'ajoute rien
 *   au commandé par année (facturé ne vaut jamais payé). Le reste non couvert par une pièce datée va dans l'année de la ligne
 *   si elle n'en a qu'une, sinon en « année non connue » (`year: null`) ; des pièces datées supérieures aux montants de la ligne
 *   restent à leurs années, l'écart est dit et le reste non daté vaut 0.
 */
import type { BudgetLine, BudgetLinkedSource, BudgetTypeConfig } from '../contracts/api/finance';
import type { FieldValues } from '../contracts/entities';
import type { ObjectTypeDef } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import { budgetLineDate, enteredPlannedDate, yearOf } from './budget-outlook';

/** Années d'une ligne ; `endYear` et `endDate` `null` quand la ligne n'a qu'une année faute de fin retenue. */
export interface LineSpan {
  startYear: number | null;
  endYear: number | null;
  endDate: string | null;
  /** `end_before_start` : fin avant le début (une seule année) ; `no_start` : fin sans date de ligne (aucune année connue). */
  issue: 'end_before_start' | 'no_start' | null;
}

/** Années d'une ligne d'après sa date (début) et sa fin, toutes deux AAAA-MM-JJ ; une date invalide est ignorée. */
export function lineSpan(start: string | null, end: unknown): LineSpan {
  const s = isIsoDate(start) ? start : null;
  const e = isIsoDate(end) ? end : null;
  const startYear = yearOf(s);
  if (e === null) return { startYear, endYear: null, endDate: null, issue: null };
  if (s === null) return { startYear: null, endYear: null, endDate: null, issue: 'no_start' };
  if (e < s) return { startYear, endYear: null, endDate: null, issue: 'end_before_start' };
  return { startYear, endYear: yearOf(e), endDate: e, issue: null };
}

/** Années d'une ligne lue par la configuration de son type (date de la ligne, `endDateField`). */
export function budgetLineSpan(type: ObjectTypeDef | undefined, cfg: BudgetTypeConfig, fields: FieldValues): LineSpan {
  return lineSpan(budgetLineDate(type, cfg, fields), cfg.endDateField ? fields[cfg.endDateField] : null);
}

/** Vrai si la ligne couvre plusieurs années civiles. */
export const spansYears = (span: LineSpan): boolean => span.startYear !== null && span.endYear !== null && span.endYear > span.startYear;

const inSpan = (span: LineSpan, year: number): boolean => span.startYear !== null && year >= span.startYear && year <= (span.endYear ?? span.startYear);

/* ------------------------------------------------------------------ répartition prévue */

export interface PlannedSplitEntry {
  year: number;
  amount: number;
}

/**
 * Montant écrit à la française ou non : « 8000 », « 8 000 », « 8 000,50 », « 999.5 », suivi ou non du signe « € » (réponse 22 :
 * seul « € », un seul, en fin, avec ou sans espace ordinaire, insécable ou fine ; quelle que soit la devise du budget). Une ou
 * deux décimales au plus : « 8.000 » et « 8,000 » sont illisibles, jamais lus 8 € en silence (choix de la coordination, D-273).
 * Aucun signe moins.
 */
const AMOUNT = /^((?:\d{1,3}(?:[\u0020\u00a0\u202f]\d{3})+|\d+)(?:[.,]\d{1,2})?)(?:[\u0020\u00a0\u202f\u2009]?€)?$/;
/** Années admises d'une répartition sur une ligne sans date (aucune année de la ligne à vérifier ; R1.3). */
const FIRST_YEAR = 1900;
const LAST_YEAR = 2199;
const ENTRY = /^(\d{4})\s*:\s*(.*)$/;

/**
 * Lit une répartition « année : montant » ; `null` sans répartition (champ vide ou absent), `{ unreadable: true }` pour une
 * liste illisible, sinon les entrées par années croissantes.
 */
export function readPlannedSplit(text: unknown, span: LineSpan): { entries: PlannedSplitEntry[] } | { unreadable: true } | null {
  if (typeof text !== 'string' || !text.trim()) return null;
  const entries: PlannedSplitEntry[] = [];
  for (const raw of text.split(/[;\n\r]+/)) {
    const part = raw.trim();
    if (!part) continue;
    const m = ENTRY.exec(part);
    const amount = AMOUNT.exec(m?.[2]?.trim() ?? '')?.[1];
    if (!m || amount === undefined) return { unreadable: true };
    const year = Number(m[1]);
    const admitted = span.startYear === null ? year >= FIRST_YEAR && year <= LAST_YEAR : inSpan(span, year);
    if (!admitted || entries.some((x) => x.year === year)) return { unreadable: true };
    entries.push({ year, amount: Number(amount.replace(/[\u0020\u00a0\u202f]/g, '').replace(',', '.')) });
  }
  if (entries.length === 0) return null;
  return { entries: entries.sort((a, b) => a.year - b.year) };
}

/** Années qu'une répartition peut citer : celles de la ligne, étendues à celle de son paiement prévu. */
function splitSpan(span: LineSpan, paymentYear: number | null | undefined): LineSpan {
  if (paymentYear == null || span.startYear === null) return span;
  return { ...span, startYear: Math.min(span.startYear, paymentYear), endYear: Math.max(span.endYear ?? span.startYear, paymentYear) };
}

const cents = (n: number): number => Math.round(n * 100);

export interface PlannedByYear {
  plannedByYear: PlannedSplitEntry[];
  plannedUnallocated: number | null;
  plannedSplitIssue: 'unreadable' | 'over_planned' | null;
  /** Écart dit quand la répartition dépasse le prévu (« répartition supérieure au prévu de 500 € ») ; 0 sinon. */
  plannedSplitExcess: number;
}

/**
 * Prévu par année d'une ligne : les montants de sa répartition, chacun à son année ; « Non réparti » = prévu − répartition,
 * jamais négatif, dès qu'une répartition est lisible (toute durée, réponses 23 et 24). Sans répartition lisible : tout le prévu
 * (borné à 0) en « Non réparti » pour une ligne sur plusieurs années ; `null` pour une ligne d'une seule année (prévu dans son
 * année) ou sans date (« Sans année »), ou dont l'année du paiement prévu (`paymentYear`) est connue. `tracked` : le type suit le
 * prévu (un prévu vide compte 0).
 */
export function plannedByYear(p: { planned: number | null; tracked: boolean; split: unknown; span: LineSpan; paymentYear?: number | null }): PlannedByYear {
  const none: PlannedByYear = { plannedByYear: [], plannedUnallocated: null, plannedSplitIssue: null, plannedSplitExcess: 0 };
  if (!p.tracked) return none;
  const planned = p.planned ?? 0;
  const several = spansYears(p.span) && p.paymentYear == null;
  const read = readPlannedSplit(p.split, splitSpan(p.span, p.paymentYear));
  const whole = several ? Math.max(0, planned) : null;
  if (read === null) return { ...none, plannedUnallocated: whole };
  if ('unreadable' in read) return { ...none, plannedUnallocated: whole, plannedSplitIssue: 'unreadable' };
  const gap = cents(planned) - read.entries.reduce((s, x) => s + cents(x.amount), 0);
  return {
    plannedByYear: read.entries,
    plannedUnallocated: Math.max(0, gap) / 100,
    plannedSplitIssue: gap < 0 ? 'over_planned' : null,
    plannedSplitExcess: gap < 0 ? -gap / 100 : 0,
  };
}

/** Entrées lisibles de la répartition d'une ligne (vide si absente, illisible ou non désignée) : valeurs « montants » de l'IA. */
export function plannedSplitEntries(type: ObjectTypeDef | undefined, cfg: BudgetTypeConfig, fields: FieldValues): PlannedSplitEntry[] {
  if (!cfg.plannedSplitField) return [];
  const read = readPlannedSplit(fields[cfg.plannedSplitField], splitSpan(budgetLineSpan(type, cfg, fields), yearOf(enteredPlannedDate(cfg, fields))));
  return read && 'entries' in read ? read.entries : [];
}

/* ------------------------------------------------------------------ payé et commandé par année */

export type AmountByYear = { year: number | null; amount: number }[];

export interface RealByYear {
  committedByYear: AmountByYear;
  actualByYear: AmountByYear;
  datedOverLine: boolean;
}

/** Pièce datée retenue : année et montant (en centimes), ou `null` si elle ne compte dans aucune année de cette mesure. */
function datedPiece(s: BudgetLinkedSource, measure: 'committed' | 'actual'): { year: number; cents: number } | null {
  if (typeof s.amount !== 'number' || !Number.isFinite(s.amount)) return null;
  const date = measure === 'committed' ? (s.kind === 'order' ? s.date : undefined) : s.kind === 'invoice' ? s.paidDate : undefined;
  if (!isIsoDate(date)) return null;
  return { year: yearOf(date)!, cents: cents(s.amount) };
}

function byYear(span: LineSpan, total: number, pieces: { year: number; cents: number }[]): { rows: AmountByYear; over: boolean } {
  const sums = new Map<number | null, number>();
  for (const p of pieces) sums.set(p.year, (sums.get(p.year) ?? 0) + p.cents);
  const dated = pieces.reduce((s, p) => s + p.cents, 0);
  const rest = cents(total) - dated;
  const restYear = spansYears(span) ? null : span.startYear;
  /* Sans pièce datée, le montant saisi va tel quel (même négatif, R1.5) ; avec des pièces datées, seul un reste positif. */
  if (pieces.length === 0 ? rest !== 0 : rest > 0) sums.set(restYear, (sums.get(restYear) ?? 0) + rest);
  const rows = [...sums.entries()]
    .filter(([, c]) => c !== 0)
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a - b))
    .map(([year, c]) => ({ year, amount: c / 100 }));
  return { rows, over: pieces.length > 0 && rest < 0 };
}

/**
 * Payé et commandé par année d'une ligne. `committed` et `actual` : montants saisis sur la ligne (vide compté 0 quand le type
 * suit la mesure, `tracked`) ; `sources` : pièces liées (paramètre `extra`), datées ou non.
 */
export function realByYear(p: {
  span: LineSpan;
  committed: number | null;
  actual: number | null;
  tracked: { committed: boolean; actual: boolean };
  sources?: readonly BudgetLinkedSource[];
}): RealByYear {
  const sources = p.sources ?? [];
  const measure = (m: 'committed' | 'actual') => {
    if (!p.tracked[m]) return { rows: [], over: false };
    const pieces = sources.flatMap((s) => datedPiece(s, m) ?? []);
    return byYear(p.span, p[m] ?? 0, pieces);
  };
  const c = measure('committed');
  const a = measure('actual');
  return { committedByYear: c.rows, actualByYear: a.rows, datedOverLine: c.over || a.over };
}

/* ------------------------------------------------------------------ une ligne, tout en un (lu par 4c-2) */

export type LineYearsOutlook = Required<Pick<BudgetLine, 'endDate' | 'endYear' | 'plannedByYear' | 'plannedUnallocated' | 'plannedSplitIssue' | 'actualByYear' | 'committedByYear' | 'datedOverLine'>>;

/** Champs « années » d'une ligne (contrat `BudgetLine`, 4c) : fin, prévu par année, payé et commandé par année. */
export function lineYearsOutlook(p: {
  type: ObjectTypeDef | undefined;
  cfg: BudgetTypeConfig;
  fields: FieldValues;
  planned: number | null;
  committed: number | null;
  actual: number | null;
  sources?: readonly BudgetLinkedSource[];
}): LineYearsOutlook {
  const span = budgetLineSpan(p.type, p.cfg, p.fields);
  const planned = plannedByYear({ planned: p.planned, tracked: Boolean(p.cfg.plannedField), split: p.cfg.plannedSplitField ? p.fields[p.cfg.plannedSplitField] : undefined, span, paymentYear: yearOf(enteredPlannedDate(p.cfg, p.fields)) });
  const real = realByYear({ span, committed: p.committed, actual: p.actual, tracked: { committed: Boolean(p.cfg.committedField), actual: Boolean(p.cfg.actualField) }, ...(p.sources ? { sources: p.sources } : {}) });
  return {
    endDate: span.endDate,
    endYear: span.endYear,
    plannedByYear: planned.plannedByYear,
    plannedUnallocated: planned.plannedUnallocated,
    plannedSplitIssue: planned.plannedSplitIssue,
    committedByYear: real.committedByYear,
    actualByYear: real.actualByYear,
    datedOverLine: real.datedOverLine,
  };
}
