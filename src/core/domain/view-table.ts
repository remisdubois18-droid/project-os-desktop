/**
 * Table d'une vue de la méthode (UC-16, UC-08 ; pré-câblage P3-4 du moment A des missions 3, D3-5) : colonnes, libellés,
 * filtre, tri et valeurs **telles qu'affichées** par la vue Liste, colonnes calculées par les modules comprises. Règle
 * unique, pure : consommée par l'écran (`ListView`) et par l'export des vues (chantier L, `documents.exportView`) ;
 * aucune seconde logique de vue. Les valeurs des colonnes calculées sont fournies par l'appelant
 * (`projects.columnValues`), jamais recalculées ici.
 */
import type { Item, ModuleCell, ModuleColumnValues } from '../contracts/entities';
import type { MethodDefinition, ViewDef } from '../contracts/method';
import { displayValue } from './fields';
import { findType, findWorkflow, stateCategory } from './method-model';
import { isModuleColumn, moduleColumnsFor } from './view-columns';

/** Options d'affichage d'une vue : recherche, masquage des éléments terminés ou annulés, tri. */
export interface ViewTableOptions {
  query: string;
  hideClosed: boolean;
  sort: { key: string; dir: 1 | -1 };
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

/** Colonnes de la vue : celles configurées, sinon référence, titre, statut et colonnes calculées de ses types. */
export function viewColumnKeys(def: MethodDefinition, view: ViewDef): string[] {
  return view.columns ?? ['ref', 'title', 'state', ...moduleColumnsFor(def, view.typeKeys).map((c) => c.key)];
}

/** Libellé d'une colonne, tel qu'affiché en en-tête. */
export function viewColumn(def: MethodDefinition, view: ViewDef, key: string): ViewTableColumn {
  const types = view.typeKeys.map((k) => findType(def, k)).filter((t) => !!t);
  if (key === 'ref') return { key, label: 'Réf.' };
  if (key === 'title') return { key, label: types[0]?.titleLabel ?? 'Titre' };
  if (key === 'state') return { key, label: 'Statut' };
  if (key === 'phase') return { key, label: 'Étape' };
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
    return [...list].sort((a, b) => compareCells(byItem[a.id], byItem[b.id]) * dir || refNumber(a.ref) - refNumber(b.ref));
  }
  const value = (i: Item): string | number | null => {
    if (key === 'ref') return refNumber(i.ref) + view.typeKeys.indexOf(i.typeKey) * 1e6;
    if (key === 'title') return i.title;
    if (key === 'phase') return def.phases.findIndex((p) => p.key === i.phase);
    if (key === 'state') {
      const wf = findWorkflow(def, i.typeKey);
      return wf?.states.findIndex((s) => s.key === i.state) ?? -1;
    }
    const v = i.fields[key];
    return v === undefined || v === null ? null : Array.isArray(v) ? v.join(',') : typeof v === 'number' ? v : String(v);
  };
  return [...list].sort((a, b) => compareSortValues(value(a), value(b)) * dir);
}

/** Ordre alphabétique français (audit du 18/12/2026, TRV-06) : accents et majuscules ignorés, nombres dans le texte comparés en nombres. */
const FRENCH = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/**
 * Tri d'une colonne de vue : nombres entre eux ; textes dans l'ordre alphabétique français (« Élodie » avant « Thomas ») ; valeur absente
 * après toutes les autres (en tête en ordre décroissant, comme avant).
 */
export function compareSortValues(a: string | number | null, b: string | number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return FRENCH.compare(String(a), String(b));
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

/** Table complète d'une vue (export) : colonnes et lignes dans l'ordre affiché. */
export function viewTable(def: MethodDefinition, view: ViewDef, items: readonly Item[], options: ViewTableOptions, cells: ModuleColumnValues | null | undefined): ViewTable {
  const keys = viewColumnKeys(def, view);
  return {
    columns: keys.map((k) => viewColumn(def, view, k)),
    rows: viewRows(def, view, items, options, cells).map((i) => ({ itemId: i.id, ref: i.ref, cells: keys.map((k) => viewCellText(def, i, k, cells)) })),
  };
}
