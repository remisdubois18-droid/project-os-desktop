/**
 * Calcul des rapports sur tous les projets (D-577) — pur : des lignes d'origine (`ReportFact`) et une composition donnent des valeurs.
 * Une valeur absente n'est jamais comptée pour zéro, deux devises ne s'additionnent pas ; ce qui est laissé de côté est dit en phrases.
 */
import { REQUEST_STATUS_LABELS, REQUEST_URGENCY_LABELS } from '../contracts/api/portfolio-demand';
import {
  REPORT_DIM_LABELS,
  REPORT_MEASURE_DEFS,
  REPORT_ROWS_MAX,
  REPORT_SHARED_DIMS,
  REPORT_SOURCE_DEFS,
  type ReportDefinition,
  type ReportDim,
  type ReportFilterName,
  type ReportGroup,
  type ReportKey,
  type ReportMeasure,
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
import { sumAmounts } from '../finance/format';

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
  dims: Partial<Record<ReportDim, ReportKey | null>>;
  /** Terminés et comptés (hors annulés) : leur rapport est la part terminée. */
  done: number;
  counted: number;
  /** Nombres propres à la ligne ; null : non renseigné. */
  nums: Partial<Record<ReportMeasure, number | null>>;
  /** Devise des montants de la ligne ; null : aucun montant. */
  currency: string | null;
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
export const OTHERS_KEY = '__autres__';

const EMPTY_LABELS: Record<ReportDim, string> = {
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
};

/** Ordre propre à certains rangements : ce qui demande d'agir d'abord. Les autres vont du plus grand au plus petit. */
const FIXED_ORDER: Partial<Record<ReportDim, readonly string[]>> = {
  situation: ['blocked', 'late', 'ontime', 'nodate', 'over', 'closed'],
  category: ['todo', 'active', 'done', 'cancelled'],
  urgency: ['high', 'normal', 'low'],
};

export const isMonthDim = (d: ReportDim | null): boolean => d === 'due_month' || d === 'created_month';
const keyOf = (f: ReportFact, dim: ReportDim): string => f.dims[dim]?.key ?? '';
const labelOf = (f: ReportFact, dim: ReportDim): string => f.dims[dim]?.label ?? EMPTY_LABELS[dim];

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const monthLabel = (key: string): string => (key.length === 4 ? key : `${MONTHS[Number(key.slice(5, 7)) - 1] ?? key} ${key.slice(0, 4)}`);

/** Les filtres que cette sorte de ligne connaît ; les autres ne la concernent pas. */
const knows = (source: ReportSource, dim: ReportDim) => REPORT_SOURCE_DEFS[source].dims.includes(dim);

/** Vrai si le rangement de la ligne est l'une des clés ; une année désigne tous ses mois. */
const within = (f: ReportFact, dim: ReportDim, keys: readonly string[]): boolean => keys.includes(keyOf(f, dim)) || (isMonthDim(dim) && keyOf(f, dim) !== '' && keys.includes(keyOf(f, dim).slice(0, 4)));
const concerns = (source: ReportSource, x: ReportReading): boolean => knows(source, x.dim) && (x.source === undefined || x.source === source);

function matches(f: ReportFact, filters: readonly ReportReading[]): boolean {
  return filters.every((x) => !concerns(f.source, x) || within(f, x.dim, x.keys));
}

/** Filtres d'un cadre : ceux de la page, les siens, puis ceux posés à la lecture. Un statut n'a de sens que pour sa sorte de ligne. */
function widgetFacts(facts: readonly ReportFact[], def: ReportDefinition, w: ReportWidget, reading: readonly ReportReading[]): ReportFact[] {
  const filters = [...def.filters, ...w.filters, ...reading];
  return facts.filter((f) => f.source === w.source && matches(f, filters));
}

/** Valeur d'une mesure sur un ensemble de lignes ; `null` : rien à calculer. */
export function measureOf(facts: readonly ReportFact[], measure: ReportMeasure, currency: string): number | null {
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
export function widgetTitle(w: Pick<ReportWidget, 'title' | 'source' | 'measures' | 'group' | 'split'>): string {
  if (w.title) return w.title;
  const src = REPORT_SOURCE_DEFS[w.source];
  const cap = (s: string) => s.charAt(0).toLocaleUpperCase('fr') + s.slice(1);
  const low = (s: string) => s.charAt(0).toLocaleLowerCase('fr') + s.slice(1);
  const names = w.measures.map((m) => (m === 'count' ? src.noun[1] : m === 'late' || m === 'blocked' ? `${src.noun[1]} ${m === 'late' ? 'en retard' : 'bloqués'}` : low(REPORT_MEASURE_DEFS[m].label)));
  // Un projet n'est pas « en retard » : ses éléments le sont.
  const said = w.source === 'projects' ? names.map((n, i) => (w.measures[i] === 'late' ? 'éléments en retard' : w.measures[i] === 'blocked' ? 'éléments bloqués' : n)) : names;
  const list = said.length > 1 ? `${said.slice(0, -1).join(', ')} et ${said[said.length - 1]}` : said[0]!;
  const by = [w.group, w.split].filter((d): d is ReportDim => d !== null).map((d) => low(REPORT_DIM_LABELS[d]));
  return cap(by.length ? `${list} par ${by.join(' et ')}` : list);
}

/** Unité de regroupement des mois : une clé « AAAA-MM », ou l'année quand il y en a trop. */
function monthRange(keys: readonly string[]): { of: (key: string) => string; all: string[]; gaps?: true } {
  const months = [...new Set(keys)].filter(Boolean).sort();
  if (months.length === 0) return { of: (k) => k, all: [] };
  const index = (k: string) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)) - 1;
  const [from, to] = [index(months[0]!), index(months[months.length - 1]!)];
  if (Math.floor(to / 12) - Math.floor(from / 12) >= YEARS_MAX) return { of: (k) => k.slice(0, 4), all: [...new Set(months.map((k) => k.slice(0, 4)))], gaps: true };
  if (to - from + 1 > MONTHS_MAX) {
    const years = Array.from({ length: Math.floor(to / 12) - Math.floor(from / 12) + 1 }, (_, i) => String(Math.floor(from / 12) + i).padStart(4, '0'));
    return { of: (k) => k.slice(0, 4), all: years };
  }
  return { of: (k) => k, all: Array.from({ length: to - from + 1 }, (_, i) => `${String(Math.floor((from + i) / 12)).padStart(4, '0')}-${String(((from + i) % 12) + 1).padStart(2, '0')}`) };
}

