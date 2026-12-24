/**
 * Classement des documents d'un projet (D-591) : dossiers dans des dossiers. Un dossier range des fiches de documents ; il ne change
 * ni le nom ni la place des fichiers. Le supprimer remonte son contenu d'un cran, rien ne se perd.
 */
import { z } from 'zod';
import { idSchema, type ModuleApi } from './common';

export const FOLDER_NAME_MAX = 80;
/** Niveaux au plus : au-delà, on ne retrouve plus rien d'un coup d'œil. */
export const FOLDER_DEPTH_MAX = 6;

export interface DocumentFolder {
  id: string;
  projectId: string;
  /** `null` : à la racine du classement. */
  parentId: string | null;
  name: string;
}

export interface DocumentShelves {
  folders: DocumentFolder[];
  /** Dossier de chaque document rangé ; un document absent est à la racine. */
  places: Record<string, string>;
}

const nameSchema = z.string().trim().min(1, 'Donnez un nom au dossier.').max(FOLDER_NAME_MAX, `Le nom d’un dossier compte au plus ${FOLDER_NAME_MAX} signes.`);

export const documentsFoldersParams = {
  'documents.shelves': z.strictObject({ projectId: idSchema }),
  'documents.createShelf': z.strictObject({ projectId: idSchema, name: nameSchema, parentId: idSchema.nullable() }),
  /** Renomme (`name`) ou déplace (`parentId`) un dossier ; un dossier n'entre jamais dans l'un des siens. */
  'documents.updateShelf': z.strictObject({ folderId: idSchema, name: nameSchema.optional(), parentId: idSchema.nullable().optional() }),
  /** Supprime le dossier seul : ses documents et ses dossiers remontent dans le dossier du dessus. */
  'documents.removeShelf': z.strictObject({ folderId: idSchema }),
  /** Range un document ; `folderId` nul : à la racine. */
  'documents.shelve': z.strictObject({ documentId: idSchema, folderId: idSchema.nullable() }),
} as const;

export interface DocumentsFoldersResults {
  'documents.shelves': DocumentShelves;
  'documents.createShelf': DocumentFolder;
  'documents.updateShelf': DocumentFolder;
  'documents.removeShelf': { moved: number };
  'documents.shelve': { folderId: string | null };
}

export type DocumentsFoldersApi = ModuleApi<typeof documentsFoldersParams, DocumentsFoldersResults>;
