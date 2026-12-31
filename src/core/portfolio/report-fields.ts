/**
 * Champs de la méthode dans un rapport (D-1388) : ce que la valeur d'un champ donne comme rangement, comme nombre, et la liste des champs que l'on peut
 * choisir. Une ligne garde ses valeurs telles quelles : rien n'est copié ni calculé avant qu'un encart le demande. Fonctions pures.
 */
import { FIELD_DIM_TYPES, type FieldDimType, type ReportField, type ReportFieldChoice, type ReportKey, type ReportSource, type ReportUnit } from '../contracts/api/portfolio-reports';
import type { FieldValue, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import { resolveFinanceConfig } from '../finance/config';
import { sumAmounts } from '../finance/format';
import { shownField } from '../domain/amount-fields';
import { itemNames, linkedText, type ItemNames } from '../domain/fields';
import { linkedIds } from '../domain/link-fields';
import { unitOf } from '../domain/number-format';
import { pushTo } from '../domain/grouping';
import type { SpentByItem } from '../timesheets';
import { basisCurrency, totalReader, trackedEnvelope, type Vat } from '../vat';
import { monthLabel } from './months';

export interface ReportNumber {
  value: number;
  unit: ReportUnit;
  /** Unité écrite après le nombre : « € HT », « h », « sur 5 » ; vide : aucune. */
  text: string;
}

export type FieldRow = Pick<Item, 'id' | 'typeKey' | 'fields'>;

/** Champs d'un type d'élément (ou de la fiche du projet), communs à toutes ses lignes. */
export interface FieldKit {
  /** Le type a-t-il ce champ, de cette sorte ? */
  has(key: string, type: ReportField['type']): boolean;
  /** Valeurs de la ligne pour un rangement ; aucune : « Non renseigné ». */
  keys(row: FieldRow, key: string): readonly ReportKey[];
  number(row: FieldRow, key: string): ReportNumber | null;
  /** Temps passé ; `null` : ce type ne suit pas le temps. */
  spent(row: FieldRow): ReportNumber | null;
}

export interface KitSource {
  def: MethodDefinition;
  items: readonly Item[];
  vat: Vat | null;
  /** Même clé pour toutes les écritures d'un nom. */
  person: (name: string) => ReportKey | null;
  /** Temps passés du projet ; `null` : sa méthode ne suit pas le temps. */
  time: () => SpentByItem | null;
}

const isDimType = (type: string): type is FieldDimType => (FIELD_DIM_TYPES as readonly string[]).includes(type);
const isMoney = (field: Pick<FieldDef, 'format'>, unit: string): boolean => field.format === 'amount' || /^\p{Sc}|\b(?:HT|TTC)$/u.test(unit);
export const numberIn = (field: Pick<FieldDef, 'format' | 'unit' | 'max'>, value: number): ReportNumber => {
  const text = unitOf(field);
  return { value, text, unit: text === '%' ? 'percent' : isMoney(field, text) ? 'amount' : kindOf(text) };
};
/** « j » est l'unité que l'application connaît déjà : un graphique d'une page Word la relit ainsi. */
const kindOf = (text: string): ReportUnit => (text === '' ? 'count' : text === 'j' ? 'days' : 'other');
/** Temps passé, dans l'unité de la méthode. */
export const timeIn = (value: number, unit: string): ReportNumber => ({ value, text: unit, unit: kindOf(unit) });
/** Calculé à la première demande, gardé ensuite. */
export const once = <T>(compute: () => T): (() => T) => {
  let held: { value: T } | null = null;
  return () => (held ??= { value: compute() }).value;
};
const YES = { key: 'true', label: 'Oui' };
const NO = { key: 'false', label: 'Non' };

function keysIn(field: FieldDef, value: FieldValue | undefined, person: KitSource['person'], names: () => ItemNames): readonly ReportKey[] {
  // Une case jamais touchée n'est pas cochée, comme dans les colonnes d'un tableau.
  if (field.type === 'boolean') return [value === true ? YES : NO];
  if (value === undefined || value === null || value === '') return [];
  if (field.type === 'date') return isIsoDate(value) ? [{ key: value.slice(0, 7), label: monthLabel(value.slice(0, 7)) }] : [];
  if (field.type === 'reference' || field.type === 'references') return linkedIds(value).map((id) => ({ key: id, label: linkedText(id, names()).replace(/^é/, 'É') }));
  const list = [...new Set((Array.isArray(value) ? value : [String(value)]).map((v) => v.trim()).filter(Boolean))];
  if (field.type === 'person' || field.type === 'people') return list.flatMap((name) => person(name) ?? []);
  // Un choix se range par son nom, comme un statut : deux méthodes qui l'écrivent pareil se rejoignent.
  return list.map((v) => field.options?.find((o) => o.key === v)?.label ?? v).map((label) => ({ key: label, label }));
}

function kitOf(fields: readonly FieldDef[], person: KitSource['person'], names: () => ItemNames, number: FieldKit['number'], spent: FieldKit['spent']): FieldKit {
  const by = new Map(fields.map((f) => [f.key, f]));
  return {
    has: (key, type) => by.get(key)?.type === type,
    keys: (row, key) => keysIn(by.get(key)!, row.fields[key], person, names),
    number,
    spent,
  };
}

/** Un lecteur par type d'élément du projet. */
export function itemKits({ def, items, vat, person, time }: KitSource): ReadonlyMap<string, FieldKit> {
  const names = once(() => itemNames(items));
  // Un montant se compte dans la base suivie par le projet (HT ou TTC), comme dans les totaux d'une liste (D-1167).
  const read = once(() => totalReader(def, vat, items));
  const spentTime = once(time);
  const number: FieldKit['number'] = (row, key) => {
    const found = read()(row, key);
    return found && numberIn(found.field, found.value);
  };
  const spent: FieldKit['spent'] = (row) => {
    const t = spentTime();
    return t?.typeKeys.has(row.typeKey) ? timeIn(t.byItem.get(row.id) ?? 0, t.unit) : null;
  };
  return new Map(def.objectTypes.map((t) => [t.key, kitOf(t.fields, person, names, number, spent)]));
}

/** Lecteur de la fiche du projet ; son temps est celui de tous ses éléments. */
export function projectKit({ def, items, vat, person, time }: KitSource): FieldKit {
  const spentTime = once(time);
  const by = new Map(def.projectFields.map((f) => [f.key, f]));
  const names = once(() => itemNames(items));
  const number: FieldKit['number'] = (row, key) => {
    const field = by.get(key);
    const value = row.fields[key];
    if (field?.type !== 'number' || typeof value !== 'number' || !Number.isFinite(value)) return null;
    const own = numberIn(field, value);
    return vat && own.unit === 'amount' ? { ...own, value: trackedEnvelope(vat, value), text: basisCurrency(own.text, vat.tracked) } : own;
  };
  const spent: FieldKit['spent'] = () => {
    const t = spentTime();
    return t ? timeIn(sumAmounts(items.flatMap((i) => (t.typeKeys.has(i.typeKey) ? (t.byItem.get(i.id) ?? 0) : []))), t.unit) : null;
  };
  return kitOf(def.projectFields, person, names, number, spent);
}

/**
 * Champs que proposent les réglages d'un encart, par ordre alphabétique. Même clé et même sorte dans plusieurs méthodes ne font qu'un choix. Dans une même méthode,
 * deux types peuvent employer la même clé pour deux champs différents (« Nature » d'une dépense, « Nature du document ») : chacun garde alors son choix.
 * Le responsable et l'échéance n'y sont pas : « Personne » et « Mois de l'échéance » les rangent déjà.
 */
export function fieldChoices(defs: readonly MethodDefinition[]): ReportFieldChoice[] {
  const borne: { source: ReportFieldChoice['source']; field: FieldDef; type: string | null; id: string }[] = [];
  const named = new Set<string>();
  const shared = new Set<string>();
  for (const def of new Set(defs)) {
    const own = [
      ...def.objectTypes.flatMap((t) => t.fields.filter((f) => f.key !== t.roles?.assignee && f.key !== t.roles?.due).map((f) => ({ source: 'items' as const, field: shownField(def, t.key, f), type: t.label as string | null }))),
      ...def.projectFields.map((field) => ({ source: 'projects' as const, field, type: null })),
    ].flatMap((x) => (x.field.type === 'number' || isDimType(x.field.type) ? { ...x, id: `${x.source} ${x.field.type} ${x.field.key}` } : []));
    const labels = new Map<string, string[]>();
    for (const x of own) pushTo(labels, x.id, x.field.label);
    for (const [id, l] of labels) {
      if (new Set(l).size > 1) named.add(id);
      if (l.length > 1) shared.add(id);
    }
    borne.push(...own);
  }
  const out = new Map<string, ReportFieldChoice>();
  for (const { source, field, type, id } of borne) {
    const at = named.has(id) ? `${id} ${field.label}` : id;
    let known = out.get(at);
    if (!known) {
      const unit = field.type === 'number' ? unitOf(field) : '';
      const apart = named.has(id) || (field.type === 'number' && shared.has(id));
      out.set(at, (known = { source, key: field.key, type: field.type as ReportField['type'], label: field.label, ...(unit ? { unit } : {}), types: [], ...(field.options ? { values: [] } : {}), ...(apart ? { apart: true } : {}) }));
    }
    if (type !== null && !known.types.includes(type)) known.types.push(type);
    for (const o of field.options ?? []) if (known.values && !known.values.includes(o.label)) known.values.push(o.label);
  }
  return [...out.values()].sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true }) || a.type.localeCompare(b.type));
}
/** Un champ gardé par un encart, sous son nom d'aujourd'hui. */
export function currentField(f: ReportField, source: ReportSource, choices: readonly ReportFieldChoice[]): ReportField {
  const same = choices.filter((c) => c.source === source && c.type === f.type && c.key === f.key);
  const now = same.find((c) => c.label === f.label) ?? same[0];
  return now ? snapshot(now) : f;
}
/** Ce qu'un encart garde d'un champ. */
export const snapshot = ({ key, type, label, unit }: ReportField): ReportField => ({ key, type, label, ...(unit ? { unit } : {}) });

