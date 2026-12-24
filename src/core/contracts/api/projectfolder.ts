/**
 * CONTRAT DE MODULE « projectfolder » (D-485) : dossier propre à un projet. Fiche d'identité, états et refus :
 * `src/core/contracts/project-folder.ts`. Propre au poste : jamais dans le fichier d'un projet.
 *
 * Un déplacement copie, contrôle, puis bascule d'un seul coup. Une erreur ou un arrêt avant la bascule le laisse commencé
 * (`ProjectFolderState.move`) : `resume` le reprend, `cancel` retire les copies.
 */
import { z } from 'zod';
import type { ProjectFolderCheck, ProjectFolderFileIssue, ProjectFolderState } from '../project-folder';
import { idSchema, noParams, type ModuleApi } from './common';

const folderPath = z.string().min(1).max(4096);

export const projectfolderParams = {
  /** Où est rangé ce projet, contrôlé maintenant. Bornée dans le temps : un serveur coupé rend « injoignable ». */
  'projectfolder.state': z.strictObject({
    projectId: idSchema,
    /** « Réessayer » : essaie aussi d'écrire dans le dossier. Sans lui, le dernier essai connu est repris. */
    retry: z.boolean().optional(),
  }),
  /** Même contrôle pour tous les projets qui ont leur dossier, sans essai d'écriture. */
  'projectfolder.list': noParams,
  /** Fichiers du dossier qui demandent un geste : introuvables, ou deux contenus pour un même document. */
  'projectfolder.issues': z.strictObject({ projectId: idSchema }),
  /** Dit si ce dossier peut devenir celui du projet, et ce qu'il faut savoir avant. Lecture seule ; un refus est une erreur. */
  'projectfolder.check': z.strictObject({ projectId: idSchema, folderPath }),
  /** « Choisir le dossier de ce projet… » : prépare le dossier et y déplace les fichiers du projet. */
  'projectfolder.move': z.strictObject({ projectId: idSchema, folderPath }),
  /** « Ramener dans l'Espace de travail » : le chemin inverse. Refusé si un fichier est introuvable ou ouvert. */
  'projectfolder.bringBack': z.strictObject({ projectId: idSchema }),
  'projectfolder.resume': z.strictObject({ projectId: idSchema }),
  /** Avant la bascule : retire les copies faites. Après : cesse de vouloir ranger les anciens fichiers. */
  'projectfolder.cancel': z.strictObject({ projectId: idSchema }),
  /** « Retrouver le fichier… » d'un document ou d'une pièce jointe (`fileId`) renommé ou déplacé dans l'Explorateur. */
  'projectfolder.findFile': z.strictObject({ fileId: idSchema, filePath: z.string().min(1).max(4096) }),
  /** La personne a comparé les deux contenus d'un fichier. Aucun n'est touché. */
  'projectfolder.settle': z.strictObject({ fileId: idSchema }),
  /** Remet dans le dossier une pièce jointe effacée, depuis son contenu gardé dans l'Espace de travail. */
  'projectfolder.recreateAttachment': z.strictObject({ fileId: idSchema }),
  /**
   * « Retrouver le dossier… » : la fiche du dossier montré est vérifiée, puis son chemin est repris. `CONFLICT` avec
   * `details.reason = 'otherWorkspace'` si un autre Espace de travail s'en sert : `takeOver` le reprend quand même, après un accord
   * explicite de la personne ; l'autre Espace de travail verra alors que le dossier n'est plus le sien. Même réponse avec
   * `reason = 'otherFolder'` quand c'est un autre dossier de ce projet que le dernier choisi.
   */
  'projectfolder.relocate': z.strictObject({ projectId: idSchema, folderPath, takeOver: z.boolean().optional(), change: z.boolean().optional() }),
  /** « Utiliser ce dossier » : accepte sur ce poste le dossier déjà écrit dans la base (choisi sur un autre ordinateur), puis le contrôle. */
  'projectfolder.accept': z.strictObject({ projectId: idSchema }),
  /** « Remettre la fiche » dans le dossier connu du projet, quand elle a été effacée ou renommée. Ne remplace jamais une fiche. */
  'projectfolder.restoreMarker': z.strictObject({ projectId: idSchema }),
  /**
   * Dossier perdu : le projet revient dans l'Espace de travail, chaque document repart de sa dernière version enregistrée. Refusé tant
   * que le dossier se lit (« Ramener » garde alors tout). Rien n'est touché dans le dossier.
   */
  'projectfolder.recover': z.strictObject({ projectId: idSchema }),
};

export interface ProjectfolderResults {
  'projectfolder.state': ProjectFolderState;
  'projectfolder.list': ProjectFolderState[];
  'projectfolder.issues': ProjectFolderFileIssue[];
  'projectfolder.check': ProjectFolderCheck;
  'projectfolder.move': ProjectFolderState;
  'projectfolder.bringBack': ProjectFolderState;
  'projectfolder.resume': ProjectFolderState;
  /** `message` : ce qui n'a pas pu être retiré. */
  'projectfolder.cancel': { state: ProjectFolderState; message: string | null };
  'projectfolder.findFile': { fileName: string };
  'projectfolder.settle': { settled: true };
  'projectfolder.recreateAttachment': { fileName: string };
  'projectfolder.relocate': ProjectFolderState;
  'projectfolder.accept': ProjectFolderState;
  'projectfolder.restoreMarker': ProjectFolderState;
  'projectfolder.recover': ProjectFolderState;
}

export type ProjectfolderApi = ModuleApi<typeof projectfolderParams, ProjectfolderResults>;