interface Bucket extends ReportKey {
  facts: ReportFact[];
  keys: string[];
  others: boolean;
}

/** Lignes rangées selon `dim`, dans l'ordre d'affichage, `max` au plus : les dernières sont réunies sous « Autres ». */
function bucketsOf(facts: readonly ReportFact[], dim: ReportDim, max: number, weigh: (facts: readonly ReportFact[]) => readonly number[]): Bucket[] {
  const months = isMonthDim(dim) ? monthRange(facts.map((f) => keyOf(f, dim))) : null;
  const map = new Map<string, Bucket>();
  for (const k of months?.all ?? []) map.set(k, { key: k, label: monthLabel(k), facts: [], keys: [k], others: false });
  for (const f of facts) {
    const raw = keyOf(f, dim);
    const key = months ? months.of(raw) : raw;
    let b = map.get(key);
    if (!b) map.set(key, (b = { key, label: raw === '' ? EMPTY_LABELS[dim] : labelOf(f, dim), facts: [], keys: [key], others: false }));
    b.facts.push(f);
  }
  const fixed = FIXED_ORDER[dim];
  const rank = (b: Bucket) => (fixed ? (fixed.indexOf(b.key) + fixed.length + 1) % (fixed.length + 1) : 0);
  const weights = new Map([...map.values()].map((b) => [b.key, weigh(b.facts)]));
  // À égalité sur la première mesure, la suivante départage : un projet en retard passe avant un projet sans rien.
  const heavier = (a: Bucket, b: Bucket) => weights.get(b.key)!.reduce((d, v, i) => d || v - weights.get(a.key)![i]!, 0);
  const list = [...map.values()].sort((a, b) =>
    // Sans valeur : à la fin, quel que soit le rangement.
    Number(a.key === '') - Number(b.key === '') || (months ? (a.key < b.key ? -1 : 1) : rank(a) - rank(b) || heavier(a, b) || a.label.localeCompare(b.label, 'fr', { numeric: true })),
  );
  if (list.length <= max || months) return list;
  // « Sans … » garde sa place : réuni aux autres, il ne se verrait plus.
  const empty = list.filter((b) => b.key === '');
  const cut = max - 1 - empty.length;
  const rest = list.slice(cut, list.length - empty.length);
  return [...list.slice(0, cut), { key: OTHERS_KEY, label: `Autres (${rest.length})`, facts: rest.flatMap((b) => b.facts), keys: rest.flatMap((b) => b.keys), others: true }, ...empty];
}

