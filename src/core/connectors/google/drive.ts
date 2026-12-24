/**
 * Fichiers Google Drive (D-587) : lecture des réponses de l'API et formats d'export. Fonctions pures.
 *
 * Documentation lue le 2026-12-24 : https://developers.google.com/workspace/drive/api/guides/ref-export-formats,
 * https://developers.google.com/workspace/drive/api/guides/search-files, https://developers.google.com/workspace/drive/api/guides/manage-downloads
 * (export limité à 10 Mo), https://developers.google.com/workspace/drive/api/reference/rest/v3/files (un nom n'est pas
 * unique dans un dossier).
 */
import { safeWebUrl } from '../microsoft/files';
import type { StorageEntry, StorageExportFormat } from '../storage/files';

export const DRIVE_FOLDER = 'application/vnd.google-apps.folder';
const NATIVE = 'application/vnd.google-apps.';

export const DRIVE_EXPORT_MIME: Record<StorageExportFormat, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pdf: 'application/pdf',
};
const EXPORTS: Record<string, StorageExportFormat[]> = { document: ['docx', 'pdf'], spreadsheet: ['xlsx', 'pdf'], presentation: ['pptx', 'pdf'], drawing: ['pdf'] };

/** Formats d'un document Google ; liste vide : ne se reprend pas (raccourci, formulaire…) ; `null` : fichier ordinaire. */
export const driveExports = (mimeType: string): StorageExportFormat[] | null => (mimeType.startsWith(NATIVE) ? [...(EXPORTS[mimeType.slice(NATIVE.length)] ?? [])] : null);

/** Champs demandés d'un fichier. */
export const DRIVE_FILE_FIELDS = 'id,name,mimeType,size,modifiedTime,webViewLink,parents,driveId,trashed,capabilities(canDownload,canAddChildren)';

export function readDriveFile(raw: unknown): StorageEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const { id, name, mimeType } = o;
  if (typeof id !== 'string' || !DRIVE_ID.test(id) || typeof name !== 'string' || !name || name.length > 1000 || typeof mimeType !== 'string') return null;
  const size = typeof o.size === 'string' && /^\d{1,15}$/.test(o.size) ? Number(o.size) : null;
  const modified = typeof o.modifiedTime === 'string' && !Number.isNaN(Date.parse(o.modifiedTime)) ? o.modifiedTime : null;
  const folder = mimeType === DRIVE_FOLDER;
  const exports = folder ? null : driveExports(mimeType);
  return { id, name, folder, size: folder || exports ? null : size, modifiedAt: modified, webUrl: safeWebUrl(o.webViewLink), exports };
}

/** Identifiant de fichier ou de Drive partagé : jamais un morceau de requête ou de chemin. */
export const DRIVE_ID = /^[A-Za-z0-9_-]{1,200}$/;

/** Texte entre apostrophes d'une recherche (`q`). */
export const driveQuoted = (v: string): string => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
