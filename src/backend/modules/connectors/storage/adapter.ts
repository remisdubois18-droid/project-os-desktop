/**
 * Ce qu'un emplacement de documents hors du poste offre au service de dépôt et de reprise (`service.ts`) : Google Drive
 * (`google/drive-store.ts`) ou dossier WebDAV (`webdav-folders.ts`). L'emplacement seul parle au réseau ; le service porte
 * l'accord, les contrôles et la trace.
 */
import type { StoragePlaces } from '../../../../core/contracts/api/connectors-google';
import type { StorageEntry, StorageExportFormat } from '../../../../core/connectors/storage/files';
import { PosError } from '../../../../core/contracts/errors';

export interface AdapterFolder {
  /** Identifiant réel du dossier. */
  id: string;
  name: string;
  parentId: string | null;
  depositable: boolean;
  entries: StorageEntry[];
  problems: string[];
}

export interface StorageAdapter {
  /** Nom écrit dans l'historique (« Google Drive », « Dossier WebDAV »). */
  label: string;
  /** Serveur, montré dans l'aperçu. */
  destination: string;
  /** Compte, montré dans l'aperçu. */
  from: string;
  /** Tout ce qui, changé, rend l'aperçu caduc. */
  identity: readonly unknown[];
  places(): Promise<StoragePlaces>;
  folder(placeId: string, folderId: string): Promise<AdapterFolder>;
  /** Dossier de dépôt relu, et nom déjà pris ou non. */
  target(placeId: string, folderId: string, fileName: string): Promise<{ folderId: string; folderName: string; nameTaken: boolean }>;
  /** Dépôt, sans jamais remplacer. `StorageOutcomeUnknown` : la demande a pu aboutir. Toute autre erreur : rien n'a été déposé. */
  put(placeId: string, folderId: string, fileName: string, bytes: Uint8Array): Promise<{ itemId: string | null; webUrl: string | null; warning: string | null }>;
  read(placeId: string, itemId: string, format: StorageExportFormat | undefined): Promise<{ name: string; bytes: Uint8Array }>;
  /** Masque les secrets de ce compte. */
  scrub(message: string): string;
}

/** Dépôt coupé, ou en erreur côté serveur : le fichier y est peut-être. */
export class StorageOutcomeUnknown extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageOutcomeUnknown';
  }
}

export const nameTakenError = (fileName: string): PosError =>
  new PosError('CONFLICT', `Un fichier « ${fileName} » existe déjà dans ce dossier : il n’est jamais remplacé. Choisissez un autre nom ou un autre dossier. Rien n’a été envoyé.`);

export const tooBig = (size: number, max: number, what: string): PosError =>
  new PosError('VALIDATION', `Fichier trop gros pour ${what} (${Math.ceil(size / 1024 / 1024)} Mo ; ${max / 1024 / 1024} Mo au plus).`);
