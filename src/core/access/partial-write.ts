/**
 * Lecture seule d'un compte de portée partielle (UC-08 M2, UC-36 ; tranche `uc08-RO-1` de la fiche `uc08-visibilite`
 * v16). Décisions traduites : D-UC08-2 (lecture seule imposée par le noyau, sauf actions désignées), Q-PART (a), Q-RO (b)
 * (écritures de sa réunion gardées, rejet compris ; toute acceptation refusée), Q-RO-IA (a) (extraction des actions de sa
 * réunion et publication de ces propositions gardées ; toute autre demande à l'assistant refusée), Q-DES-W (b) (sur une
 * action désignée : modifier les champs et changer l'état, ni suppression ni création).
 *
 * Fonctions **pures**, sans état et **sans appelant** à ce stade : l'appelant (RO-2) ne les appelle que pour un compte
 * dont la portée sur le projet de la cible est `partial`, en mode équipe, hors rejeu reçu, après une décision ordinaire
 * accordée. Elles ne changent jamais un refus en accord : elles peuvent seulement refuser ce que la décision ordinaire
 * accorde.
 *
 * **Refus par défaut, exceptions en listes fermées** : chaque exception nomme les méthodes qu'elle laisse passer ; toute
 * méthode précisée visant le projet et absente des listes est refusée (règle 8) et annoncée refusée par l'aperçu. Une
 * donnée calculée par l'appelant (réunion de la cible, réunion de l'appel, désignation) ne compte que pour les méthodes de
 * la liste qui la prévoit ; aucune exception ne se décide sur un paramètre libre du client (`sourceKind`, `sourceId`,
 * `sourceItemId`).
 *
 * Ce module n'importe que des types et ne lit pas le catalogue : l'essai de cohérence le construit par `buildRules`.
 * Il n'est pas exporté par `src/core/access/index.ts` (import direct).
 */
import type { AccessNature } from '../contracts/api/access';
import type { CapabilityRule } from './catalog';
import type { CallTarget } from './targets';

/* ------------------------------------------------------------------ Listes fermées */

/** Acceptations, toujours refusées au compte partiel [D Q-RO (b) ; Q-RO-IA « il ne peut pas les accepter »]. */
export const ACCEPTANCES: ReadonlySet<string> = new Set(['meetings.acceptProposal', 'proposals.accept']);

/** Écritures permises sur une action où le compte est désigné [D Q-DES-W (b)]. */
export const DESIGNATED_WRITES: ReadonlySet<string> = new Set(['items.update', 'items.transition']);

/** Écritures de sa réunion, gardées quand la cible est une réunion [D Q-RO (b) ; I-l pour `recordings.transcribe`]. */
export const MEETING_WRITES: ReadonlySet<string> = new Set([
  // Noyau (7)
  'items.create',
  'items.update',
  'items.transition',
  'items.delete',
  'items.restore',
  'proposals.create',
  'proposals.reject',
  // Module des réunions (23)
  'meetings.schedule',
  'meetings.setMeetingType',
  'meetings.updateNotes',
  'meetings.addAgendaPoint',
  'meetings.updateAgendaPoint',
  'meetings.moveAgendaPoint',
  'meetings.removeAgendaPoint',
  'meetings.addParticipant',
  'meetings.updateParticipant',
  'meetings.removeParticipant',
  'meetings.addAttachment',
  'meetings.removeAttachment',
  'meetings.restoreAttachmentFile',
  'meetings.createProposal',
  'meetings.rejectProposal',
  'meetings.generateMinutes',
  'meetings.setMinutesMode',
  'meetings.setSpokenMark',
  'meetings.saveMinutesDraft',
  'meetings.publishMinutes',
  'meetings.logSession',
  'meetings.setAccess',
  'meetings.savePrivateNotes',
  // Enregistrements (14)
  'recordings.startCapture',
  'recordings.appendCapture',
  'recordings.pauseCapture',
  'recordings.resumeCapture',
  'recordings.stopCapture',
  'recordings.abortCapture',
  'recordings.recoverCapture',
  'recordings.recordConsent',
  'recordings.importAudio',
  'recordings.importTranscript',
  'recordings.testMicrophone',
  'recordings.transcribe',
  'recordings.extractActions',
  'recordings.correctTranscript',
]);

/**
 * Méthodes `meetings.*` de `MEETING_WRITES` dont la règle de cible est `entity` ou `moduleEntity` : pour elles seules, le
 * type de l'objet rendu par le module des réunions compte (`resolvesToMeeting`) ; leur cible résolue par l'historique
 * peut être sans type (rejet d'une proposition de réunion, M9).
 */
export const MEETING_MODULE_METHODS: ReadonlySet<string> = new Set([
  'meetings.updateAgendaPoint',
  'meetings.moveAgendaPoint',
  'meetings.removeAgendaPoint',
  'meetings.updateParticipant',
  'meetings.removeParticipant',
  'meetings.removeAttachment',
  'meetings.restoreAttachmentFile',
  'meetings.rejectProposal',
]);

