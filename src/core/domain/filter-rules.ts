/**
 * Conditions d'un filtre (D-920, UC-16) : ce qu'elles proposent, ce qu'elles gardent, comment elles se disent. Fonctions pures, sans méthode :
 * l'appelant donne les informations (`RuleField`) et la valeur de chacune. Une condition incomplète ne cache rien.
 */
import type { FilterRule, FilterRules, RuleMatch, RuleOp, StoredFilter } from '../contracts/filter-rules';
import { periodOf } from '../finance/workload';
import { addDays, formatDateFr, isIsoDate } from './dates';
import { searchFold } from './search-text';

export type RuleKind = 'text' | 'number' | 'date' | 'choice' | 'person' | 'flag' | 'file';

export interface RuleField {
  key: string;
  label: string;
  kind: RuleKind;
  /** Choix proposés (`choice`, `person`). */
  options?: readonly { value: string; label: string }[];
  /** Longue liste (éléments, personnes) : se choisit un par un au lieu de se cocher. */
  long?: boolean;
  unit?: string;
}

/** Valeur d'une information : choix et noms en liste, sinon texte, date ou nombre ; `null` : vide. */
export type RuleValue = readonly string[] | string | number | null;

const OPS: Readonly<Record<RuleKind, readonly RuleOp[]>> = {
  text: ['contains', 'excludes', 'eq', 'empty', 'filled'],
  number: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'empty', 'filled'],
  date: ['period', 'eq', 'lt', 'gt', 'empty', 'filled'],
  choice: ['any', 'none', 'empty', 'filled'],
  person: ['any', 'none', 'empty', 'filled'],
  flag: ['any'],
  file: ['filled', 'empty'],
};
export const opsOf = (kind: RuleKind): readonly RuleOp[] => OPS[kind];
/** L'opération se suffit : aucune valeur à donner. */
export const opAlone = (op: RuleOp): boolean => op === 'empty' || op === 'filled';

export const PERIODS = ['past', 'today', 'tomorrow', 'days7', 'days30', 'week', 'month', 'last7', 'last30'] as const;
export type RulePeriod = (typeof PERIODS)[number];
export const PERIOD_LABELS: Readonly<Record<RulePeriod, string>> = {
  past: 'avant aujourd’hui',
  today: 'aujourd’hui',
  tomorrow: 'demain',
  days7: 'dans les 7 jours',
  days30: 'dans les 30 jours',
  week: 'cette semaine',
  month: 'ce mois-ci',
  last7: 'dans les 7 derniers jours',
  last30: 'dans les 30 derniers jours',
};
export const YES_NO: readonly { value: string; label: string }[] = [
  { value: 'true', label: 'Oui' },
  { value: 'false', label: 'Non' },
];

const WORDS: Readonly<Record<RuleOp, string>> = {
  any: 'est',
  none: 'n’est pas',
  contains: 'contient',
  excludes: 'ne contient pas',
  eq: 'est égal à',
  neq: 'est différent de',
  gt: 'est plus grand que',
  gte: 'est au moins',
  lt: 'est plus petit que',
  lte: 'est au plus',
  period: 'tombe',
  empty: 'est vide',
  filled: 'est rempli',
};
const DATE_WORDS: Partial<Record<RuleOp, string>> = { eq: 'est le', lt: 'est avant le', gt: 'est après le' };
export const opWords = (kind: RuleKind, op: RuleOp): string => (kind === 'date' ? DATE_WORDS[op] : kind === 'text' && op === 'eq' ? 'est exactement' : undefined) ?? WORDS[op];

const FRENCH_NUMBER = /^[+-]?\d+(?:[.,]\d+)?$/;
/** Nombre tapé, avec une virgule ou un point ; `null` : illisible. */
export function ruleNumber(text: string): number | null {
  const t = text.replace(/[\s\u00a0\u202f]/g, '');
  return FRENCH_NUMBER.test(t) ? Number(t.replace(',', '.')) : null;
}

