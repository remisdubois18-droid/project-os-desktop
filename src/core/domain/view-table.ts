/**
 * Table d'une vue de la méthode (UC-16, UC-08 ; pré-câblage P3-4 du moment A des missions 3, D3-5) : colonnes, libellés,
 * filtre, tri et valeurs **telles qu'affichées** par la vue Liste, colonnes calculées par les modules comprises. Règle
 * unique, pure : consommée par l'écran (`ListView`) et par l'export des vues (chantier L, `documents.exportView`) ;
 * aucune seconde logique de vue. Les valeurs des colonnes calculées sont fournies par l'appelant
 * (`projects.columnValues`), jamais recalculées ici.
 */
import type { Item, ModuleCell, ModuleColumnValues } from '../contracts/entities';
import type { MethodDefinition, ViewDef } from '../contracts/method';
import { isFormattedNumber } from './number-format';
import { displayValue } from './fields';
import { findType, findWorkflow, stateCategory } from './method-model';
import { chosenColumns } from './list-display';
import { isRollupColumn } from './rollups';
import { roleCellText, roleColumnKeys, roleColumnLabel } from './view-role-columns';
import { isModuleColumn, moduleColumnsFor } from './view-columns';
import type { ShownSpans } from './wbs-rollup';

/** Options d'affichage d'une vue : recherche, masquage des éléments terminés ou annulés, tri. */
export interface ViewTableOptions {
  query: string;
  hideClosed: boolean;
  sort: { key: string; dir: 1 | -1 };
  /** Colonnes choisies par la personne (D-561) ; absent : celles de la méthode. */
  columns?: string[] | undefined;
  /** Regroupement choisi (D-561) : l'export suit l'ordre des groupes. */
  groupBy?: string | undefined;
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

export interface ViewTableRow {
  itemId: string;
  ref: string;
  /** Textes des cellules, dans l'ordre des colonnes. */
  cells: string[];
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

/** Tri de deux valeurs calculées : absentes en dernier ; nombres entre eux, textes selon l'ordre du français. */
export function compareCells(a: ModuleCell | undefined, b: ModuleCell | undefined): number {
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

/** Objets de la vue, filtrés et triés comme à l'écran. */
export function viewRows(def: MethodDefinition, view: ViewDef, items: readonly Item[], options: ViewTableOptions, cells: ModuleColumnValues | null | undefined): Item[] {
  const q = options.query.trim().toLowerCase();
  const list = items
    .filter((i) => view.typeKeys.includes(i.typeKey))
    .filter((i) => !q || i.title.toLowerCase().includes(q) || i.ref.toLowerCase().includes(q))
    .filter((i) => {
      if (!options.hideClosed) return true;
      const c = stateCategory(def, i.typeKey, i.state);
      return c !== 'done' && c !== 'cancelled';
    });
  const { key, dir } = options.sort;
  if (isModuleColumn(key)) {
    const byItem = cells?.[key] ?? {};
    // Sans valeur : en dernier dans les deux sens.
    const without = (i: Item) => (byItem[i.id]?.sort ?? null) === null;
    return [...list].sort((a, b) => Number(without(a)) - Number(without(b)) || compareCells(byItem[a.id], byItem[b.id]) * dir || refNumber(a.ref) - refNumber(b.ref));
  }
  const value = (i: Item): string | number => {
    if (key === 'ref') return refNumber(i.ref) + view.typeKeys.indexOf(i.typeKey) * 1e6;
    if (key === 'title') return i.title.toLowerCase();
    if (key === 'phase') return def.phases.findIndex((p) => p.key === i.phase);
    if (key === 'state') {
      const wf = findWorkflow(def, i.typeKey);
      return wf?.states.findIndex((s) => s.key === i.state) ?? -1;
    }
    const v = i.fields[key];
    return v === undefined || v === null ? '￿' : Array.isArray(v) ? v.join(',') : typeof v === 'number' ? v : String(v).toLowerCase();
  };
  return [...list].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    return (va < vb ? -1 : va > vb ? 1 : 0) * dir;
  });
}

/** Texte d'une cellule, tel qu'affiché (statut et phase par leur libellé, champ par sa valeur affichée). */
export function viewCellText(def: MethodDefinition, item: Item, key: string, cells: ModuleColumnValues | null | undefined): string {
  if (key === 'ref') return item.ref;
  if (key === 'title') return item.title;
  if (key === 'state') {
    const wf = findWorkflow(def, item.typeKey);
    return wf?.states.find((s) => s.key === item.state)?.label ?? item.state ?? '';
  }
  if (key === 'phase') return def.phases.find((p) => p.key === item.phase)?.label ?? '';
  if (isModuleColumn(key)) return cells?.[key]?.[item.id]?.text ?? '';
  return displayValue(findType(def, item.typeKey)?.fields.find((f) => f.key === key), item.fields[key]);
}

/** Cellule d'un export : un nombre y garde toutes ses décimales, sans unité, pour rester un nombre dans un tableur (D-595). */
function exportCellText(def: MethodDefinition, item: Item, key: string, cells: ModuleColumnValues | null | undefined, spans: ShownSpans | undefined): string {
  const role = roleCellText(def, item, key, spans);
  if (role !== null) return role;
  // Un total suit la même règle (D-611) : sa valeur exacte.
  if (isRollupColumn(key)) {
    const cell = cells?.[key]?.[item.id];
    if (typeof cell?.sort === 'number') return displayValue({ key, label: key, type: 'number' }, cell.sort);
  }
  const field = findType(def, item.typeKey)?.fields.find((f) => f.key === key);
  if (!field || !isFormattedNumber(field)) return viewCellText(def, item, key, cells);
  const { format: _f, unit: _u, decimals: _d, ...plain } = field;
  return displayValue(plain, item.fields[key]);
}

/** Table complète d'une vue (export) : colonnes et lignes dans l'ordre affiché. `spans` : périodes que la vue montre. */
export function viewTable(def: MethodDefinition, view: ViewDef, items: readonly Item[], options: ViewTableOptions, cells: ModuleColumnValues | null | undefined, arrange: (rows: Item[]) => Item[] = (rows) => rows, spans?: ShownSpans): ViewTable {
  const keys = viewColumnKeys(def, view, options.columns);
  return {
    columns: keys.map((k) => viewColumn(def, view, k)),
    rows: arrange(viewRows(def, view, items, options, cells)).map((i) => ({ itemId: i.id, ref: i.ref, cells: keys.map((k) => exportCellText(def, i, k, cells, spans)) })),
  };
}
