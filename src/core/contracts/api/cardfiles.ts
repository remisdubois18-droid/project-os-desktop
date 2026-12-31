/**
 * CONTRAT DE MODULE « cardfiles » — responsable : chantier D2B (pièces jointes d'une carte ; UC-37, UC-42 ; UC-16 en partie : le
 * compteur du tableau). Les méthodes de ce module sont préfixées par `cardfile.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - une table propre répliquée (`card_files`, portée projet) et des fichiers gérés par code de contrôle (comme les pièces jointes
 *   d'une réunion) ; `Item` et `items.*` ne changent pas ;
 * - `cardfile.add` a deux formes d'une même méthode : `sourcePath` (fichier de ce poste, jamais captée ni transportée : le contenu
 *   est déposé dans le magasin de l'espace puis la forme `fileRef` est appelée) et `fileRef` + `projectId` (forme transportée et
 *   rejouée) ; le chemin du fichier est **dérivé** (`files/cards/<carte>/<pièce>-<nom>`), jamais reçu ;
 * - `copyOf` (D-681) recopie une pièce du même projet depuis le contenu gardé par l'espace ; refusé (`CONFLICT`) si le fichier posé a changé depuis ;
 * - jamais un programme (liste unique de `core/documents/program-files.ts`) ; pas de pièce sur une réunion ni un document ;
 * - chaque méthode d'écriture rend la liste à jour des pièces de la carte ; `cardfile.counts` rend le décompte par carte d'un projet.
 */
import { z } from 'zod';
import type { AttachmentRefusal } from '../../domain/team-files';
import type { Timestamp } from '../entities';
import { fileRefSchema } from '../capture';
import { idSchema, noParams, type ModuleApi } from './common';
import type { AwaitedState } from './documents-versions';

/** État du fichier sur ce poste, relevé à chaque lecture (jamais stocké). */
export type CardFileState = 'available' | 'modified' | 'missing' | 'inaccessible';

export interface CardFile {
  id: string;
  itemId: string;
  fileName: string;
  size: number;
  addedAt: Timestamp;
  addedBy: string;
  state: CardFileState;
  /** D-538 : fichier que l'équipe n'a pas encore apporté, ou qui ne se pose pas ici. Absents sinon. */
  awaited?: AwaitedState;
  refused?: AttachmentRefusal;
  /** Le contenu joint est au magasin de ce poste (faux : la pièce n'est pas encore arrivée). */
  contentHere: boolean;
  /** Fichier à nom de programme (arrivé d'un autre poste) : jamais ouvert. */
  program: boolean;
  /** Chemin à ouvrir ; `null` pour un programme ou une ligne dont le chemin n'est pas celui attendu. */
  absolutePath: string | null;
}

export interface CardFileList {
  itemId: string;
  files: CardFile[];
  /** D-1430 : la pièce qui vient d'être ajoutée est une photo dont le lieu de la prise de vue a été retiré. Absent sinon. */
  placeRemoved?: true;
}

export interface CardFileCounts {
  projectId: string;
  /** Pièces par carte ; une carte sans pièce est absente. */
  counts: Record<string, number>;
}

export interface CardFileImage {
  id: string;
  imageType: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
  dataBase64: string;
}

export const cardfileParams = {
  'cardfile.list': z.strictObject({ itemId: idSchema }),
  'cardfile.add': z.strictObject({
    itemId: idSchema,
    sourcePath: z.string().min(1).max(4096).optional(),
    fileRef: fileRefSchema.optional(),
    projectId: idSchema.optional(),
    /** D-681 : pièce d'un autre élément du même projet, dont le contenu enregistré est recopié ici sous le même nom. */
    copyOf: idSchema.optional(),
  }),
  /** `unchanged` (D-681) : refusé (`CONFLICT`) si le fichier posé n'est plus celui qui a été enregistré ; un travail fait dessus ne s'efface pas. */
  'cardfile.remove': z.strictObject({ id: idSchema, unchanged: z.literal(true).optional() }),
  'cardfile.counts': z.strictObject({ projectId: idSchema }),
  /** D-552 : octets vérifiés d'une image jointe (PNG, JPEG, GIF ou WebP, 5 Mo au plus), pour la montrer en couverture. */
  'cardfile.image': z.strictObject({ id: idSchema }),
  /** D-1430 : une photo jointe garde-t-elle le lieu de la prise de vue ? Réglage de ce poste, non par défaut. */
  'cardfile.photoPlace': noParams,
  'cardfile.setPhotoPlace': z.strictObject({ keep: z.boolean() }),
};

export interface CardFileResults {
  'cardfile.list': CardFileList;
  'cardfile.add': CardFileList;
  'cardfile.remove': CardFileList;
  'cardfile.counts': CardFileCounts;
  'cardfile.image': CardFileImage;
  'cardfile.photoPlace': { keep: boolean };
  'cardfile.setPhotoPlace': { keep: boolean };
}

export type CardFileApi = ModuleApi<typeof cardfileParams, CardFileResults>;