/** La condition est-elle assez remplie pour jouer ? */
export function ruleReady(rule: FilterRule, field: Pick<RuleField, 'kind'> | undefined): boolean {
  if (!field || !opsOf(field.kind).includes(rule.op)) return false;
  if (opAlone(rule.op)) return true;
  const first = rule.values[0] ?? '';
  switch (field.kind) {
    case 'person':
      return (rule.people ?? []).length > 0;
    case 'choice':
    case 'flag':
      return rule.values.length > 0;
    case 'number':
      return ruleNumber(first) !== null;
    case 'date':
      return rule.op === 'period' ? (PERIODS as readonly string[]).includes(first) : isIsoDate(first);
    default:
      return first.trim() !== '';
  }
}

/** Conditions qui jouent pour ces informations ; `null` : aucune. Une information absente de la vue n'y cache rien. */
export function readyRules(rules: FilterRules | null | undefined, fields: ReadonlyMap<string, RuleField>): FilterRules | null {
  if (!rules) return null;
  const groups = rules.groups.map((g) => ({ ...g, rules: g.rules.filter((r) => ruleReady(r, fields.get(r.field))) })).filter((g) => g.rules.length > 0);
  return groups.length > 0 ? { match: rules.match, groups } : null;
}

/** Conditions qui portent quelque chose ; une ligne pas encore remplie ne compte pas et ne s'enregistre pas. */
export function filledRules(rules: FilterRules | null | undefined): FilterRules | null {
  const groups = (rules?.groups ?? []).map((g) => ({ ...g, rules: g.rules.filter((r) => opAlone(r.op) || (r.people ?? []).length > 0 || r.values.some((v) => v.trim() !== '')) })).filter((g) => g.rules.length > 0);
  return rules && groups.length > 0 ? { match: rules.match, groups } : null;
}

export const ruleCount = (rules: FilterRules | null | undefined): number => rules?.groups.reduce((n, g) => n + g.rules.length, 0) ?? 0;

function inRulePeriod(period: string, day: string, today: string): boolean {
  switch (period as RulePeriod) {
    case 'past':
      return day < today;
    case 'today':
      return day === today;
    case 'tomorrow':
      return day === addDays(today, 1);
    case 'days7':
      return day >= today && day <= addDays(today, 6);
    case 'days30':
      return day >= today && day <= addDays(today, 29);
    case 'last7':
      return day <= today && day >= addDays(today, -6);
    case 'last30':
      return day <= today && day >= addDays(today, -29);
    case 'week':
    case 'month': {
      const p = periodOf(period as 'week' | 'month', today);
      return day >= p.start && day <= p.end;
    }
    default:
      return false;
  }
}

export interface RuleContext {
  today: string;
  /** Nom d'aujourd'hui d'une personne renommée ou fusionnée. */
  currentName?: ((name: string) => string) | undefined;
}

const isVoid = (v: RuleValue): boolean => v === null || (typeof v === 'string' ? v.trim() === '' : Array.isArray(v) && v.length === 0);

/** L'élément remplit-il cette condition ? Vide : ni égal, ni plus grand, ni dans une période ; mais « différent » et « n'est pas ». */
export function ruleHolds(rule: FilterRule, field: Pick<RuleField, 'kind'>, value: RuleValue, ctx: RuleContext): boolean {
  if (rule.op === 'empty') return isVoid(value);
  if (rule.op === 'filled') return !isVoid(value);
  const first = rule.values[0] ?? '';
  switch (field.kind) {
    case 'choice':
    case 'flag':
    case 'person': {
      const name = (n: string) => (field.kind === 'person' ? searchFold((ctx.currentName?.(n) ?? n).trim()) : n);
      const wanted = new Set((field.kind === 'person' ? (rule.people ?? []) : rule.values).map(name));
      const own = value === null ? [] : Array.isArray(value) ? (value as readonly string[]) : [String(value)];
      const hit = own.some((v) => wanted.has(name(v)));
      return rule.op === 'none' ? !hit : hit;
    }
    case 'number': {
      const n = ruleNumber(first);
      if (rule.op === 'neq') return value !== n;
      if (typeof value !== 'number' || n === null) return false;
      return rule.op === 'eq' ? value === n : rule.op === 'gt' ? value > n : rule.op === 'gte' ? value >= n : rule.op === 'lt' ? value < n : value <= n;
    }
    case 'date':
      if (!isIsoDate(value)) return false;
      return rule.op === 'period' ? inRulePeriod(first, value, ctx.today) : rule.op === 'eq' ? value === first : rule.op === 'lt' ? value < first : value > first;
    default: {
      const own = searchFold(value === null ? '' : Array.isArray(value) ? value.join(' ') : String(value));
      const wanted = searchFold(first).trim();
      return rule.op === 'eq' ? own.trim() === wanted : own.includes(wanted) === (rule.op === 'contains');
    }
  }
}

