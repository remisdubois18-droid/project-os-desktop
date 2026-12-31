/**
 * Table d'une vue de la méthode (UC-16, UC-08 ; pré-câblage P3-4 du moment A des missions 3, D3-5) : colonnes, libellés,
 * filtre, tri et valeurs **telles qu'affichées** par la vue Liste, colonnes calculées par les modules comprises. Règle
 * unique, pure : consommée par l'écran (`ListView`) et par l'export des vues (chantier L, `documents.exportView`) ;
 * aucune seconde logique de vue. Les valeurs des colonnes calculées sont fournies par l'appelant
 * (`projects.columnValues`), jamais recalculées ici.
 */
import type { Item, ModuleCell, ModuleColumnValues } from '../contracts/entities';
import type { MethodDefinition, ViewDef } from '../contracts/method';
import { shownField } from './amount-fields';
import { displayValue, exactNumber, exactValue, itemNames, linkedText, type ItemNames } from './fields';
import { findType, findWorkflow, stateCategory } from './method-model';
import { chosenColumns } from './list-display';
import { isIsoDate } from './dates';
import { sortsOf, type ColumnSort } from './list-levels';
import { isRollupColumn } from './rollups';
import { roleCellText, roleColumnKeys, roleColumnLabel } from './view-role-columns';
import { searchFold } from './search-text';
import { isModuleColumn, moduleColumnsFor } from './view-columns';
import type { ShownSpans } from './wbs-rollup';
import { isLinkField, linkedIds } from './link-fields';

/** Options d'affichage d'une vue : recherche, masquage des éléments terminés ou annulés, tri. */
export interface ViewTableOptions {
  query: string;
  hideClosed: boolean;
  sort: ColumnSort;
  /** Tris suivants (D-1386) : ils départagent ce que le premier laisse à égalité. */
  sortThen?: ColumnSort[] | undefined;
  /** Colonnes choisies par la personne (D-561) ; absent : celles de la méthode. */
  columns?: string[] | undefined;
  /** Regroupement choisi (D-561) : l'export suit l'ordre des groupes. */
  groupBy?: string | undefined;
  /** Regroupements suivants, chacun dans le précédent (D-1386). */
  groupThen?: string[] | undefined;
}

export const DEFAULT_VIEW_TABLE_OPTIONS: ViewTableOptions = Object.freeze({
  query: '',
  hideClosed: false,
  sort: Object.freeze({ key: 'ref', dir: 1 as const }),
}) as ViewTableOptions;

export interface ViewTableColumn {
  key: string;
  label: string;
  /** Règle de calcul d'une colonne calculée par un module (en-tête), sinon absent. */
  description?: string;
}

/** Valeur d'une case, pour un tableur (D-1402) : un nombre s'additionne, une date `AAAA-MM-JJ` se trie. */
export type ViewCellValue = { kind: 'number'; value: number } | { kind: 'date'; value: string };

export interface ViewTableRow {
  itemId: string;
  ref: string;
  /** Textes des cellules, dans l'ordre des colonnes. */
  cells: string[];
  /** Fichier de tableur : à la même place, la valeur d'une case qui est un nombre ou une date ; `null` : un texte. */
  values?: (ViewCellValue | null)[];
}

export interface ViewTable {
  columns: ViewTableColumn[];
  rows: ViewTableRow[];
}

/** Numéro d'une référence lisible (`A-12` → 12 ; 0 si absent). */
export function refNumber(ref: string): number {
  const n = Number(ref.split('-').pop());
  return Number.isFinite(n) ? n : 0;
}

type SortOnly = Pick<ModuleCell, 'sort'>;

/** Tri de deux valeurs calculées : absentes en dernier ; nombres entre eux, textes selon l'ordre du français. */
export function compareCells(a: SortOnly | undefined, b: SortOnly | undefined): number {
  const va = a?.sort ?? null;
  const vb = b?.sort ?? null;
  if (va === vb) return 0;
  if (va === null) return 1;
  if (vb === null) return -1;
  if (typeof va === 'number' && typeof vb === 'number') return va - vb;
  return String(va).localeCompare(String(vb), 'fr', { numeric: true });
}

/** Colonnes de la vue : celles choisies par la personne, sinon celles configurées, sinon référence, titre, statut, dates et responsable (hors Liste) et colonnes calculées de ses types. */
export function viewColumnKeys(def: MethodDefinition, view: ViewDef, chosen?: readonly string[]): string[] {
  return chosenColumns(def, view, chosen) ?? view.columns ?? ['ref', 'title', 'state', ...roleColumnKeys(def, view), ...moduleColumnsFor(def, view.typeKeys).map((c) => c.key)];
}

