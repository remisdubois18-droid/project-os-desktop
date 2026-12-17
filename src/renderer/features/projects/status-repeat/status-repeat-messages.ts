/**
 * Phrases de l'échéance qui se répète sur une action à statuts (BAO-18, étape A). Mots simples : « action », « statut », « terminé ». Chaque promesse dit ce
 * que le code fait : l'action terminée reste telle quelle ; l'action suivante est une action neuve, au statut de départ, qui compte dans l'avancement ;
 * rien n'est créé sans le geste d'une personne, rien ne se fait application fermée.
 */
import { formatDateFr } from '../../../../core/domain/dates';
import { dueSkipped } from '../views/automation-due-messages';

export const STATUS_HELP =
  'Quand vous passez cette action à un statut terminé depuis sa fiche, l’action suivante est créée : mêmes titre, informations, étiquettes et liste à cocher (cases décochées), avec l’échéance suivante, au statut de départ. L’action terminée reste telle quelle, avec son statut, ses commentaires et son historique, et compte comme terminée dans l’avancement ; l’action suivante compte comme une action du projet. Une sous-tâche garde son élément parent (s’il a été supprimé entre-temps, l’action suivante est créée sans parent et le message le dit). L’action suivante ne reprend pas l’étape (elle prend l’étape courante du projet), les pièces jointes, les dépendances ni les commentaires. Rien n’est créé sans votre geste, et rien ne se fait application fermée.';
export const STATUS_ELSEWHERE = 'Une action passée à un statut terminé ailleurs (le tableau de réunion, un autre poste, un import) ne crée rien toute seule : ouvrez sa fiche et choisissez « Créer l’action suivante ».';
/** Bouton qui déplie les deux phrases d'aide de la section (reste de UX-N08 : aides de la fiche repliées). */
export const STATUS_HELP_TOGGLE = 'Comment marche la répétition ?';
export const STATUS_CREATE_NEXT = 'Créer l’action suivante';
export const STATUS_OFFER = 'Cette action est terminée et son échéance n’a pas encore avancé.';
export const STATUS_NO_RIGHT = 'Votre compte ne peut pas créer l’action suivante : l’échéance n’avance pas, l’action terminée reste telle quelle.';
export const STATUS_READ_ONLY = 'Cette répétition se lit seulement : le projet n’est pas modifiable ici (projet clos ou archivé, copie, action supprimée) ou votre compte ne peut pas la régler.';
export const STATUS_PAUSED_NOTE = 'Cette répétition est en pause : passer l’action à un statut terminé ne crée rien.';
export const STATUS_PROJECT_PAUSED_NOTE = 'Les automatisations du projet sont en pause : passer l’action à un statut terminé ne crée rien.';
export const STATUS_NEEDS_DATE = 'Donnez d’abord une échéance à l’action : la répétition part de cette date.';
export const STATUS_UNDO = 'Annuler';
export const STATUS_CLOSE = 'Fermer le message';
export const STATUS_UNDO_NO_RIGHT = 'Votre compte ne peut pas mettre l’action suivante à la corbeille : rien n’a été annulé.';
export const STATUS_UNDO_NEWER = 'Une action plus récente de cette série existe : annulez-la d’abord. Rien n’a été annulé.';
export const STATUS_UNDO_GONE = 'L’action suivante est déjà dans la corbeille : rien n’a été annulé.';
export const STATUS_UNDO_CHANGED = 'L’action suivante a été modifiée depuis sa création (titre, informations ou statut) : elle reste en place. Supprimez-la vous-même si vous n’en voulez pas.';
export const STATUS_UNDO_KEPT = (why: string): string => `La série est revenue sur l’action terminée, mais l’action suivante n’a pas pu aller à la corbeille (${why.replace(/[.]$/, '')}) : supprimez-la vous-même si vous n’en voulez pas.`;
export const STATUS_UNDO_NOTHING = 'Cette exécution n’a pas créé d’action suivante : rien à annuler. L’action terminée n’a pas changé.';
export const STATUS_UNDONE = 'C’est annulé : l’action suivante est dans la corbeille du projet (vous pouvez la restaurer). L’action terminée n’a pas changé.';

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

export const statusRefused = (why: string): string => `L’action suivante n’a pas été créée : ${why}`;
