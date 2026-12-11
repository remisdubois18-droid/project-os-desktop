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
 *
 * Mandat D-288, tranche x-d2 (EXT-D2 ; D-290, Q10) : effet d'une **économie** approuvée, au choix de la personne, avec la même manière d'écrire
 * et le même « Annuler » que le report. « Constater plus tard » (défaut) n'écrit rien. « Libérer » (D-290 : baisse de l'enveloppe) : l'enveloppe
 * baissée du montant (`writeEnvelope`, ce champ seul, `rev` du projet lu à l'ouverture de l'aperçu : périmé, rien n'est écrit) et sa trace
 * `changes.released` vers la ligne choisie (ancre) ; case cochée (décochée par défaut), le prévu de cette ligne aussi (`items.update`, `rev` lu
 * à l'aperçu) et sa trace `changes.released_planned`. « Réaffecter » : la source (−) et sa trace `changes.reallocated`, puis la cible (+) et sa
 * trace `changes.reallocated_to`, chacune avec son `rev` (une réaffectation interrompue n'augmente jamais le prévu total). Chaque écriture est
 * suivie de sa trace : une panne au milieu laisse la trace de ce qui a été écrit ; ce qui a été écrit est dit, et « Annuler » reste offert. « Annuler » remet une ligne seulement si
 * son `rev` égale celui de notre écriture (en réaffectation, les deux sont relus avant toute remise) ; une ligne gardée garde sa trace et
 * l'enveloppe ; les traces ne sont retirées que si `links.delete` est lu permis ; l'enveloppe est remise par la même aide que le report
 * (`restoreEnvelope` : la valeur seule fait foi). Jamais de montant négatif, jamais de ligne créée. Rien n'est lu du budget (D-267).
 */
import type { ChangeRow } from '../../../core/changes/impacts';
import {
  budgetDecisions,
  budgetLineTypes,
  budgetReportAmount,
  envelopeRaiseOf,
  envelopeReleaseOf,
  plannedChangeOf,
  savingAmount,
  savingLineCandidates,
  type BudgetDecision,
  type BudgetLineType,
  type BudgetTrace,
  type EnvelopeRaise,
  type EnvelopeRelease,
  type SavingLine,
  type SavingTraces,
} from '../../../core/changes/report-budget';
import type { FieldValue, Item, Link, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { plannedSplitSignal } from '../../../core/finance/budget-outlook';
import { lineYearsOutlook } from '../../../core/finance/budget-years';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { formatAmount } from '../../../core/finance/format';
import { budgetCurrencyOf } from '../../../core/resources/cost';
import { isAccountChanged } from '../../api/client';
import { permissionFor } from '../../components/permissions';
import { REALLOCATED_LINK, REALLOCATED_TO_LINK, RELEASED_LINK, RELEASED_PLANNED_LINK, REPORTED_LINK } from './load';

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

/** « Enveloppe : 10 000 € → 11 000 € » (hausse du report ou baisse d'une économie libérée). */
const envelopeChangeText = (before: number, after: number, currency: string) => `Enveloppe : ${money(before, currency)} → ${money(after, currency)}`;

/** Phrase de l'aperçu sur l'enveloppe : « Enveloppe : 10 000 € → 11 000 € », sinon le cas prudent. */
export function envelopePreviewSentence(e: EnvelopeRaise, currency: string): string {
  if (e.kind === 'raise') return envelopeChangeText(e.before, e.after, currency);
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
/** Refus d'un `rev` périmé (et non d'un changement de compte, qui a sa propre phrase). */
const isStale = (e: unknown) => codeOf(e) === 'CONFLICT' && !isAccountChanged(e);

/**
 * Écrit l'enveloppe (ce champ seul) avec le `rev` du projet lu à l'ouverture de l'aperçu ; un `rev` périmé rend `PROJECT_STALE` et rien n'est
 * écrit. Règle unique de la hausse (report au budget) et de la baisse (économie libérée), comme `restoreEnvelope` pour leur « Annuler ».
 */
async function writeEnvelope(call: BudgetCall, projectId: string, projectRev: number | undefined, env: EnvelopeWrite): Promise<{ ok: true } | { ok: false; why: string; stale: boolean }> {
  try {
    await call('projects.update', { id: projectId, rev: projectRev, fields: { [env.field]: env.after } });
    return { ok: true };
  } catch (e) {
    const stale = isStale(e);
    return { ok: false, why: stale ? PROJECT_STALE : why(e), stale };
  }
}

/**
 * Relève l'enveloppe (si `envelope`), puis crée la ligne, puis sa trace. Un `rev` du projet périmé : rien n'est écrit. Ne lève jamais.
 */
export async function applyBudgetReport(
  call: BudgetCall,
  a: { projectId: string; changeId: string; params: unknown; envelope?: EnvelopeWrite | null; projectRev?: number },
): Promise<BudgetReportOutcome> {
  const envelope = a.envelope ?? null;
  if (envelope) {
    const w = await writeEnvelope(call, a.projectId, a.projectRev, envelope);
    if (!w.ok) return { line: null, why: w.why, stale: w.stale, envelopeRaised: false, traceWhy: null, undo: null };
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
  envelope: EnvelopeUndo | null;
}

/** Issue de la remise de l'enveloppe par « Annuler » (report ou économie libérée). */
export type EnvelopeUndo = { status: 'restored'; value: number } | { status: 'changed' } | { status: 'no_right' } | { status: 'kept' } | { status: 'failed'; why: string };

/**
 * Remet l'enveloppe à sa valeur d'avant **seulement si** la valeur relue par `projects.get` égale encore la valeur écrite (la valeur seule fait
 * foi, jamais le `rev`) et si `projects.update` est lu permis (sinon aucun appel). Règle unique du report au budget et de l'économie libérée.
 */
async function restoreEnvelope(call: BudgetCall, projectId: string, env: EnvelopeWrite, canUpdate: boolean | undefined): Promise<EnvelopeUndo> {
  if (canUpdate !== true) return { status: 'no_right' };
  try {
    const project = ((await call('projects.get', { id: projectId })) as { project: Project }).project;
    if (project.fields[env.field] !== env.after) return { status: 'changed' };
    await call('projects.update', { id: projectId, rev: project.rev, fields: { [env.field]: env.before } });
    return { status: 'restored', value: env.before };
  } catch (e) {
    return { status: 'failed', why: why(e) };
  }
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
  out.envelope = await restoreEnvelope(call, undo.projectId, env, rights.envelope);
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

/* ------------------------------------------------ Effet d'une économie approuvée (mandat D-288, tranche x-d2 : EXT-D2, EXT-D5 ; D-290, Q10) */

/** Référence lue d'un élément, sinon « (élément non lu) » (corbeille, droit) : une trace vers lui compte quand même (prudence). */
export const NOT_READ = '(élément non lu)';
export const itemRefOf = (items: readonly Item[]) => {
  const byId = new Map(items.map((i) => [i.id, i.ref]));
  return (id: string) => byId.get(id) ?? NOT_READ;
};

/** Cibles (identifiants) des traces de l'effet d'une économie posées par une demande, par genre (une trace par écriture). */
export interface SavingTraceIds {
  released: string[];
  releasedPlanned: string[];
  reallocated: string[];
  reallocatedTo: string[];
}

export function savingTraces(links: readonly Link[] | null | undefined, changeId: string): SavingTraceIds {
  const of = (kind: string) => (links ?? []).filter((l) => l.fromId === changeId && l.kind === kind).map((l) => l.toId);
  return { released: of(RELEASED_LINK), releasedPlanned: of(RELEASED_PLANNED_LINK), reallocated: of(REALLOCATED_LINK), reallocatedTo: of(REALLOCATED_TO_LINK) };
}

const traceCount = (t: SavingTraceIds) => t.released.length + t.releasedPlanned.length + t.reallocated.length + t.reallocatedTo.length;

/**
 * Décisions approuvées et leur effet posé, comme l'écran les montre (bloc « Écarts au budget et décisions ») : traces du report
 * (`changes.reported` vers une ligne budgétaire ou un élément non lu, datées par le lien) et traces de l'effet d'une économie.
 */
export function budgetDecisionsOf(
  setup: BudgetReportSetup,
  approved: readonly ChangeRow[],
  items: readonly Item[],
  reported: readonly Link[] | null | undefined,
  saving: readonly Link[] | null | undefined,
): BudgetDecision[] {
  const refOf = itemRefOf(items);
  const linkAt = new Map<string, string>((reported ?? []).map((l) => [`${l.fromId}>${l.toId}`, l.kind === REPORTED_LINK ? l.createdAt : '']));
  const tracesOf = (changeId: string): BudgetTrace[] =>
    budgetTraces(reported, changeId, items, setup.lineTypeKeys).map((id) => ({ ref: refOf(id), at: linkAt.get(`${changeId}>${id}`) ?? '' }));
  const atOf = (changeId: string, kind: string, id: string) => (saving ?? []).find((l) => l.fromId === changeId && l.toId === id && l.kind === kind)?.createdAt ?? '';
  const savingTracesOf = (changeId: string): SavingTraces => {
    const t = savingTraces(saving, changeId);
    const map = (ids: string[], kind: string) => ids.map((id) => ({ ref: refOf(id), at: atOf(changeId, kind, id) }));
    return {
      released: map(t.released, RELEASED_LINK),
      releasedPlanned: map(t.releasedPlanned, RELEASED_PLANNED_LINK),
      reallocated: map(t.reallocated, REALLOCATED_LINK),
      reallocatedTo: map(t.reallocatedTo, REALLOCATED_TO_LINK),
    };
  };
  return budgetDecisions(approved, tracesOf, savingTracesOf);
}

/** Droits de l'effet d'une économie, lus sans trace ; un droit partiel vaut non (prudence du report). */
export interface SavingRights {
  /** Le bouton « Choisir l’effet » : `items.update` **et** `links.create`. */
  effect: boolean;
  /** `items.update` : écrire et remettre un prévu. */
  update: boolean;
  /** `links.delete` : retirer la trace à « Annuler ». */
  unlink: boolean;
  /** `projects.update` : baisser et remettre l'enveloppe (« Libérer »). */
  envelope: boolean;
}

export async function loadSavingRights(projectId: string): Promise<SavingRights> {
  const [update, link, unlink, envelope] = await Promise.all(['items.update', 'links.create', 'links.delete', 'projects.update'].map((m) => permissionFor(m, projectId)));
  return { effect: update === 'yes' && link === 'yes', update: update === 'yes', unlink: unlink === 'yes', envelope: envelope === 'yes' };
}

export const SAVING_NO_RIGHTS = 'Votre compte ne peut pas modifier d’élément ou poser de lien dans ce projet : l’économie reste à constater plus tard.';
export const SAVING_READONLY = 'Ce projet n’est pas modifiable : l’économie reste à constater plus tard.';
export const SAVING_LINKS_UNREAD = 'Les traces des effets d’économie ne sont pas lues pour votre compte : l’économie reste à constater plus tard.';
export const SAVING_NO_LINE = 'Aucune ligne du budget ne peut porter la trace de cette économie (prévu saisi, ligne non annulée) : l’économie reste à constater plus tard.';
export const SAVING_NOT_PLANNED = 'Le budget de la méthode ne suit pas le prévu : l’économie reste à constater plus tard.';
export const SAVING_LATER_NOTHING = 'Rien n’est écrit : l’économie reste à constater plus tard.';
export const SAVING_ALREADY = (what: string) =>
  `Effet déjà posé (${what}) : un second effet est refusé tant que cette trace existe. Limite : deux postes peuvent poser le même effet avant synchronisation.`;
export const RELEASE_NO_FIELD = 'Libérer n’est pas offert : pas d’enveloppe dans la méthode.';
export const RELEASE_EMPTY = 'Libérer n’est pas offert : enveloppe non saisie (elle n’est jamais comptée comme 0).';
export const RELEASE_NO_RIGHT = 'Libérer n’est pas offert : votre compte ne peut pas modifier la fiche du projet.';
export const RELEASE_INSUFFICIENT = (before: number, amount: number, currency: string) =>
  `Libérer n’est pas offert : l’enveloppe (${money(before, currency)}) est inférieure à l’économie (${money(amount, currency)}).`;
export const RELEASE_NO_LINE = 'Libérer n’est pas offert : aucune ligne du budget ne peut porter la trace de l’effet.';
export const REALLOCATE_NEEDS_TWO = 'Réaffecter n’est pas offert : il faut au moins deux lignes du budget, dont une qui porte l’économie.';
export const CHOOSE_SOURCE = 'Choisissez la ligne qui porte l’économie.';
export const CHOOSE_TARGET = 'Choisissez la ligne qui reçoit l’économie.';
export const SAME_LINE = 'La ligne qui reçoit l’économie doit différer de celle qui la porte.';
export const SOURCE_SHORT = (ref: string) => `Le prévu de ${ref} est inférieur à l’économie : il deviendrait négatif.`;
export const LOWER_PLANNED_SHORT = (ref: string, planned: number, currency: string) => `Le prévu de ${ref} (${money(planned, currency)}) est inférieur à l’économie : il ne peut pas baisser.`;
export const LINE_STALE = (ref: string) => `La ligne ${ref} a changé depuis l’aperçu : rouvrez l’aperçu.`;

/** Ce que disent les traces d'un effet déjà posé : « économie libérée : B-1 » ; « économie réaffectée : de B-1 vers B-2 ». `null` sans trace. */
export function savingTraceText(t: SavingTraceIds, refOf: (id: string) => string): string | null {
  const parts: string[] = [];
  const released = [...new Set([...t.released, ...t.releasedPlanned])];
  if (released.length > 0) parts.push(`économie libérée : ${released.map(refOf).join(', ')}`);
  if (t.reallocated.length + t.reallocatedTo.length > 0) parts.push(`économie réaffectée : de ${t.reallocated.map(refOf).join(', ') || '—'} vers ${t.reallocatedTo.map(refOf).join(', ') || '—'}`);
  return parts.length > 0 ? parts.join(' ; ') : null;
}

/** Ce que disent les traces d'effet d'économie d'une demande, ou `null` sans trace (aussi sans traces lues). */
export const savingTraceTextOf = (links: readonly Link[] | null | undefined, changeId: string, refOf: (id: string) => string) => savingTraceText(savingTraces(links, changeId), refOf);

/** Aperçu de l'effet d'une économie : la demande, le montant, les lignes possibles (lues par le compte), l'enveloppe libérée ou son cas prudent. */
export interface SavingPreviewData {
  change: { id: string; ref: string; title: string };
  amount: number;
  currency: string;
  lines: SavingLine[];
  envelope: EnvelopeRelease;
  /** `rev` du projet lu à l'ouverture de l'aperçu (la baisse de l'enveloppe le présente). */
  projectRev: number;
  /**
   * Signal de répartition que l'onglet Budget montrera si le prévu de la ligne passe à `after` (« Répartition supérieure au prévu de … »),
   * même règle que le budget (`lineYearsOutlook`, `plannedSplitSignal`) ; `null` sinon. La répartition par année n'est jamais changée ici.
   */
  splitSignalOf: (lineId: string, after: number) => string | null;
}

/**
 * Aperçu d'une économie approuvée ; `null` si la demande n'en est pas une ou si le budget ne suit pas le prévu. Pur : la demande, la méthode,
 * les éléments déjà chargés (`ctx.items`, lus par le compte) et la seule valeur du champ d'enveloppe de la fiche déjà chargée (D-267).
 */
export function savingPreviewOf(def: MethodDefinition, row: ChangeRow, items: readonly Item[], project: { value: FieldValue | undefined; rev: number; canRelease: boolean }): SavingPreviewData | null {
  const s = budgetReportSetup(def);
  const amount = savingAmount(row.status === 'approved', row.cost);
  if (amount === null || s.types.length === 0) return null;
  const configs = resolveFinanceConfig(def).config?.budget?.types ?? [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const splitSignalOf = (lineId: string, after: number): string | null => {
    const item = byId.get(lineId);
    const cfg = configs.find((c) => c.typeKey === item?.typeKey);
    if (!item || !cfg?.plannedField || !cfg.plannedSplitField) return null;
    const type = def.objectTypes.find((t) => t.key === item.typeKey);
    const fields = { ...item.fields, [cfg.plannedField]: after };
    const y = lineYearsOutlook({ type, cfg, fields, planned: after, committed: null, actual: null });
    if (y.plannedSplitIssue !== 'over_planned') return null;
    return plannedSplitSignal({ planned: after, plannedByYear: y.plannedByYear, plannedSplitIssue: y.plannedSplitIssue }, (n) => money(n, s.currency));
  };
  return {
    change: { id: row.id, ref: row.ref, title: row.title },
    amount,
    currency: s.currency,
    lines: savingLineCandidates(def, s, items, amount),
    envelope: envelopeReleaseOf(s.envelopeField, project.value, amount, project.canRelease),
    projectRev: project.rev,
    splitSignalOf,
  };
}

/**
 * « Libérer » et « Réaffecter » : `null` s'ils sont offerts, sinon la phrase de leur cas prudent. « Constater plus tard » l'est toujours.
 * « Libérer » (D-290 : baisse de l'enveloppe) demande une enveloppe qui couvre l'économie et une ligne, ancre de la trace, quel que soit son
 * prévu ; « Réaffecter » demande une ligne dont le prévu couvre l'économie et une autre ligne.
 */
export function savingChoicesOf(p: SavingPreviewData): { release: string | null; reallocate: string | null } {
  const e = p.envelope;
  const release =
    e.kind === 'release'
      ? p.lines.length > 0
        ? null
        : RELEASE_NO_LINE
      : e.kind === 'no_field'
        ? RELEASE_NO_FIELD
        : e.kind === 'empty'
          ? RELEASE_EMPTY
          : e.kind === 'no_right'
            ? RELEASE_NO_RIGHT
            : e.kind === 'insufficient'
              ? RELEASE_INSUFFICIENT(e.before, p.amount, p.currency)
              : RELEASE_NO_LINE;
  const reallocate = p.lines.some((l) => l.canGive) && p.lines.length >= 2 ? null : REALLOCATE_NEEDS_TWO;
  return { release, reallocate };
}

export type SavingChoice = 'later' | 'release' | 'reallocate';

/** Lignes proposées comme « ligne qui porte l’économie » : toutes pour « Libérer » (ancre de la trace), celles qui la couvrent pour « Réaffecter ». */
export const savingSourcesOf = (p: SavingPreviewData, choice: SavingChoice): SavingLine[] => (choice === 'reallocate' ? p.lines.filter((l) => l.canGive) : p.lines);

/** Case « Baisser aussi le prévu » de « Libérer » : `null` si la ligne choisie peut baisser, sinon la phrase. */
export function lowerPlannedWhy(p: SavingPreviewData, sourceId: string): string | null {
  const src = p.lines.find((l) => l.id === sourceId);
  if (!src) return CHOOSE_SOURCE;
  return src.canGive && plannedChangeOf(src, -p.amount).ok ? null : LOWER_PLANNED_SHORT(src.ref, src.planned, p.currency);
}

/** Prévu d'une ligne écrit par l'effet : avant, après, `rev` lu à l'aperçu, signal de répartition annoncé. */
export interface SavingLineWrite {
  id: string;
  ref: string;
  title: string;
  field: string;
  rev: number;
  before: number;
  after: number;
  splitSignal: string | null;
}

export type SavingWrite =
  | {
      kind: 'release';
      projectId: string;
      changeId: string;
      projectRev: number;
      envelope: EnvelopeWrite;
      /** Ligne choisie : ancre de la trace (son prévu n'est changé que si `line` est donné). */
      anchor: { id: string; ref: string; title: string; planned: number };
      /** Prévu de la ligne baissé aussi (case cochée), sinon `null`. */
      line: SavingLineWrite | null;
    }
  | { kind: 'reallocate'; projectId: string; changeId: string; from: SavingLineWrite; to: SavingLineWrite };

const lineWrite = (p: SavingPreviewData, l: SavingLine, c: { before: number; after: number }): SavingLineWrite => ({
  id: l.id,
  ref: l.ref,
  title: l.title,
  field: l.plannedField,
  rev: l.rev,
  before: c.before,
  after: c.after,
  splitSignal: c.after < c.before ? p.splitSignalOf(l.id, c.after) : null,
});

/**
 * Écriture de l'effet choisi, ou la phrase qui dit pourquoi rien ne peut être écrit. « Constater plus tard » n'écrit jamais rien. « Libérer » :
 * l'enveloppe seule, et le prévu de la ligne choisie seulement si `lowerPlanned` (case cochée). Jamais de montant négatif : un prévu qui baisse
 * doit couvrir l'économie, et l'enveloppe libérée ne descend pas sous 0.
 */
export function savingWriteOf(
  projectId: string,
  p: SavingPreviewData,
  choice: SavingChoice,
  sourceId: string,
  targetId: string,
  lowerPlanned = false,
): { ok: true; write: SavingWrite } | { ok: false; why: string } {
  if (choice === 'later') return { ok: false, why: SAVING_LATER_NOTHING };
  const offers = savingChoicesOf(p);
  const offer = choice === 'release' ? offers.release : offers.reallocate;
  if (offer !== null) return { ok: false, why: offer };
  const src = p.lines.find((l) => l.id === sourceId);
  if (!src) return { ok: false, why: CHOOSE_SOURCE };
  const from = plannedChangeOf(src, -p.amount);
  const lowers = choice === 'reallocate' || lowerPlanned;
  if (lowers && (!src.canGive || !from.ok)) return { ok: false, why: SOURCE_SHORT(src.ref) };
  if (choice === 'release') {
    const e = p.envelope;
    if (e.kind !== 'release') return { ok: false, why: RELEASE_NO_FIELD };
    const line = lowerPlanned && from.ok ? lineWrite(p, src, from) : null;
    return {
      ok: true,
      write: {
        kind: 'release',
        projectId,
        changeId: p.change.id,
        projectRev: p.projectRev,
        envelope: { field: e.field, before: e.before, after: e.after },
        anchor: { id: src.id, ref: src.ref, title: src.title, planned: src.planned },
        line,
      },
    };
  }
  const dst = p.lines.find((l) => l.id === targetId);
  if (!dst) return { ok: false, why: CHOOSE_TARGET };
  if (dst.id === src.id) return { ok: false, why: SAME_LINE };
  const to = plannedChangeOf(dst, p.amount);
  if (!from.ok) return { ok: false, why: SOURCE_SHORT(src.ref) };
  if (!to.ok) return { ok: false, why: SOURCE_SHORT(dst.ref) };
  return { ok: true, write: { kind: 'reallocate', projectId, changeId: p.change.id, from: lineWrite(p, src, from), to: lineWrite(p, dst, to) } };
}

const lineChangeText = (l: SavingLineWrite, currency: string) => `${l.ref} ${l.title} : prévu ${money(l.before, currency)} → ${money(l.after, currency)}`;
const splitText = (l: SavingLineWrite) => (l.splitSignal ? [`Signal attendu sur ${l.ref} : « ${l.splitSignal} » (la répartition par année n’est pas changée).`] : []);

/**
 * Aperçu de chaque montant avant toute écriture : « Enveloppe : 11 000 € → 10 500 € » ; « B-1 Licences : prévu inchangé (2 000 €) ; … » ou
 * « B-1 Licences : prévu 2 000 € → 1 500 € » ; le signal de répartition annoncé, s'il y en a un.
 */
export function savingPreviewSentences(w: SavingWrite, currency: string): string[] {
  if (w.kind === 'release') {
    const env = envelopeChangeText(w.envelope.before, w.envelope.after, currency);
    if (!w.line) return [env, `${w.anchor.ref} ${w.anchor.title} : prévu inchangé (${money(w.anchor.planned, currency)}) ; la ligne porte la trace de l’effet.`];
    return [env, lineChangeText(w.line, currency), ...splitText(w.line)];
  }
  return [lineChangeText(w.from, currency), lineChangeText(w.to, currency), 'Enveloppe et prévu total inchangés.', ...splitText(w.from)];
}

/** Partie écrite d'un effet, à remettre par « Annuler » : enveloppe libérée, lignes écrites (avec le `rev` de notre écriture), traces posées. */
export interface SavingUndo {
  kind: 'release' | 'reallocate';
  projectId: string;
  envelope: EnvelopeWrite | null;
  lines: { id: string; ref: string; field: string; before: number; after: number; rev: number }[];
  linkIds: string[];
}

export interface SavingOutcome {
  /** Rien n'a été écrit : la raison (`PROJECT_STALE`, ou `LINE_STALE` d'une source changée). */
  why: string | null;
  /** Refus d'un `rev` périmé (projet ou première ligne) : rien n'est écrit. */
  stale: boolean;
  envelopeWritten: boolean;
  /** Lignes écrites (réf., prévu après). */
  linesWritten: { ref: string; after: number }[];
  /** Écriture arrêtée après une partie écrite et tracée : la raison (« Annuler » remet la partie écrite). */
  partialWhy: string | null;
  /** Trace refusée : la raison ; rien n'est écrit après elle (« Annuler » remet la partie écrite). */
  traceWhy: string | null;
  undo: SavingUndo | null;
}

const lineWhy = (e: unknown, ref: string) => (isStale(e) ? `la ligne ${ref} a changé depuis l’aperçu` : why(e));

/**
 * Écrit l'effet choisi, chaque écriture **suivie de sa trace** (une par écriture : une panne au milieu laisse toujours la trace de ce qui a
 * été écrit, la décision dit l'effet réellement posé et un second effet est refusé) ; une trace refusée arrête l'effet (rien n'est écrit sans
 * trace après elle). Libérer : enveloppe (rev du projet lu à l'aperçu), trace ; puis, case cochée, prévu de la ligne, trace. Réaffecter : source
 * (−), trace ; cible (+), trace (interrompue, la réaffectation n'augmente jamais le prévu total). Ne lève jamais.
 */
export async function applySavingEffect(call: BudgetCall, w: SavingWrite): Promise<SavingOutcome> {
  const nothing = (reason: string, stale: boolean): SavingOutcome => ({ why: reason, stale, envelopeWritten: false, linesWritten: [], partialWhy: null, traceWhy: null, undo: null });
  const undo: SavingUndo = { kind: w.kind, projectId: w.projectId, envelope: null, lines: [], linkIds: [] };
  const written: { ref: string; after: number }[] = [];
  const outcome = (o: { partialWhy?: string; traceWhy?: string }): SavingOutcome => ({
    why: null,
    stale: false,
    envelopeWritten: undo.envelope !== null,
    linesWritten: written,
    partialWhy: o.partialWhy ?? null,
    traceWhy: o.traceWhy ?? null,
    undo,
  });
  const writeLine = async (l: SavingLineWrite) => {
    const item = (await call('items.update', { id: l.id, rev: l.rev, fields: { [l.field]: l.after } })) as Item;
    undo.lines.push({ id: l.id, ref: l.ref, field: l.field, before: l.before, after: l.after, rev: item.rev });
    written.push({ ref: l.ref, after: l.after });
  };
  /** Trace de l'écriture qui précède ; la raison d'un refus, sinon `null`. */
  const trace = async (toId: string, kind: string): Promise<string | null> => {
    try {
      undo.linkIds.push(((await call('links.create', { projectId: w.projectId, fromId: w.changeId, toId, kind })) as Link).id);
      return null;
    } catch (e) {
      return why(e);
    }
  };
  if (w.kind === 'release') {
    const env = await writeEnvelope(call, w.projectId, w.projectRev, w.envelope);
    if (!env.ok) return nothing(env.why, env.stale);
    undo.envelope = w.envelope;
    const t1 = await trace(w.anchor.id, RELEASED_LINK);
    if (t1 !== null) return outcome({ traceWhy: t1 });
    if (w.line) {
      try {
        await writeLine(w.line);
      } catch (e) {
        return outcome({ partialWhy: lineWhy(e, w.line.ref) });
      }
      const t2 = await trace(w.line.id, RELEASED_PLANNED_LINK);
      if (t2 !== null) return outcome({ traceWhy: t2 });
    }
    return outcome({});
  }
  try {
    await writeLine(w.from);
  } catch (e) {
    const stale = isStale(e);
    return nothing(stale ? LINE_STALE(w.from.ref) : why(e), stale);
  }
  const t1 = await trace(w.from.id, REALLOCATED_LINK);
  if (t1 !== null) return outcome({ traceWhy: t1 });
  try {
    await writeLine(w.to);
  } catch (e) {
    return outcome({ partialWhy: lineWhy(e, w.to.ref) });
  }
  const t2 = await trace(w.to.id, REALLOCATED_TO_LINK);
  if (t2 !== null) return outcome({ traceWhy: t2 });
  return outcome({});
}

/** Message après « Confirmer l’effet ». */
export function savingDoneSentence(o: SavingOutcome, w: SavingWrite, currency: string): string {
  if (o.why !== null) return o.stale ? o.why : `Rien n’a été écrit (${o.why}).`;
  const env = (after: number) => `enveloppe baissée à ${money(after, currency)}`;
  const lowered = (l: SavingLineWrite) => `prévu de ${l.ref} baissé à ${money(l.after, currency)}`;
  const raised = (l: SavingLineWrite) => `prévu de ${l.ref} porté à ${money(l.after, currency)}`;
  const traced = o.traceWhy === null;
  const tail = traced ? 'La trace dit ce qui a été écrit ; « Annuler » le remet.' : `La trace n’a pas été posée (${o.traceWhy}) : rien d’autre n’est écrit ; « Annuler » remet ce qui a été écrit.`;
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  if (w.kind === 'release') {
    const lineDone = w.line === null || o.linesWritten.length > 0;
    if (o.partialWhy && w.line) return `${cap(env(w.envelope.after))}, mais le prévu de ${w.line.ref} n’a pas été baissé (${o.partialWhy}). ${tail}`;
    if (!traced && !lineDone && w.line) return `${cap(env(w.envelope.after))}, mais le prévu de ${w.line.ref} n’a pas été baissé. ${tail}`;
    const body = `Économie libérée : ${env(w.envelope.after)} ; ${w.line ? lowered(w.line) : `prévu de ${w.anchor.ref} inchangé`}.`;
    return traced ? body : `${body} Trace de l’effet non posée (${o.traceWhy}).`;
  }
  const toDone = o.linesWritten.length === 2;
  if (o.partialWhy) return `${cap(lowered(w.from))}, mais celui de ${w.to.ref} n’a pas été porté à ${money(w.to.after, currency)} (${o.partialWhy}). ${tail}`;
  if (!traced && !toDone) return `${cap(lowered(w.from))}, mais celui de ${w.to.ref} n’a pas été porté à ${money(w.to.after, currency)}. ${tail}`;
  const body = `Économie réaffectée : ${lowered(w.from)} ; ${raised(w.to)}.`;
  return traced ? body : `${body} Trace de l’effet non posée (${o.traceWhy}).`;
}

export interface SavingUndoResult {
  /** Lignes remises (réf., prévu remis). */
  linesRestored: { ref: string; value: number }[];
  /** Lignes gardées (leur trace reste, l'enveloppe aussi). */
  linesKept: string[];
  /** Lignes changées depuis l'effet (`rev` différent de celui de notre écriture). */
  linesChanged: string[];
  /** Refus d'une remise : la raison. */
  linesWhy: string | null;
  /** Lignes gardées sans appel, faute du droit `items.update`. */
  linesNoRight: boolean;
  /** Traces retirées. */
  linksRemoved: number;
  /** Trace non retirée (refus) : la raison. */
  linkKept: string | null;
  /** Traces gardées sans appel, faute du droit `links.delete`. */
  linkNoRight: boolean;
  /** Issue pour l'enveloppe (`null` : l'effet ne l'a pas écrite). */
  envelope: EnvelopeUndo | null;
}

/**
 * Annule l'effet : lignes remises avec le `rev` de notre écriture (en réaffectation, les deux relus par `items.get` avant toute remise, puis la
 * cible baissée avant que la source remonte) ; une ligne gardée garde ses traces et l'enveloppe ; puis les traces (si `links.delete` est lu
 * permis) ; enfin l'enveloppe, par la même aide que le report. Ne lève jamais.
 */
export async function undoSavingEffect(call: BudgetCall, undo: SavingUndo, rights: { update: boolean; unlink: boolean; envelope: boolean }): Promise<SavingUndoResult> {
  const out: SavingUndoResult = { linesRestored: [], linesKept: [], linesChanged: [], linesWhy: null, linesNoRight: false, linksRemoved: 0, linkKept: null, linkNoRight: false, envelope: null };
  const kept = (lines: SavingUndo['lines']) => {
    out.linesKept = lines.map((l) => l.ref);
    if (undo.envelope) out.envelope = { status: 'kept' };
    return out;
  };
  if (undo.lines.length > 0) {
    if (!rights.update) {
      out.linesNoRight = true;
      return kept(undo.lines);
    }
    let order = undo.lines;
    if (undo.kind === 'reallocate') {
      try {
        const now = (await Promise.all(undo.lines.map((l) => call('items.get', { id: l.id })))) as Item[];
        out.linesChanged = undo.lines.filter((l, i) => now[i]!.rev !== l.rev || now[i]!.deletedAt !== null).map((l) => l.ref);
      } catch (e) {
        out.linesWhy = why(e);
        return kept(undo.lines);
      }
      if (out.linesChanged.length > 0) return kept(undo.lines);
      order = [...undo.lines].reverse();
    }
    for (const [i, l] of order.entries()) {
      try {
        await call('items.update', { id: l.id, rev: l.rev, fields: { [l.field]: l.before } });
        out.linesRestored.push({ ref: l.ref, value: l.before });
      } catch (e) {
        if (isStale(e)) out.linesChanged = [l.ref];
        else out.linesWhy = why(e);
        return kept(order.slice(i));
      }
    }
  }
  if (undo.linkIds.length > 0) {
    if (!rights.unlink) out.linkNoRight = true;
    else {
      for (const id of undo.linkIds) {
        try {
          await call('links.delete', { id });
          out.linksRemoved += 1;
        } catch (e) {
          out.linkKept = why(e);
        }
      }
    }
  }
  if (undo.envelope) out.envelope = await restoreEnvelope(call, undo.projectId, undo.envelope, rights.envelope);
  return out;
}

/** Message après « Annuler » d'un effet. */
export function savingUndoSentence(r: SavingUndoResult, currency: string): string {
  const e = r.envelope;
  const env =
    e === null
      ? ''
      : e.status === 'restored'
        ? `Enveloppe remise à ${money(e.value, currency)}.`
        : e.status === 'changed'
          ? ENVELOPE_CHANGED
          : e.status === 'no_right'
            ? ENVELOPE_KEPT_NO_RIGHT
            : e.status === 'kept'
              ? 'L’enveloppe reste baissée, comme la ligne.'
              : `Enveloppe non remise (${e.why}).`;
  const tail = env ? ` ${env}` : '';
  const restored = r.linesRestored.map((l) => `de ${l.ref} remis à ${money(l.value, currency)}`).join(', ');
  if (r.linesNoRight) return `Effet gardé : votre compte ne peut pas modifier d’élément.${tail}`;
  if (r.linesKept.length > 0) {
    const before = restored ? `Prévu ${restored}. ` : '';
    const one = r.linesKept.length === 1;
    const reason =
      r.linesChanged.length > 0
        ? one && r.linesChanged[0] === r.linesKept[0]
          ? ' : elle a changé depuis l’effet'
          : ` : ${r.linesChanged.join(' et ')} ${r.linesChanged.length > 1 ? 'ont' : 'a'} changé depuis l’effet`
        : ` (${r.linesWhy ?? 'refus'})`;
    return `${before}${one ? `Ligne ${r.linesKept[0]} gardée` : `Lignes ${r.linesKept.join(' et ')} gardées`}${reason} ; ${one ? 'sa trace reste' : 'leurs traces restent'}.${tail}`;
  }
  const head = restored ? `Effet de l’économie annulé : prévu ${restored}.` : 'Effet de l’économie annulé.';
  const links = r.linkNoRight
    ? ` ${BUDGET_TRACES_KEPT_NO_RIGHT}`
    : r.linkKept
      ? ` Trace non retirée (${r.linkKept}).`
      : r.linksRemoved > 1
        ? ' Traces retirées.'
        : r.linksRemoved === 1
          ? ' Trace retirée.'
          : '';
  return `${head}${links}${tail}`;
}

/**
 * État du bouton « Choisir l’effet » d'une économie, pour l'écran : `loading` (droits ou traces pas encore lus : rien n'est montré),
 * `reported` (une trace du report existe : la phrase du report suffit), `done` (un effet est déjà posé : second effet refusé), `blocked` (la
 * phrase qui dit pourquoi ; l'économie reste à constater plus tard), `offered`.
 */
export type SavingOffer = { kind: 'loading' } | { kind: 'reported' } | { kind: 'done'; text: string } | { kind: 'blocked'; text: string } | { kind: 'offered' };

export function savingOfferOf(a: {
  setup: BudgetReportSetup;
  rights: SavingRights | null | undefined;
  writable: boolean;
  items: readonly Item[];
  reported: readonly Link[] | null | undefined;
  saving: readonly Link[] | null | undefined;
  changeId: string;
  preview: SavingPreviewData | null;
}): SavingOffer {
  if (!a.rights || a.saving === undefined || a.reported === undefined) return { kind: 'loading' };
  if (a.saving === null || a.reported === null) return { kind: 'blocked', text: SAVING_LINKS_UNREAD };
  const done = savingTraceTextOf(a.saving, a.changeId, itemRefOf(a.items));
  if (done !== null) return { kind: 'done', text: SAVING_ALREADY(done) };
  if (budgetTraces(a.reported, a.changeId, a.items, a.setup.lineTypeKeys).length > 0) return { kind: 'reported' };
  if (!a.rights.effect) return { kind: 'blocked', text: SAVING_NO_RIGHTS };
  if (!a.writable) return { kind: 'blocked', text: SAVING_READONLY };
  if (a.setup.types.length === 0) return { kind: 'blocked', text: SAVING_NOT_PLANNED };
  if (!a.preview || a.preview.lines.length === 0) return { kind: 'blocked', text: SAVING_NO_LINE };
  return { kind: 'offered' };
}
