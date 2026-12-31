/**
 * Champs que proposent les réglages d'un encart (D-1388), et ce que change le choix de l'un d'eux. Un champ choisi que les méthodes n'ont plus reste proposé tant
 * que l'encart le cite : on le voit, on peut le remplacer. Fonctions pures.
 */
import {
  axisOf,
  canKeepFilter,
  FIELD_DIM_TYPES,
  FIELD_TOTALS,
  fieldOfMeasure,
  isFieldMeasure,
  type FieldDim,
  type FieldDimType,
  type FieldMeasure,
  type FieldTotal,
  type ProjectChart,
  type ReportDim,
  type ReportField,
  type ReportFieldChoice,
  type ReportKey,
  type ReportMeasure,
} from '../contracts/api/portfolio-reports';
import { currentField, snapshot } from './report-fields';

type Cited = Pick<ProjectChart, 'source' | 'fields'>;
type Choice = Omit<ReportFieldChoice, 'source'>;
type Filters = ProjectChart['filters'];

/** Les champs des projets comptés, puis ceux que l'encart cite encore. */
function known(w: Cited, choices: readonly ReportFieldChoice[]): Choice[] {
  if (w.source === 'requests') return [];
  const there = choices.filter((c) => c.source === w.source);
  return [...there, ...(w.fields ?? []).filter((f) => !there.some((c) => c.key === f.key && c.type === f.type)).map((f) => ({ ...f, types: [] }))];
}

/** Ce que propose une liste de champs. */
export interface FieldOption<Id extends string> {
  /** Valeur dans la liste déroulante. */
  key: string;
  id: Id;
  label: string;
  field: ReportField;
  types: readonly string[];
  /** Types d'éléments à garder avec ce choix ; `null` : aucun filtre à poser. */
  only: readonly string[] | null;
}
export type DimOption = FieldOption<FieldDim>;
export type MeasureOption = FieldOption<FieldMeasure>;

/** Deux champs peuvent porter le même nom : les types qui les portent les distinguent. */
function option<Id extends string>(id: Id, c: Choice, all: readonly Choice[], only: readonly string[] | null): FieldOption<Id> {
  const said = only && c.types.length > 1 ? only : c.types;
  const twice = (only !== null && c.types.length > only.length) || all.some((x) => x !== c && x.label === c.label);
  return { key: only ? `${id} ${c.label} ${only.join(', ')}` : id, id, label: twice && said.length > 0 ? `${c.label} (${said.join(', ')})` : c.label, field: snapshot(c), types: c.types, only };
}

/** Champs qui rangent les lignes. */
export function dimFields(w: Cited, choices: readonly ReportFieldChoice[]): DimOption[] {
  const all = known(w, choices).filter((c) => (FIELD_DIM_TYPES as readonly string[]).includes(c.type));
  return all.map((c) => option<FieldDim>(`field:${c.type as FieldDimType}:${c.key}`, c, all, c.apart ? c.types : null));
}

/** Une note ou un pourcentage ne s'additionne pas. */
const adds = (unit: string | undefined): boolean => unit !== '%' && !/^sur \d/.test(unit ?? '');
/** Somme et moyenne des champs « nombre ». Un champ que plusieurs types d'une méthode portent donne un choix par type : une commande et sa facture ne s'additionnent pas. */
export function measureFields(w: Cited, choices: readonly ReportFieldChoice[]): Record<FieldTotal, MeasureOption[]> {
  const all = known(w, choices).filter((c) => c.type === 'number');
  // Une liste refermée ne montre plus son groupe : la moyenne se dit dans le choix même.
  const said = (total: FieldTotal, o: MeasureOption): MeasureOption => (total === 'avg' ? { ...o, label: `${o.label} (moyenne)` } : o);
  const of = (total: FieldTotal): MeasureOption[] =>
    all.filter((c) => total === 'avg' || adds(c.unit)).flatMap((c) => (c.apart ? c.types.map((t) => [t]) : [null]).map((only) => said(total, option<FieldMeasure>(`${total}:${c.key}`, c, all, only))));
  return Object.fromEntries(FIELD_TOTALS.map((t) => [t, of(t)])) as Record<FieldTotal, MeasureOption[]>;
}

/** Le choix en cours dans une liste ; absent : la personne a changé le filtre posé avec lui. */
export function chosen<Id extends string>(w: Pick<ProjectChart, 'filters' | 'fields'>, id: string | null, options: readonly FieldOption<Id>[]): FieldOption<Id> | undefined {
  const kept = w.filters.find((f) => f.dim === 'type')?.keys ?? [];
  const mine = options.filter((o) => o.id === id && (o.only === null || (o.only.length === kept.length && o.only.every((t) => kept.includes(t)))));
  return mine.find((o) => w.fields?.some((f) => f.label === o.field.label)) ?? mine[0];
}
export const chosenMeasure = (w: Pick<ProjectChart, 'filters' | 'fields'>, m: ReportMeasure, options: Record<FieldTotal, MeasureOption[]>): MeasureOption | undefined => {
  const own = fieldOfMeasure(m);
  return own ? chosen(w, m, options[own.total]) : undefined;
};

