/** Contrôles non destructifs avant de servir un espace ou déclarer une sauvegarde intègre. */
import { createHash } from 'node:crypto';
import { closeSync, lstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { quoteIdent, type Db } from '../db/sqlite';

export interface RequiredFile { path: string; sha256: string | null; size: number | null; table: string }

/** Dossier des documents (P4B) : fichiers de documents rangés hors de l'espace, sous `files/documents/`. */
export const DOCUMENTS_FILES_PREFIX = 'files/documents/';
/** Clé de `workspace_meta` écrite dans l'instantané d'une sauvegarde : liste des chemins de documents non inclus. */
export const EXCLUDED_DOCUMENTS_META = 'documents_hors_sauvegarde';
const DOCUMENT_TABLES: readonly string[] = ['document_versions', 'document_template_versions'];
const documentsFolders = new WeakMap<Db, string>();
/** Rattache (ou retire, `null`) le dossier des documents réglé sur ce poste à la base ouverte : lu par la sauvegarde. */
export function attachDocumentsFolder(db: Db, folder: string | null): void {
  if (folder === null) documentsFolders.delete(db);
  else documentsFolders.set(db, folder);
}
export const documentsFolderOf = (db: Db): string | null => documentsFolders.get(db) ?? null;
/**
 * Fichiers de documents à ne pas exiger dans le dossier de l'espace : `true` = tous (dossier réglé ailleurs sur ce poste,
 * leur contrôle relève du dossier réglé), ou la liste exacte des chemins notés dans une sauvegarde.
 */
export type SkippedDocuments = boolean | ReadonlySet<string>;
const isSkipped = (file: RequiredFile, skip: SkippedDocuments | undefined): boolean =>
  !!skip && DOCUMENT_TABLES.includes(file.table) && file.path.startsWith(DOCUMENTS_FILES_PREFIX) && (skip === true || (skip as ReadonlySet<string>).has(file.path));
const invalid = (message: string, details: unknown) => new PosError('WORKSPACE_INVALID',
  `${message} Les données originales ont été conservées. Faites une copie du dossier de l’espace pour sa récupération ; cette copie ne constitue pas une sauvegarde validée.`, details);
const columnsOf = (db: Db, table: string) => new Set(db.all<{ name: string }>(`PRAGMA table_info(${quoteIdent(table)})`).map((r) => r.name));

/** La validité physique SQLite ne garantit ni les relations ni les valeurs JSON. */
export function requireDataIntegrity(db: Db): void {
  const foreign = db.all('PRAGMA foreign_key_check');
  if (foreign.length) throw invalid('Des données de l’espace ont perdu leur référence (contrôle des clés étrangères).', { integrity: 'foreign_keys', violations: foreign.slice(0, 20), count: foreign.length });
  // Colonnes du noyau : les anciennes bases sans une table/colonne sont contrôlées
  // sur ce qu'elles possèdent avant leur migration. SQL NULL optionnel reste permis.
  const json: Record<string, Record<string, 'object' | 'array' | null>> = {
    method_versions: { definition: 'object' }, projects: { fields: 'object' },
    items: { fields: 'object', origin: 'object' }, proposals: { payload: 'object', expected: null },
    events: { changes: 'array', data: null }, project_migrations: { snapshot: 'object' },
  };
  for (const [table, definitions] of Object.entries(json)) {
    const columns = columnsOf(db, table);
    for (const [column, shape] of Object.entries(definitions)) {
      if (!columns.has(column)) continue;
      const c = quoteIdent(column);
      // CASE évite d'évaluer json_type sur le texte déjà reconnu invalide.
      const row = db.get<{ rowid: number }>(`SELECT rowid FROM ${quoteIdent(table)} WHERE ${c} IS NOT NULL AND CASE WHEN json_valid(${c}) = 0 THEN 1 ELSE ${shape ? `json_type(${c}) <> '${shape}'` : '0'} END LIMIT 1`);
      if (row) throw invalid('Une donnée JSON enregistrée est illisible ou de forme invalide.', { integrity: 'json', table, column, rowid: row.rowid });
    }
  }
}

/**
 * Contenus locaux obligatoires, dont les versions documentaires immuables. Ce catalogue
 * ne transforme PAS une référence distante en fichier local obligatoire : pièces de
 * réunion matérialisées à la demande, partages et copies partielles restent exclus.
 * Audio purgé explicitement et captures inachevées ne sont pas des fichiers conservés.
 * Les copies de travail régénérables ne remplacent jamais une version manquante.
 */
export function requiredFiles(db: Db, skipDocuments?: SkippedDocuments): RequiredFile[] {
  const declarations = [
    { table: 'document_versions', path: 'relative_path', hash: 'sha256', size: 'size' },
    { table: 'document_template_versions', path: 'relative_path', hash: 'sha256', size: 'size' },
    { table: 'recordings', path: 'file_path', hash: 'sha256', size: 'size', retained: 'audio_deleted_at' },
    { table: 'import_batches', path: 'stored_path', hash: 'file_sha256', size: 'size' },
    { table: 'extension_versions', path: 'stored_path', hash: 'sha256', prefix: 'files/' },
  ];
  const out: RequiredFile[] = [];
  for (const d of declarations) {
    const columns = columnsOf(db, d.table);
    if (!columns.has(d.path)) continue;
    const path = quoteIdent(d.path);
    const hash = columns.has(d.hash) ? quoteIdent(d.hash) : 'NULL';
    const size = d.size && columns.has(d.size) ? quoteIdent(d.size) : 'NULL';
    const retained = d.retained && columns.has(d.retained) ? ` AND ${quoteIdent(d.retained)} IS NULL` : '';
    for (const row of db.all<{ path: string; sha256: string | null; size: number | null }>(`SELECT ${path} AS path, ${hash} AS sha256, ${size} AS size FROM ${quoteIdent(d.table)} WHERE ${path} IS NOT NULL${retained}`)) {
      const rel = `${d.prefix ?? ''}${row.path}`;
      if (!rel.startsWith('files/') || rel.includes('\\') || rel.split('/').some((p) => !p || p === '.' || p === '..') || rel.includes('\0')) {
        throw invalid('Le chemin d’un fichier conservé est invalide.', { integrity: 'file_path', table: d.table });
      }
      const file = { path: rel, sha256: row.sha256, size: row.size === null ? null : Number(row.size), table: d.table };
      if (!isSkipped(file, skipDocuments)) out.push(file);
    }
  }
  return out;
}

export function requireFileInventory(required: readonly RequiredFile[], actual: ReadonlyMap<string, { size: number; sha256: string }>): void {
  for (const file of required) {
    const found = actual.get(file.path);
    if (!found) throw invalid('Un fichier conservé référencé par la base est absent.', { integrity: 'missing_file', table: file.table, path: file.path });
    if ((file.size !== null && file.size !== found.size) || (file.sha256 !== null && file.sha256 !== found.sha256)) {
      throw invalid('Un fichier conservé ne correspond plus à son empreinte ou à sa taille enregistrée.', { integrity: 'altered_file', table: file.table, path: file.path });
    }
  }
}

/** Lecture bornée (256 Kio), sans suivre de lien dans le chemin d'un contenu conservé. */
export function requireFilesOnDisk(db: Db, directory: string, skipDocuments?: SkippedDocuments): void {
  const required = requiredFiles(db, skipDocuments);
  const actual = new Map<string, { size: number; sha256: string }>();
  for (const file of required) {
    if (actual.has(file.path)) continue;
    let path = directory;
    try {
      for (const segment of file.path.split('/')) {
        path = join(path, segment);
        if (lstatSync(path).isSymbolicLink()) throw invalid('Un fichier conservé est remplacé par un lien.', { integrity: 'file_link', path: file.path });
      }
      const st = lstatSync(path);
      if (!st.isFile()) throw invalid('Un fichier conservé est remplacé par un élément non régulier.', { integrity: 'file_type', path: file.path });
      const fd = openSync(path, 'r');
      const hash = createHash('sha256');
      try {
        const buffer = Buffer.allocUnsafe(256 * 1024);
        for (;;) {
          const n = readSync(fd, buffer, 0, buffer.length, null);
          if (!n) break;
          hash.update(buffer.subarray(0, n));
        }
      } finally { closeSync(fd); }
      actual.set(file.path, { size: st.size, sha256: hash.digest('hex') });
    } catch (e) {
      if (PosError.is(e)) throw e;
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
      // Le diagnostic commun précise la table et le chemin, sans perdre les octets SQL.
    }
  }
  requireFileInventory(required, actual);
}