/** Envoi à l'assistant fait par l'extraction des actions d'une transcription [D Q-RO-IA (a)]. */
export const EXTRACTION_SEND: Readonly<{ method: string; topLevelMethod: string }> = Object.freeze({
  method: 'providers.run',
  topLevelMethod: 'recordings.extractActions',
});

/** Seules méthodes qui reçoivent la réunion de l'appel (`callMeeting`) [D Q-RO-IA (a) : publication de l'extraction]. */
export const CALL_MEETING_METHODS: ReadonlySet<string> = new Set(['recordingShares.publishProposals']);

/** Écriture de service de la publication d'une extraction (décision ordinaire « Créer une proposition » faite). */
export const PUBLICATION_SERVICE_WRITE: Readonly<{ method: string; topLevelMethod: string }> = Object.freeze({
  method: 'proposals.create',
  topLevelMethod: 'recordingShares.publishProposals',
});

/** Écritures `meetings.*` ou `recordings.*` qu'une tranche refuse au compte partiel en le disant (vide à ce jour). */
export const MEETING_NAMESPACE_REFUSED: ReadonlySet<string> = new Set<string>();

/** Préfixes des méthodes de l'assistant : leur refus a sa propre classe (AC-15 d'`assistants-projet-admin`). */
export const ASSISTANT_PREFIXES: readonly string[] = Object.freeze(['providers.', 'assistantProposals.']);

/* ------------------------------------------------------------------ Modèle */

/** Classe par laquelle une écriture passe la lecture seule. */
export type PassClass = 'designated' | 'meeting' | 'extraction' | 'publication';
/** Ordre d'énoncé des classes (aperçu, explication). */
export const PASS_CLASSES: readonly PassClass[] = Object.freeze(['designated', 'meeting', 'extraction', 'publication']);

/** Classe d'un refus de la lecture seule. */
export type PartialWriteRefusalClass = 'acceptance' | 'designated' | 'assistant' | 'read_only';

export interface PartialWriteRefusal {
  refusalClass: PartialWriteRefusalClass;
  message: string;
}

/** Réunion de l'appel, résolue par l'appelant pour les seules méthodes de `CALL_MEETING_METHODS`. */
export type CallMeeting = 'writable' | 'not_writable' | 'unverifiable' | null;

/** Appel examiné, tel que l'appelant (RO-2) le décrit. */
export interface PartialWriteCall {
  /** Capacité décidée (pour une écriture de service : la méthode du noyau, par exemple `proposals.create`). */
  method: string;
  nature: AccessNature;
  always: boolean;
  /** Méthode de premier niveau de l'opération (`callInfo().method`, posée par le dispatcher). */
  topLevelMethod: string | null;
  /** Appel imbriqué (`callInfo().depth > 0`). */
  nested: boolean;
  /** Décision prise dans `authorizeServiceWrite`. */
  serviceWrite: boolean;
  /** Rendu par `resolvesToMeeting`. */
  targetIsMeeting: boolean;
  /** Le compte est désigné sur l'élément enregistré visé ; faux sans `objectId`. */
  designatedAction: boolean;
  /** Pour une méthode de `CALL_MEETING_METHODS` seulement ; ignoré pour toute autre méthode. */
  callMeeting: CallMeeting;
}

export type PartialWriteOutcome = { pass: 'not_write' | PassClass } | { refusal: PartialWriteRefusal };

/* ------------------------------------------------------------------ Textes */

const READ_ONLY = 'Lecture seule : votre compte ne lit qu’une partie de ce projet';

export const PARTIAL_WRITE_MESSAGES: Readonly<Record<PartialWriteRefusalClass, string>> = Object.freeze({
  read_only: `${READ_ONLY}.`,
  acceptance: `${READ_ONLY} ; accepter une proposition demande de lire tout le projet.`,
  assistant: `${READ_ONLY} ; seule l’extraction des actions de la transcription de votre réunion vous est permise auprès de l’assistant.`,
  designated:
    'Sur une action où vous êtes désigné·e, votre compte, qui ne lit qu’une partie de ce projet, peut en modifier les champs et en changer l’état, mais ni la supprimer ni créer d’élément.',
});

const CLASS_TEXTS: Readonly<Record<PassClass, string>> = Object.freeze({
  designated: 'sur les actions où vous êtes désigné·e (modifier, changer l’état)',
  meeting: 'sur les réunions',
  extraction: 'pour l’extraction des actions de la transcription de votre réunion',
  publication: 'pour la publication des actions extraites de votre réunion',
});

/** Explication d'une capacité permise seulement par certaines classes (aperçu). */
export function explainPartial(classes: readonly PassClass[]): string {
  const ordered = PASS_CLASSES.filter((c) => classes.includes(c));
  return `${READ_ONLY} ; permise seulement ${ordered.map((c) => CLASS_TEXTS[c]).join(' et ')}.`;
}