/** Types d'éléments que retient ce que l'encart compte ou range déjà ; `null` : tous. Vide : rien n'est connu de ces champs, ils ne retiennent rien. */
function typesOf<Id extends string>(w: Pick<ProjectChart, 'filters' | 'fields'>, id: string | null, options: readonly FieldOption<Id>[]): readonly string[] | null {
  const mine = options.filter((o) => o.id === id);
  if (mine.length === 0) return null;
  const now = chosen(w, id, mine);
  const types = now ? (now.only ?? now.types) : mine.flatMap((o) => o.types);
  return types.length > 0 ? types : null;
}
const meet = (a: readonly string[] | null, b: readonly string[] | null): readonly string[] | null => (a && b ? a.filter((t) => b.includes(t)) : (a ?? b));
const meets = (a: readonly string[] | null, b: readonly string[] | null): boolean => meet(a, b)?.length !== 0;
const reach = (o: FieldOption<string>): readonly string[] | null => (o.types.length > 0 ? (o.only ?? o.types) : null);
/** Types que comptent les champs déjà choisis. */
const countedTypes = (w: Pick<ProjectChart, 'filters' | 'fields' | 'measures'>, numbers: Record<FieldTotal, MeasureOption[]>): readonly string[] | null =>
  w.measures.filter(isFieldMeasure).reduce<readonly string[] | null>((t, m) => meet(t, typesOf(w, m, numbers[fieldOfMeasure(m)!.total])), null);

/** Champs qui vont avec ce que l'encart compte (et, pour un détail, avec son rangement) : un même élément porte les deux. */
export function fitting(w: Pick<ProjectChart, 'filters' | 'fields' | 'measures' | 'group'>, at: 'group' | 'split', options: readonly DimOption[], numbers: Record<FieldTotal, MeasureOption[]>): DimOption[] {
  const counted = countedTypes(w, numbers);
  const held = at === 'split' ? meet(counted, typesOf(w, w.group, options)) : counted;
  return options.filter((o) => (at === 'group' || o.id !== w.group) && meets(reach(o), held));
}

/** Un filtre sur le type qui écarterait tous ceux qui portent le champ viderait l'encart : il s'en va. */
const compatible = (filters: Filters, types: readonly string[]): Filters => filters.filter((f) => f.dim !== 'type' || types.length === 0 || f.keys.some((k) => types.includes(k)));
const keeping = (filters: Filters, o: FieldOption<string>, alone: boolean): Filters => (o.only && alone ? [...filters.filter((f) => f.dim !== 'type'), { dim: 'type', keys: [...o.only] }] : compatible(filters, o.types));
/** Le champ choisi d'abord : c'est son nom que l'encart garde. */
const withField = (w: Pick<ProjectChart, 'fields'>, o: FieldOption<string>): ReportField[] => [o.field, ...(w.fields ?? [])];

/** Ranger, détailler ou filtrer par un champ. */
export const pickDim = (w: Pick<ProjectChart, 'filters' | 'fields' | 'measures'>, at: 'group' | 'split', o: DimOption): Partial<ProjectChart> => ({ [at]: o.id, filters: keeping(w.filters, o, !w.measures.some(isFieldMeasure)), fields: withField(w, o) });
export const pickFilter = (w: Pick<ProjectChart, 'filters' | 'fields'>, o: DimOption): Partial<ProjectChart> => ({ filters: [...w.filters, { dim: o.id, keys: [] }], fields: withField(w, o) });

/** Compter un champ : à la place de la mesure en cours, ou à côté d'elle quand elles se lisent ensemble. Un rangement par un champ que ces éléments n'ont pas s'en va. */
export function pickMeasure(w: Pick<ProjectChart, 'filters' | 'fields' | 'measures' | 'kind' | 'group' | 'split'>, o: MeasureOption, beside: boolean, numbers: Record<FieldTotal, MeasureOption[]>, dims: readonly DimOption[]): Partial<ProjectChart> {
  const fields = withField(w, o);
  const mine = reach(o);
  const stay = beside && w.measures.length < 4 && meets(countedTypes(w, numbers), mine) && (w.kind === 'table' || axisOf(w.measures[0]!, fields) === axisOf(o.id, fields));
  const measures: ReportMeasure[] = stay ? [...w.measures.filter((m) => m !== o.id), o.id] : [o.id];
  // Un autre champ est déjà compté : le filtre de l'un viderait l'autre.
  const filters = keeping(w.filters, o, !measures.some((m) => m !== o.id && isFieldMeasure(m)));
  const kept = (d: ReportDim | null) => (meets(typesOf(w, d, dims), mine) ? d : null);
  return { measures, filters, fields, group: kept(w.group), split: kept(w.split) };
}

/** Champs de l'encart sous leur nom d'aujourd'hui. */
export const currentFields = (w: Cited, choices: readonly ReportFieldChoice[]): ReportField[] => (w.fields ?? []).map((f) => currentField(f, w.source, choices));

const BOX: readonly ReportKey[] = [
  { key: 'true', label: 'Oui' },
  { key: 'false', label: 'Non' },
];
/** Valeurs à cocher pour ne garder qu'une partie : celles que prévoient les méthodes, avant même qu'une ligne ne les porte. */
export function filterValues(w: Cited, dim: ReportDim, choices: readonly ReportFieldChoice[]): ReportKey[] {
  const mine = known(w, choices).filter((x) => `field:${x.type}:${x.key}` === dim);
  if (mine[0]?.type === 'boolean') return [...BOX];
  const named = mine.filter((c) => w.fields?.some((f) => f.label === c.label));
  const values = new Set((named.length > 0 ? named : mine).flatMap((c) => c.values ?? []));
  return [...[...values].map((v) => ({ key: v, label: v })), { key: '', label: 'Non renseigné' }];
}
/** Champs dont une valeur peut s'enregistrer dans un filtre. */
export const filterFields = (options: readonly DimOption[]): DimOption[] => options.filter((o) => canKeepFilter(o.id));
