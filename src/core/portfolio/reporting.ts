/**
 * Calcul des rapports sur tous les projets (D-577) — pur : des lignes d'origine (`ReportFact`) et une composition donnent des valeurs.
 * Une valeur absente n'est jamais comptée pour zéro, deux devises ne s'additionnent pas ; ce qui est laissé de côté est dit en phrases.
 */
import { REQUEST_STATUS_LABELS, REQUEST_URGENCY_LABELS } from '../contracts/api/portfolio-demand';
import {
  axisOf,
  citedFields,
  dimLabel,
  dimsOf,
  fieldOfDim,
  fieldOfMeasure,
  isBudgetMeasure,
  isFieldDim,
  isMonthDim,
  isPersonDim,
  measureLabel,
  REPORT_MEASURE_DEFS,
  REPORT_ROWS_MAX,
  REPORT_SHARED_DIMS,
  REPORT_SOURCE_DEFS,
  placeLabel,
  usesBudgetYear,
  usesFields,
  type FixedDim,
  type FixedMeasure,
  type OwnUnit,
  type ReportDefinition,
  type ReportDim,
  type ReportFilterName,
  type ReportGroup,
  type ReportKey,
  type ReportMeasure,
  type ReportPeriod,
  type ReportReading,
  type ReportRows,
  type ReportRun,
  type ReportSeries,
  type ReportSource,
  type ReportWidget,
  type ReportWidgetResult,
} from '../contracts/api/portfolio-reports';
import type { StateCategory } from '../contracts/method';
import { plural } from '../domain/text';
import { pushTo } from '../domain/grouping';
import { sumAmounts } from '../finance/format';
import { budgetYearLabel, byBudgetYear, type budgetYearsOf } from './budget-years';
import { monthLabel, quarterOf } from './months';
import { currentField, NO_FIELDS, type FieldKit, type FieldRow, type ReportFieldsContext, type ReportNumber } from './report-fields';

export { isMonthDim, monthLabel };

/** Ligne d'origine : un élément suivi, un projet ou une demande, avec ses rangements et ses nombres. */
export interface ReportFact {
  source: ReportSource;
  id: string;
  projectId: string | null;
  ref: string | null;
  title: string;
  project: string | null;
  due: string | null;
  /** null : la méthode du projet ne suit pas les retards (ou les blocages). Ce n'est pas zéro. */
  late: number | null;
  blocked: number | null;
  dims: Partial<Record<FixedDim, ReportKey | null>>;
  /** Terminés et comptés (hors annulés) : leur rapport est la part terminée. */
  done: number;
  counted: number;
  /** Nombres propres à la ligne ; null : non renseigné. */
  nums: Partial<Record<FixedMeasure, number | null>>;
  /** Devise des montants de la ligne ; null : aucun montant. */
  currency: string | null;
  /** Montants du projet par année de budget (D-1537), les rangées mêmes de son budget ; lus seulement si un encart range par année. */
  budgetYears?: () => ReturnType<typeof budgetYearsOf>;
  /** Champs de la méthode (D-1388) : comment les lire, et les valeurs de la ligne. Absents : une demande, qui n'a pas de méthode. */
  kit?: FieldKit;
  row?: FieldRow;
  /** Ni statut, ni échéance : seul un encart qui cite un champ ou le temps passé compte cette ligne. */
  untracked?: true;
}

export const REPORT_CATEGORY_LABELS: Record<StateCategory, string> = { todo: 'À faire', active: 'En cours', done: 'Terminé', cancelled: 'Annulé' };
export const REPORT_SITUATION_LABELS = { blocked: 'Bloqué', late: 'En retard', ontime: 'Dans les temps', nodate: 'Sans échéance', over: 'Projet clôturé ou archivé', closed: 'Terminé ou annulé' } as const;

/** Nombre de catégories dessinées ; les suivantes sont réunies sous « Autres ». */
const CHART_GROUPS = 12;
const TABLE_GROUPS = 200;
/** Le jeu de couleurs des graphiques en compte cinq. */
export const REPORT_SERIES_MAX = 5;
/** Au-delà, les mois sont réunis par année ; puis les années vides ne sont plus montrées. */
const MONTHS_MAX = 24;
const YEARS_MAX = 20;
/** Mois ou trimestres montrés au plus quand la personne les a choisis. */
const PERIODS_MAX = 60;
export const OTHERS_KEY = '__autres__';

const EMPTY_LABELS: Record<FixedDim, string> = {
  project: 'Sans projet',
  program: 'Sans programme',
  direction: 'Sans direction',
  person: 'Sans responsable',
  type: 'Sans type',
  state: 'Sans statut',
  category: 'Sans statut',
  situation: 'Sans situation',
  phase: 'Sans étape',
  method: 'Sans méthode',
  urgency: 'Sans urgence',
  due_month: 'Sans échéance',
  created_month: 'Sans date',
  budget_year: 'Sans année',
};

/** Ordre propre à certains rangements : ce qui demande d'agir d'abord. Les autres vont du plus grand au plus petit. */
const FIXED_ORDER: Partial<Record<ReportDim, readonly string[]>> = {
  situation: ['blocked', 'late', 'ontime', 'nodate', 'over', 'closed'],
  category: ['todo', 'active', 'done', 'cancelled'],
  urgency: ['high', 'normal', 'low'],
};

const emptyLabel = (dim: ReportDim): string => (isFieldDim(dim) ? 'Non renseigné' : EMPTY_LABELS[dim]);