/** Nom d'une valeur qu'aucune ligne comptée ne porte, et pourquoi. `null` : inconnue. */
export type ReportLookup = (dim: ReportDim, key: string) => Pick<ReportFilterName, 'label' | 'why'> | null;

/** Rangements dont les valeurs sont fixées par l'application : sans aucune ligne, elles existent toujours. */
function fixedLabel(dim: ReportDim, key: string, source: ReportSource | undefined): string | undefined {
  const of = (labels: Record<string, string>) => (Object.hasOwn(labels, key) ? labels[key] : undefined);
  if (dim === 'category') return of(REPORT_CATEGORY_LABELS);
  if (dim === 'situation') return of(REPORT_SITUATION_LABELS);
  if (dim === 'urgency') return of(REQUEST_URGENCY_LABELS);
  return dim === 'state' && source === 'requests' ? of(REQUEST_STATUS_LABELS) : undefined;
}

/** Valeurs des filtres qu'aucune ligne comptée ne porte, avec leur nom : un filtre ne se tait jamais sur ce qu'il vise. */
function absentValues(facts: readonly ReportFact[], filters: readonly ReportReading[], lookup: ReportLookup): ReportFilterName[] {
  const out = new Map<string, ReportFilterName>();
  for (const f of filters) {
    if (isMonthDim(f.dim)) continue;
    const present = new Set(facts.filter((x) => f.source === undefined || x.source === f.source).map((x) => keyOf(x, f.dim)));
    for (const key of f.keys) {
      if (key === '' || present.has(key)) continue;
      const fixed = fixedLabel(f.dim, key, f.source);
      out.set(`${f.dim}:${key}`, { dim: f.dim, key, ...(fixed !== undefined ? { label: fixed, why: null } : (lookup(f.dim, key) ?? { label: 'Valeur absente', why: 'gone' as const })) });
    }
  }
  return [...out.values()];
}

/** Nom d'une valeur choisie dans un filtre, présente ou non : le même à l'écran et dans le fichier. */
export function filterLabel(run: Pick<ReportRun, 'options' | 'filterNames'>, dim: ReportDim, key: string): string {
  const same = (o: ReportKey) => o.key === key;
  return run.options[dim]?.find(same)?.label ?? run.filterNames.find((o) => o.dim === dim && same(o))?.label ?? (key === '' ? EMPTY_LABELS[dim] : isMonthDim(dim) ? monthLabel(key) : 'Valeur absente');
}

/** Tout ce qu'un cadre laisse de côté, en phrases : les mêmes à l'écran et dans le fichier. */
export const widgetNotes = (r: Pick<ReportWidgetResult, 'notes' | 'ignored'>): string[] => [...r.notes, ...(r.ignored.length ? [`Non filtré par : ${r.ignored.map((d) => REPORT_DIM_LABELS[d].toLocaleLowerCase('fr')).join(', ')}.`] : [])];

/** Ce qu'un projet ne suit pas : dit, jamais compté pour zéro. */
const UNFOLLOWED: readonly ['blocked' | 'late', string][] = [
  ['blocked', 'Blocages'],
  ['late', 'Retards'],
];

