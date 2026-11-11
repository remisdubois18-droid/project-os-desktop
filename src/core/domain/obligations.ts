/**
 * Documents attendus d'une méthode (SM-17, UC-20, UC-22 ; D-139 Q-FOURNI, ARB-I-09) : fonctions pures, sans React ni client d'API.
 * Les obligations se **calculent** depuis le modèle interprété et les éléments du projet ; rien n'en est stocké (ARB-R-05).
 */
import type { CheckResult, FieldValues, Item, MilestoneDecisionKind } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import type { ConditionalRule, Deliverable, ExpectedMeeting, MethodRuleCondition } from '../contracts/method-v2';
import { findState, findWorkflow } from './method-model';
import type { MethodModel } from './method-reader';
import { setCheckCoverage } from './phases';

/** Où un document est contrôlé : un point de validation, la sortie de l'étape, la clôture, ou un simple rappel (étape sans point). */
export interface Checkpoint {
  kind: 'point' | 'exit' | 'closure' | 'reminder';
  phaseKey: string | null;
  /** Identifiant du point d'étape (`kind: 'point'`) ; sinon `null`. */
  pointId: string | null;
}

/** Ce que les règles de la méthode changent à une obligation (SM-22) ; absent quand aucune règle ne la vise. */
export interface ObligationRule {
  requiredBy: RuleCause[];
  optionalBy: RuleCause[];
  since: string | null;
  /** Née après coup : son point de contrôle d'origine était déjà décidé quand elle est devenue obligatoire (Q-RETROACTIF). */
  late: boolean;
  contradiction: boolean;
}

export interface DeliverableObligation {
  deliverable: Deliverable;
  required: boolean;
  checkpoint: Checkpoint;
  rule?: ObligationRule | undefined;
  /** Libellé de la catégorie, `null` sans catégorie. */
  categoryLabel: string | null;
}

export interface DeliverableStatus {
  obligation: DeliverableObligation;
  provided: boolean;
  /** Éléments qui portent ce document (tous états confondus, hors supprimés) et ceux qui le fournissent. */
  carrierIds: string[];
  providedIds: string[];
  /** Porteurs encore en cours : ni « Abandonné » ni « Annulé » (catégorie « annulé »). Sans eux, le document peut être recréé. */
  openCarrierIds: string[];
}

export const DELIVERABLES_CHECK_MESSAGE = 'Documents obligatoires fournis';

/** Où se contrôle un document (ARB-I-08, plan SM-17) : point cité, sinon sortie de l'étape, ou clôture si `phase` vaut `null`. */
function checkpointOf(model: MethodModel, d: { phase: string | null; point?: string | undefined }): Checkpoint {
  if (d.phase === null) return { kind: 'closure', phaseKey: null, pointId: null };
  const step = model.phases.find((p) => p.key === d.phase);
  if (!step) return { kind: 'reminder', phaseKey: d.phase, pointId: null };
  if (d.point !== undefined) {
    if (step.points.some((p) => p.id === d.point)) return { kind: 'point', phaseKey: step.key, pointId: d.point };
    if (step.exit?.id != null && step.exit.id === d.point) return { kind: 'exit', phaseKey: step.key, pointId: null };
  }
  // [P] Une étape sans sortie ni point n'a rien qui contrôle : simple rappel, jamais un refus.
  return step.exit || step.points.length > 0 ? { kind: 'exit', phaseKey: step.key, pointId: null } : { kind: 'reminder', phaseKey: step.key, pointId: null };
}

/** Documents attendus qui s'appliquent d'office, avec leur point de contrôle. Une méthode du format 1 n'en a aucun. */
export function deliverableObligations(model: MethodModel, rules?: RuleResolution): DeliverableObligation[] {
  void rules;
  const categories = new Map(model.deliverableCategories.map((c) => [c.id, c.label]));
  return model.deliverables
    .filter((d) => d.appliesByDefault !== false)
    .map((d) => ({ deliverable: d, required: d.obligation === 'required', checkpoint: checkpointOf(model, d), categoryLabel: (d.category && categories.get(d.category)) || null }));
}

