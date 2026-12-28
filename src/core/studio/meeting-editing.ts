/**
 * Édition des réunions attendues dans le Studio (SM-20, UC-09, §7) : fonctions pures sur la définition, sans React ni appel au noyau.
 * Identifiants neufs jamais tirés d'un libellé (ARB-I-12) ; le format 2 est écrit par le serveur à l'enregistrement (`toFormat2`).
 *
 * Contrôles tenus ici, comme à la vérification : une réunion ne cite qu'un point de son étape, un type de réunion du bloc des réunions
 * et des rôles de la méthode ; une règle de la méthode qui cite une réunion en interdit le retrait (SM-22 les écrit).
 * La case « Contrôler les présences » est une option du bloc `modules.meetings` (ARB-R-30) : absente = active.
 */
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import type { ExpectedMeeting } from '../contracts/method-v2';
import { METHOD_WRITE_LIMITS } from '../domain/method-validation';
import { normalizeLabel } from '../domain/text';
import { DEFAULT_MEETING_TYPE } from '../meetings/config';
import { pointChoices } from './deliverable-editing';
import { newObjectType, newWorkflow } from './editing';
import { methodElementIds, newMethodElementId } from './ids';

export interface MeetingPatch {
  label?: string;
  objective?: string | null;
  /** Type de réunion du bloc des réunions ; `null` : aucun. */
  meetingType?: string | null;
  obligation?: 'required' | 'optional';
  /** Point de la même étape qui la demande ; `null` : la sortie de l'étape (ou la clôture). */
  point?: string | null;
  /** Rôles de projet attendus. */
  roles?: string[];
  /** Planification d'office (D-768) ; `null` : à la main. */
  autoCreate?: ExpectedMeeting['autoCreate'] | null;
}
type Refusal = { refused: string };

const LABEL_MAX = 120;
const spaced = (n: number): string => n.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ');

/** Réunions attendues d'une étape (`null` : fin du projet), dans l'ordre de la méthode. */
export function meetingsAt(def: MethodDefinition, phaseKey: string | null): ExpectedMeeting[] {
  return (def.expectedMeetings ?? []).filter((m) => m.phase === phaseKey);
}

/** Sortes d'élément qui portent une réunion : celles qui ont le trait « réunion ». */
export function meetingKinds(def: MethodDefinition): ObjectTypeDef[] {
  return def.objectTypes.filter((t) => t.traits.includes('meeting'));
}

/** Types de réunion du bloc `modules.meetings` (lu sans le valider : un brouillon peut être en cours d'édition). */
export function meetingTypeChoices(def: MethodDefinition): { key: string; label: string }[] {
  const block = (def.modules as Record<string, unknown> | undefined)?.meetings as { meetingTypes?: unknown } | undefined;
  const types = Array.isArray(block?.meetingTypes) ? (block.meetingTypes as unknown[]) : [];
  return types.flatMap((t) => {
    const { key, label } = (t ?? {}) as { key?: unknown; label?: unknown };
    return typeof key === 'string' && typeof label === 'string' ? [{ key, label }] : [];
  });
}

/** Rôles de projet que peut citer une réunion. */
export function roleChoices(def: MethodDefinition): { key: string; label: string }[] {
  return (def.projectRoles ?? []).map((r) => ({ key: r.key, label: r.label }));
}

/** Le contrôle des présences à la fin d'une réunion est-il actif ? Absent = actif (ARB-R-30 : rien ne change pour une méthode d'avant). */
export function attendanceCheckOn(def: MethodDefinition): boolean {
  const block = (def.modules as Record<string, unknown> | undefined)?.meetings as { attendanceCheck?: unknown } | undefined;
  return block?.attendanceCheck !== false;
}

/** Écrit l'option : décochée = `false` ; recochée = option retirée (absente = active), pour que la méthode reste telle qu'avant. */
export function setAttendanceCheck(def: MethodDefinition, on: boolean): MethodDefinition {
  const modules = { ...((def.modules as Record<string, unknown> | undefined) ?? {}) };
  // Sans bloc, la configuration par défaut s'applique ; pour y écrire l'option, le bloc reprend ce type par défaut (un bloc compte au moins un type).
  const block = { ...((modules.meetings as Record<string, unknown> | undefined) ?? { meetingTypes: [DEFAULT_MEETING_TYPE] }) };
  if (on) delete block.attendanceCheck;
  else block.attendanceCheck = false;
  modules.meetings = block;
  return { ...def, modules };
}

/** Libellés du type « Réunion » que le Studio ajoute d'un clic (Demande D2 de s05). */
export const MEETING_KIND_LABEL = 'Réunion';
export const MEETING_KIND_PLURAL = 'Réunions';
/** Refus d'`addMeeting` quand aucune sorte ne porte de réunion : le seul après lequel le Studio propose d'ajouter le type. */
export const MEETING_KIND_MISSING = 'Ajoutez d’abord une sorte d’élément « réunion » pour porter les réunions attendues.';
/** Phrase dite après l'ajout du type « Réunion ». */
export const MEETING_KIND_ADDED = `Type « ${MEETING_KIND_LABEL} » ajouté au brouillon (usage « Réunion »).`;
/** Un type nommé « Réunion » existe sans l'usage : la phrase (refus d'`addMeetingKind` et écran). */
export const homonymMeetingKindText = (label: string): string => `Le type d’élément « ${label} » existe déjà : cochez son usage « Réunion » dans « Types d’éléments ».`;
/** Même libellé, sans casse ni accents (« Reunion » = « Réunion ») : la forme de comparaison du noyau. */
const sameLabel = (a: string, b: string): boolean => normalizeLabel(a) === normalizeLabel(b);

