/**
 * Documents dont les lignes viennent de l'équipe (D-538). La copie de travail est propre à chaque ordinateur : sa place et son nom se décident ici,
 * jamais d'après un chemin reçu.
 */
import { extname } from 'node:path';
import { isProgramFile } from '../../../core/documents/program-files';
import { UUID_PATTERN } from '../../../core/domain/ids';
import type { Db } from '../../db/sqlite';
import { INTERNET_ZONE } from '../../util/zone-mark';
import type { ReceivedRow, ReceivedRows } from '../types';
import { noteImportedOrigin, noteTemplateOrigin } from './origin-mark';
import { safeFileName } from './service-support';

/** Un identifiant reçu n'est jamais pris pour un chemin. */
const folderOf = (documentId: string): string => `files/documents/${UUID_PATTERN.test(documentId) ? documentId : 'inconnu'}`;
/** Nom d'attente : la première version donne le nom et l'extension. */
const unnamedCopy = (documentId: string): string => `${folderOf(documentId)}/document`;

/** Le nom de la version, remis en forme ; sans extension connue, ou avec celle d'un programme, le nom d'attente reste. */
export function receivedCopy(documentId: string, versionFile: string): string {
  const name = versionFile.replace(/^v\d+-/, '');
  const extension = extname(name);
  if (!/^\.[a-z0-9]{1,16}$/i.test(extension) || isProgramFile(name)) return unnamedCopy(documentId);
  return `${folderOf(documentId)}/${safeFileName(name.slice(0, -extension.length))}${extension}`;
}

/** Les compléments d'un document et ses versions s'écrivent dans un ordre ou dans l'autre. */
function nameCopy(db: Db, { document_id: documentId }: ReceivedRow): void {
  if (typeof documentId !== 'string') return;
  const first = db.get<{ name: string }>('SELECT file_name AS name FROM document_versions WHERE document_id = ? ORDER BY version LIMIT 1', documentId);
  if (first) db.run('UPDATE document_details SET working_path = ? WHERE document_id = ? AND working_path = ?', receivedCopy(documentId, first.name), documentId, unnamedCopy(documentId));
}

export const receivedDocuments: Readonly<Record<string, ReceivedRows>> = {
  document_details: { own: { working_path: (row) => unnamedCopy(String(row.document_id)) }, written: nameCopy },
  document_versions: {
    written: (db, row, isMadeHere) => {
      nameCopy(db, row);
      // Une version faite ailleurs ouvre le document comme un fichier reçu (SEC-N17, D-377), quoi qu'elle dise de son origine.
      if (!isMadeHere()) noteImportedOrigin(db, String(row.document_id), INTERNET_ZONE, new Date().toISOString());
    },
  },
  // Un document produit depuis un modèle reçu en garde les macros : ce que le modèle dit de lui-même ne compte pas (ATQ-02).
  document_template_versions: {
    written: (db, row, isMadeHere) => {
      if (!isMadeHere()) noteTemplateOrigin(db, String(row.id), INTERNET_ZONE, new Date().toISOString());
    },
  },
};