/**
 * Un élément fournit un document quand il le porte et que son état est de catégorie « fait » (D-139 Q-FOURNI, ARB-I-09). « Abandonné »
 * et « Annulé » (catégorie « annulé »), un état en cours, l'absence d'état, un élément supprimé, la coche « Terminé » du Kanban et
 * l'archivage d'une carte ne comptent jamais : rien d'autre que l'état de l'élément n'est lu.
 */
export function providesDeliverable(def: MethodDefinition, deliverable: Deliverable, item: Item): boolean {
  return isCarrier(deliverable, item) && findState(findWorkflow(def, item.typeKey), item.state)?.category === 'done';
}
const isCarrier = (d: Deliverable, item: Item): boolean => !item.deletedAt && item.methodElement === d.id && item.typeKey === d.typeKey;

/** État de chaque document attendu : un seul parcours des éléments, quel que soit le nombre de documents. */
export function deliverableStatuses(model: MethodModel, items: readonly Item[], rules?: RuleResolution): DeliverableStatus[] {
  const byDocument = new Map<string, Item[]>();
  for (const item of items) {
    if (!item.methodElement || item.deletedAt) continue;
    const list = byDocument.get(item.methodElement);
    if (list) list.push(item);
    else byDocument.set(item.methodElement, [item]);
  }
  return deliverableObligations(model, rules).map((obligation) => {
    const carriers = (byDocument.get(obligation.deliverable.id) ?? []).filter((i) => isCarrier(obligation.deliverable, i));
    const provided = carriers.filter((i) => providesDeliverable(model.definition, obligation.deliverable, i));
    const open = carriers.filter((i) => findState(findWorkflow(model.definition, i.typeKey), i.state)?.category !== 'cancelled');
    return { obligation, provided: provided.length > 0, carrierIds: carriers.map((i) => i.id), providedIds: provided.map((i) => i.id), openCarrierIds: open.map((i) => i.id) };
  });
}

export type CheckpointSelector = { kind: 'point'; phaseKey: string; pointId: string } | { kind: 'exit'; phaseKey: string } | { kind: 'closure' };

/** Documents (obligatoires ou facultatifs) contrôlés à ce point de contrôle. */
export function statusesAt<S extends { obligation: { checkpoint: Checkpoint } }>(statuses: readonly S[], at: CheckpointSelector): S[] {
  return statuses.filter(({ obligation: { checkpoint: c } }) => {
    if (at.kind === 'closure') return c.kind === 'closure';
    if (c.kind !== at.kind || c.phaseKey !== at.phaseKey) return false;
    return at.kind === 'point' ? c.pointId === at.pointId : true;
  });
}

/**
 * Prérequis de plus à un point de contrôle : les documents obligatoires manquants (`null` quand aucun document obligatoire n'y est
 * contrôlé). Même forme qu'un prérequis de la méthode : refus de passage, exception justifiée si le point la permet, historique.
 * La couverture déclarée permet de recompter le texte pour un compte à lecture partielle (D-60 (14)).
 */
export function deliverablesCheck(statuses: readonly DeliverableStatus[]): CheckResult | null {
  const required = statuses.filter((s) => s.obligation.required);
  if (required.length === 0) return null;
  const missing = required.filter((s) => !s.provided).map((s) => `« ${s.obligation.deliverable.label} »`);
  const provided = required.length - missing.length;
  const result: CheckResult = {
    message: DELIVERABLES_CHECK_MESSAGE,
    ok: missing.length === 0,
    detail: `${provided} sur ${required.length} ${required.length > 1 ? 'fournis' : 'fourni'}.${missing.length > 0 ? ` ${missing.length > 1 ? 'Manquants' : 'Manquant'} : ${missing.join(', ')}.` : ''}`,
    failing: [],
  };
  setCheckCoverage(result, {
    kind: 'deliverables',
    ids: required.flatMap((s) => s.carrierIds),
    matchingIds: required.flatMap((s) => s.providedIds),
    min: 0,
    docs: required.map((s) => ({ matchingIds: s.providedIds })),
  });
  return result;
}

/* ------------------------------------------------------------------ Réunions attendues (SM-20) */

export interface MeetingObligation {
  meeting: ExpectedMeeting;
  required: boolean;
  checkpoint: Checkpoint;
  rule?: ObligationRule | undefined;
}

