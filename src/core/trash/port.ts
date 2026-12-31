/**
 * Port du module `trash` (D-379, D-469) : l'effacement définitif d'un projet, réutilisé par la règle de conservation. **Un seul
 * mécanisme d'effacement** : l'appelant décide *quand* un projet part, jamais *comment*. Service interne de la session, hors de l'API.
 */
import type { ProjectPurgeResult } from './index';

export const TRASH_PORT = 'trash.port';

export interface ProjectEraseOptions {
  /** Phrase de la trace au Journal : nature et règle, jamais un nom ni un titre. */
  summary: string;
  /**
   * Appelé dans la même transaction, une fois les lignes effacées ; ce qu'il rend s'ajoute à la trace. Une erreur annule tout. `purgeId` :
   * identifiant de l'effacement, pour le jeton d'un événement qui perd son contenu (`PurgedEventData`).
   */
  afterRows?: (purgeId: string) => Record<string, unknown>;
  /** Le contenu vit déjà sous d'autres identifiants (D-548) : ce que le reste du Journal dit de ce projet y reste. */
  movedAside?: boolean;
  /** Le projet vit toujours ailleurs : ce que les autres projets d'ici en disent reste, sinon ils passeraient pour changés. */
  copyOnly?: boolean;
}

export interface TrashPort {
  /** Efface un projet **clôturé ou archivé** ; tout ou rien. Refusé pour un projet en cours, un projet prêté, ou pendant un lot. */
  eraseClosedProject(projectId: string, options: ProjectEraseOptions): ProjectPurgeResult;
  /**
   * Effacements décidés sur un autre ordinateur de l'équipe (D-532), dans la transaction ouverte de l'appelant. Les fichiers sont seulement notés :
   * `removeNotedFiles` les retire une fois la transaction validée.
   */
  lift(): () => void;
  eraseReceivedProject(projectId: string, purgeId: string): void;
  /** Copie d'un projet partagé retirée de cet ordinateur seulement (D-548) : mêmes conditions que `eraseReceivedProject`. `movedAside` : voir `ProjectEraseOptions`. */
  eraseCopy(projectId: string, purgeId: string, movedAside: boolean): void;
  /** Ce que les modules gardent pour ces objets, dont les données propres au poste. Protections levées (`lift`) exigées. */
  dropReceived(kind: 'item' | 'survey', projectId: string, purgeId: string, ids: readonly string[]): void;
  removeNotedFiles(): void;
  /**
   * Lignes en ajout seul d'un projet en cours, retirées à la demande (D-1431) : `remove` s'exécute protections levées, et le Journal perd le
   * contenu des lignes qui citent `ids`. `summary`, sans rien de l'effacé, est la trace du projet. Une transaction : tout ou rien. Refusé hors
   * d'un projet modifiable.
   */
  eraseRows(projectId: string, ids: readonly string[], summary: string, remove: () => void): void;
}