/** Rangement qui suit le temps : son ordre est celui des dates, et rien n'y est réuni sous « Autres ». */
const inTime = (dim: ReportDim): boolean => isMonthDim(dim) || dim === 'budget_year';
/** Une ligne par projet et par année de son budget (D-1537) ; un projet sans rangée n'en donne aucune. */
const perBudgetYear = (facts: readonly ReportFact[]): ReportFact[] =>
  facts.flatMap((f) =>
    f.source !== 'projects'
      ? [f]
      : (f.budgetYears?.() ?? []).map(({ key, amounts }): ReportFact => ({
          ...f,
          // Une mesure jamais saisie reste absente, année par année comme pour le projet entier.
          nums: { ...f.nums, ...Object.fromEntries((['planned', 'committed', 'actual'] as const).map((m) => [m, (f.nums[m] ?? null) === null ? null : amounts[m]])) },
          dims: { ...f.dims, budget_year: key === '' ? null : { key, label: budgetYearLabel(key) } },
        })),
  );
/** Nombre de projets, d'éléments ou de demandes : un projet réparti sur trois années n'en fait qu'un. */
const distinct = (facts: readonly ReportFact[]): number => new Set(facts.map((f) => f.id)).size;

/** Valeurs d'une ligne pour un rangement : plusieurs pour un champ à plusieurs choix, aucune si rien n'est renseigné. `null` : la ligne n'a pas ce champ. */
type Reader = (f: ReportFact) => readonly ReportKey[] | null;
const NONE: readonly ReportKey[] = [];
function readerOf(dim: ReportDim): Reader {
  const own = fieldOfDim(dim);
  if (own) return (f) => (f.kit?.has(own.key, own.type) && f.row ? f.kit.keys(f.row, own.key) : null);
  return (f) => {
    const k = f.dims[dim as FixedDim];
    return k ? [k] : NONE;
  };
}
/** Nom de la valeur `key` d'un rangement chez les lignes données ; absent : aucune ne la porte. */
function labelIn(facts: readonly ReportFact[], dim: ReportDim, key: string): string | undefined {
  const read = readerOf(dim);
  for (const f of facts) for (const v of read(f) ?? NONE) if (v.key === key) return v.label;
  return undefined;
}

/** Les filtres que cette sorte de ligne connaît ; les autres ne la concernent pas. Une demande n'a pas de champs. */
const knows = (source: ReportSource, dim: ReportDim) => (isFieldDim(dim) ? source !== 'requests' : REPORT_SOURCE_DEFS[source].dims.includes(dim));
const concerns = (source: ReportSource, x: ReportReading): boolean => knows(source, x.dim) && (x.source === undefined || x.source === source);
/** Le temps passé ne se compare pas entre personnes (D-553) : en choisir une ne le filtre pas, et le cadre le dit. */
const applies = (w: Pick<ReportWidget, 'source' | 'measures'>, x: ReportReading): boolean => concerns(w.source, x) && !(w.measures.includes('spent') && isPersonDim(x.dim)) && (x.dim !== 'budget_year' || w.measures.every(isBudgetMeasure));

/** Vrai si une valeur de la ligne est l'une des clés ; une année ou un trimestre désigne tous ses mois. */
function within(dim: ReportDim, keys: readonly string[]): (f: ReportFact) => boolean {
  const read = readerOf(dim);
  const wanted = new Set(keys);
  const month = isMonthDim(dim);
  return (f) => {
    const values = read(f);
    if (values === null) return false;
    return values.length === 0 ? wanted.has('') : values.some((v) => wanted.has(v.key) || (month && (wanted.has(v.key.slice(0, 4)) || wanted.has(quarterOf(v.key)))));
  };
}

/** Nombre d'un champ ou temps passé d'une ligne ; `null` : la mesure est une mesure de l'application. */
function numberOf(measure: ReportMeasure): ((f: ReportFact) => ReportNumber | null) | null {
  const own = fieldOfMeasure(measure);
  if (own) return (f) => (f.row && f.kit?.has(own.key, 'number') ? f.kit.number(f.row, own.key) : null);
  return measure === 'spent' ? (f) => (f.row && f.kit ? f.kit.spent(f.row) : null) : null;
}
/** La ligne porte-t-elle ce champ, même vide ? Pour le temps passé : son type le suit-il ? */
const bears = (measure: ReportMeasure): ((f: ReportFact) => boolean) => {
  const own = fieldOfMeasure(measure);
  if (own) return (f) => f.kit?.has(own.key, 'number') ?? false;
  const read = numberOf(measure)!;
  return (f) => read(f) !== null;
};

/** Le cadre compte-t-il année par année ? Par son rangement, son détail, ou un filtre qui le concerne. */
const byBudgetYears = (def: ReportDefinition, w: ReportWidget, reading: readonly ReportReading[]): boolean => usesBudgetYear(w) || [...def.filters, ...reading].some((x) => x.dim === 'budget_year' && applies(w, x));

/**
 * Lignes d'un cadre : ses filtres, ceux de la page, puis ceux posés à la lecture. Un statut n'a de sens que pour sa sorte de ligne. Une ligne sans le champ qui
 * range, ou sans aucun des nombres demandés, n'est pas « non renseignée » : elle n'est pas comptée.
 */
