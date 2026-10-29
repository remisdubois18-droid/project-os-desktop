/**
 * Projet supprimé (A5, UC-37) : règle unique, sans dépendance. Un projet supprimé est un projet dont `deletedAt` est posé ;
 * son statut (actif, clôturé, archivé) ne change pas, et restaurer le rend tel qu'il était. Rien n'est effacé.
 */
import type { ProjectStatus } from '../contracts/entities';

export const PROJECT_TRASHED_PHRASE = 'Ce projet est supprimé : restaurez-le avant de le modifier.';
export const PROJECT_CLOSED_PHRASE = 'Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.';

export function isProjectTrashed(project: { deletedAt?: string | null | undefined }): boolean {
  return !!project.deletedAt;
}

/** Phrase de refus d'une écriture dans le projet, ou `null` s'il est modifiable. « Supprimé » passe avant « clôturé ou archivé ». */
export function projectWriteRefusal(project: { status: ProjectStatus; deletedAt?: string | null | undefined }): string | null {
  if (isProjectTrashed(project)) return PROJECT_TRASHED_PHRASE;
  return project.status === 'active' ? null : PROJECT_CLOSED_PHRASE;
}
