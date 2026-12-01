/**
 * Supprimer un projet (A5, UC-37) : fonctions pures et phrases de l'écran. Rien n'est effacé : un projet supprimé sort des
 * listes et ne se modifie plus, il se retrouve dans « Projets », rubrique « Supprimés », et se restaure en un clic.
 * Tous les mots de l'écran sont ici : une décision de vocabulaire (ORCH, D-64 (1)) ne change que ce fichier.
 */
import type { Project, ProjectStatus, ProjectSummary } from '../../../core/contracts/entities';
import { plural } from '../../components/text';
import { formatDateTime } from '../../components/ui';

export const DELETE_SECTION_TITLE = 'Supprimer ce projet';
export const DELETE_SECTION_INTRO = 'Le projet disparaît de vos listes, sans rien effacer. Vous pouvez le restaurer à tout moment.';
export const TRASHED_LIST_TITLE = 'Projets supprimés';
export const TRASHED_EMPTY = 'Aucun projet supprimé.';
export const NO_DELETE_PROJECT_RIGHT = 'Vous n’avez pas le droit de supprimer ce projet.';
export const NO_RESTORE_PROJECT_RIGHT = 'Votre compte ne peut pas restaurer ce projet.';

export const STATUS_WORD: Record<ProjectStatus, string> = { active: 'Actif', closed: 'Clôturé', archived: 'Archivé' };

/** Puce de la page « Projets » (affichée seulement si au moins un projet est supprimé). */
export function trashedChipLabel(count: number): string {
  return `Supprimés (${count})`;
}

export function projectDeletedMessage(name: string): string {
  return `« ${name} » a été supprimé. Rien n’est effacé : retrouvez-le dans « Projets », rubrique « Supprimés ».`;
}

export function projectRestoredMessage(name: string): string {
  return `« ${name} » a été restauré : il revient dans vos projets.`;
}

export function deleteDialogTitle(name: string): string {
  return `Supprimer le projet « ${name} » ?`;
}

/**
 * Nombre d'éléments dit par l'en-tête d'un projet et par la fenêtre de suppression (EQUIPE-DROITS, relance 1 de 1b, décision (f)) :
 * « N éléments » seulement pour un compte qui lit chaque élément du projet (`readsEach`, aide commune `readsEachItem`) ; sinon
 * « N éléments que vous lisez » — la liste ne rend que ce que le compte lit, le nombre n'est jamais présenté comme celui du projet.
 * `none` : mot pour zéro (« Aucun élément » en en-tête, « aucun élément » dans une phrase).
 */
export function readItemCountLabel(count: number, readsEach: boolean, none = 'Aucun élément'): string {
  return readsEach ? plural(count, 'élément', 'éléments', none) : plural(count, 'élément que vous lisez', 'éléments que vous lisez', `${none} que vous lisez`);
}

/** Corps de la fenêtre de confirmation : ce qui disparaît, ce qui reste, la capture audio, comment restaurer. `readsEach` : voir `readItemCountLabel`. */
export function deleteDialogLines(project: Pick<Project, 'name' | 'status'>, itemCount: number, readsEach = true): string[] {
  const lines = [
    'Le projet disparaît de vos listes, de « Mon travail », des rappels, du portefeuille, des réunions et des enregistrements listés. Il ne peut plus être modifié tant qu’il est supprimé.',
    `Rien n’est effacé : ${readItemCountLabel(itemCount, readsEach, 'aucun élément')}, l’historique, les documents du dossier partagé, les enregistrements et les transcriptions, et les sauvegardes restent tels quels. Il n’existe pas de suppression définitive.`,
    'Une capture audio en cours doit être arrêtée avant, ou après la restauration du projet.',
  ];
  if (project.status !== 'active') lines.push(`Le projet ${project.status === 'closed' ? 'clôturé' : 'archivé'} garde son statut : restauré, il le retrouve.`);
  lines.push('Pour le restaurer : « Projets », puis « Supprimés », puis « Restaurer ».');
  return lines;
}

export function trashedNoticeTitle(name: string): string {
  return `« ${name} » est supprimé`;
}

/** Date et personne de la suppression ; `updatedBy`/`deletedAt` sont ceux de la suppression (le projet ne bouge plus ensuite). */
export function trashedNoticeBody(project: { deletedAt?: string | undefined; updatedBy: string }): string {
  const when = project.deletedAt ? ` le ${formatDateTime(project.deletedAt)}` : '';
  return `Supprimé${when} par ${project.updatedBy}. Rien n’a été effacé : son contenu et son historique sont conservés.`;
}

/** Projets supprimés à lister : le plus récemment supprimé d'abord, puis le nom (français), puis l'identifiant ; copies ignorées. */
export function trashedProjects<T extends Pick<ProjectSummary, 'id' | 'name' | 'deletedAt' | 'copy'>>(list: readonly T[]): T[] {
  return list
    .filter((p) => p.deletedAt && !p.copy)
    .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '') || a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id));
}