function widgetFacts(facts: readonly ReportFact[], def: ReportDefinition, w: ReportWidget, reading: readonly ReportReading[]): ReportFact[] {
  const all = usesFields(w);
  const tests = [...def.filters, ...w.filters, ...reading].filter((x) => applies(w, x)).map((x) => within(x.dim, x.keys));
  for (const d of [w.group, w.split]) if (isFieldDim(d)) tests.push(((read) => (f: ReportFact) => read(f) !== null)(readerOf(d)));
  if (w.measures.every((m) => numberOf(m) !== null)) tests.push(((some) => (f: ReportFact) => some.some((t) => t(f)))(w.measures.map(bears)));
  const lines = byBudgetYears(def, w, reading) ? perBudgetYear(facts) : facts;
  return lines.filter((f) => f.source === w.source && (all || !f.untracked) && tests.every((t) => t(f)));
}

/** Valeur d'une mesure de l'application sur un ensemble de lignes ; `null` : rien à calculer. */
export function measureOf(facts: readonly ReportFact[], measure: FixedMeasure, currency: string): number | null {
  if (measure === 'count') return facts.length;
  if (measure === 'late' || measure === 'blocked') {
    const followed = facts.flatMap((f) => f[measure] ?? []);
    return facts.length > 0 && followed.length === 0 ? null : followed.reduce((n, v) => n + v, 0);
  }
  if (measure === 'done_share') {
    const counted = facts.reduce((n, f) => n + f.counted, 0);
    return counted > 0 ? (facts.reduce((n, f) => n + f.done, 0) / counted) * 100 : null;
  }
  const amount = REPORT_MEASURE_DEFS[measure].unit === 'amount';
  const known = facts.filter((f) => !amount || f.currency === currency).flatMap((f) => f.nums[measure] ?? []);
  return known.length > 0 ? sumAmounts(known) : null;
}

/** Titre écrit par l'application : « En retard par projet », « Budget prévu et payé par programme ». */
export function widgetTitle(w: Pick<ReportWidget, 'title' | 'source' | 'measures' | 'group' | 'split' | 'period' | 'fields'>): string {
  if (w.title) return w.title;
  const src = REPORT_SOURCE_DEFS[w.source];
  const cap = (s: string) => s.charAt(0).toLocaleUpperCase('fr') + s.slice(1);
  const low = (s: string) => s.charAt(0).toLocaleLowerCase('fr') + s.slice(1);
  const names = w.measures.map((m) => (m === 'count' ? src.noun[1] : m === 'late' || m === 'blocked' ? `${src.noun[1]} ${m === 'late' ? 'en retard' : 'bloqués'}` : low(measureLabel(m, w.fields))));
  // Un projet n'est pas « en retard » : ses éléments le sont.
  const said = w.source === 'projects' ? names.map((n, i) => (w.measures[i] === 'late' ? 'éléments en retard' : w.measures[i] === 'blocked' ? 'éléments bloqués' : n)) : names;
  const list = said.length > 1 ? `${said.slice(0, -1).join(', ')} et ${said[said.length - 1]}` : said[0]!;
  const by = [w.group, w.split].filter((d): d is ReportDim => d !== null).map((d) => low(placeLabel(d, w)));
  return cap(by.length ? `${list} par ${by.join(' et ')}` : list);
}

interface MonthRange {
  of: (key: string) => string;
  all: string[];
  /** Années vides non montrées. */
  gaps?: true;
  /** Trop de mois ou de trimestres pour la période choisie : l'application a repris son choix. */
  tooLong?: true;
}
const pad = (year: number) => String(year).padStart(4, '0');
const steps = (from: number, to: number, name: (n: number) => string) => Array.from({ length: to - from + 1 }, (_, i) => name(from + i));

/** Unité de regroupement des mois : celle choisie, sinon une clé « AAAA-MM », ou l'année quand il y en a trop. */
function monthRange(keys: readonly string[], period?: ReportPeriod): MonthRange {
  const months = [...new Set(keys)].filter(Boolean).sort();
  if (months.length === 0) return { of: (k) => k, all: [] };
  const index = (k: string) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)) - 1;
  const [from, to] = [index(months[0]!), index(months[months.length - 1]!)];
  const byMonth = (): MonthRange => ({ of: (k) => k, all: steps(from, to, (n) => `${pad(Math.floor(n / 12))}-${String((n % 12) + 1).padStart(2, '0')}`) });
  const [q1, q2] = [Math.floor(from / 3), Math.floor(to / 3)];
  if (period === 'month' && to - from < PERIODS_MAX) return byMonth();
  if (period === 'quarter' && q2 - q1 < PERIODS_MAX) return { of: (k) => k && quarterOf(k), all: steps(q1, q2, (n) => `${pad(Math.floor(n / 4))}-T${(n % 4) + 1}`) };
  const said = period === 'month' || period === 'quarter' ? { tooLong: true as const } : {};
  const [y1, y2] = [Math.floor(from / 12), Math.floor(to / 12)];
  const year = (k: string) => k.slice(0, 4);
  if (y2 - y1 >= YEARS_MAX) return { of: year, all: [...new Set(months.map(year))], gaps: true, ...said };
  if (period !== undefined || to - from + 1 > MONTHS_MAX) return { of: year, all: steps(y1, y2, pad), ...said };
  return byMonth();
}

interface Bucket extends ReportKey {
  facts: ReportFact[];
  keys: string[];
  others: boolean;
}

/** Deux projets peuvent avoir chacun leur « LOT-1 — Gros œuvre » : le nom du projet les distingue. */
function distinctLinks(dim: ReportDim, list: { label: string; project: string | null }[]): void {
  if (!['reference', 'references'].includes(fieldOfDim(dim)?.type ?? '')) return;
  const seen = new Map<string, number>();
  for (const b of list) seen.set(b.label, (seen.get(b.label) ?? 0) + 1);
  for (const b of list) if (seen.get(b.label)! > 1 && b.project) b.label = `${b.label} (${b.project})`;
}

