/**
 * Où vivent les anciennes versions des documents, les fichiers d'origine gardés avec elles, les fichiers des modèles, le son des réunions et
 * les fichiers importés (D-500).
 *
 * Ils sont rangés dans le magasin chiffré (`kept-contents.ts`). Exception : quand un « Dossier des documents » commun est réglé sur ce
 * poste, ceux des projets sans dossier propre, et les modèles, restent en clair dans ce dossier, que d'autres postes lisent (D-33). Sauf avec une
 * équipe (D-538) : le magasin les garde, car le numéro d'une version, donc le nom de son fichier, peut y changer.
 *
 * La base garde le chemin d'avant (`relative_path`, `file_path`, `stored_path`) : c'est le nom du fichier dans une sauvegarde et dans le dossier commun. Un fichier se
 * lit par `keptDocument` : dans le magasin s'il y est, sinon en clair à sa place.
 */
import { basename, extname } from 'node:path';
import { SHA256_HEX } from '../../core/contracts/capture';
import type { Db } from '../db/sqlite';
import { isUnproven, type Citer } from './awaited-contents';
import { keptContentsOf } from './kept-contents';
import { projectFoldersOf } from './project-folders';
import { hasTeam, wasShared } from './shared-projects';
import { STORED_CONTENTS_TABLE } from './stored-contents';

/** Usages de la table des contenus tenus par les documents. */
export const DOCUMENT_USES = { version: 'document_version', template: 'template_version', original: 'document_original' } as const;
/** Les autres usages dont chaque ligne donne son nom au fichier : son d'une réunion, fichier source d'un import. */
export const STATION_USES = { recording: 'recording', imported: 'imported_file' } as const;
/** Tables dont chaque ligne cite un fichier que le magasin garde. */
export const STORED_TABLES: readonly string[] = ['document_versions', 'document_template_versions', 'recordings', 'import_batches'];

export interface DocumentContent {
  /** Chemin d'avant, relatif à l'Espace de travail. */
  rel: string;
  sha256: string;
  /** La ligne qui le cite, à juger par `isUnproven` ; `null` : écrit sur cet ordinateur seulement. */
  by: Citer | null;
}

/**
 * Lecture SQL du numéro que porte aujourd'hui la version nommée par cette colonne d'identifiant : la réunion de deux dossiers peut déplacer
 * les numéros, jamais les identifiants (D-538). Pour les modules qui citent une version sans lire eux-mêmes les tables des documents.
 */
export const versionNumberNow = (idColumn: string): string => `(SELECT v.version FROM document_versions v WHERE v.id = ${idColumn})`;

/** Version de ce document que cite un autre module ; `null` : inconnue ici, ou d'un autre document. */
export function versionCitedBy(db: Db, documentId: string, versionId: string): { version: number; fileName: string } | null {
  return db.get<{ version: number; fileName: string }>('SELECT version, file_name AS fileName FROM document_versions WHERE id = ? AND document_id = ?', versionId, documentId) ?? null;
}

/** Place du fichier d'origine d'une version. Nom court et sûr : le nom d'origine n'est gardé que dans l'historique. */
export const originalRel = (documentId: string, versionId: string, fileName: string): string =>
  `files/documents/${documentId}/originals/${versionId}/original${/^\.[a-z0-9]{1,8}$/i.test(extname(fileName)) ? extname(fileName).toLowerCase() : ''}`;

/** Les fichiers neufs vont dans le magasin. `projectId` nul : un modèle. `commonFolder` : le dossier commun réglé sur ce poste. */
export const storesDocuments = (db: Db, projectId: string | null, commonFolder: string | null): boolean =>
  keptContentsOf(db) !== null && (commonFolder === null || skipsCommonFolder(db, projectId));

/** Projet qui a son dossier (D-485), ou partagé un jour avec l'équipe (D-538), modèle d'une équipe : jamais écrit en clair dans le dossier commun. */
const skipsCommonFolder = (db: Db, projectId: string | null): boolean => (projectId === null ? hasTeam(db) : projectFoldersOf(db)?.hasFolder(projectId) === true || wasShared(db, projectId));