function runWidget(facts: readonly ReportFact[], def: ReportDefinition, w: ReportWidget, reading: readonly ReportReading[], lookup: ReportLookup): ReportWidgetResult {
  let mine = widgetFacts(facts, def, w, reading);
  const count = mine.length;
  const notes: string[] = [];
  // Un titre écrit par l'application ne dit pas ce que le cadre laisse de côté ; celui de la personne est le sien.
  const mineAll = facts.filter((x) => x.source === w.source);
  const absent = absentValues(mineAll, w.filters.map((f) => ({ ...f, source: w.source })), lookup);
  const nameOf = (dim: ReportDim, key: string) =>
    key === '' ? EMPTY_LABELS[dim] : isMonthDim(dim) ? monthLabel(key) : (absent.find((a) => a.dim === dim && a.key === key) ?? mineAll.find((x) => keyOf(x, dim) === key)!.dims[dim]!).label;
  if (!w.title) for (const f of w.filters) notes.push(`Seulement : ${f.keys.map((key) => nameOf(f.dim, key)).join(', ')}.`);
  else {
    const silent = absent.filter((a) => a.why !== null);
    if (silent.length > 0) notes.push(`Filtre à revoir : ${silent.map((a) => a.label).join(', ')}.`);
  }
  const amounts = w.measures.filter((m) => REPORT_MEASURE_DEFS[m].unit === 'amount');
  const noun = REPORT_SOURCE_DEFS[w.source].noun;
  if (amounts.length > 0) {
    const foreign = mine.filter((f) => f.currency !== null && f.currency !== def.currency && amounts.some((m) => (f.nums[m] ?? null) !== null));
    if (foreign.length > 0) notes.push(`${plural(foreign.length, ...noun)} hors des montants : la devise n’est pas ${def.currency}.`);
  }
  const numeric = w.measures.filter((m) => !['count', 'late', 'blocked', 'done_share'].includes(m));
  for (const m of numeric) {
    const missing = mine.filter((f) => (f.nums[m] ?? null) === null).length;
    if (missing > 0) notes.push(`${plural(missing, ...noun)} sans « ${REPORT_MEASURE_DEFS[m].label} ».`);
  }
  for (const m of ['late', 'blocked'] as const) {
    const missing = w.measures.includes(m) ? mine.filter((f) => f[m] === null).length : 0;
    if (missing > 0) notes.push(`${plural(missing, ...noun)} dont la méthode ne suit pas les ${m === 'late' ? 'retards' : 'blocages'}.`);
  }
  const totals = w.measures.map((m) => measureOf(mine, m, def.currency));
  const base = {
    id: w.id,
    title: widgetTitle(w),
    totals,
    count,
    ignored: [...new Set([...def.filters, ...reading].filter((f) => !concerns(w.source, f)).map((f) => f.dim))],
  };
  /** Un projet qui n'est pas suivi se dit toujours ; des éléments, seulement là où ils laissent une valeur sans nombre. */
  const unfollowed = (shown: readonly (readonly ReportFact[])[]) => {
    for (const [m, what] of UNFOLLOWED) {
      if (!w.measures.includes(m)) continue;
      const missing = (w.source === 'projects' ? [mine] : shown.filter((list) => measureOf(list, m, def.currency) === null)).flat().filter((f) => f[m] === null).length;
      if (missing > 0) notes.push(`${what} non suivis par la méthode : ${plural(missing, ...noun)}.`);
    }
  };
  if (w.group === null) unfollowed([mine]);
  if (w.group === null) return { ...base, series: w.measures.map((m) => ({ key: m, label: REPORT_MEASURE_DEFS[m].label, measure: m, keys: [m] })), groups: [], notes };

  if (w.kind === 'line') {
    // Une courbe suit le temps : ce qui n'a pas de date n'y a pas de place, et c'est dit.
    const undated = mine.filter((f) => keyOf(f, w.group!) === '').length;
    if (undated > 0) notes.push(`${plural(undated, ...noun)} sans date, hors de la courbe.`);
    mine = mine.filter((f) => keyOf(f, w.group!) !== '');
  }
  const weight = (list: readonly ReportFact[]) => w.measures.map((m) => measureOf(list, m, def.currency) ?? -1);
  if (isMonthDim(w.group) && monthRange(mine.map((f) => keyOf(f, w.group!))).gaps) notes.push('Dates très éloignées : les années vides ne sont pas montrées.');
  const buckets = bucketsOf(mine, w.group, w.kind === 'table' ? TABLE_GROUPS : CHART_GROUPS, weight);
  unfollowed(buckets.map((b) => b.facts));
  const splits = w.split === null ? null : bucketsOf(mine, w.split, REPORT_SERIES_MAX, weight);
  // Un détail par mois peut dépasser le nombre de couleurs : les plus anciens sont réunis.
  const kept = splits && splits.length > REPORT_SERIES_MAX ? foldFirst(splits, REPORT_SERIES_MAX) : splits;
  const measure = w.measures[0]!;
  const series: ReportSeries[] = kept ? kept.map((s) => ({ key: s.key, label: s.label, measure, keys: s.keys })) : w.measures.map((m) => ({ key: m, label: REPORT_MEASURE_DEFS[m].label, measure: m, keys: [m] }));
  const inSplit = kept?.map((s) => new Set(s.facts));
  const groups = buckets.map((b): ReportGroup => ({
    key: b.key,
    label: b.label,
    others: b.others,
    keys: b.keys,
    values: inSplit ? inSplit.map((set) => measureOf(b.facts.filter((f) => set.has(f)), measure, def.currency)) : w.measures.map((m) => measureOf(b.facts, m, def.currency)),
  }));
  return { ...base, series, groups, notes };
}

