/**
 * Cumul des impacts des demandes de changement (BAO-15, UC-19). Fonction pure.
 *
 * Règle unique « approuvée = état de catégorie `done` » (même règle que la capture d'une référence, `baselines.capture`) :
 * en attente = `todo` ou `active` ; refusées et annulées (`cancelled`) exclues ; jamais déduit d'un libellé ni d'une clé
 * d'état. Un impact vide est compté « non chiffré » et nommé ; un impact négatif est montré et compté à part (jamais
 * reporté) ; un impact que le bloc `modules.changes` ne règle pas est « non réglé ».
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findState, findWorkflow, stateCategory } from '../domain/method-model';
import type { ChangesConfig } from './config';

/** Statut d'une demande pour le cumul. `unknown` : état absent ou inconnu du workflow (non compté, montré). */
export type ChangeStatus = 'approved' | 'pending' | 'excluded' | 'unknown';

export const IMPACT_AXES = ['delay', 'cost'] as const;
export type ImpactAxis = (typeof IMPACT_AXES)[number];

/** Valeur d'un impact : chiffré, vide (« non chiffré ») ou non réglé par le bloc. */
export type ImpactValue = { kind: 'value'; value: number } | { kind: 'empty' } | { kind: 'unset' };

export interface ChangeRef {
  id: string;
  ref: string;
  title: string;
}

export interface ChangeRow extends ChangeRef {
  typeKey: string;
  state: string | null;
  status: ChangeStatus;
  delay: ImpactValue;
  cost: ImpactValue;
}

/** Cumul d'un axe pour un groupe de demandes. */
export interface ImpactTotal {
  /** Somme des impacts positifs (ou nuls). */
  total: number;
  /** Nombre de demandes chiffrées (positives ou nulles). */
  counted: number;
  /** Somme des impacts négatifs (économies, gains de délai), comptée à part ; jamais reportée. */
  negativeTotal: number;
  negatives: ChangeRef[];
  /** Demandes dont l'impact est vide (« non chiffré »). */
  unrated: ChangeRef[];
  /** Demandes dont le type ne règle pas cet impact. */
  unset: ChangeRef[];
}

export interface ChangeImpacts {
  rows: ChangeRow[];
  approved: Record<ImpactAxis, ImpactTotal>;
  pending: Record<ImpactAxis, ImpactTotal>;
}

/** Types de demande de changement de la méthode (trait `change`). */
export function changeTypeKeys(def: MethodDefinition): string[] {
  return def.objectTypes.filter((t) => t.traits.includes('change')).map((t) => t.key);
}

/** Statut d'une demande, par la seule catégorie de son état. */
export function changeStatus(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state'>): ChangeStatus {
  const category = stateCategory(def, item.typeKey, item.state);
  if (category === 'done') return 'approved';
  if (category === 'todo' || category === 'active') return 'pending';
  if (category === 'cancelled') return 'excluded';
  return 'unknown';
}

const STATUS_NOTES: Record<ChangeStatus, string> = { approved: 'approuvée', pending: 'en attente', excluded: 'non comptée', unknown: 'état inconnu' };

/** Statut en mots, à l'écran et dans l'export : le nom donné par la méthode, puis le classement dans le cumul (`null` s'il répète ce nom). */
export function changeStatusWords(def: MethodDefinition, row: Pick<ChangeRow, 'typeKey' | 'state' | 'status'>): { label: string; note: string | null } {
  const label = findState(findWorkflow(def, row.typeKey), row.state)?.label ?? row.state ?? '(sans état)';
  const note = STATUS_NOTES[row.status];
  return { label, note: label.trim().toLocaleLowerCase('fr') === note ? null : note };
}

/** Vrai si la demande est approuvée (catégorie `done`) : règle unique, à importer (CH-12). */
export function isApprovedChange(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state'>): boolean {
  return changeStatus(def, item) === 'approved';
}

/** Demandes de changement approuvées parmi des éléments. */
export function approvedChanges<T extends Pick<Item, 'typeKey' | 'state'>>(def: MethodDefinition, items: readonly T[]): T[] {
  const types = new Set(changeTypeKeys(def));
  return items.filter((i) => types.has(i.typeKey) && isApprovedChange(def, i));
}

function impactOf(fields: Item['fields'], key: string | undefined): ImpactValue {
  if (!key) return { kind: 'unset' };
  const v = fields[key];
  return typeof v === 'number' && Number.isFinite(v) ? { kind: 'value', value: v } : { kind: 'empty' };
}

const emptyTotal = (): ImpactTotal => ({ total: 0, counted: 0, negativeTotal: 0, negatives: [], unrated: [], unset: [] });

function add(t: ImpactTotal, v: ImpactValue, ref: ChangeRef): void {
  if (v.kind === 'unset') t.unset.push(ref);
  else if (v.kind === 'empty') t.unrated.push(ref);
  else if (v.value < 0) {
    t.negativeTotal += v.value;
    t.negatives.push(ref);
  } else {
    t.total += v.value;
    t.counted += 1;
  }
}

/** Lignes et cumuls des demandes de changement parmi `items` (les autres éléments sont ignorés). */
export function computeChangeImpacts(def: MethodDefinition, config: ChangesConfig | null, items: readonly Item[]): ChangeImpacts {
  const types = new Set(changeTypeKeys(def));
  const byType = new Map((config?.types ?? []).map((t) => [t.typeKey, t]));
  const out: ChangeImpacts = {
    rows: [],
    approved: { delay: emptyTotal(), cost: emptyTotal() },
    pending: { delay: emptyTotal(), cost: emptyTotal() },
  };
  for (const item of items) {
    if (!types.has(item.typeKey)) continue;
    const cfg = byType.get(item.typeKey);
    const row: ChangeRow = {
      id: item.id,
      ref: item.ref,
      title: item.title,
      typeKey: item.typeKey,
      state: item.state,
      status: changeStatus(def, item),
      delay: impactOf(item.fields, cfg?.delayField),
      cost: impactOf(item.fields, cfg?.costField),
    };
    out.rows.push(row);
    const group = row.status === 'approved' ? out.approved : row.status === 'pending' ? out.pending : null;
    if (!group) continue;
    const ref: ChangeRef = { id: row.id, ref: row.ref, title: row.title };
    for (const axis of IMPACT_AXES) add(group[axis], row[axis], ref);
  }
  return out;
}
