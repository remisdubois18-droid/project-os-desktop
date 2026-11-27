/**
 * Report d'une demande de changement approuvée au budget (BAO-15, étape 4 ; UC-19, UC-18), sans React : réglage lu de la méthode, droits, écriture,
 * trace et annulation. Règles pures dans `core/changes/report-budget.ts`.
 *
 * **Seul fichier du chantier qui lit la configuration du budget** (`resolveFinanceConfig`, zone BAO-8, lecture seule ; essai
 * `changements-config.test.ts`) : types de ligne qui suivent le prévu et devise (`budgetCurrencyOf`), pour l'aperçu et pour l'onglet. Rien n'est lu
 * du budget lui-même (D-267) : l'aperçu ne lit que la demande (lue par le compte) et la méthode.
 *
 * Écriture : `items.create` d'une ligne ordinaire (prévu = impact), puis la trace `changes.reported` de la demande vers la ligne (`links.create`).
 * Un seul « Annuler » : `items.delete` (corbeille, restaurable ; l'historique garde tout, D-271 réponse 12) avec le `rev` de la création (une ligne
 * changée depuis est gardée, et c'est dit), puis `links.delete` de la trace **seulement si ce droit est lu permis** (même règle qu'à l'étape 3 :
 * sans lui, aucun appel, aucun refus au Journal, la trace reste et c'est dit). Une ligne gardée garde sa trace.
 *
 * Traces : le genre `changes.reported` sert aux deux reports. Une trace vers une ligne d'un type budgétaire est celle du budget ; vers un autre
 * élément lu, celle du planning ; vers un élément **non lu** (corbeille, droit), elle compte pour les deux (prudence : le second report est refusé).
 */
import type { ChangeRow } from '../../../core/changes/impacts';
import { budgetLineTypes, budgetReportAmount, type BudgetLineType } from '../../../core/changes/report-budget';
import type { Item, Link } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { formatAmount } from '../../../core/finance/format';
import { budgetCurrencyOf } from '../../../core/resources/cost';
import { permissionFor } from '../../components/permissions';
import { REPORTED_LINK } from './load';

export interface BudgetReportSetup {
  currency: string;
  /** Types de ligne qui suivent le prévu (vide : rien à reporter). */
  types: BudgetLineType[];
  /** Tous les types budgétaires configurés (pour reconnaître une trace du budget). */
  lineTypeKeys: Set<string>;
}

/** Réglage du report au budget, lu de la méthode seule. */
export function budgetReportSetup(def: MethodDefinition): BudgetReportSetup {
  const finance = resolveFinanceConfig(def);
  return {
    currency: budgetCurrencyOf(finance),
    types: budgetLineTypes(def, finance),
    lineTypeKeys: new Set((finance.config?.budget?.types ?? []).map((t) => t.typeKey)),
  };
}

/** Montant dans la devise du budget : « 1 000 € ». */
export const money = (n: number, currency: string) => `${formatAmount(n)} ${currency}`;

/** Message après la création : « Ligne budgétaire créée : prévu 1 000 €. » */
export const budgetDoneSentence = (amount: number, currency: string) => `Ligne budgétaire créée : prévu ${money(amount, currency)}.`;

/** Aperçu d'un report au budget : la demande, le montant et les types de ligne possibles. */
export interface BudgetPreviewData {
  change: { id: string; ref: string; title: string };
  amount: number;
  currency: string;
  types: BudgetLineType[];
}

/** Aperçu d'une demande ; `null` si rien n'est reportable (montant refusé ou budget sans prévu). Pur : ne lit que la demande et la méthode. */
export function budgetPreviewOf(def: MethodDefinition, row: ChangeRow): BudgetPreviewData | null {
  const s = budgetReportSetup(def);
  const a = budgetReportAmount(row.status === 'approved', row.cost);
  if (!a.ok || s.types.length === 0) return null;
  return { change: { id: row.id, ref: row.ref, title: row.title }, amount: a.amount, currency: s.currency, types: s.types };
}

/**
 * Droits du report au budget, lus sans trace : le bouton n'existe que si `items.create` **et** `links.create` sont permis ; `unlink`
 * (`links.delete`) et `remove` (`items.delete`) servent à « Annuler ».
 */
export async function loadBudgetReportRights(projectId: string): Promise<{ report: boolean; unlink: boolean; remove: boolean }> {
  const [create, link, unlink, remove] = await Promise.all(['items.create', 'links.create', 'links.delete', 'items.delete'].map((m) => permissionFor(m, projectId)));
  return { report: create === 'yes' && link === 'yes', unlink: unlink === 'yes', remove: remove === 'yes' };
}