/** Lignes rangées selon `dim`, dans l'ordre d'affichage, `max` au plus : les dernières sont réunies sous « Autres ». */
function bucketsOf(facts: readonly ReportFact[], dim: ReportDim, max: number, weigh: (facts: readonly ReportFact[]) => readonly number[], period?: ReportPeriod): Bucket[] {
  const read = readerOf(dim);
  const months = isMonthDim(dim) ? monthRange(facts.flatMap((f) => (read(f) ?? NONE).map((v) => v.key)), period) : null;
  const map = new Map<string, Bucket>();
  for (const k of months?.all ?? []) map.set(k, { key: k, label: monthLabel(k), facts: [], keys: [k], others: false });
  const put = (f: ReportFact, raw: string, label: string) => {
    const key = months ? months.of(raw) : raw;
    let b = map.get(key);
    if (!b) map.set(key, (b = { key, label, facts: [], keys: [key], others: false }));
    b.facts.push(f);
  };
  for (const f of facts) {
    const values = read(f) ?? NONE;
    if (values.length === 0) put(f, '', emptyLabel(dim));
    // Une ligne qui porte plusieurs valeurs compte dans chacune.
    for (const v of values) put(f, v.key, v.label);
  }
  const named = [...map.values()].map((b) => ({ b, label: b.label, project: b.facts[0]?.project ?? null }));
  distinctLinks(dim, named);
  for (const n of named) n.b.label = n.label;
  const fixed = isFieldDim(dim) ? undefined : FIXED_ORDER[dim];
  const rank = (b: Bucket) => (fixed ? (fixed.indexOf(b.key) + fixed.length + 1) % (fixed.length + 1) : 0);
  const weights = new Map([...map.values()].map((b) => [b.key, weigh(b.facts)]));
  // À égalité sur la première mesure, la suivante départage : un projet en retard passe avant un projet sans rien.
  const heavier = (a: Bucket, b: Bucket) => weights.get(b.key)!.reduce((d, v, i) => d || v - weights.get(a.key)![i]!, 0);
  const list = [...map.values()].sort((a, b) =>
    // Sans valeur : à la fin, quel que soit le rangement.
    Number(a.key === '') - Number(b.key === '') || (dim === 'budget_year' ? byBudgetYear(a.key, b.key) : months ? (a.key < b.key ? -1 : 1) : rank(a) - rank(b) || heavier(a, b) || a.label.localeCompare(b.label, 'fr', { numeric: true })),
  );
  if (list.length <= max || inTime(dim)) return list;
  // « Sans … » garde sa place : réuni aux autres, il ne se verrait plus.
  const empty = list.filter((b) => b.key === '');
  const cut = max - 1 - empty.length;
  const rest = list.slice(cut, list.length - empty.length);
  return [...list.slice(0, cut), { key: OTHERS_KEY, label: `Autres (${rest.length})`, facts: [...new Set(rest.flatMap((b) => b.facts))], keys: rest.flatMap((b) => b.keys), others: true }, ...empty];
}

/** Nom d'une valeur qu'aucune ligne comptée ne porte, et pourquoi. `null` : inconnue. */
export type ReportLookup = (dim: ReportDim, key: string) => Pick<ReportFilterName, 'label' | 'why'> | null;

/** Rangements dont les valeurs sont fixées par l'application : sans aucune ligne, elles existent toujours. */
function fixedLabel(dim: ReportDim, key: string, source: ReportSource | undefined): string | undefined {
  const of = (labels: Record<string, string>) => (Object.hasOwn(labels, key) ? labels[key] : undefined);
  if (dim === 'category') return of(REPORT_CATEGORY_LABELS);
  if (dim === 'situation') return of(REPORT_SITUATION_LABELS);
  if (dim === 'urgency') return of(REQUEST_URGENCY_LABELS);
  if (fieldOfDim(dim)?.type === 'boolean') return of({ true: 'Oui', false: 'Non' });
  return dim === 'state' && source === 'requests' ? of(REQUEST_STATUS_LABELS) : undefined;
}

/** Valeurs des filtres qu'aucune ligne comptée ne porte, avec leur nom : un filtre ne se tait jamais sur ce qu'il vise. */
function absentValues(facts: readonly ReportFact[], filters: readonly ReportReading[], lookup: ReportLookup): ReportFilterName[] {
  const out = new Map<string, ReportFilterName>();
  for (const f of filters) {
    // Un mois ou une année existe toujours, même sans aucune ligne.
    if (inTime(f.dim)) continue;
    const read = readerOf(f.dim);
    const present = new Set(facts.filter((x) => f.source === undefined || x.source === f.source).flatMap((x) => (read(x) ?? NONE).map((v) => v.key)));
    for (const key of f.keys) {
      if (key === '' || present.has(key)) continue;
      const fixed = fixedLabel(f.dim, key, f.source);
      out.set(`${f.dim}:${key}`, { dim: f.dim, key, ...(fixed !== undefined ? { label: fixed, why: null } : (lookup(f.dim, key) ?? { label: 'Valeur absente', why: 'gone' as const })) });
    }
  }
  return [...out.values()];
}

/** Nom d'un mois, d'un trimestre ou d'une année ; absent : le rangement ne suit pas le temps. */
const timeLabel = (dim: ReportDim, key: string): string | undefined => (isMonthDim(dim) ? monthLabel(key) : dim === 'budget_year' ? budgetYearLabel(key) : undefined);

