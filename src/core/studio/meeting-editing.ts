/** Édition des réunions attendues dans le Studio (SM-20) : signatures seulement à ce commit (essais rouges d'abord). */
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import type { ExpectedMeeting } from '../contracts/method-v2';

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
}
type Refusal = { refused: string };
const NOT_IMPLEMENTED = 'SM-20 : non implémenté';

export function meetingsAt(_def: MethodDefinition, _phaseKey: string | null): ExpectedMeeting[] {
  throw new Error(NOT_IMPLEMENTED);
}
export function meetingKinds(_def: MethodDefinition): ObjectTypeDef[] {
  throw new Error(NOT_IMPLEMENTED);
}
export function meetingTypeChoices(_def: MethodDefinition): { key: string; label: string }[] {
  throw new Error(NOT_IMPLEMENTED);
}
export function roleChoices(_def: MethodDefinition): { key: string; label: string }[] {
  throw new Error(NOT_IMPLEMENTED);
}
export function addMeeting(_def: MethodDefinition, _phaseKey: string | null): { def: MethodDefinition; meetingId: string } | Refusal {
  throw new Error(NOT_IMPLEMENTED);
}
export function updateMeeting(_def: MethodDefinition, _id: string, _patch: MeetingPatch): { def: MethodDefinition } | Refusal {
  throw new Error(NOT_IMPLEMENTED);
}
export function removeMeeting(_def: MethodDefinition, _id: string): { def: MethodDefinition } | Refusal {
  throw new Error(NOT_IMPLEMENTED);
}
