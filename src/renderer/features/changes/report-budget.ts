/**
 * Report d'une demande de changement approuvée au budget (BAO-15, étape 4 ; UC-19, UC-18), sans React : réglage lu de la méthode, droits, écriture,
 * trace et annulation. Règles pures dans `core/changes/report-budget.ts`.
 *
 * **Seul fichier du chantier qui lit la configuration du budget** (`resolveFinanceConfig`, zone BAO-8, lecture seule ; essai
 * `changements-config.test.ts`) : types de ligne qui suivent le prévu, devise (`budgetCurrencyOf`) et champ d'enveloppe (`envelopeField`), pour
 * l'aperçu et pour l'onglet. Rien n'est lu du budget lui-même (D-267) : l'aperçu ne lit que la demande (lue par le compte), la méthode et la **seule
 * valeur du champ d'enveloppe** dans la fiche du projet déjà chargée (reçue en paramètre, aucun appel).
 *
 * Écriture (relance 1, D-274 réponse 14 : « Oui, l'enveloppe monte aussi ») : d'abord l'enveloppe relevée du même montant (`projects.update`, ce
 * champ seul, avec le `rev` du projet lu à l'ouverture de l'aperçu : un `rev` périmé est refusé et rien n'est écrit), puis `items.create` d'une ligne
 * ordinaire (prévu = impact), puis la trace `changes.reported` de la demande vers la ligne (`links.create`). Si une écriture échoue en cours, ce qui
 * a été fait est dit et « Annuler » reste offert pour la partie écrite.
 * Un seul « Annuler » : `items.delete` (corbeille, restaurable ; l'historique garde tout, D-271 réponse 12) avec le `rev` de la création (une ligne
 * changée depuis est gardée, et c'est dit), puis `links.delete` de la trace **seulement si ce droit est lu permis** (même règle qu'à l'étape 3 :
 * sans lui, aucun appel, aucun refus au Journal, la trace reste et c'est dit). Une ligne gardée garde sa trace **et l'enveloppe** (proposition
 * prudente). Enfin l'enveloppe est remise à sa valeur d'avant **seulement si** la valeur relue par `projects.get` égale encore la valeur relevée
 * (la valeur seule fait foi) et si `projects.update` est lu permis ; sinon elle n'est pas touchée et c'est dit.
 *
 * Traces : le genre `changes.reported` sert aux deux reports. Une trace vers une ligne d'un type budgétaire est celle du budget ; vers un autre
 * élément lu, celle du planning ; vers un élément **non lu** (corbeille, droit), elle compte pour les deux (prudence : le second report est refusé).
 */
import type { ChangeRow } from '../../../core/changes/impacts';
import { budgetLineTypes, budgetReportAmount, envelopeRaiseOf, type BudgetLineType, type EnvelopeRaise } from '../../../core/changes/report-budget';
import type { FieldValue, Item, Link, Project } from '../../../core/contracts/entities';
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
  /** Champ de la fiche du projet qui porte l'enveloppe (`modules.finance.budget.envelopeField`), sinon `null`. */
  envelopeField: string | null;
}

/** Réglage du report au budget, lu de la méthode seule. */
export function budgetReportSetup(def: MethodDefinition): BudgetReportSetup {
  const finance = resolveFinanceConfig(def);
  return {
    currency: budgetCurrencyOf(finance),
    types: budgetLineTypes(def, finance),
    lineTypeKeys: new Set((finance.config?.budget?.types ?? []).map((t) => t.typeKey)),
    envelopeField: finance.config?.budget?.envelopeField ?? null,
  };
}

/** Montant dans la devise du budget : « 1 000 € ». */
export const money = (n: number, currency: string) => `${formatAmount(n)} ${currency}`;

