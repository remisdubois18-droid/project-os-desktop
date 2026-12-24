/**
 * Textes de la frise des étapes (SM-09, §16, E05 à E07) : fonctions pures, sans écran. L'annonce de déplacement, les phrases
 * de la confirmation de retrait (ce qui cite l'étape) et le nom d'une étape neuve.
 */
import type { StepCitations } from '../../../core/studio/editing';
import { plural } from '../../../core/domain/text';

export const stepMovedMessage = (position: number, total: number): string => `Étape déplacée en position ${position} sur ${total}`;
export const stepAddedMessage = (position: number, total: number): string => `Étape ajoutée en position ${position} sur ${total}`;
export const stepDuplicatedMessage = (position: number, total: number): string => `Étape dupliquée en position ${position} sur ${total}`;
export const stepRemovedMessage = (label: string): string => `Étape « ${label} » retirée`;
export const stepRestoredMessage = (label: string): string => `Retrait annulé : étape « ${label} » remise à sa place`;
export const stepRestoredRenamedMessage = (label: string): string => `Retrait annulé : étape « ${label} » remise à sa place ; ce qui la citait avant n’y est plus rattaché`;

/** Vue simple : le nombre de points à corriger, sans message technique (le détail est dans les réglages avancés). */
export const simpleIssuesSentence = (n: number): string => (n > 1 ? `${n} points sont à corriger avant de pouvoir publier.` : '1 point est à corriger avant de pouvoir publier.');
export const defaultStepName = (count: number): string => `Étape ${count + 1}`;

export const removeStepTitle = (label: string): string => `Retirer l’étape « ${label} » ?`;
export const REMOVE_REASSURANCE = 'Les projets qui suivent une version publiée ne changent pas.';

/** « Elle est citée par 1 point de validation, 2 types d’éléments attendus et 1 élément de départ. » */
export function citationsSentence(c: StepCitations): string {
  const parts: string[] = [];
  if (c.exitPoints.length > 0) parts.push(plural(c.exitPoints.length, 'point de validation', 'points de validation'));
  if (c.expectedTypes.length > 0) parts.push(plural(c.expectedTypes.length, 'type d’éléments attendus', 'types d’éléments attendus'));
  if (c.documents && c.documents.length > 0) parts.push(plural(c.documents.length, 'document attendu', 'documents attendus'));
  if (c.meetings && c.meetings.length > 0) parts.push(plural(c.meetings.length, 'réunion attendue', 'réunions attendues'));
  if (c.starterItems.length > 0) parts.push(plural(c.starterItems.length, 'élément de départ', 'éléments de départ'));
  if (c.moduleRefs > 0) parts.push(plural(c.moduleRefs, 'autre réglage de modules', 'autres réglages de modules'));
  if (parts.length === 0) return 'Aucun point de validation, élément ni autre réglage de la méthode ne la cite.';
  const list = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`;
  return `Elle est citée par ${list}.`;
}

/** Où vont les documents et réunions attendus de l'étape retirée ; `null` : elle n'en a pas. */
export function heirSentence(c: StepCitations, heir: string | null): string | null {
  if ((c.documents?.length ?? 0) + (c.meetings?.length ?? 0) === 0) return null;
  return `Ses documents et réunions attendus ne sont pas retirés : ils passent ${heir === null ? 'à la fin du projet' : `à l’étape « ${heir} »`}.`;
}