/** Ce qu'un projet compté sait des champs et du temps passé. */
export interface ProjectFields {
  has: (source: ReportSource, key: string, type: ReportField['type']) => boolean;
  /** Dit sans lire les temps. */
  tracksTime: boolean;
  /** Lu seulement quand un encart le demande. */
  time: () => SpentByItem | null;
}
export interface ReportFieldsContext {
  choices: readonly ReportFieldChoice[];
  projects: ReadonlyMap<string, ProjectFields>;
  /** Ce champ est-il encore dans la méthode d'un projet clôturé, que le rapport ne compte pas ? Demandé seulement pour un champ introuvable. */
  elsewhere?: ProjectFields['has'];
}
export const NO_FIELDS: ReportFieldsContext = { choices: [], projects: new Map() };

export function fieldsContext(projects: readonly { id: string; def: MethodDefinition; time: () => SpentByItem | null }[]): ReportFieldsContext {
  const of = new Map<MethodDefinition, Pick<ProjectFields, 'has' | 'tracksTime'>>();
  const read = (def: MethodDefinition) => {
    let known = of.get(def);
    if (!known) {
      const ids = new Set([...def.objectTypes.flatMap((t) => t.fields.map((f) => `items ${f.type} ${f.key}`)), ...def.projectFields.map((f) => `projects ${f.type} ${f.key}`)]);
      of.set(def, (known = { has: (source, key, type) => ids.has(`${source} ${type} ${key}`), tracksTime: !!resolveFinanceConfig(def).config?.workload }));
    }
    return known;
  };
  return { choices: fieldChoices(projects.map((p) => p.def)), projects: new Map(projects.map((p) => [p.id, { ...read(p.def), time: p.time }])) };
}
