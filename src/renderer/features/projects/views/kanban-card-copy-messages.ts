/**
 * Textes de « Copier la carte » (T5a, UC-16, UC-37) : français clair, sans jargon. L'écran dit toujours « Copier la carte » (verbe) et
 * « Carte copiée : C-14 » ; il n'emploie jamais le mot « copie » pour la carte nouvelle (ce mot désigne déjà la copie reçue d'un
 * projet et la copie de sauvegarde : P8). Chaque phrase est vraie (leçon 8) et prouvée par `t5-textes`.
 */
import { plural } from '../../../components/text';
import type { CopyFailure, CopyResult } from './card-copy-run';

export const REUSE_TITLE = 'Réutiliser cet élément';
export const COPY_BUTTON = 'Copier l’élément';
export const COPY_HELP =
  'La copie reprend le titre, les champs saisis, les étiquettes, la contrainte de date et la date limite. Les listes à cocher suivent avec leur titre, cases décochées, sans responsable ni échéance. Les commentaires, les pièces jointes, la couverture et la marque « Terminé » ne suivent pas. Ce qui dit ce qui est arrivé (accord, paiement, remise, étape faite) part vide. L’élément d’origine ne change pas.';
/** Bouton qui déplie l'explication de la section « Réutiliser cet élément » (reste de UX-N08 : aides de la fiche repliées). */
export const REUSE_HELP_TOGGLE = 'Qu’est-ce qui est repris ?';
export const COPY_DATES = 'Les dates sont reprises : changez-les si besoin.';
export const COPY_STEPS = 'Le nouvel élément commence au statut de départ.';
export const COPY_SAVE_FIRST = 'Une saisie n’est pas encore enregistrée : la copie reprend l’état enregistré.';
export const COPY_ARCHIVED = 'Cet élément est archivé : restaurez-le d’abord pour le copier.';
export const COPY_BUSY = 'Création en cours…';
export const copied = (ref: string): string => `Élément copié : ${ref}`;
export const OPEN_COPY = 'Ouvrir la copie';
export const openCopyName = (ref: string): string => `Ouvrir l’élément copié ${ref}`;
export const COPY_CLOSE = 'Fermer ce message';

/** Raison dite pour un échec : la perte de la confirmation du prêt est nommée. */
export const LENT_REASON = 'lent_confirmation_required';
export const reasonOf = (f: CopyFailure): string => (f.reason === LENT_REASON ? 'la confirmation du prêt a été retirée ou a expiré' : f.message.replace(/[.\s]+$/, ''));

/** Phrases d'une copie qui n'est pas allée jusqu'au bout (la carte existe, la phrase dit ce qui manque). */
export const createFailed = (reason: string): string => `L’élément n’a pas été copié : ${reason}. Rien n’a été écrit.`;
export const labelsMissing = (done: number, total: number, reason: string): string => `${plural(done, 'étiquette posée', 'étiquettes posées')} sur ${total} (${reason}).`;
export const entriesMissing = (done: number, total: number, reason: string): string => `${plural(done, 'case reprise', 'cases reprises')} sur ${total} (${reason}).`;
export const addedButHiddenCopy = (ref: string): string => `${ref} est masquée par le filtre actuel.`;

/** Phrase de résultat d'une copie d'une carte, à partir du résultat de la suite. */
export function copyOutcome(result: CopyResult, opts: { placementWanted: boolean; hidden: boolean }): { ok: boolean; text: string } {
  if (!result.item) {
    const f = result.failures[0];
    return { ok: false, text: createFailed(f ? reasonOf(f) : 'échec inattendu') };
  }
  const ref = result.item.ref;
  const parts: string[] = [copied(ref)];
  if (opts.placementWanted && !result.placed) parts[0] = `${copied(ref)} · la nouvelle carte n’a pas pu être mise sous la carte d’origine : elle est restée où arrivent les cartes nouvelles.`;
  const imposed = result.failures.find((x) => x.stage === 'scheduling');
  if (imposed) parts.push(`Ses dates imposées n’ont pas pu être reprises (${reasonOf(imposed)}).`);
  const labels = result.failures.find((x) => x.stage === 'labels');
  if (labels) parts.push(`Les étiquettes n’ont pas pu être posées : ${labelsMissing(result.labelsDone, result.labelsTotal, reasonOf(labels))}`);
  const entries = result.failures.find((x) => x.stage === 'entries');
  if (entries) parts.push(`Les listes à cocher ne sont pas complètes : ${entriesMissing(result.entriesDone, result.entriesTotal, reasonOf(entries))}`);
  if (opts.hidden) parts.push(addedButHiddenCopy(ref));
  return { ok: result.failures.length === 0 || (result.failures.every((x) => x.stage === 'place') && !opts.placementWanted), text: parts.join(' ') };
}