export interface MeetingStatus {
  obligation: MeetingObligation;
  /** Au moins une réunion « tenue » (état de catégorie « fait ») la porte. */
  held: boolean;
  carrierIds: string[];
  heldIds: string[];
  /** Porteuses ni « annulée » (catégorie « annulé ») : sans elles, la réunion peut être planifiée de nouveau. */
  openCarrierIds: string[];
}

export const MEETINGS_CHECK_MESSAGE = 'Réunions obligatoires tenues';

/** Réunions attendues qui s'appliquent d'office, avec leur point de contrôle (le même que celui d'un document). Une méthode du format 1 n'en a aucune. */
export function meetingObligations(model: MethodModel, rules?: RuleResolution): MeetingObligation[] {
  void rules;
  return model.expectedMeetings
    .filter((m) => m.appliesByDefault !== false)
    .map((m) => ({ meeting: m, required: m.obligation === 'required', checkpoint: checkpointOf(model, m) }));
}

const isMeetingCarrier = (def: MethodDefinition, m: ExpectedMeeting, item: Item): boolean =>
  !item.deletedAt && item.methodElement === m.id && (def.objectTypes.find((t) => t.key === item.typeKey)?.traits.includes('meeting') ?? false);

/**
 * Une réunion attendue est « tenue » quand un élément de sorte « réunion » la porte dans un état de catégorie « fait » (D-139 Q-FOURNI,
 * ARB-I-09). Planifiée, en cours, « Annulée » (catégorie « annulé »), sans état, supprimée, la coche « Terminé » du Kanban et l'archivage
 * d'une carte ne comptent jamais : rien d'autre que l'état de l'élément n'est lu.
 */
export function heldMeeting(def: MethodDefinition, meeting: ExpectedMeeting, item: Item): boolean {
  return isMeetingCarrier(def, meeting, item) && findState(findWorkflow(def, item.typeKey), item.state)?.category === 'done';
}

/** État de chaque réunion attendue : un seul parcours des éléments, quel que soit le nombre de réunions. */
export function meetingStatuses(model: MethodModel, items: readonly Item[], rules?: RuleResolution): MeetingStatus[] {
  const byElement = new Map<string, Item[]>();
  for (const item of items) {
    if (!item.methodElement || item.deletedAt) continue;
    const list = byElement.get(item.methodElement);
    if (list) list.push(item);
    else byElement.set(item.methodElement, [item]);
  }
  return meetingObligations(model, rules).map((obligation) => {
    const carriers = (byElement.get(obligation.meeting.id) ?? []).filter((i) => isMeetingCarrier(model.definition, obligation.meeting, i));
    const held = carriers.filter((i) => heldMeeting(model.definition, obligation.meeting, i));
    const open = carriers.filter((i) => findState(findWorkflow(model.definition, i.typeKey), i.state)?.category !== 'cancelled');
    return { obligation, held: held.length > 0, carrierIds: carriers.map((i) => i.id), heldIds: held.map((i) => i.id), openCarrierIds: open.map((i) => i.id) };
  });
}

/**
 * Prérequis de plus à un point de contrôle : les réunions obligatoires non tenues (`null` quand aucune réunion obligatoire n'y est
 * contrôlée). Même forme que « Documents obligatoires fournis » : refus de passage, exception justifiée si le point la permet,
 * historique ; couverture déclarée pour un compte à lecture partielle (D-60 (14)).
 */
export function meetingsCheck(statuses: readonly MeetingStatus[]): CheckResult | null {
  const required = statuses.filter((s) => s.obligation.required);
  if (required.length === 0) return null;
  const missing = required.filter((s) => !s.held).map((s) => `« ${s.obligation.meeting.label} »`);
  const held = required.length - missing.length;
  const result: CheckResult = {
    message: MEETINGS_CHECK_MESSAGE,
    ok: missing.length === 0,
    detail: `${held} sur ${required.length} ${required.length > 1 ? 'tenues' : 'tenue'}.${missing.length > 0 ? ` ${missing.length > 1 ? 'Manquantes' : 'Manquante'} : ${missing.join(', ')}.` : ''}`,
    failing: [],
  };
  setCheckCoverage(result, {
    kind: 'meetings',
    ids: required.flatMap((s) => s.carrierIds),
    matchingIds: required.flatMap((s) => s.heldIds),
    min: 0,
    docs: required.map((s) => ({ matchingIds: s.heldIds })),
  });
  return result;
}