/** Les premiers réunis en un seul, pour ne garder que `max` séries. */
function foldFirst(list: readonly Bucket[], max: number): Bucket[] {
  const cut = list.length - max + 1;
  const first = list.slice(0, cut);
  return [{ key: OTHERS_KEY, label: 'Avant', facts: first.flatMap((b) => b.facts), keys: first.flatMap((b) => b.keys), others: true }, ...list.slice(cut)];
}

/** Valeurs présentes d'un rangement, dans l'ordre alphabétique ; « Sans … » à la fin. */
export function dimOptions(facts: readonly ReportFact[], dim: ReportDim): ReportKey[] {
  const map = new Map<string, string>();
  for (const f of facts) if (knows(f.source, dim) && !map.has(keyOf(f, dim))) map.set(keyOf(f, dim), keyOf(f, dim) === '' ? EMPTY_LABELS[dim] : labelOf(f, dim));
  const fixed = FIXED_ORDER[dim];
  return [...map]
    .map(([key, label]) => ({ key, label }))
    .sort((a, b) => Number(a.key === '') - Number(b.key === '') || (fixed ? fixed.indexOf(a.key) - fixed.indexOf(b.key) : isMonthDim(dim) ? (a.key < b.key ? -1 : 1) : a.label.localeCompare(b.label, 'fr', { numeric: true })));
}

export function runReport(facts: readonly ReportFact[], def: ReportDefinition, reading: readonly ReportReading[], lookup: ReportLookup = () => null): ReportRun {
  const uses = new Map<string, number>();
  for (const f of facts) if (f.currency !== null) uses.set(f.currency, (uses.get(f.currency) ?? 0) + 1);
  const options: ReportRun['options'] = {};
  for (const d of REPORT_SHARED_DIMS) options[d] = dimOptions(facts, d);
  // Listes des filtres propres à un cadre, pour les seules sortes de lignes employées.
  const used = new Set(def.widgets.map((w) => w.source));
  const theirs = facts.filter((f) => used.has(f.source));
  for (const source of used) for (const d of REPORT_SOURCE_DEFS[source].dims) if (!(d in options)) options[d] = dimOptions(theirs, d);
  return {
    widgets: def.widgets.map((w) => runWidget(facts, def, w, reading, lookup)),
    options,
    filterNames: absentValues(facts, [...def.filters, ...reading, ...def.widgets.flatMap((w) => w.filters.map((f) => ({ ...f, source: w.source })))], lookup),
    currencies: [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c),
  };
}

const isMarked = (n: number | null): boolean => (n ?? 0) > 0;
const ROW_ORDER = new Intl.Collator('fr', { numeric: true });

/** Lignes d'origine d'un cadre ou d'une de ses valeurs, les plus urgentes d'abord. */
export function reportRows(facts: readonly ReportFact[], def: ReportDefinition, reading: readonly ReportReading[], widgetId: string, group?: string, split?: string): ReportRows | null {
  const w = def.widgets.find((x) => x.id === widgetId);
  if (!w) return null;
  let mine = widgetFacts(facts, def, w, reading);
  const said: string[] = [];
  const result = runWidget(facts, def, w, reading, () => null);
  const narrow = (dim: ReportDim | null, key: string | undefined, entry: (ReportKey & { keys?: string[] }) | undefined) => {
    if (dim === null || key === undefined) return;
    const keys = entry?.keys ?? [key];
    mine = mine.filter((f) => within(f, dim, keys));
    said.push(entry?.label ?? key);
  };
  narrow(w.group, group, result.groups.find((g) => g.key === group));
  narrow(w.split, split, result.series.find((s) => s.key === split));
  // Une mesure « en retard » ou « bloqués » se détaille par ce qu'elle compte.
  const only = w.measures.length === 1 ? w.measures[0]! : null;
  if (only === 'late') mine = mine.filter((f) => isMarked(f.late));
  if (only === 'blocked') mine = mine.filter((f) => isMarked(f.blocked));
  const sorted = [...mine].sort((a, b) => Number(isMarked(b.blocked)) - Number(isMarked(a.blocked)) || Number(isMarked(b.late)) - Number(isMarked(a.late)) || (a.due === b.due ? 0 : (a.due ?? '9999') < (b.due ?? '9999') ? -1 : 1) || ROW_ORDER.compare(a.ref ?? a.title, b.ref ?? b.title));
  return {
    title: [result.title, ...said].join(' : '),
    measures: w.measures,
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
      values: w.measures.map((m) => measureOf([f], m, def.currency)),
    })),
  };
}
