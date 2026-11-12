/** Contrôles non destructifs avant de servir un espace ou déclarer une sauvegarde intègre. */
import { createHash } from 'node:crypto';
import { closeSync, lstatSync, openSync, readSync } from 'node:fs';
import { isAbsolute, join, relative as pathRelative, sep } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { quoteIdent, type Db } from '../db/sqlite';
import { CONTENT_MAX_BYTES } from '../../core/sync';

/** `absentOk` : l'absence du fichier est voulue et dite (voir `requiredFiles`) ; l'empreinte d'un fichier présent est toujours vérifiée. */
export interface RequiredFile { path: string; sha256: string | null; size: number | null; table: string; absentOk?: boolean }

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
/**
 * Marque l'espace du **point** (`sync_state`, table propre au poste : jamais servie dans un état, retirée des états initiaux).
 * Le point ne tient pas dans son espace les fichiers des versions de documents répliquées (ses contenus sont dans son magasin
 * propre, `contenus-du-point/`) : seule cette marque, posée par l'autorité à l'ouverture de l'espace du point, tolère leur absence.
 */
export const POINT_SPACE_KEY = 'point_space';
export function markPointSpace(db: Db): void {
  db.run('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', POINT_SPACE_KEY, '1');
}
/** Espace d'équipe (`access_settings.team`) et, en plus, espace du point (marque ci-dessus). Un espace individuel n'est jamais ni l'un ni l'autre. */
function spaceKind(db: Db): { team: boolean; point: boolean } {
  const team = columnsOf(db, 'access_settings').size > 0 && db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value === '1';
  const point = team && columnsOf(db, 'sync_state').size > 0 && db.get<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', POINT_SPACE_KEY)?.value === '1';
  return { team, point };
}
const invalid = (message: string, details: unknown) => new PosError('WORKSPACE_INVALID',
  `${message} Les données originales ont été conservées. Faites une copie du dossier de l’espace pour sa récupération ; cette copie ne constitue pas une sauvegarde validée.`, details);
const columnsOf = (db: Db, table: string) => new Set(db.all<{ name: string }>(`PRAGMA table_info(${quoteIdent(table)})`).map((r) => r.name));

/**
 * Chemin absolu d'un chemin relatif à l'espace : `files/documents/…` sous le dossier réglé sur ce poste, tout le reste dans
 * l'espace. **Fonction unique** (R2 de SM-29 : `methods.ts` en recopiait la règle ; elle est ici parce que le module `core`
 * ne peut pas importer le module `documents`).
 */
export function resolveDocumentPath(db: Db, workspaceDir: string, relative: string): string {
  const folder = documentsFolderOf(db);
  if (folder !== null && (relative === DOCUMENTS_FILES_PREFIX.slice(0, -1) || relative.startsWith(DOCUMENTS_FILES_PREFIX))) {
    return confined(folder, join(folder, ...relative.slice(DOCUMENTS_FILES_PREFIX.length - 1).split('/').filter(Boolean)), relative);
  }
  return confined(workspaceDir, join(workspaceDir, ...relative.split('/')), relative);
}

/**
 * Intégration g43 (revue de SM-34, D-212) : le chemin lu dans la base (réplicable en équipe) ne sort jamais de son dossier. Contrôle
 * lexical, sans toucher au disque : un « .. » qui remonte au-dessus du dossier est refusé, jamais suivi.
 */
function confined(directory: string, target: string, relativeText: string): string {
  const rel = pathRelative(directory, target);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new PosError('WORKSPACE_INVALID', 'Le chemin d’un fichier de l’espace sort de son dossier : il n’est pas lu.', { path: relativeText });
  }
  return target;
}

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
 *
 * Versions de documents répliquées (DOC-1d) : le fichier d'une ligne `document_versions` peut être absent sans corruption dans
 * deux cas seulement, marqués `absentOk` (un fichier **présent** est toujours vérifié par taille et empreinte) : (a) l'espace
 * du point (marque `POINT_SPACE_KEY`), dont les contenus sont dans le magasin du point ; (b) une version de plus de
 * `CONTENT_MAX_BYTES` (D-SD-5 : « sans contenu », le fichier reste sur le poste de son auteur) dans un espace d'équipe. Un
 * espace individuel et toute autre ligne gardent l'exigence entière. DOC-2 : même règle, mêmes deux cas, pour une ligne
 * `document_template_versions` (fichier de modèle de portée espace : contenu d'espace du magasin du point, dossier à part).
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
  const kind = spaceKind(db);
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
      const bytes = row.size === null ? null : Number(row.size);
      const absentOk = (d.table === 'document_versions' || d.table === 'document_template_versions') && (kind.point || (kind.team && bytes !== null && bytes > CONTENT_MAX_BYTES));
      const file: RequiredFile = { path: rel, sha256: row.sha256, size: bytes, table: d.table, ...(absentOk ? { absentOk } : {}) };
      if (!isSkipped(file, skipDocuments)) out.push(file);
    }
  }
  return out;
}

export function requireFileInventory(required: readonly RequiredFile[], actual: ReadonlyMap<string, { size: number; sha256: string }>): void {
  for (const file of required) {
    const found = actual.get(file.path);
    if (!found && file.absentOk) continue;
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