/** Un type nommé « Réunion » sans l'usage « Réunion » : le Studio n'en ajoute pas un second, il dit de cocher l'usage. */
export function homonymMeetingKind(def: MethodDefinition): ObjectTypeDef | undefined {
  return meetingKinds(def).length > 0 ? undefined : def.objectTypes.find((t) => sameLabel(t.label, MEETING_KIND_LABEL));
}

/**
 * Ajoute le type « Réunion » (usage « Réunion », pluriel « Réunions ») et son suivi « À faire », « En cours », « Terminé » : une réunion
 * est tenue quand son élément est « Terminé ». Refusé quand la méthode a déjà une sorte « réunion », ou un type nommé « Réunion ».
 */
export function addMeetingKind(def: MethodDefinition): { def: MethodDefinition; typeKey: string } | Refusal {
  if (meetingKinds(def).length > 0) return { refused: 'La méthode a déjà une sorte d’élément « réunion ».' };
  const homonym = homonymMeetingKind(def);
  if (homonym) return { refused: homonymMeetingKindText(homonym.label) };
  if (def.objectTypes.length >= METHOD_WRITE_LIMITS.kinds) return { refused: `Une méthode compte ${spaced(METHOD_WRITE_LIMITS.kinds)} types d’éléments au plus.` };
  const workflow = newWorkflow(def.workflows, `Suivi — ${MEETING_KIND_LABEL}`);
  const type: ObjectTypeDef = { ...newObjectType(def, MEETING_KIND_LABEL, workflow.key), pluralLabel: MEETING_KIND_PLURAL, traits: ['meeting'] };
  return { def: { ...def, workflows: [...def.workflows, workflow], objectTypes: [...def.objectTypes, type] }, typeKey: type.key };
}

const withMeetings = (def: MethodDefinition, meetings: ExpectedMeeting[]): MethodDefinition => ({ ...def, expectedMeetings: meetings });

export function addMeeting(def: MethodDefinition, phaseKey: string | null): { def: MethodDefinition; meetingId: string } | Refusal {
  if (phaseKey !== null && !def.phases.some((p) => p.key === phaseKey)) return { refused: 'Cette étape n’existe plus.' };
  const existing = def.expectedMeetings ?? [];
  if (existing.length >= METHOD_WRITE_LIMITS.expectedMeetings) {
    return { refused: `Une méthode compte ${spaced(METHOD_WRITE_LIMITS.expectedMeetings)} réunions attendues au plus.` };
  }
  if (meetingKinds(def).length === 0) return { refused: MEETING_KIND_MISSING };
  let n = existing.length + 1;
  while (existing.some((m) => m.label === `Réunion ${n}`)) n += 1;
  const id = newMethodElementId('meeting', methodElementIds(def));
  const entry: ExpectedMeeting = { id, label: `Réunion ${n}`, phase: phaseKey, obligation: 'optional' };
  return { def: withMeetings(def, [...existing, entry]), meetingId: id };
}

export function updateMeeting(def: MethodDefinition, id: string, patch: MeetingPatch): { def: MethodDefinition } | Refusal {
  const current = (def.expectedMeetings ?? []).find((m) => m.id === id);
  if (!current) return { refused: 'Cette réunion n’existe plus.' };
  const next: ExpectedMeeting = { ...current };
  if (patch.label !== undefined) next.label = patch.label.slice(0, LABEL_MAX);
  if (patch.objective !== undefined) {
    if (patch.objective === null || patch.objective === '') delete next.objective;
    else next.objective = patch.objective;
  }
  if (patch.meetingType !== undefined) {
    if (patch.meetingType === null) delete next.meetingType;
    else if (!meetingTypeChoices(def).some((t) => t.key === patch.meetingType)) return { refused: 'Ce type de réunion n’existe pas dans la méthode.' };
    else next.meetingType = patch.meetingType;
  }
  if (patch.roles !== undefined) {
    const known = new Set(roleChoices(def).map((r) => r.key));
    if (patch.roles.some((r) => !known.has(r))) return { refused: 'Ce rôle de projet n’existe pas dans la méthode.' };
    if (patch.roles.length === 0) delete next.roles;
    else next.roles = [...patch.roles];
  }
  if (patch.point !== undefined) {
    if (patch.point === null) delete next.point;
    else if (next.phase === null || !pointChoices(def, next.phase).some((p) => p.id === patch.point)) return { refused: 'Ce point de validation n’existe pas dans cette étape.' };
    else next.point = patch.point;
  }
  if (patch.obligation !== undefined) next.obligation = patch.obligation;
  if (patch.autoCreate === null) delete next.autoCreate;
  else if (patch.autoCreate !== undefined) next.autoCreate = patch.autoCreate;
  // ARB-I-08, étendu aux réunions (D-198) : un point « pour information » n'arrête rien ; il ne peut pas demander une réunion obligatoire.
  if (next.obligation === 'required' && next.point !== undefined && next.phase !== null) {
    const asked = pointChoices(def, next.phase).find((p) => p.id === next.point);
    if (asked?.level === 'info') {
      return { refused: `La réunion « ${next.label} » ne peut pas être obligatoire pour le point « ${asked.label} » : ce point est seulement pour information et n’arrête rien.` };
    }
  }
  return { def: withMeetings(def, (def.expectedMeetings ?? []).map((m) => (m.id === id ? next : m))) };
}

export function removeMeeting(def: MethodDefinition, id: string): { def: MethodDefinition } | Refusal {
  const rule = (def.conditionalRules ?? []).find((r) => r.then.some((e) => e.target.kind === 'meeting' && e.target.id === id));
  if (rule) return { refused: `Cette réunion est citée par la règle de la méthode « ${rule.label} » : retirez d’abord cette règle.` };
  return { def: withMeetings(def, (def.expectedMeetings ?? []).filter((m) => m.id !== id)) };
}
