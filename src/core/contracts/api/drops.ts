/**
 * CONTRAT DE MODULE « drops » (D-930, D-931 ; UC-16, UC-25, UC-30) : fichiers et courriels glissés dans l'application. L'écran donne les octets
 * que la personne a déposés, jamais un chemin : le contrôle des chemins de fichiers (`path-access.ts`) n'a donc rien à laisser passer de
 * plus. Aucune table : le fichier entre par la méthode de l'endroit où il va, avec ses droits, ses bornes et sa trace.
 */
import { z } from 'zod';
import { DROPPED_FILE_MAX_BYTES, DROPPED_TOO_BIG, type DroppedFile } from '../../documents/dropped';
import type { FileText } from '../../documents/file-text';
import { RECEIVED_FILES_MAX } from '../../connectors/mail/received';
import { idSchema, type ModuleApi } from './common';

const file = {
  /** Nom du fichier déposé, jamais un chemin. */
  name: z.string().min(1).max(1000),
  bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength <= DROPPED_FILE_MAX_BYTES, DROPPED_TOO_BIG),
};

export const dropParams = {
  /** Nom sûr, refus éventuel, et contenu d'un courriel (`.eml`, `.msg`). N'écrit rien. */
  'drop.read': z.strictObject(file),
  /** Courriel joint à ce courriel, à lire à son tour (D-1398). N'écrit rien. */
  'drop.inside': z.strictObject({ ...file, piece: z.number().int().min(0).max(RECEIVED_FILES_MAX - 1) }),
  /** Texte d'un fichier Word, PDF, courriel… (`FILE_TEXT_EXTENSIONS`), à relire avant de le confier à un assistant (D-1570). N'écrit ni n'envoie rien. */
  'drop.text': z.strictObject(file),
  /** Fait entrer le fichier, ou la pièce `piece` de ce courriel : nouveau document, pièce d'un élément ou pièce d'une réunion. */
  'drop.place': z.strictObject({
    ...file,
    piece: z.number().int().min(0).max(RECEIVED_FILES_MAX - 1).optional(),
    into: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('document'), projectId: idSchema, typeKey: z.string().min(1).max(80), title: z.string().trim().min(1).max(500) }),
      z.strictObject({ kind: z.literal('item'), itemId: idSchema }),
      z.strictObject({ kind: z.literal('meeting'), meetingId: idSchema }),
    ]),
  }),
};

export interface DropPlaced {
  fileName: string;
  /** Document créé ; `null` pour une pièce jointe. */
  document: { id: string; ref: string } | null;
  /** D-1430 : photo dont le lieu de la prise de vue a été retiré. Absent sinon. */
  placeRemoved?: true;
}

export interface DropResults {
  'drop.read': DroppedFile;
  'drop.inside': { fileName: string; bytes: Uint8Array };
  'drop.text': FileText;
  'drop.place': DropPlaced;
}

export type DropApi = ModuleApi<typeof dropParams, DropResults>;
