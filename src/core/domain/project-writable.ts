/**
 * Signal unique « modifiable » d'un projet pour l'écran (F3D, UC-42 partiel ; C5) : le statut ne suffit plus, car une copie
 * **rendue** (D-132 (4)) reste « active » mais ne se modifie plus. Noyau pur : le service remplit `handedBack` (une fois par
 * appel de `projects.list` / `projects.get`), l'écran ne lit rien de plus. On n'ajoute **pas** « pas supprimé » : le cas supprimé
 * est traité à part (A5).
 */
import type { Project } from '../contracts/entities';
import { handedBackBannerText } from './relay-text';

type WritableInput = Pick<Project, 'status'> & { copy?: true | undefined; handedBack?: Project['handedBack'] | undefined };

/** Vrai si les gestes d'écriture du projet sont offerts : statut actif, pas une copie partielle, pas une copie rendue. */
export function projectWritable(project: WritableInput): boolean {
  return project.status === 'active' && project.copy !== true && project.handedBack === undefined;
}

/** Phrase de la copie rendue (sans pronom), `null` pour tout autre projet. */
export function readOnlyNote(project: Pick<Project, 'status'> & { handedBack?: Project['handedBack'] | undefined }): string | null {
  return project.handedBack === undefined ? null : handedBackBannerText({ counterpartName: project.handedBack.to ?? 'une autre personne', handedBackAt: project.handedBack.at });
}

/**
 * Phrase de la fiche d'un élément ouverte en consultation (audit du 2026-12-16, FUN-N28) : pourquoi rien ne s'y modifie et comment
 * reprendre la main ; `null` pour un projet modifiable.
 */
export function projectReadOnlyReason(project: WritableInput): string | null {
  if (projectWritable(project)) return null;
  const handed = readOnlyNote(project);
  if (handed) return handed;
  if (project.status === 'closed') return 'Ce projet est clôturé : il est consultable mais plus modifiable. Pour le modifier, rouvrez-le depuis sa « Fiche projet » (« Rouvrir le projet… »).';
  if (project.status === 'archived') return 'Ce projet est archivé : il est consultable mais plus modifiable. Sortez-le des archives puis rouvrez-le depuis sa « Fiche projet » pour le modifier.';
  return 'Ce projet est en lecture : il est consultable mais plus modifiable.';
}