function refusal(refusalClass: PartialWriteRefusalClass): { refusal: PartialWriteRefusal } {
  return { refusal: { refusalClass, message: PARTIAL_WRITE_MESSAGES[refusalClass] } };
}

function isAssistantMethod(method: string): boolean {
  return ASSISTANT_PREFIXES.some((prefix) => method.startsWith(prefix));
}

/* ------------------------------------------------------------------ Règle */

/** Règle de la lecture seule : la première des huit règles qui s'applique. */
export function partialWriteRule(call: PartialWriteCall): PartialWriteOutcome {
  // 1. Une lecture (ou une méthode toujours permise) n'est pas une écriture.
  if (call.nature === 'read' || call.always) return { pass: 'not_write' };
  // 2. Toute acceptation est refusée.
  if (ACCEPTANCES.has(call.method)) return refusal('acceptance');
  // 3. Action désignée : modifier les champs, changer l'état.
  if (call.designatedAction && DESIGNATED_WRITES.has(call.method)) return { pass: 'designated' };
  // 4. Écritures de sa réunion.
  if (call.targetIsMeeting && MEETING_WRITES.has(call.method)) return { pass: 'meeting' };
  // 5. L'envoi que fait l'extraction (appel imbriqué sous l'extraction seulement).
  if (call.method === EXTRACTION_SEND.method && call.nested && call.topLevelMethod === EXTRACTION_SEND.topLevelMethod) return { pass: 'extraction' };
  // 6. Publication d'une extraction de sa réunion.
  if (CALL_MEETING_METHODS.has(call.method) && (call.callMeeting === 'writable' || call.callMeeting === 'unverifiable')) return { pass: 'publication' };
  // 7. Écritures de service de la publication (l'appel de premier niveau est passé par la règle 6).
  if (call.serviceWrite && call.method === PUBLICATION_SERVICE_WRITE.method && call.topLevelMethod === PUBLICATION_SERVICE_WRITE.topLevelMethod) {
    return { pass: 'publication' };
  }
  // 8. Refus par défaut.
  if (call.designatedAction) return refusal('designated');
  if (isAssistantMethod(call.method)) return refusal('assistant');
  return refusal('read_only');
}

/** La même règle, réduite au refus (ce qu'appelle RO-2). */
export function partialWriteRefused(call: PartialWriteCall): PartialWriteRefusal | null {
  const outcome = partialWriteRule(call);
  return 'refusal' in outcome ? outcome.refusal : null;
}

/**
 * Vrai si la cible est une réunion : cible typée d'un type réunion, ou, pour une méthode de `MEETING_MODULE_METHODS`
 * seulement, objet rendu par le module des réunions d'un type réunion. `isMeetingType` : le type porte le trait `meeting`
 * dans la méthode du projet. Ne lit jamais `sourceKind`, `sourceId` ni `sourceItemId`.
 */
export function resolvesToMeeting(
  input: { method: string; target: CallTarget; moduleObjectTypeKey: string | null },
  isMeetingType: (typeKey: string) => boolean,
): boolean {
  if (input.target.typeKey && isMeetingType(input.target.typeKey)) return true;
  return MEETING_MODULE_METHODS.has(input.method) && !!input.moduleObjectTypeKey && isMeetingType(input.moduleObjectTypeKey);
}

/* ------------------------------------------------------------------ Aperçu */

export interface PartialWritePreview {
  decision: 'partial' | 'denied';
  classes: PassClass[];
  explanation: string;
}

/**
 * Aperçu (`effective`) d'une capacité sur un projet où le compte est `partial`, sur les mêmes listes que la règle.
 * `null` hors du prédicat : lecture, méthode toujours permise, règle de cible `workspace`.
 */
export function partialWritePreview(rule: CapabilityRule): PartialWritePreview | null {
  if (rule.nature === 'read' || rule.status === 'always' || rule.target.kind === 'workspace') return null;
  if (ACCEPTANCES.has(rule.method)) return { decision: 'denied', classes: [], explanation: PARTIAL_WRITE_MESSAGES.acceptance };
  const classes: PassClass[] = [];
  if (DESIGNATED_WRITES.has(rule.method)) classes.push('designated');
  if (MEETING_WRITES.has(rule.method)) classes.push('meeting');
  if (rule.method === EXTRACTION_SEND.method) classes.push('extraction');
  if (CALL_MEETING_METHODS.has(rule.method) || rule.method === PUBLICATION_SERVICE_WRITE.method) classes.push('publication');
  if (classes.length === 0) {
    return { decision: 'denied', classes, explanation: isAssistantMethod(rule.method) ? PARTIAL_WRITE_MESSAGES.assistant : PARTIAL_WRITE_MESSAGES.read_only };
  }
  return { decision: 'partial', classes, explanation: explainPartial(classes) };
}