/** Libellé d'une colonne, tel qu'affiché en en-tête. */
export function viewColumn(def: MethodDefinition, view: ViewDef, key: string): ViewTableColumn {
  const types = view.typeKeys.map((k) => findType(def, k)).filter((t) => !!t);
  if (key === 'ref') return { key, label: 'Réf.' };
  if (key === 'title') return { key, label: types[0]?.titleLabel ?? 'Titre' };
  if (key === 'state') return { key, label: 'Statut' };
  if (key === 'phase') return { key, label: 'Étape' };
  const role = roleColumnLabel(key);
  if (role) return { key, label: role };
  if (isModuleColumn(key)) {
    const c = moduleColumnsFor(def, view.typeKeys).find((x) => x.key === key);
    return c ? { key, label: c.label, description: c.description } : { key, label: key };
  }
  for (const t of types) {
    const f = t.fields.find((x) => x.key === key);
    if (f) return { key, label: f.label };
  }
  return { key, label: key };
}

/** Clé de tri d'un champ « lien vers un élément » : ce qu'il montre, « S-2 » avant « S-10 ». */
const linkSorts = (items: readonly Item[], key: string, names: ItemNames): Record<string, SortOnly> =>
  Object.fromEntries(items.map((i) => {
    const v = i.fields[key];
    return [i.id, { sort: linkedIds(v).map((id) => linkedText(id, names)).join(', ') || null }];
  }));

/** La colonne montre-t-elle un champ « lien vers un élément » d'un des types de la vue ? Il faut alors les noms de tout le projet. */
export const isLinkColumn = (def: MethodDefinition, view: ViewDef, key: string): boolean => view.typeKeys.some((k) => findType(def, k)?.fields.some((f) => f.key === key && isLinkField(f)));

/**
 * Objets de la vue, filtrés et triés comme à l'écran. `names` : les éléments du projet, pour trier un champ « lien vers un élément »
 * par ce qu'il montre ; absent : `items` est déjà tout le projet.
 */
export function viewRows(def: MethodDefinition, view: ViewDef, items: readonly Item[], options: ViewTableOptions, cells: ModuleColumnValues | null | undefined, names?: ItemNames): Item[] {
  const q = searchFold(options.query).trim();
  const list = items
    .filter((i) => view.typeKeys.includes(i.typeKey))
    .filter((i) => !q || searchFold(i.title).includes(q) || searchFold(i.ref).includes(q))
    .filter((i) => {
      if (!options.hideClosed) return true;
      const c = stateCategory(def, i.typeKey, i.state);
      return c !== 'done' && c !== 'cancelled';
    });
  const orders = sortsOf(options).map((s) => compareBy(def, view, list, s, cells, () => names ?? itemNames(items)));
  return [...list].sort((a, b) => orders.reduce((d, order) => d || order(a, b), 0) || refNumber(a.ref) - refNumber(b.ref));
}

/** Ordre de deux lignes selon une colonne ; zéro : à égalité, le tri suivant départage. */
function compareBy(def: MethodDefinition, view: ViewDef, list: readonly Item[], { key, dir }: ColumnSort, cells: ModuleColumnValues | null | undefined, names: () => ItemNames): (a: Item, b: Item) => number {
  if (isModuleColumn(key) || isLinkColumn(def, view, key)) {
    const byItem: Record<string, SortOnly> = isModuleColumn(key) ? (cells?.[key] ?? {}) : linkSorts(list, key, names());
    // Sans valeur : en dernier dans les deux sens.
    const without = (i: Item) => (byItem[i.id]?.sort ?? null) === null;
    return (a, b) => Number(without(a)) - Number(without(b)) || compareCells(byItem[a.id], byItem[b.id]) * dir;
  }
  // Une seule règle pour toutes les colonnes : sans valeur en dernier dans les deux sens, un choix par son rang dans la méthode, un texte en français.
  const value = (i: Item): string | number | null => {
    if (key === 'ref') return refNumber(i.ref) + view.typeKeys.indexOf(i.typeKey) * 1e6;
    if (key === 'title') return i.title;
    if (key === 'phase') return rank(def.phases, i.phase);
    if (key === 'state') return rank(findWorkflow(def, i.typeKey)?.states ?? [], i.state);
    const v = i.fields[key];
    if (v === undefined || v === null || v === '') return null;
    if (typeof v === 'number') return v;
    if (Array.isArray(v)) return v.length > 0 ? viewCellText(def, i, key, cells) : null;
    if (typeof v === 'boolean') return Number(v);
    const field = findType(def, i.typeKey)?.fields.find((f) => f.key === key);
    return field?.type === 'enum' ? (rank(field.options ?? [], v) ?? v) : v;
  };
  const values = new Map(list.map((i) => [i.id, value(i)]));
  return (a, b) => {
    const [va, vb] = [values.get(a.id)!, values.get(b.id)!];
    return Number(va === null) - Number(vb === null) || (va === null ? 0 : compareValues(va, vb) * dir);
  };
}