const targetsOf = (links: readonly Link[] | null | undefined, changeId: string) => (links ?? []).filter((l) => l.fromId === changeId && l.kind === REPORTED_LINK).map((l) => l.toId);

/** Traces du report au budget d'une demande : lignes d'un type budgétaire, et éléments non lus (prudence). */
export function budgetTraces(links: readonly Link[] | null | undefined, changeId: string, items: readonly Item[], lineTypeKeys: ReadonlySet<string>): string[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return targetsOf(links, changeId).filter((id) => {
    const it = byId.get(id);
    return !it || lineTypeKeys.has(it.typeKey);
  });
}

/** Traces du report au planning d'une demande : tout sauf les lignes d'un type budgétaire lues. */
export function planningTraces(links: readonly Link[] | null | undefined, changeId: string, items: readonly Item[], lineTypeKeys: ReadonlySet<string>): string[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return targetsOf(links, changeId).filter((id) => {
    const it = byId.get(id);
    return !it || !lineTypeKeys.has(it.typeKey);
  });
}

export type BudgetCall = (method: string, params: unknown) => Promise<unknown>;

export interface BudgetReportUndo {
  line: { id: string; rev: number; ref: string };
  linkId: string | null;
}

export interface BudgetReportOutcome {
  line: Item | null;
  /** Création refusée : la raison (rien n'est écrit). */
  why: string | null;
  /** Trace non posée : la raison (la ligne est créée sans elle). */
  traceWhy: string | null;
  undo: BudgetReportUndo | null;
}

const why = (e: unknown): string => (typeof (e as { message?: unknown })?.message === 'string' ? (e as { message: string }).message : 'échec inattendu.');

/** Crée la ligne, puis sa trace. Ne lève jamais. */
export async function applyBudgetReport(call: BudgetCall, a: { projectId: string; changeId: string; params: unknown }): Promise<BudgetReportOutcome> {
  let line: Item;
  try {
    line = (await call('items.create', a.params)) as Item;
  } catch (e) {
    return { line: null, why: why(e), traceWhy: null, undo: null };
  }
  let linkId: string | null = null;
  let traceWhy: string | null = null;
  try {
    linkId = ((await call('links.create', { projectId: a.projectId, fromId: a.changeId, toId: line.id, kind: REPORTED_LINK })) as Link).id;
  } catch (e) {
    traceWhy = why(e);
  }
  return { line, why: null, traceWhy, undo: { line: { id: line.id, rev: line.rev, ref: line.ref }, linkId } };
}

export interface BudgetUndoResult {
  lineDeleted: boolean;
  /** Ligne gardée : refus ou ligne changée depuis le report. */
  lineWhy: string | null;
  /** Ligne gardée sans appel, faute du droit `items.delete`. */
  lineNoRight: boolean;
  /** Trace non retirée (refus) : la raison. */
  linkKept: string | null;
  /** Trace gardée sans appel, faute du droit `links.delete`. */
  linkNoRight: boolean;
}

/** Annule le report : la ligne à la corbeille (avec le `rev` de la création), puis la trace si la ligne est partie et si le droit est lu. Ne lève jamais. */
export async function undoBudgetReport(call: BudgetCall, undo: BudgetReportUndo, rights: { unlink: boolean; remove: boolean }): Promise<BudgetUndoResult> {
  const out: BudgetUndoResult = { lineDeleted: false, lineWhy: null, lineNoRight: false, linkKept: null, linkNoRight: false };
  if (!rights.remove) {
    out.lineNoRight = true;
    return out;
  }
  try {
    await call('items.delete', { id: undo.line.id, rev: undo.line.rev });
    out.lineDeleted = true;
  } catch (e) {
    out.lineWhy = why(e);
    return out;
  }
  if (undo.linkId === null) return out;
  if (!rights.unlink) {
    out.linkNoRight = true;
    return out;
  }
  try {
    await call('links.delete', { id: undo.linkId });
  } catch (e) {
    out.linkKept = why(e);
  }
  return out;
}

export const BUDGET_TRACES_KEPT_NO_RIGHT = 'Traces gardées : votre compte ne peut pas retirer de lien.';

/** Phrase après « Annuler ». */
export function budgetUndoSentence(r: BudgetUndoResult, ref: string): string {
  if (r.lineNoRight) return `Ligne ${ref} gardée : votre compte ne peut pas supprimer d’élément.`;
  if (r.lineWhy) return `Ligne ${ref} gardée (${r.lineWhy}) ; sa trace reste.`;
  const links = r.linkNoRight ? BUDGET_TRACES_KEPT_NO_RIGHT : r.linkKept ? `Trace du report non retirée (${r.linkKept}).` : 'Trace du report retirée.';
  return `Report au budget annulé : ligne ${ref} mise à la corbeille (restaurable). ${links}`;
}
