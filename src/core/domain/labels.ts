/**
 * Étiquettes d'un projet (D2a, UC-37, UC-42) : fonctions pures, sans importation hors du noyau. Un jeu d'étiquettes par
 * projet, posées sur les cartes du tableau (plusieurs par carte). La base ne garde que la **clé** de couleur ; le nom est
 * toujours écrit, la couleur ne porte jamais le sens seule. Aucune règle ne se fonde sur une heure de ligne : l'ordre
 * d'affichage est le nom plié puis l'identifiant.
 */
import { foldText, isBlankText, plural } from './text';

/** Bornes partagées par l'écran et le service (proposées, à ratifier : 30 par projet, 10 par carte, 40 signes). */
export const LABELS_PER_PROJECT_MAX = 30;
export const LABELS_PER_CARD_MAX = 10;
export const LABEL_NAME_MAX = 40;

/** Palette fixe : jamais de couleur libre. Les couleurs de l'écran vivent dans `kanban-labels.css`, par clé. */
export const LABEL_COLORS = [
  { key: 'bleu', name: 'Bleu' },
  { key: 'vert', name: 'Vert' },
  { key: 'jaune', name: 'Jaune' },
  { key: 'orange', name: 'Orange' },
  { key: 'rouge', name: 'Rouge' },
  { key: 'violet', name: 'Violet' },
  { key: 'rose', name: 'Rose' },
  { key: 'gris', name: 'Gris' },
] as const;

export type LabelColorKey = (typeof LABEL_COLORS)[number]['key'];
export const FALLBACK_LABEL_COLOR: LabelColorKey = 'gris';

export function isLabelColor(key: string): key is LabelColorKey {
  return LABEL_COLORS.some((c) => c.key === key);
}

/** Clé affichée : une clé inconnue (palette plus récente) s'affiche en gris, jamais d'erreur. */
export function displayColor(key: string): LabelColorKey {
  return isLabelColor(key) ? key : FALLBACK_LABEL_COLOR;
}

export function labelColorName(key: string): string {
  return LABEL_COLORS.find((c) => c.key === displayColor(key))!.name;
}

export interface LabelRecord {
  id: string;
  name: string;
  color: string;
}

/** Pose d'une étiquette sur une carte : un ensemble de couples, jamais un compteur. */
export interface LabelAssignmentRecord {
  itemId: string;
  labelId: string;
}

export type LabelNameCheck = { ok: true; name: string } | { ok: false; message: string };

/**
 * Nom saisi : blancs de bord retirés, non vide, 40 signes au plus, différent (sans tenir compte de la casse ni des accents)
 * de celui des `others` (les autres étiquettes du projet, hors celle qu'on modifie).
 */
export function validateLabelName(raw: string, others: readonly { name: string }[]): LabelNameCheck {
  const name = raw.trim();
  if (isBlankText(name)) return { ok: false, message: 'Le nom de l’étiquette est obligatoire.' };
  if ([...name].length > LABEL_NAME_MAX) return { ok: false, message: `Le nom d’une étiquette tient en ${LABEL_NAME_MAX} signes au plus.` };
  const same = others.find((o) => foldText(o.name.trim()) === foldText(name));
  if (same) return { ok: false, message: `Une étiquette « ${same.name} » existe déjà : posez-la plutôt.` };
  return { ok: true, name };
}

/** `count` : étiquettes déjà créées dans le projet. */
export function validateNewLabelCount(count: number): string | null {
  return count >= LABELS_PER_PROJECT_MAX ? `Un projet porte au plus ${LABELS_PER_PROJECT_MAX} étiquettes : retirez-en une avant d’en créer une autre.` : null;
}

/** `count` : étiquettes déjà posées sur la carte. */
export function validateAttachCount(count: number): string | null {
  return count >= LABELS_PER_CARD_MAX ? `Un élément porte au plus ${LABELS_PER_CARD_MAX} étiquettes : enlevez-en une avant d’en poser une autre.` : null;
}

/** Ordre d'affichage, identique partout : nom plié (sans accents ni casse) puis identifiant. */
export function sortLabels<T extends { id: string; name: string }>(labels: readonly T[]): T[] {
  return [...labels].sort((a, b) => {
    const fa = foldText(a.name);
    const fb = foldText(b.name);
    return fa < fb ? -1 : fa > fb ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** Étiquettes d'une carte dans l'ordre d'affichage ; une pose dont l'étiquette n'existe plus est ignorée. */
export function labelsOfItem<T extends { id: string; name: string }>(labels: readonly T[], assignments: readonly LabelAssignmentRecord[], itemId: string): T[] {
  const ids = new Set(assignments.filter((a) => a.itemId === itemId).map((a) => a.labelId));
  return sortLabels(labels.filter((l) => ids.has(l.id)));
}

/** Nombre de cartes qui portent l'étiquette. */
export function cardsWithLabel(assignments: readonly LabelAssignmentRecord[], labelId: string): number {
  return new Set(assignments.filter((a) => a.labelId === labelId).map((a) => a.itemId)).size;
}

/* ------------------------------------------------------------------------------------ Phrases du Journal (résumés) */
// L'ancienne et la nouvelle valeur sont écrites dans la phrase : le Journal n'a aucun champ technique à montrer.

export function createdSummary(name: string, color: string): string {
  return `Étiquette « ${name} » (${labelColorName(color)}) créée`;
}

/** `null` : rien ne change. */
export function updatedSummary(before: { name: string; color: string }, after: { name: string; color: string }): string | null {
  const renamed = before.name !== after.name;
  const recolored = displayColor(before.color) !== displayColor(after.color) || before.color !== after.color;
  const colorText = `couleur changée de ${labelColorName(before.color)} à ${labelColorName(after.color)}`;
  if (renamed && recolored) return `Étiquette « ${before.name} » renommée « ${after.name} », ${colorText}`;
  if (renamed) return `Étiquette « ${before.name} » renommée « ${after.name} »`;
  if (recolored) return `Étiquette « ${before.name} » : ${colorText}`;
  return null;
}

export function removedSummary(name: string, cards: number): string {
  return cards > 0 ? `Étiquette « ${name} » retirée (elle était posée sur ${plural(cards, 'carte', 'cartes')})` : `Étiquette « ${name} » retirée`;
}

export function attachedSummary(ref: string, name: string): string {
  return `${ref} : étiquette « ${name} » posée`;
}

export function detachedSummary(ref: string, name: string): string {
  return `${ref} : étiquette « ${name} » enlevée`;
}