/* ------------------------------------------------------------------ Règles de la méthode (SM-22) */

/** Décision enregistrée d'une sortie ou d'un point (seuls ces membres sont lus). La plus récente d'abord. */
export interface RuleDecisionLike {
  phaseKey: string | null;
  pointKey?: string | null | undefined;
  kind: MilestoneDecisionKind;
  decidedAt: string;
}
/** Une valeur de question du projet changée à une date (événement d'historique `fields.<clé>`), du plus ancien au plus récent. */
export interface RuleFieldChange {
  at: string;
  field: string;
  before: unknown;
  after: unknown;
}
export interface UnevaluableRule {
  ruleId: string;
  label: string;
  reason: string;
}
/** Tout ce qu'une règle de la méthode peut lire : réponses, décisions enregistrées de points. Rien d'autre (ARB-I-07). */
export interface RuleContext {
  fieldDefs: readonly FieldDef[];
  fields: FieldValues;
  decisions: readonly RuleDecisionLike[];
  /** Étape courante du projet ; `null` : projet sans étape courante (clôture). */
  currentPhaseKey: string | null;
  /** Dates connues seulement si l'historique des réponses est donné avec la création du projet ; sinon aucune date n'est affichée. */
  createdAt?: string | undefined;
  fieldChanges?: readonly RuleFieldChange[] | undefined;
  /** Appelé pour chaque règle impossible à évaluer (la règle n'a alors aucun effet). */
  onUnevaluable?: ((u: UnevaluableRule) => void) | undefined;
}
export type RuleTargetKind = 'deliverable' | 'meeting' | 'projectField' | 'point';
export interface RuleCause {
  ruleId: string;
  label: string;
}
/** Effet cumulé des règles de la méthode sur un élément visé. */
export interface TargetResolution {
  /** `false` : retiré par une règle ; `true` : ajouté par une règle ; `null` : aucune règle d'ajout ni de retrait. */
  applies: boolean | null;
  /** `true` : rendu obligatoire ; `false` : rendu facultatif ; `null` : inchangé. « Obligatoire » l'emporte sur « facultatif ». */
  required: boolean | null;
  /** Depuis quand l'effet « obligatoire » s'applique (date ISO) ; `null` : inconnue. */
  since: string | null;
  requiredBy: RuleCause[];
  optionalBy: RuleCause[];
  /** Une règle le rend obligatoire et une autre facultatif (ou ajouté et retiré). */
  contradiction: boolean;
}
export interface RuleResolution {
  of(kind: RuleTargetKind, id: string): TargetResolution | null;
  /** Un point s'applique-t-il ? (`base` : réglage de la méthode.) */
  pointApplies(pointId: string, base: boolean): boolean;
  unevaluable: UnevaluableRule[];
  contradictions: { kind: RuleTargetKind; id: string; text: string }[];
  /** Prochain point de contrôle de l'étape courante pour une obligation née après coup. */
  nextCheckpoint(model: MethodModel): Checkpoint;
  /** Date de la décision qui a satisfait un point de contrôle ; `null` si pas encore décidé. */
  decidedAt(c: Checkpoint): string | null;
}

const NOT_YET = (): never => {
  throw new Error('SM-22 : non implémenté');
};

/** Champs et points lus par une condition de règle (un seul parcours, partagé par l'évaluation et par les contrôles). */
export function conditionReads(cond: MethodRuleCondition): { fields: string[]; points: string[] } {
  void cond;
  return NOT_YET();
}

/** Résout les règles de la méthode sur l'état courant du projet. Pure, en lecture : n'écrit rien (critère 4). */
export function resolveRules(model: MethodModel, ctx: RuleContext): RuleResolution {
  void model;
  void ctx;
  return NOT_YET();
}

/** Prérequis de la règle d'une obligation : sert aux écrans. */
export type { ConditionalRule };