/** Nom d'une valeur choisie dans un filtre, présente ou non : le même à l'écran et dans le fichier. */
export function filterLabel(run: Pick<ReportRun, 'options' | 'filterNames'>, dim: ReportDim, key: string): string {
  const same = (o: ReportKey) => o.key === key;
  return run.options[dim]?.find(same)?.label ?? run.filterNames.find((o) => o.dim === dim && same(o))?.label ?? (key === '' ? emptyLabel(dim) : (timeLabel(dim, key) ?? 'Valeur absente'));
}

/** Tout ce qu'un cadre laisse de côté, en phrases : les mêmes à l'écran et dans le fichier. */
export const widgetNotes = (r: Pick<ReportWidgetResult, 'notes' | 'ignored' | 'fields'>): string[] => [...r.notes, ...(r.ignored.length ? [`Non filtré par : ${r.ignored.map((d) => dimLabel(d, r.fields).toLocaleLowerCase('fr')).join(', ')}.`] : [])];

/** Ce qu'un projet ne suit pas : dit, jamais compté pour zéro. */
const UNFOLLOWED: readonly ['blocked' | 'late', string][] = [
  ['blocked', 'Blocages'],
  ['late', 'Retards'],
];

/** Une mesure lue dans la méthode, sur les lignes d'un cadre : son unité, et comment la calculer. */
interface OwnMeasure {
  own: OwnUnit;
  value: (list: readonly ReportFact[]) => number | null;
  /** Lignes dont le nombre a une autre unité : elles ne s'additionnent pas. */
  other: number;
}

/**
 * Mesures d'un cadre lues dans la méthode. Deux unités ne s'additionnent jamais (D-1167) : la plus fréquente l'emporte, le reste est dit. Dans un graphique, toutes
 * les mesures partagent un axe, donc l'unité de la première qui a un nombre : un champ encore vide n'en a pas à imposer.
 */