/** Message après la création : « Ligne budgétaire créée : prévu 1 000 € ; enveloppe relevée à 11 000 €. » (sans enveloppe relevée : la ligne seule). */
export const budgetDoneSentence = (amount: number, currency: string, envelopeAfter: number | null = null) =>
  `Ligne budgétaire créée : prévu ${money(amount, currency)}${envelopeAfter === null ? '' : ` ; enveloppe relevée à ${money(envelopeAfter, currency)}`}.`;

export const ENVELOPE_NO_FIELD = 'Pas d’enveloppe dans la méthode : seule la ligne est créée.';
export const ENVELOPE_EMPTY = 'Enveloppe non saisie : rien à relever.';
export const ENVELOPE_NO_RIGHT = 'L’enveloppe n’est pas relevée : votre compte ne peut pas modifier la fiche du projet.';
export const PROJECT_STALE = 'La fiche du projet a changé : rouvrez l’aperçu.';

/** Phrase de l'aperçu sur l'enveloppe : « Enveloppe : 10 000 € → 11 000 € », sinon le cas prudent. */
export function envelopePreviewSentence(e: EnvelopeRaise, currency: string): string {
  if (e.kind === 'raise') return `Enveloppe : ${money(e.before, currency)} → ${money(e.after, currency)}`;
  if (e.kind === 'no_field') return ENVELOPE_NO_FIELD;
  if (e.kind === 'empty') return ENVELOPE_EMPTY;
  if (e.kind === 'no_right') return ENVELOPE_NO_RIGHT;
  return '';
}

/** Aperçu d'un report au budget : la demande, le montant et les types de ligne possibles. */
export interface BudgetPreviewData {
  change: { id: string; ref: string; title: string };
  amount: number;
  currency: string;
  types: BudgetLineType[];
  /** Enveloppe relevée, ou son cas prudent. */
  envelope: EnvelopeRaise;
  /** `rev` du projet lu à l'ouverture de l'aperçu : la hausse de l'enveloppe le présente (un `rev` périmé est refusé). */
  projectRev: number;
}

/**
 * Aperçu d'une demande ; `null` si rien n'est reportable (montant refusé ou budget sans prévu). Pur : ne lit que la demande, la méthode et la valeur
 * du champ d'enveloppe reçue (`project.value`, prise dans la fiche du projet déjà chargée par l'appelant), avec le droit `projects.update` lu.
 */
export function budgetPreviewOf(def: MethodDefinition, row: ChangeRow, project: { value: FieldValue | undefined; rev: number; canRaise: boolean }): BudgetPreviewData | null {
  const s = budgetReportSetup(def);
  const a = budgetReportAmount(row.status === 'approved', row.cost);
  if (!a.ok || s.types.length === 0) return null;
  return {
    change: { id: row.id, ref: row.ref, title: row.title },
    amount: a.amount,
    currency: s.currency,
    types: s.types,
    envelope: envelopeRaiseOf(s.envelopeField, project.value, a.amount, project.canRaise),
    projectRev: project.rev,
  };
}

/** Valeur du seul champ d'enveloppe dans la fiche du projet déjà chargée (aucun appel ; D-267). */
export const envelopeValueOf = (setup: BudgetReportSetup, project: { fields: Readonly<Record<string, FieldValue>> }): FieldValue | undefined =>
  setup.envelopeField ? project.fields[setup.envelopeField] : undefined;

/**
 * Droits du report au budget, lus sans trace : le bouton n'existe que si `items.create` **et** `links.create` sont permis ; `unlink`
 * (`links.delete`) et `remove` (`items.delete`) servent à « Annuler » ; `envelope` (`projects.update`, lu **hors** du droit qui montre le bouton)
 * relève l'enveloppe et la remet.
 */