const FRENCH = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
const rank = (list: readonly { key: string }[], key: string | null | undefined): number | null => {
  const at = list.findIndex((x) => x.key === key);
  return at < 0 ? null : at;
};
/** Nombres entre eux, textes en français ; un nombre avant un texte (deux types de la vue peuvent porter la même clé). */
const compareValues = (a: string | number, b: string | number): number =>
  typeof a === 'number' && typeof b === 'number' ? a - b : typeof a === typeof b ? FRENCH.compare(String(a), String(b)) : typeof a === 'number' ? -1 : 1;

/** Champ d'un élément, tel que sa méthode le montre. */
const fieldAt = (def: MethodDefinition, item: Item, key: string) => {
  const field = findType(def, item.typeKey)?.fields.find((f) => f.key === key);
  return field && shownField(def, item.typeKey, field);
};

/** Texte d'une cellule, tel qu'affiché (statut et phase par leur libellé, champ par sa valeur affichée, élément lié par son nom). */
export function viewCellText(def: MethodDefinition, item: Item, key: string, cells: ModuleColumnValues | null | undefined, names?: ItemNames): string {
  if (key === 'ref') return item.ref;
  if (key === 'title') return item.title;
  if (key === 'state') {
    const wf = findWorkflow(def, item.typeKey);
    return wf?.states.find((s) => s.key === item.state)?.label ?? item.state ?? '';
  }
  if (key === 'phase') return def.phases.find((p) => p.key === item.phase)?.label ?? '';
  if (isModuleColumn(key)) return cells?.[key]?.[item.id]?.text ?? '';
  return displayValue(fieldAt(def, item, key), item.fields[key], names);
}

/** Cellule d'un fichier de tableur : un nombre y garde toutes ses décimales, sans unité (D-595). */
export function exactCellText(def: MethodDefinition, item: Item, key: string, cells: ModuleColumnValues | null | undefined, names: ItemNames): string {
  // Un total suit la même règle (D-611) : sa valeur exacte.
  const total = isRollupColumn(key) ? cells?.[key]?.[item.id]?.sort : undefined;
  if (typeof total === 'number') return exactNumber(total);
  const field = fieldAt(def, item, key);
  return field?.type === 'number' ? exactValue(field, item.fields[key]) : viewCellText(def, item, key, cells, names);
}

const FRENCH_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const asDate = (value: unknown): ViewCellValue | null => (isIsoDate(value) ? { kind: 'date', value } : null);
const asNumber = (value: unknown): ViewCellValue | null => (typeof value === 'number' && Number.isFinite(value) ? { kind: 'number', value } : null);

/** Valeur d'une case de tableur, `text` étant ce qu'elle montre ; jamais devinée : un titre « 12 » ou « 01/02/2026 » reste un texte. */
function exactCell(def: MethodDefinition, item: Item, key: string, cells: ModuleColumnValues | null | undefined, text: string): ViewCellValue | null {
  if (roleColumnLabel(key)) return asDate(text.replace(FRENCH_DATE, '$3-$2-$1'));
  if (isModuleColumn(key)) {
    // Une colonne calculée est un nombre ou une date si c'est bien ce qu'elle montre, et pas seulement son rang de tri.
    const sort = cells?.[key]?.[item.id]?.sort;
    if (typeof sort === 'number') return text === exactNumber(sort) ? asNumber(sort) : null;
    return typeof sort === 'string' && text.replace(FRENCH_DATE, '$3-$2-$1') === sort ? asDate(sort) : null;
  }
  const field = fieldAt(def, item, key);
  return field?.type === 'number' ? asNumber(item.fields[key]) : field?.type === 'date' ? asDate(item.fields[key]) : null;
}

export interface ViewTableExport {
  /** Ordre des lignes à l'écran (regroupement). */
  arrange?: (rows: Item[]) => Item[];
  /** Éléments du projet, pour nommer un élément lié ; absent : `items` est déjà tout le projet. */
  names?: ItemNames;
  /** Fichier de tableur (par défaut) : nombres exacts. `false` : document à lire, mêmes textes qu'à l'écran. */
  exact?: boolean;
  /** Périodes que la vue montre (dates d'un élément qui a des sous-éléments). */
  spans?: ShownSpans | undefined;
}

/** Table complète d'une vue (export) : colonnes et lignes dans l'ordre affiché. */
export function viewTable(def: MethodDefinition, view: ViewDef, items: readonly Item[], options: ViewTableOptions, cells: ModuleColumnValues | null | undefined, { arrange = (rows) => rows, names = itemNames(items), exact = true, spans }: ViewTableExport = {}): ViewTable {
  const keys = viewColumnKeys(def, view, options.columns);
  const text = exact ? exactCellText : viewCellText;
  return {
    columns: keys.map((k) => viewColumn(def, view, k)),
    rows: arrange(viewRows(def, view, items, options, cells, names)).map((i) => {
      const shown = keys.map((k) => roleCellText(def, i, k, spans) ?? text(def, i, k, cells, names));
      return { itemId: i.id, ref: i.ref, cells: shown, ...(exact ? { values: keys.map((k, at) => exactCell(def, i, k, cells, shown[at]!)) } : {}) };
    }),
  };
}