const joined = <T>(match: RuleMatch, list: readonly T[], test: (x: T) => boolean): boolean => (match === 'all' ? list.every(test) : list.some(test));

/** `rules` : déjà réduites par `readyRules`. */
export function rulesHold(rules: FilterRules, fields: ReadonlyMap<string, RuleField>, valueOf: (key: string) => RuleValue, ctx: RuleContext): boolean {
  return joined(rules.match, rules.groups, (g) => joined(g.match, g.rules, (r) => ruleHolds(r, fields.get(r.field)!, valueOf(r.field), ctx)));
}

/** Une condition en mots : « Priorité est Haute ou Moyenne ». */
export function ruleWords(rule: FilterRule, field: RuleField, currentName: (name: string) => string = (n) => n): string {
  const start = `${field.label} ${opWords(field.kind, rule.op)}`;
  if (opAlone(rule.op)) return start;
  const first = rule.values[0] ?? '';
  const label = (v: string) => (field.kind === 'flag' ? YES_NO : (field.options ?? [])).find((o) => o.value === v)?.label ?? 'choix retiré';
  switch (field.kind) {
    case 'person':
      return `${start} ${(rule.people ?? []).map(currentName).join(' ou ')}`;
    case 'choice':
    case 'flag':
      return `${start} ${rule.values.map(label).join(' ou ')}`;
    case 'number':
      return `${start} ${first.replace('.', ',')}${field.unit ? ` ${field.unit}` : ''}`;
    case 'date':
      return `${start} ${rule.op === 'period' ? PERIOD_LABELS[first as RulePeriod] : formatDateFr(first)}`;
    default:
      return `${start} « ${first.trim()} »`;
  }
}

/** Toutes les conditions qui jouent, dans une phrase ; un groupe de plusieurs conditions est entre parenthèses s'il n'est pas seul. */
export function rulesWords(rules: FilterRules, fields: ReadonlyMap<string, RuleField>, currentName?: (name: string) => string): string {
  const link = (m: RuleMatch) => (m === 'all' ? ' et ' : ' ou ');
  const groups = rules.groups.map((g) => ({ many: g.rules.length > 1, text: g.rules.map((r) => ruleWords(r, fields.get(r.field)!, currentName)).join(link(g.match)) }));
  return groups.map((g) => (groups.length > 1 && g.many ? `(${g.text})` : g.text)).join(link(rules.match));
}

/** Réécrit les noms de personnes de conditions (`null` : le nom part). Rend le même objet si rien ne change. */
export function mapRulesPeople(rules: FilterRules, change: (name: string) => string | null): FilterRules {
  const names = (list: readonly string[]): string[] => [...new Set(list.map(change).filter((n): n is string => n !== null))];
  const next: FilterRules = { ...rules, groups: rules.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (r.people ? { ...r, people: names(r.people) } : r)) })) };
  return JSON.stringify(next) === JSON.stringify(rules) ? rules : next;
}

/** Réécrit les noms de personnes d'un filtre gardé (`null` : le nom part). Rend le même objet si rien ne change. */
export function mapFilterPeople(filter: StoredFilter, change: (name: string) => string | null): StoredFilter {
  const names = (list: readonly string[]): string[] => [...new Set(list.map(change).filter((n): n is string => n !== null))];
  const next: StoredFilter = {
    ...filter,
    people: names(filter.people),
    ...(filter.rules ? { rules: mapRulesPeople(filter.rules, change) } : {}),
  };
  return JSON.stringify(next) === JSON.stringify(filter) ? filter : next;
}
/** Le filtre nomme-t-il une personne qui répond à ce test ? */
export const filterCites = (filter: StoredFilter, test: (name: string) => boolean): boolean =>
  filter.people.some(test) || (filter.rules?.groups.some((g) => g.rules.some((r) => r.people?.some(test))) ?? false);