export async function loadBudgetReportRights(projectId: string): Promise<{ report: boolean; unlink: boolean; remove: boolean; envelope: boolean }> {
  const methods = ['items.create', 'links.create', 'links.delete', 'items.delete', 'projects.update'];
  const [create, link, unlink, remove, update] = await Promise.all(methods.map((m) => permissionFor(m, projectId)));
  return { report: create === 'yes' && link === 'yes', unlink: unlink === 'yes', remove: remove === 'yes', envelope: update === 'yes' };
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

/** Enveloppe relevée par le report : champ, valeur d'avant, valeur relevée. */
export interface EnvelopeWrite {
  field: string;
  before: number;
  after: number;
}

export interface BudgetReportUndo {
  projectId: string;
  /** Ligne créée ; `null` si sa création a échoué après la hausse de l'enveloppe (seule l'enveloppe est à remettre). */
  line: { id: string; rev: number; ref: string } | null;
  linkId: string | null;
  /** Enveloppe relevée par ce report, sinon `null`. */
  envelope: EnvelopeWrite | null;
}

export interface BudgetReportOutcome {
  line: Item | null;
  /** Rien écrit (refus) ou création de la ligne refusée après la hausse : la raison. */
  why: string | null;
  /** `rev` du projet périmé : rien n'est écrit (`why` vaut `PROJECT_STALE`). */
  stale: boolean;
  /** L'enveloppe a été relevée. */
  envelopeRaised: boolean;
  /** Trace non posée : la raison (la ligne est créée sans elle). */
  traceWhy: string | null;
  /** Partie écrite à annuler, sinon `null` (rien d'écrit). */
  undo: BudgetReportUndo | null;
}

const why = (e: unknown): string => (typeof (e as { message?: unknown })?.message === 'string' ? (e as { message: string }).message : 'échec inattendu.');
const codeOf = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;
const reasonOf = (e: unknown): unknown => ((e as { details?: { reason?: unknown } } | null)?.details ?? {}).reason;
/** Refus d'un `rev` périmé (et non d'un changement de compte, qui a sa propre phrase). */
const isStale = (e: unknown) => codeOf(e) === 'CONFLICT' && reasonOf(e) !== 'account_changed';

/**
 * Relève l'enveloppe (si `envelope`), puis crée la ligne, puis sa trace. Un `rev` du projet périmé : rien n'est écrit. Ne lève jamais.
 */
export async function applyBudgetReport(
  call: BudgetCall,
  a: { projectId: string; changeId: string; params: unknown; envelope?: EnvelopeWrite | null; projectRev?: number },
): Promise<BudgetReportOutcome> {
  const envelope = a.envelope ?? null;
  if (envelope) {
    try {
      await call('projects.update', { id: a.projectId, rev: a.projectRev, fields: { [envelope.field]: envelope.after } });
    } catch (e) {
      const stale = isStale(e);
      return { line: null, why: stale ? PROJECT_STALE : why(e), stale, envelopeRaised: false, traceWhy: null, undo: null };
    }
  }
  let line: Item;
  try {
    line = (await call('items.create', a.params)) as Item;
  } catch (e) {
    const undo = envelope ? { projectId: a.projectId, line: null, linkId: null, envelope } : null;
    return { line: null, why: why(e), stale: false, envelopeRaised: envelope !== null, traceWhy: null, undo };
  }
  let linkId: string | null = null;
  let traceWhy: string | null = null;
  try {
    linkId = ((await call('links.create', { projectId: a.projectId, fromId: a.changeId, toId: line.id, kind: REPORTED_LINK })) as Link).id;
  } catch (e) {
    traceWhy = why(e);
  }
  return {
    line,
    why: null,
    stale: false,
    envelopeRaised: envelope !== null,
    traceWhy,
    undo: { projectId: a.projectId, line: { id: line.id, rev: line.rev, ref: line.ref }, linkId, envelope },
  };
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
  /**
   * Issue pour l'enveloppe (`null` : ce report ne l'a pas relevée) : `restored` (remise à `value`), `changed` (changée depuis le report : non
   * touchée), `no_right` (sans `projects.update` : non touchée, sans appel), `kept` (la ligne est gardée : l'enveloppe aussi), `failed` (refus).
   */
  envelope: { status: 'restored'; value: number } | { status: 'changed' } | { status: 'no_right' } | { status: 'kept' } | { status: 'failed'; why: string } | null;
}

/**
 * Annule le report : la ligne à la corbeille (avec le `rev` de la création), puis la trace si la ligne est partie et si le droit est lu, puis
 * l'enveloppe si elle vaut encore la valeur relevée (relue par `projects.get`) et si `projects.update` est lu. Ne lève jamais.
 */
export async function undoBudgetReport(call: BudgetCall, undo: BudgetReportUndo, rights: { unlink: boolean; remove: boolean; envelope?: boolean }): Promise<BudgetUndoResult> {
  const out: BudgetUndoResult = { lineDeleted: false, lineWhy: null, lineNoRight: false, linkKept: null, linkNoRight: false, envelope: null };
  const keptWithLine = () => {
    if (undo.envelope) out.envelope = { status: 'kept' };
    return out;
  };
  if (undo.line) {
    if (!rights.remove) {
      out.lineNoRight = true;
      return keptWithLine();
    }
    try {
      await call('items.delete', { id: undo.line.id, rev: undo.line.rev });
      out.lineDeleted = true;
    } catch (e) {
      out.lineWhy = why(e);
      return keptWithLine();
    }
    if (undo.linkId !== null) {
      if (!rights.unlink) out.linkNoRight = true;
      else {
        try {
          await call('links.delete', { id: undo.linkId });
        } catch (e) {
          out.linkKept = why(e);
        }
      }
    }
  }
  const env = undo.envelope;
  if (!env) return out;
  if (rights.envelope !== true) {
    out.envelope = { status: 'no_right' };
    return out;
  }
  try {
    const project = ((await call('projects.get', { id: undo.projectId })) as { project: Project }).project;
    if (project.fields[env.field] !== env.after) {
      out.envelope = { status: 'changed' };
      return out;
    }
    await call('projects.update', { id: undo.projectId, rev: project.rev, fields: { [env.field]: env.before } });
    out.envelope = { status: 'restored', value: env.before };
  } catch (e) {
    out.envelope = { status: 'failed', why: why(e) };
  }
  return out;
}

export const BUDGET_TRACES_KEPT_NO_RIGHT = 'Traces gardées : votre compte ne peut pas retirer de lien.';

export const ENVELOPE_CHANGED = 'L’enveloppe a changé depuis le report : elle n’est pas remise.';
export const ENVELOPE_KEPT_NO_RIGHT = 'Enveloppe gardée : votre compte ne peut pas modifier le projet.';

function envelopeUndoSentence(r: BudgetUndoResult, currency: string): string {
  const e = r.envelope;
  if (!e) return '';
  if (e.status === 'restored') return `Enveloppe remise à ${money(e.value, currency)}.`;
  if (e.status === 'changed') return ENVELOPE_CHANGED;
  if (e.status === 'no_right') return ENVELOPE_KEPT_NO_RIGHT;
  if (e.status === 'kept') return 'L’enveloppe reste relevée, comme la ligne.';
  return `Enveloppe non remise (${e.why}).`;
}

/** Phrase après « Annuler ». `ref` vide : la ligne n'avait pas été créée (seule l'enveloppe était à remettre). */
export function budgetUndoSentence(r: BudgetUndoResult, ref: string, currency = ''): string {
  const env = envelopeUndoSentence(r, currency);
  const tail = env ? ` ${env}` : '';
  if (r.lineNoRight) return `Ligne ${ref} gardée : votre compte ne peut pas supprimer d’élément.${tail}`;
  if (r.lineWhy) return `Ligne ${ref} gardée (${r.lineWhy}) ; sa trace reste.${tail}`;
  if (!r.lineDeleted) return `Report au budget annulé.${tail}`;
  const links = r.linkNoRight ? BUDGET_TRACES_KEPT_NO_RIGHT : r.linkKept ? `Trace du report non retirée (${r.linkKept}).` : 'Trace du report retirée.';
  return `Report au budget annulé : ligne ${ref} mise à la corbeille (restaurable). ${links}${tail}`;
}