function ownMeasures(w: Pick<ReportWidget, 'kind' | 'measures'>, mine: readonly ReportFact[]): Map<ReportMeasure, OwnMeasure> {
  const found = w.measures.flatMap((m) => {
    const read = numberOf(m);
    if (!read) return [];
    const numbers = new Map(mine.flatMap((f): [ReportFact, ReportNumber][] => ((n) => (n ? [[f, n]] : []))(read(f))));
    const uses = new Map<string, number>();
    for (const n of numbers.values()) uses.set(n.text, (uses.get(n.text) ?? 0) + 1);
    const text = [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
    const own: OwnUnit | null = text === undefined ? null : { text, unit: [...numbers.values()].find((n) => n.text === text)!.unit };
    return [{ m, numbers, own }];
  });
  const axis = w.kind === 'table' ? null : (found.find((x) => x.own)?.own ?? null);
  return new Map(
    found.map(({ m, numbers, own: mostUsed }): [ReportMeasure, OwnMeasure] => {
      const own = axis ?? mostUsed ?? { unit: 'count', text: '' };
      const mean = fieldOfMeasure(m)?.total === 'avg';
      const value = (list: readonly ReportFact[]) => {
        const known = list.flatMap((f) => ((n) => (n && n.text === own.text ? n.value : []))(numbers.get(f)));
        return known.length === 0 ? null : mean ? sumAmounts(known) / known.length : sumAmounts(known);
      };
      return [m, { own, value, other: [...numbers.values()].filter((n) => n.text !== own.text).length }];
    }),
  );
}

/** Nombre de types cités au plus dans une remarque. */
const TYPES_SAID = 6;

/** Ce qu'un cadre laisse de côté à cause de ses champs : un champ retiré, un projet qui ne l'a pas, les types comptés, une ligne comptée plusieurs fois. */
function fieldNotes(facts: readonly ReportFact[], def: ReportDefinition, w: ReportWidget, reading: readonly ReportReading[], mine: readonly ReportFact[], ctx: ReportFieldsContext): string[] {
  const notes: string[] = [];
  const cited = citedFields(w).filter((f) => f !== null);
  // Les projets que gardent les filtres sur le projet lui-même : un projet écarté par un filtre n'a pas à être nommé.
  const about: readonly ReportDim[] = ['project', 'program', 'direction'];
  const tests = [...def.filters, ...w.filters, ...reading].filter((x) => about.includes(x.dim)).map((x) => within(x.dim, x.keys));
  const projects = facts.flatMap((f) => (f.source === 'projects' && tests.every((t) => t(f)) ? (ctx.projects.get(f.id) ?? []) : []));
  const alone = ctx.projects.size === 1;
  for (const f of cited) {
    const lacking = projects.filter((p) => !p.has(w.source, f.key, f.type)).length;
    // Sans projet compté, ou si un projet laissé de côté l'a encore, rien ne dit que le champ a disparu.
    const gone = ctx.projects.size > 0 && ![...ctx.projects.values()].some((p) => p.has(w.source, f.key, f.type)) && !ctx.elsewhere?.(w.source, f.key, f.type);
    if (gone) notes.push(`Le champ « ${f.label} » n’existe plus dans ${alone ? 'la méthode' : 'les méthodes de vos projets'} : choisissez-en un autre dans « Régler… ».`);
    else if (lacking > 0) notes.push(`${plural(lacking, 'projet n’a pas', 'projets n’ont pas')} le champ « ${f.label} » : rien n’y est compté.`);
  }
  if (w.measures.includes('spent')) {
    const lacking = projects.filter((p) => !p.tracksTime).length;
    if (lacking > 0) notes.push(alone ? 'La méthode ne suit pas le temps passé.' : `${plural(lacking, 'projet ne suit pas', 'projets ne suivent pas')} le temps passé : rien n’y est compté.`);
    const others = projects.reduce((n, p) => n + (p.time()?.otherUnitEntries ?? 0), 0);
    if (others > 0) notes.push(`${plural(others, 'temps saisi dans une autre unité n’est pas compté', 'temps saisis dans une autre unité ne sont pas comptés')}.`);
  }
  if (cited.length > 0 && w.source === 'items' && !dimsOf(w).includes('type')) {
    const types = [...new Set(mine.flatMap((f) => f.dims.type?.label ?? []))].sort((a, b) => a.localeCompare(b, 'fr'));
    if (types.length > 0) notes.push(`${types.length > 1 ? 'Types comptés' : 'Type compté'} : ${types.slice(0, TYPES_SAID).join(', ')}${types.length > TYPES_SAID ? ` et ${plural(types.length - TYPES_SAID, 'autre', 'autres')}` : ''}.`);
  }
  for (const d of [w.group, w.split]) {
    if (!isFieldDim(d)) continue;
    const read = readerOf(d);
    if (mine.some((f) => (read(f)?.length ?? 0) > 1)) notes.push(`Un élément qui a plusieurs valeurs de « ${dimLabel(d, w.fields)} » compte dans chacune.`);
  }
  return notes;
}

function runWidget(facts: readonly ReportFact[], def: ReportDefinition, saved: ReportWidget, reading: readonly ReportReading[], lookup: ReportLookup, ctx: ReportFieldsContext): ReportWidgetResult {
  // Un champ renommé depuis se dit sous son nom d'aujourd'hui.
  const cited = citedFields(saved).filter((f) => f !== null);
  const w: ReportWidget = cited.length === 0 ? saved : { ...saved, fields: cited.map((f) => currentField(f, saved.source, ctx.choices)) };
  let mine = widgetFacts(facts, def, w, reading);
  const count = distinct(mine);
  const notes: string[] = [];
  // Un titre écrit par l'application ne dit pas ce que le cadre laisse de côté ; celui de la personne est le sien.
  const mineAll = facts.filter((x) => x.source === w.source);
  const absent = absentValues(mineAll, w.filters.map((f) => ({ ...f, source: w.source })), lookup);
  const nameOf = (dim: ReportDim, key: string) => (key === '' ? emptyLabel(dim) : timeLabel(dim, key) ?? (absent.find((a) => a.dim === dim && a.key === key)?.label ?? labelIn(mineAll, dim, key) ?? key));
  if (!w.title) for (const f of w.filters) notes.push(`Seulement : ${f.keys.map((key) => nameOf(f.dim, key)).join(', ')}.`);
  else {
    const silent = absent.filter((a) => a.why !== null);
    if (silent.length > 0) notes.push(`Filtre à revoir : ${silent.map((a) => a.label).join(', ')}.`);
  }
  if (byBudgetYears(def, w, reading)) {
    const plain = (list: readonly ReportReading[]) => list.filter((x) => x.dim !== 'budget_year');
    const none = widgetFacts(facts, def, { ...w, group: null, split: null, filters: plain(w.filters) as ReportWidget['filters'] }, plain(reading)).filter((f) => !f.budgetYears?.().length).length;
    if (none > 0) notes.push(`${plural(none, 'projet', 'projets')} sans aucun montant de budget.`);
  }
  if (usesFields(w)) notes.push(...fieldNotes(facts, def, w, reading, mine, ctx));
  const owns = ownMeasures(w, mine);
  const value = (list: readonly ReportFact[], m: ReportMeasure): number | null => owns.get(m)?.value(list) ?? (owns.has(m) ? null : measureOf(list, m as FixedMeasure, def.currency));
  const amounts = w.measures.filter((m): m is FixedMeasure => !owns.has(m) && axisOf(m) === 'amount');
  const noun = REPORT_SOURCE_DEFS[w.source].noun;
  if (amounts.length > 0) {
    const foreign = mine.filter((f) => f.currency !== null && f.currency !== def.currency && amounts.some((m) => (f.nums[m] ?? null) !== null));
    if (foreign.length > 0) notes.push(`${plural(distinct(foreign), ...noun)} hors des montants : la devise n’est pas ${def.currency}.`);
  }
  for (const m of w.measures) {
    if (['count', 'late', 'blocked', 'done_share', 'spent'].includes(m)) continue;
    const read = numberOf(m);
    const missing = distinct(mine.filter((f) => (read ? read(f) : (f.nums[m as FixedMeasure] ?? null)) === null));
    if (missing > 0) notes.push(`${plural(missing, ...noun)} sans « ${fieldOfMeasure(m) ? w.fields!.find((x) => x.type === 'number' && x.key === fieldOfMeasure(m)!.key)!.label : measureLabel(m)} ».`);
  }
  for (const [m, o] of owns) if (o.other > 0) notes.push(`${plural(o.other, ...noun)} hors de « ${measureLabel(m, w.fields)} » : ${o.own.text ? `l’unité n’est pas « ${o.own.text} »` : 'une unité y est écrite'}.`);
  const totals = w.measures.map((m) => value(mine, m));
  const ignored = [...new Set([...def.filters, ...reading].filter((f) => !applies(w, f)).map((f) => f.dim))];
  // Un filtre de lecture qui ne concerne pas ce cadre se nomme aussi.
  const others = ignored.flatMap((d) => ((own) => (own ? (ctx.choices.find((c) => c.type === own.type && c.key === own.key) ?? []) : []))(fieldOfDim(d)));
  const fields = [...(w.fields ?? []), ...others.map(({ key, type, label }) => ({ key, type, label }))];
  const base = { id: w.id, title: widgetTitle(w), totals, count, ignored, ...(fields.length > 0 ? { fields } : {}) };
  const seriesOf = (key: string, label: string, measure: ReportMeasure, keys: string[]): ReportSeries => ({ key, label, measure, keys, ...(owns.has(measure) ? { own: owns.get(measure)!.own } : {}) });
  const perMeasure = () => w.measures.map((m) => seriesOf(m, measureLabel(m, w.fields), m, [m]));
  /** Un projet qui n'est pas suivi se dit toujours ; des éléments, seulement là où ils laissent une valeur sans nombre. */
  const unfollowed = (shown: readonly (readonly ReportFact[])[]) => {
    for (const [m, what] of UNFOLLOWED) {
      if (!w.measures.includes(m)) continue;
      const missing = (w.source === 'projects' ? [mine] : shown.filter((list) => value(list, m) === null)).flat().filter((f) => f[m] === null).length;
      if (missing > 0) notes.push(`${what} non suivis par la méthode : ${plural(missing, ...noun)}.`);
    }
  };
  if (w.group === null) unfollowed([mine]);
  if (w.group === null) return { ...base, series: perMeasure(), groups: [], notes };

  if (w.kind === 'line') {
    // Une courbe suit le temps : ce qui n'a pas de date n'y a pas de place, et c'est dit.
    const read = readerOf(w.group);
    const undated = mine.filter((f) => !read(f)?.length).length;
    if (undated > 0) notes.push(`${plural(undated, ...noun)} sans date, hors de la courbe.`);
    mine = mine.filter((f) => read(f)?.length);
  }
  const weight = (list: readonly ReportFact[]) => w.measures.map((m) => value(list, m) ?? -1);
  const range = (dim: ReportDim | null) => (dim !== null && isMonthDim(dim) ? monthRange(mine.flatMap((f) => (readerOf(dim)(f) ?? NONE).map((v) => v.key)), w.period) : null);
  if (range(w.group)?.gaps) notes.push('Dates très éloignées : les années vides ne sont pas montrées.');
  if (range(w.group)?.tooLong || range(w.split)?.tooLong) notes.push(`Dates trop éloignées pour être montrées ${w.period === 'month' ? 'mois par mois' : 'trimestre par trimestre'}.`);
  const buckets = bucketsOf(mine, w.group, w.kind === 'table' ? TABLE_GROUPS : CHART_GROUPS, weight, w.period);
  unfollowed(buckets.map((b) => b.facts));
  const splits = w.split === null ? null : bucketsOf(mine, w.split, REPORT_SERIES_MAX, weight, w.period);
  // Un détail par mois peut dépasser le nombre de couleurs : les plus anciens sont réunis.
  const kept = splits && splits.length > REPORT_SERIES_MAX ? foldFirst(splits, REPORT_SERIES_MAX) : splits;
  const measure = w.measures[0]!;
  const series: ReportSeries[] = kept ? kept.map((s) => seriesOf(s.key, s.label, measure, s.keys)) : perMeasure();
  const inSplit = kept?.map((s) => new Set(s.facts));
  const groups = buckets.map((b): ReportGroup => ({
    key: b.key,
    label: b.label,
    others: b.others,
    keys: b.keys,
    values: inSplit ? inSplit.map((set) => value(b.facts.filter((f) => set.has(f)), measure)) : w.measures.map((m) => value(b.facts, m)),
    ...(inSplit ? { total: value(b.facts, measure) } : {}),
  }));
  return { ...base, series, groups, notes, ...(kept ? { seriesTotals: kept.map((s) => value(s.facts, measure)) } : {}) };
}

/** Les premiers réunis en un seul, pour ne garder que `max` séries. */
function foldFirst(list: readonly Bucket[], max: number): Bucket[] {
  const cut = list.length - max + 1;
  const first = list.slice(0, cut);
  return [{ key: OTHERS_KEY, label: 'Avant', facts: [...new Set(first.flatMap((b) => b.facts))], keys: first.flatMap((b) => b.keys), others: true }, ...list.slice(cut)];
}

/** Valeurs présentes d'un rangement, dans l'ordre alphabétique ; « Sans … » à la fin. */
export function dimOptions(facts: readonly ReportFact[], dim: ReportDim): ReportKey[] {
  const read = readerOf(dim);
  const map = new Map<string, { label: string; project: string | null }>();
  for (const f of facts) {
    const values = knows(f.source, dim) ? read(f) : null;
    if (values === null) continue;
    for (const v of values.length === 0 ? [{ key: '', label: emptyLabel(dim) }] : values) if (!map.has(v.key)) map.set(v.key, { label: v.label, project: f.project });
  }
  distinctLinks(dim, [...map.values()]);
  const fixed = isFieldDim(dim) ? undefined : FIXED_ORDER[dim];
  return [...map]
    .map(([key, { label }]) => ({ key, label }))
    .sort((a, b) => Number(a.key === '') - Number(b.key === '') || (fixed ? fixed.indexOf(a.key) - fixed.indexOf(b.key) : dim === 'budget_year' ? byBudgetYear(a.key, b.key) : isMonthDim(dim) ? (a.key < b.key ? -1 : 1) : a.label.localeCompare(b.label, 'fr', { numeric: true })));
}

export function runReport(facts: readonly ReportFact[], def: ReportDefinition, reading: readonly ReportReading[], lookup: ReportLookup = () => null, ctx: ReportFieldsContext = NO_FIELDS): ReportRun {
  const uses = new Map<string, number>();
  for (const f of facts) if (f.currency !== null) uses.set(f.currency, (uses.get(f.currency) ?? 0) + 1);
  const options: ReportRun['options'] = {};
  const tracked = facts.filter((f) => !f.untracked);
  for (const d of REPORT_SHARED_DIMS) options[d] = dimOptions(tracked, d);
  // Listes des filtres propres à un cadre, pour les seules sortes de lignes employées. Un cadre qui cite un champ compte aussi les lignes sans statut ni échéance.
  const used = new Set(def.widgets.map((w) => w.source));
  const theirs = (def.widgets.some(usesFields) ? facts : tracked).filter((f) => used.has(f.source));
  for (const source of used) for (const d of REPORT_SOURCE_DEFS[source].dims) if (!(d in options) && d !== 'budget_year') options[d] = dimOptions(theirs, d);
  // Les années ne se lisent que si un encart compte les montants du budget.
  if (def.widgets.some((w) => w.source === 'projects' && w.measures.every(isBudgetMeasure))) options.budget_year = dimOptions(perBudgetYear(theirs.filter((f) => f.source === 'projects')), 'budget_year');
  // Un champ : seulement s'il filtre, pour nommer ce qu'il garde.
  for (const f of [...reading, ...def.widgets.flatMap((w) => w.filters)]) if (isFieldDim(f.dim) && !(f.dim in options)) options[f.dim] = dimOptions(facts, f.dim);
  return {
    widgets: def.widgets.map((w) => runWidget(facts, def, w, reading, lookup, ctx)),
    options,
    filterNames: absentValues(facts, [...def.filters, ...reading, ...def.widgets.flatMap((w) => w.filters.map((f) => ({ ...f, source: w.source })))], lookup),
    currencies: [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c),
    fields: [...ctx.choices],
    time: [...ctx.projects.values()].some((p) => p.tracksTime),
  };
}

/** Les années d'un projet réunies en une ligne. */
function oneByProject(facts: readonly ReportFact[]): ReportFact[] {
  const by = new Map<string, ReportFact[]>();
  for (const f of facts) pushTo(by, f.id, f);
  const sum = (list: readonly ReportFact[], m: FixedMeasure) => ((known) => (known.length === 0 ? null : sumAmounts(known)))(list.flatMap((f) => f.nums[m] ?? []));
  return [...by.values()].map((list) => ({ ...list[0]!, nums: { ...list[0]!.nums, planned: sum(list, 'planned'), committed: sum(list, 'committed'), actual: sum(list, 'actual') } }));
}

const isMarked = (n: number | null): boolean => (n ?? 0) > 0;
const ROW_ORDER = new Intl.Collator('fr', { numeric: true });

/** Lignes d'origine d'un cadre ou d'une de ses valeurs, les plus urgentes d'abord. */
export function reportRows(facts: readonly ReportFact[], def: ReportDefinition, reading: readonly ReportReading[], widgetId: string, group?: string, split?: string, ctx: ReportFieldsContext = NO_FIELDS): ReportRows | null {
  const w = def.widgets.find((x) => x.id === widgetId);
  if (!w) return null;
  let mine = widgetFacts(facts, def, w, reading);
  const said: string[] = [];
  const result = runWidget(facts, def, w, reading, () => null, ctx);
  const narrow = (dim: ReportDim | null, key: string | undefined, entry: (ReportKey & { keys?: string[] }) | undefined) => {
    if (dim === null || key === undefined) return;
    const keys = entry?.keys ?? [key];
    mine = mine.filter(within(dim, keys));
    said.push(entry?.label ?? key);
  };
  narrow(w.group, group, result.groups.find((g) => g.key === group));
  narrow(w.split, split, result.series.find((s) => s.key === split));
  // Une mesure « en retard » ou « bloqués » se détaille par ce qu'elle compte.
  const only = w.measures.length === 1 ? w.measures[0]! : null;
  if (only === 'late') mine = mine.filter((f) => isMarked(f.late));
  if (only === 'blocked') mine = mine.filter((f) => isMarked(f.blocked));
  // Unité du cadre entier, pas de ses seules lignes montrées : la même qu'à l'écran.
  const owns = ownMeasures(w, widgetFacts(facts, def, w, reading));
  const columns: ReportRows['columns'] = w.measures.map((m) => ({ label: measureLabel(m, result.fields), measure: m, ...(owns.has(m) ? { own: owns.get(m)!.own } : {}) }));
  // Un projet compté sur plusieurs années est une seule ligne, avec la somme de ces années.
  if (byBudgetYears(def, w, reading)) mine = oneByProject(mine);
  const sorted = [...mine].sort((a, b) => Number(isMarked(b.blocked)) - Number(isMarked(a.blocked)) || Number(isMarked(b.late)) - Number(isMarked(a.late)) || (a.due === b.due ? 0 : (a.due ?? '9999') < (b.due ?? '9999') ? -1 : 1) || ROW_ORDER.compare(a.ref ?? a.title, b.ref ?? b.title));
  return {
    title: [result.title, ...said].join(' : '),
    measures: w.measures,
    columns,
    total: sorted.length,
    rows: sorted.slice(0, REPORT_ROWS_MAX).map((f) => ({
      source: f.source,
      id: f.id,
      projectId: f.projectId,
      ref: f.ref,
      title: f.title,
      project: f.project,
      state: f.dims.state?.label ?? null,
      person: f.dims.person?.label ?? null,
      due: f.due,
      late: isMarked(f.late),
      blocked: isMarked(f.blocked),
      values: w.measures.map((m) => (owns.has(m) ? owns.get(m)!.value([f]) : measureOf([f], m as FixedMeasure, def.currency))),
    })),
  };
}
