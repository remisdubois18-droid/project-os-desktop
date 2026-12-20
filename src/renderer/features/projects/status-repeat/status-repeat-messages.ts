/**
 * Phrases de l'échéance qui se répète sur une tâche à statuts (BAO-18, étape A). Mots simples : « tâche », « statut », « terminé ». Chaque promesse dit ce
 * que le code fait : l'action terminée reste telle quelle ; l'action suivante est une tâche neuve, au statut de départ, qui compte dans l'avancement ;
 * rien n'est créé sans le geste d'une personne, rien ne se fait application fermée.
 */
import { formatDateFr } from '../../../../core/domain/dates';
import { dueSkipped } from '../views/automation-due-messages';

export const STATUS_HELP =
  'Quand vous passez cette tâche à un statut terminé depuis sa fiche, la tâche suivante est créée : mêmes titre, informations, étiquettes et liste à cocher (cases décochées), avec l’échéance suivante, au statut de départ. La tâche terminée reste telle quelle, avec son statut, ses commentaires et son historique, et compte comme terminée dans l’avancement ; la tâche suivante compte comme une tâche du projet. Une sous-tâche garde son élément parent. S’il a été supprimé entre-temps, la tâche suivante est créée sans parent et le message le dit. La tâche suivante ne reprend pas l’étape (elle prend l’étape courante du projet), les pièces jointes, les dépendances ni les commentaires. Rien n’est créé sans votre geste, et rien ne se fait application fermée.';
export const STATUS_ELSEWHERE = 'Une tâche passée à un statut terminé ailleurs (le tableau de réunion, un import) ne crée rien toute seule : ouvrez sa fiche et choisissez « Créer la tâche suivante ».';
/** Bouton qui déplie les deux phrases d'aide de la section (reste de UX-N08 : aides de la fiche repliées). */
export const STATUS_HELP_TOGGLE = 'Comment marche la répétition ?';
export const STATUS_CREATE_NEXT = 'Créer la tâche suivante';
export const STATUS_OFFER = 'Cette tâche est terminée et son échéance n’a pas encore avancé.';
export const STATUS_NO_RIGHT = 'Votre compte ne peut pas créer la tâche suivante : l’échéance n’avance pas, la tâche terminée reste telle quelle.';
export const STATUS_READ_ONLY = 'Cette répétition se lit seulement : le projet n’est pas modifiable ici (projet clos ou archivé, copie, tâche supprimée) ou votre compte ne peut pas la régler.';
export const STATUS_PAUSED_NOTE = 'Cette répétition est en pause : passer la tâche à un statut terminé ne crée rien.';
export const STATUS_PROJECT_PAUSED_NOTE = 'Les automatisations du projet sont en pause : passer la tâche à un statut terminé ne crée rien.';
export const STATUS_NEEDS_DATE = 'Donnez d’abord une échéance à la tâche : la répétition part de cette date.';
export const STATUS_UNDO = 'Annuler';
export const STATUS_CLOSE = 'Fermer le message';
export const STATUS_UNDO_NO_RIGHT = 'Votre compte ne peut pas mettre la tâche suivante à la corbeille : rien n’a été annulé.';
export const STATUS_UNDO_NEWER = 'Une tâche plus récente de cette série existe : annulez-la d’abord. Rien n’a été annulé.';
export const STATUS_UNDO_GONE = 'La tâche suivante est déjà dans la corbeille : rien n’a été annulé.';
export const STATUS_UNDO_CHANGED = 'La tâche suivante a été modifiée depuis sa création (titre, informations ou statut) : elle reste en place. Supprimez-la vous-même si vous n’en voulez pas.';
export const STATUS_UNDO_KEPT = (why: string): string => `La série est revenue sur la tâche terminée, mais la tâche suivante n’a pas pu aller à la corbeille (${why.replace(/[.]$/, '')}) : supprimez-la vous-même si vous n’en voulez pas.`;
export const STATUS_UNDO_NOTHING = 'Cette exécution n’a pas créé de tâche suivante : rien à annuler. La tâche terminée n’a pas changé.';
export const STATUS_UNDONE = 'C’est annulé : la tâche suivante est dans la corbeille du projet (vous pouvez la restaurer). La tâche terminée n’a pas changé.';

/** Le parent de l'action terminée a été refusé (supprimé…) : l'action suivante est à la racine (FINITIONS-D280 F3, BAO-18-D4). */
export const STATUS_PARENT_DROPPED = 'L’élément parent de la tâche terminée n’a pas pu être repris (supprimé entre-temps) : la tâche suivante est créée sans parent.';

/** Message après la création de l'action suivante. `parentDropped` : le parent n'a pas pu être repris, la phrase le dit. */
export function statusCreated(ref: string, nextDue: string, skipped: number, parentDropped = false): string {
  return `Tâche suivante créée : ${ref}, échéance le ${formatDateFr(nextDue)}, au statut de départ.${dueSkipped(skipped).replace('(la carte était en retard)', '(la tâche était en retard)')}${parentDropped ? ` ${STATUS_PARENT_DROPPED}` : ''} La tâche terminée reste telle quelle.`;
}

/**
 * Message quand la suite s'est arrêtée en route (non atomique : ce qui est créé reste, et se dit). `parentDropped` : le parent n'a pas pu être
 * repris, la phrase commune le dit (seulement si l'action suivante existe ; RESTES-D281, F3-2).
 */
export function statusPartial(ref: string | null, why: string, parentDropped = false): string {
  return ref
    ? `La tâche suivante ${ref} est créée, mais pas entièrement (${why.replace(/[.]$/, '')}) : complétez-la dans sa fiche.${parentDropped ? ` ${STATUS_PARENT_DROPPED}` : ''} La tâche terminée reste telle quelle.`
    : `La tâche suivante n’a pas été créée (${why.replace(/[.]$/, '')}). La tâche terminée reste telle quelle.`;
}

export const statusRefused = (why: string): string => `La tâche suivante n’a pas été créée : ${why}`;