/** `rel` (`files/documents/<document>/…` ou `files/documents/modeles/<modèle>/…`) reste dans le magasin, même avec un dossier commun. */
export function staysInStore(db: Db, rel: string): boolean {
  const of = rel.split('/')[2] ?? '';
  if (of === 'modeles') return skipsCommonFolder(db, null);
  const project = db.get<{ id: string }>('SELECT project_id AS id FROM document_details WHERE document_id = ?', of);
  return project !== undefined && skipsCommonFolder(db, project.id);
}

/** Chemin par lequel lire ce fichier dans le magasin ; `null` : il n'y est pas, ou le collègue qui le cite ne l'a pas encore fourni. Abîmé, il y est encore : le lire le dira. */
export function keptDocument(db: Db, { rel, sha256, by }: DocumentContent): string | null {
  const contents = keptContentsOf(db);
  return contents !== null && SHA256_HEX.test(sha256) && !isUnproven(db, { sha256, by }) && contents.holds(sha256) ? contents.pathOf(sha256, basename(rel)) : null;
}

const has = (db: Db, table: string): boolean => db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", table) !== undefined;

/** Fichiers d'origine cités, tous ou celui de cette version. Leur empreinte et leur nom ne sont que dans l'événement de l'import. */
export function originalContents(db: Db, versionId?: string): DocumentContent[] {
  if (!has(db, STORED_CONTENTS_TABLE) || !has(db, 'document_versions')) return [];
  return db
    .all<{ sha256: string; versionId: string; documentId: string; fileName: unknown }>(
      `SELECT c.sha256, v.id AS versionId, v.document_id AS documentId, json_extract(e.data, '$.original.fileName') AS fileName
         FROM ${STORED_CONTENTS_TABLE} c JOIN document_versions v ON v.id = c.owner_id
         JOIN events e ON e.entity_id = v.document_id AND e.action IN ('documents.imported', 'documents.version_imported') AND json_extract(e.data, '$.original.versionId') = v.id
        WHERE c.use = ? AND (? IS NULL OR v.id = ?)`,
      DOCUMENT_USES.original,
      versionId ?? null,
      versionId ?? null,
    )
    .map((o) => ({ rel: originalRel(o.documentId, o.versionId, typeof o.fileName === 'string' ? o.fileName : ''), sha256: o.sha256, by: { source: 'original', owner: o.versionId } }));
}

/** Tous les fichiers de documents que la base cite : versions, modèles, fichiers d'origine. Une base d'avant n'a pas la table des derniers. */
export function documentContents(db: Db): (DocumentContent & { original: boolean })[] {
  const files = (['document_versions', 'document_template_versions'] as const).flatMap((source) =>
    has(db, source) ? db.all<{ id: string; rel: string; sha256: string }>(`SELECT id, relative_path AS rel, sha256 FROM ${source}`).map(({ id, ...f }) => ({ ...f, by: { source, owner: id } })) : [],
  );
  return [...files.map((f) => ({ ...f, original: false })), ...originalContents(db).map((o) => ({ ...o, original: true }))];
}

/** Sons des réunions et fichiers sources des imports que la base garde. Un son supprimé n'en est plus un ; un import sans empreinte notée reste en clair. */
export function stationContents(db: Db): DocumentContent[] {
  const named = (sql: string): DocumentContent[] => db.all<{ rel: string; sha256: string }>(sql).map((f) => ({ ...f, by: null }));
  return [
    ...(has(db, 'recordings') ? named("SELECT file_path AS rel, sha256 FROM recordings WHERE audio_deleted_at IS NULL AND file_path <> ''") : []),
    ...(has(db, 'import_batches') ? named('SELECT stored_path AS rel, file_sha256 AS sha256 FROM import_batches WHERE stored_path IS NOT NULL AND file_sha256 IS NOT NULL') : []),
  ];
}
