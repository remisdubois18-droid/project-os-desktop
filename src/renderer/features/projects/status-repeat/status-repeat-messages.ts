/**
 * Phrases de l'échéance qui se répète sur une action à statuts (BAO-18, étape A). Mots simples : « action », « statut », « terminé ». Chaque promesse dit ce
 * que le code fait : l'action terminée reste telle quelle ; l'action suivante est une action neuve, au statut de départ, qui compte dans l'avancement ;
 * rien n'est créé sans le geste d'une personne, rien ne se fait application fermée.
 */
import type { RepeatUnit } from '../../../../core/domain/automation-dates';
import { formatDateFr } from '../../../../core/domain/dates';
import { dueSkipped } from '../views/automation-due-messages';
import { everyText } from '../views/automation-repeat-messages';

export const STATUS_HELP =
  'Quand vous terminez cette action, l’action suivante est créée avec l’échéance suivante, au statut de départ. C’est pareil depuis sa fiche, une liste, le Kanban ou « Mon travail ». Elle reprend le titre, les informations, les étiquettes, le partage du travail entre les personnes et la liste à cocher (cases décochées). Si vous suivez cette action, vous suivez ensuite l’action suivante. L’action terminée reste telle quelle, avec son statut, ses commentaires et son historique. Elle compte comme terminée dans l’avancement ; l’action suivante compte comme une action du projet. Une sous-tâche garde son élément parent ; s’il a été supprimé, l’action suivante est créée sans parent et le message le dit. L’action suivante ne reprend pas l’étape (elle prend l’étape courante du projet), les pièces jointes, les dépendances, les commentaires, vos rappels ni la place dans votre journée. Rien n’est créé sans votre geste, et rien ne se fait application fermée.';
export const STATUS_ELSEWHERE = 'Une action terminée par une réunion ou un import ne crée rien toute seule : ouvrez sa fiche et choisissez « Créer l’action suivante ».';
/** Bouton qui déplie les deux phrases d'aide de la section (reste de UX-N08 : aides de la fiche repliées). */
export const STATUS_HELP_TOGGLE = 'Comment marche la répétition ?';
export const STATUS_CREATE_NEXT = 'Créer l’action suivante';
export const STATUS_OFFER = 'Cette action est terminée, sans action suivante.';
export const STATUS_READ_ONLY = 'Cette répétition se lit seulement : vous ne pouvez pas modifier cette action ici.';
export const STATUS_PAUSED_NOTE = 'Cette répétition est en pause : passer l’action à un statut terminé ne crée rien.';
export const STATUS_PROJECT_PAUSED_NOTE = 'Les automatismes du projet sont en pause : passer l’action à un statut terminé ne crée rien.';
export const STATUS_NEEDS_DATE = 'Donnez d’abord une échéance à l’action : la répétition part de cette date.';
export const STATUS_UNDO = 'Annuler';
export const STATUS_CLOSE = 'Fermer le message';
export const STATUS_UNDO_NEWER = 'L’action suivante reste en place : une action plus récente de cette série existe. Annulez-la d’abord.';
export const STATUS_UNDO_ALREADY = 'L’action suivante a déjà été annulée.';
export const STATUS_UNDO_CHANGED = 'L’action suivante a été modifiée depuis sa création (titre, informations ou statut) : elle reste en place. Supprimez-la vous-même si vous n’en voulez pas.';
export const STATUS_UNDO_KEPT = (why: string): string => `L’action suivante n’a pas pu aller à la corbeille (${why.replace(/[.]$/, '')}) : supprimez-la vous-même si vous n’en voulez pas.`;
export const STATUS_UNDO_NOTHING = 'Cette exécution n’a pas créé d’action suivante : rien à annuler. L’action terminée n’a pas changé.';
export const STATUS_UNDONE = 'C’est annulé : l’action suivante est dans la corbeille du projet (vous pouvez la restaurer). L’action terminée n’a pas changé.';
/** L'action suivante était revenue de la corbeille et avait été reprise (D-564) : elle ne part pas. */
export const STATUS_UNDONE_REUSED = 'C’est annulé : l’action suivante reste dans le projet, et l’action terminée porte de nouveau la répétition.';

/** « Annuler » l'action suivante seulement, dans la fiche, la notification ou « Automatisations… ». */
export const statusUndone = (out: { ok: boolean; why: string | null; trashed: boolean }): string => out.why ?? (out.trashed ? STATUS_UNDONE : STATUS_UNDONE_REUSED);

/** « Annuler » le geste qui a terminé des actions (liste, Kanban) : phrase ajoutée à la sienne, qui dit déjà que c'est annulé. */
export function nextTrashed(refs: readonly string[]): string {
  if (refs.length === 0) return '';
  if (refs.length === 1) return `L’action suivante ${refs[0]} est dans la corbeille.`;
  return `Les ${refs.length} actions suivantes sont dans la corbeille : ${refs.slice(0, 3).join(', ')}${refs.length > 3 ? '…' : '.'}`;
}

/** Le parent de l'action terminée a été refusé (supprimé…) : l'action suivante est à la racine (FINITIONS-D280 F3, BAO-18-D4). */
export const STATUS_PARENT_DROPPED = 'L’élément parent de l’action terminée n’a pas pu être repris (supprimé entre-temps) : l’action suivante est créée sans parent.';

/** Message après la création de l'action suivante. `parentDropped` : le parent n'a pas pu être repris, la phrase le dit. */
export function statusCreated(ref: string, nextDue: string, skipped: number, parentDropped = false): string {
  return `Action suivante créée : ${ref}, échéance le ${formatDateFr(nextDue)}, au statut de départ.${dueSkipped(skipped).replace('(la carte était en retard)', '(l’action était en retard)')}${parentDropped ? ` ${STATUS_PARENT_DROPPED}` : ''} L’action terminée reste telle quelle.`;
}

/**
 * Message quand la suite s'est arrêtée en route (non atomique : ce qui est créé reste, et se dit). `parentDropped` : le parent n'a pas pu être
 * repris, la phrase commune le dit (seulement si l'action suivante existe ; RESTES-D281, F3-2).
 */
export function statusPartial(ref: string | null, why: string, parentDropped = false): string {
  return ref
    ? `L’action suivante ${ref} est créée, mais pas entièrement (${why.replace(/[.]$/, '')}) : complétez-la dans sa fiche.${parentDropped ? ` ${STATUS_PARENT_DROPPED}` : ''} L’action terminée reste telle quelle.`
    : `L’action suivante n’a pas été créée (${why.replace(/[.]$/, '')}). L’action terminée reste telle quelle.`;
}

/** L'action suivante d'une avance annulée est revenue dans le projet : aucune autre n'est créée (D-564). */
export const statusReused = (ref: string): string => `L’action ${ref}, revenue dans le projet, prend la suite : aucune autre n’est créée. L’action terminée reste telle quelle.`;

export const statusRefused = (why: string): string => `L’action suivante n’a pas été créée : ${why}`;

/** Avant de supprimer un ou plusieurs éléments qui se répètent ; vide : aucun. Restauré, l'élément reprend sa répétition. */
export function deletedRepeats(repeats: readonly { unit: RepeatUnit; every: number }[]): string {
  const [one, ...others] = repeats;
  if (!one) return '';
  if (others.length > 0) return `${repeats.length} de ces éléments se répètent : une fois supprimés, aucun suivant ne sera créé.`;
  const every = everyText(one.unit, one.every);
  return `Un élément se répète (${every.charAt(0).toLowerCase()}${every.slice(1)}) : une fois supprimé, aucun suivant ne sera créé.`;
}
