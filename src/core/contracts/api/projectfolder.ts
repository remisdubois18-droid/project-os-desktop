/**
 * CONTRAT DE MODULE « projectfolder » (D-485) : dossier propre à un projet. Fiche d'identité, états et refus :
 * `src/core/contracts/project-folder.ts`. Propre au poste : jamais dans le fichier d'un projet.
 *
 * Demande A : états, contrôle d'un dossier, reprise. Le déplacement des documents (`projectfolder.move`, `projectfolder.bringBack`)
 * viendra avec la demande B : jusque-là, aucune méthode ne donne un dossier à un projet qui n'en a jamais eu.
 */
import { z } from 'zod';
import type { ProjectFolderCheck, ProjectFolderState } from '../project-folder';
import { idSchema, noParams, type ModuleApi } from './common';

const folderPath = z.string().min(1).max(4096);

export const projectfolderParams = {
  /** Où est rangé ce projet, contrôlé maintenant. Bornée dans le temps : un serveur coupé rend « injoignable ». */
  'projectfolder.state': z.strictObject({ projectId: idSchema }),
  /** Même contrôle pour tous les projets qui ont leur dossier. */
  'projectfolder.list': noParams,
  /** Dit si ce dossier peut devenir celui du projet, et ce qu'il faut savoir avant. Lecture seule ; un refus est une erreur. */
  'projectfolder.check': z.strictObject({ projectId: idSchema, folderPath }),
  /**
   * « Retrouver le dossier… » : la fiche du dossier montré est vérifiée, puis son chemin est repris. `CONFLICT` avec
   * `details.reason = 'otherWorkspace'` si un autre Espace de travail s'en sert : `takeOver` le reprend quand même, après un accord
   * explicite de la personne ; l'autre Espace de travail verra alors que le dossier n'est plus le sien. Même réponse avec
   * `reason = 'otherFolder'` quand c'est un autre dossier de ce projet que le dernier choisi.
   */
  'projectfolder.relocate': z.strictObject({ projectId: idSchema, folderPath, takeOver: z.boolean().optional() }),
  /** « Remettre la fiche » dans le dossier connu du projet, quand elle a été effacée ou renommée. Ne remplace jamais une fiche. */
  'projectfolder.restoreMarker': z.strictObject({ projectId: idSchema }),
};

export interface ProjectfolderResults {
  'projectfolder.state': ProjectFolderState;
  'projectfolder.list': ProjectFolderState[];
  'projectfolder.check': ProjectFolderCheck;
  'projectfolder.relocate': ProjectFolderState;
  'projectfolder.restoreMarker': ProjectFolderState;
}

export type ProjectfolderApi = ModuleApi<typeof projectfolderParams, ProjectfolderResults>;
