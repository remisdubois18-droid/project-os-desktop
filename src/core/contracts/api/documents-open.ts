/**
 * Contrat de l'ouverture d'un fichier par le logiciel du poste, module `documents` (audit du 16/12/2026, D-377 ; lot G3 de
 * l'audit du 17/12/2026, D-390). Branché dans `documents.ts` par trois lignes (import, `...documentsOpenParams`,
 * `extends DocumentsOpenResults`). Lectures : aucune donnée de l'espace n'est écrite, appels non captés.
 */
import { z } from 'zod';
import type { DocumentDetail } from './documents';
import { idSchema } from './common';

/** Ce que l'écran doit savoir avant de confier un fichier au système (SEC-N17). */
export interface OpenPreparation {
  /** Marque « venu d'Internet » posée (Windows) : Word, Excel et PowerPoint ouvriront le fichier en mode protégé. */
  protectedView: boolean;
  /** Macros, liaisons, ressources chargées à l'ouverture : avis avant l'ouverture s'il y en a. */
  activeContent: string[];
}

export interface WorkingCopyPlace {
  /** Le projet a son dossier (D-485) et la copie de travail y est : absente, elle se retrouve ou se recrée sur demande. */
  inProjectFolder?: boolean;
}

export interface OpenedDocument {
  documentId: string;
  /** Vide : le logiciel ne dit pas qui. */
  names: string[];
  /** Dans un logiciel du poste (Word, Excel, LibreOffice), ou en cours de modification dans Project OS. */
  where: 'program' | 'here';
}

export const documentsOpenParams = {
  /** Prépare l'ouverture : copie de travail (modifiable) ou fichier d'une version (lecture seule). */
  'documents.pathToOpen': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /** D-538 : documents d'un projet partagé que quelqu'un d'autre a ouverts en ce moment. Un avis, jamais un verrou. */
  'documents.opened': z.strictObject({ projectId: idSchema }),
  /** Recrée, dans le dossier du projet, le fichier d'un document qui y a été effacé (depuis sa dernière version). */
  'documents.recreateWorkingCopy': z.strictObject({ documentId: idSchema }),
  /**
   * Prépare l'ouverture d'une pièce reçue (pièce d'une carte, pièce jointe d'une réunion ou de sa copie invitée, fichier des
   * diapositives) : fichier de l'espace ouvert seulement (refus sinon). Une pièce n'étant jamais produite par Project OS, la
   * marque « venu d'Internet » est posée (Windows) ; le contenu actif est rendu pour l'avis. Le fichier d'un modèle importé sur ce
   * poste n'a ni marque ni avis : le service sait d'où il vient, l'écran ne le dit pas.
   */
  'documents.prepareFileOpen': z.strictObject({ path: z.string().min(1).max(4096) }),
};

export interface DocumentsOpenResults {
  'documents.pathToOpen': OpenPreparation & { path: string; readOnly: boolean };
  'documents.opened': OpenedDocument[];
  'documents.recreateWorkingCopy': DocumentDetail;
  /** `path` : le fichier à confier au système. Un contenu gardé chiffré (D-500) y est une copie en clair, prête à ouvrir. */
  'documents.prepareFileOpen': OpenPreparation & { path: string };
}
