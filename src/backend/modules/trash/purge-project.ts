/**
 * Effacement définitif d'un projet supprimé (D-379, audit du 16/12/2026, DATA-N07).
 *
 * Seul un projet **déjà supprimé** (« Projets supprimés ») s'efface, après confirmation par son nom ; un projet clôturé, archivé
 * ou prêté se restaure et se rouvre d'abord (même règle que la corbeille, D-326). Dans **une** transaction :
 * 1. les protections d'ajout seul sont levées puis rétablies à l'identique (`withProtectionsLifted`) ; un échec annule tout ;
 * 2. chaque module efface les données rattachées aux éléments du projet (`purgeItemData`, tous les éléments, pas seulement ceux
 *    de la corbeille) ;
 * 3. toutes les lignes du projet sont effacées, table par table, d'après la classification unique du fichier du projet
 *    (`projectRowQueries` : portées déclarées des modules ; un lien vers un autre projet part avec lui) ;
 * 4. les événements du projet gardent leur ligne (numéro, date, auteur, nature) mais perdent leur contenu (jeton `purged`) ; un
 *    événement d'un autre projet qui cite le projet ou l'un de ses éléments aussi : le Journal garde sa suite, sans trou ;
 * 5. une trace minimale au Journal de l'espace : qui, quand, combien, **sans nom** de projet.
 * La règle de conservation (D-469) passe par le même effacement (`eraseClosedProject`), pour un projet clôturé ou archivé à l'échéance.
 * Après la validation : fichiers du projet retirés (pièces, documents, réunions, enregistrements, imports), puis contenus rangés
 * qui ne sont plus cités. Le code du projet redevient libre. Les sauvegardes déjà faites gardent leur copie (limite écrite).
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { asideBelongings } from '../../workspace/aside-events';
import { forgetChainCheck } from '../../workspace/event-chain';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { isProjectTrashed } from '../../../core/domain/project-trash';
import type { ProjectPurgeResult, PurgedEventData } from '../../../core/trash';
import type { ProjectEraseOptions } from '../../../core/trash/port';
import { RETENTION_HOLDS_PORT, type RetentionHolds } from '../../../core/retention/port';
import { quoteIdent } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';
import { pruneDamagedFiles } from '../../workspace/file-checks';
import { projectRowQueries } from '../projectfile/select';
import type { BackendModule, PurgeOwned } from '../types';
import { notePendingFiles, removePendingFiles } from './pending-files';
import { eraseEvents, purgeableFile, TRASH_IN_BATCH_MESSAGE, withProtectionsLifted } from './purge';


export const PROJECT_NOT_TRASHED_MESSAGE = 'Seul un projet supprimé peut être effacé définitivement : supprimez-le d’abord. Rien n’a été effacé.';
export const PROJECT_NOT_ACTIVE_MESSAGE =
  'Ce projet est clôturé ou archivé : restaurez-le, rouvrez-le puis supprimez-le avant de l’effacer définitivement. Rien n’a été effacé.';
export const PROJECT_NAME_MISMATCH_MESSAGE = 'Le nom saisi n’est pas celui du projet : rien n’a été effacé.';
export const PROJECT_PURGE_SUMMARY = 'Projet supprimé effacé définitivement (nom, éléments, documents et fichiers)';

const CHUNK = 400;
/**
 * Dossiers de fichiers d'un projet qui ne voyagent pas avec son fichier (donc absents des `objectFileDirs` des modules) :
 * fichier source d'un import (`files/imports/<lot>/`), copies d'échange d'une connexion (`files/connectors/<connexion>/`).
 */
const STATION_FILE_DIRS = [
  { table: 'import_batches', idColumn: 'id', dir: 'imports' },
  { table: 'connector_connections', idColumn: 'id', dir: 'connectors' },
] as const;
const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');

export function purgeProject(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, confirmName: string): ProjectPurgeResult {
  const project = s.projects.get(projectId);
  if (!isProjectTrashed(project)) throw new PosError('VALIDATION', PROJECT_NOT_TRASHED_MESSAGE);
  if (project.status !== 'active') throw new PosError('FORBIDDEN', PROJECT_NOT_ACTIVE_MESSAGE);
  s.projects.assertRemovable(project);
  const held = s.service<RetentionHolds>(RETENTION_HOLDS_PORT, () => ({ reason: () => null })).reason(projectId);
  if (held !== null) throw new PosError('FORBIDDEN', `Ce projet est gelé (motif : ${held}) : dégelez-le dans « Durées de conservation » avant de l’effacer. Rien n’a été effacé.`);
  if (confirmName.trim() !== project.name.trim()) throw new PosError('VALIDATION', PROJECT_NAME_MISMATCH_MESSAGE);
  return eraseProject(s, modules, projectId, { summary: PROJECT_PURGE_SUMMARY });
}

/** Effacement demandé par la règle de conservation (D-469) : même mécanisme, pour un projet clôturé ou archivé. */
export function eraseClosedProject(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, options: ProjectEraseOptions): ProjectPurgeResult {
  const project = s.projects.get(projectId);
  if (project.status === 'active') throw new PosError('FORBIDDEN', 'Un projet en cours n’est jamais effacé par la règle de conservation. Rien n’a été effacé.');
  s.projects.assertLentConfirmed(project);
  return eraseProject(s, modules, projectId, options);
}

/** L'effacement lui-même, une fois les refus propres à l'appelant passés. */
function eraseProject(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, options: ProjectEraseOptions): ProjectPurgeResult {
  if (s.inBatch) throw new PosError('CONFLICT', TRASH_IN_BATCH_MESSAGE);
  const purgeId = newId();
  const done = eraseProjectRows(s, modules, projectId, purgeId, options);

  // Après la validation : fichiers, dossiers d'objets, puis contenus rangés qui ne sont plus cités.
  const { removed, left } = removePendingFiles(s, purgeId);
  pruneDamagedFiles(s.db);
  return { purgeId, ...done, files: removed, filesLeft: left };
}

/** Les lignes seulement ; les fichiers sont notés, à retirer après la validation. */
export function eraseProjectRows(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, purgeId: string, options: ProjectEraseOptions): { items: number; rows: number; events: number } {
  const queries = projectRowQueries(s.db, modules, projectId);
  const files = new Set<string>();
  const contents = new Set<string>();
  const objectDirs: { dir: string; id: string }[] = [];
  const itemIds = s.db.all<{ id: string }>('SELECT id FROM items WHERE project_id = ?', projectId).map((r) => r.id);
  // Suite du projet gardée à part (D-485) : ses éléments n'ont plus de ligne, mais encore des données du poste et des fichiers.
  const aside = options.movedAside ? { itemIds: [], imports: [], files: [] } : asideBelongings(s.db, projectId);
  const known = [...itemIds, ...aside.itemIds];
  const purgedItems = new Set(known);
  for (const { path, sha256 } of aside.files) {
    files.add(path);
    contents.add(sha256);
  }
  for (const id of aside.itemIds) for (const dir of ['cards', 'meetings', 'documents', 'recordings']) if (existsSync(join(s.info.directory, 'files', dir, id))) objectDirs.push({ dir, id });
  for (const id of aside.imports) objectDirs.push({ dir: 'imports', id });
  let rows = 0;

  const events = s.tx(() =>
    withProtectionsLifted(s.db, () => {
      const db = s.db;
      db.exec('PRAGMA defer_foreign_keys = ON');
      // Dossiers de fichiers qui suivent une ligne du projet (`objectFileDirs`) : relevés avant tout effacement
      // (les crochets des modules effacent déjà certaines de ces lignes).
      const byTable = new Map(queries.map((q) => [q.table, q]));
      for (const m of [...modules, { objectFileDirs: STATION_FILE_DIRS }]) {
        for (const d of m.objectFileDirs ?? []) {
          const q = byTable.get(d.table);
          if (!q) continue;
          for (const r of db.all<{ v: unknown }>(`SELECT t.${quoteIdent(d.idColumn)} AS v FROM ${q.from}`, ...q.params)) {
            if (typeof r.v === 'string') objectDirs.push({ dir: d.dir, id: r.v });
          }
        }
      }
      const imports = byTable.get('import_batches');
      if (imports) for (const { sha } of db.all<{ sha: string | null }>(`SELECT DISTINCT t.file_sha256 AS sha FROM ${imports.from}`, ...imports.params)) if (sha !== null) contents.add(sha);
      const owned: PurgeOwned[] = [];
      for (let i = 0; i < known.length; i += CHUNK) {
        const part = known.slice(i, i + CHUNK);
        for (const m of modules) if (m.purgeItemData) owned.push(m.purgeItemData(s, { projectId, itemIds: part }));
      }
      // Liens d'un autre projet vers un élément qui n'est plus dans celui-ci : aucune ligne du projet n'y mène.
      for (const id of aside.itemIds) {
        db.run('DELETE FROM link_ends WHERE link_id IN (SELECT id FROM links WHERE to_id = ?)', id);
        rows += db.run('DELETE FROM links WHERE to_id = ?', id).changes;
      }
      for (const m of modules) if (m.purgeProjectData) rows += m.purgeProjectData(s, projectId);
      const entityIds = new Set<string>([projectId, ...itemIds]);
      for (const o of owned) {
        for (const id of o.entityIds ?? []) entityIds.add(id);
        for (const f of o.files ?? []) files.add(f);
        for (const c of o.contents ?? []) contents.add(c);
      }
      // Toutes les clés d'abord, puis les effacements : une jonction de portée ne dépend jamais d'une ligne déjà effacée.
      const keyed = queries.map((q) => {
        const key = q.key.length > 0 ? q.key : ['rowid'];
        const select = key.map((k, i) => `t.${k === 'rowid' ? 'rowid' : quoteIdent(k)} AS k${i}`).join(', ');
        const found = db.all<Record<string, unknown>>(`SELECT DISTINCT ${select} FROM ${q.from}`, ...q.params);
        return { q, key, found };
      });
      for (const { q, key, found } of keyed) {
        const where = key.map((k) => `${k === 'rowid' ? 'rowid' : quoteIdent(k)} = ?`).join(' AND ');
        for (const r of found) {
          const values = key.map((_, i) => r[`k${i}`]);
          rows += q.nullify
            ? db.run(`UPDATE ${quoteIdent(q.table)} SET ${quoteIdent(q.nullify)} = NULL WHERE ${where}`, ...values).changes
            : db.run(`DELETE FROM ${quoteIdent(q.table)} WHERE ${where}`, ...values).changes;
        }
      }
      // Historique : la ligne reste (suite sans trou), son contenu part. Événements du projet, puis ceux qui le citent ailleurs.
      const token = JSON.stringify({ purged: purgeId } satisfies PurgedEventData);
      // Suppressions définitives déjà faites dans ce projet : leur trace part avec le projet, leurs identifiants restent dans celle-ci,
      // pour que le contrôle du Journal reconnaisse les jetons qu'elles ont posés ailleurs (D-397).
      const earlierPurges = db
        .all<{ id: string }>(`SELECT DISTINCT json_extract(data, '$.purgeId') AS id FROM events WHERE project_id = ? AND data IS NOT NULL AND json_valid(data) AND json_type(data, '$.purgeId') = 'text'`, projectId)
        .map((r) => r.id);
      let n = db.run(`UPDATE events SET changes = '[]', data = ? WHERE project_id = ? AND (data IS NULL OR data <> ?)`, token, projectId, token).changes;
      const ids = options.copyOnly ? [] : [...entityIds];
      for (let i = 0; i < ids.length; i += CHUNK) {
        const part = ids.slice(i, i + CHUNK);
        n += db.run(
          `UPDATE events SET changes = '[]', data = ? WHERE entity_id IN (${placeholders(part.length)}) AND (data IS NULL OR data <> ?)`,
          token,
          ...part,
          token,
        ).changes;
      }
      for (const id of options.copyOnly ? [] : [projectId, ...known]) {
        n += db.run(
          `UPDATE events SET changes = '[]', data = ? WHERE (project_id IS NULL OR project_id <> ?) AND (instr(data, ?) > 0 OR instr(changes, ?) > 0) AND (data IS NULL OR data <> ?)`,
          token,
          projectId,
          id,
          id,
          token,
        ).changes;
      }
      if (db.get('SELECT 1 AS x FROM projects WHERE id = ?', projectId)) throw new PosError('INTERNAL', 'Le projet n’a pas pu être effacé : rien n’a été modifié.');
      if (db.all('PRAGMA foreign_key_check').length > 0) throw new PosError('INTERNAL', 'L’effacement laisserait une référence rompue : rien n’a été effacé.');
      // Fichiers à retirer : notés dans la même transaction (D-469). Un arrêt juste après elle ne laisse plus de fichier oublié :
      // l'ouverture suivante reprend la liste (`removePendingFiles`).
      notePendingFiles(s, purgeId, projectId, [
        ...[...files].flatMap((rel) => purgeableFile(rel, purgedItems)?.join('/') ?? []).map((path) => ({ kind: 'file' as const, path })),
        ...objectDirs.filter(({ dir, id }) => /^[A-Za-z0-9_-]+$/.test(id) && /^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*$/.test(dir)).map(({ dir, id }) => ({ kind: 'dir' as const, path: `files/${dir}/${id}` })),
        ...[...contents].filter((sha) => /^[0-9a-f]{64}$/.test(sha)).map((path) => ({ kind: 'content' as const, path })),
      ]);
      const extra = options.afterRows?.(purgeId) ?? {};
      forgetChainCheck(s.db); // contenus déjà vérifiés remplacés par le jeton (D-397)
      s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: s.info.id,
        action: 'project_purged',
        data: { purgeId, items: itemIds.length, rows, events: n, ...extra, summary: options.summary, ...(earlierPurges.length > 0 ? { earlierPurges } : {}) },
      });
      return n;
    }),
  );
  return { items: itemIds.length, rows, events };
}

export const PROJECT_COPY_PURGE_SUMMARY = 'Copie d’un projet partagé retirée de cet ordinateur (nom, éléments, documents et fichiers)';
export const PROJECT_COPY_ASIDE_SUMMARY = 'Copie d’un projet partagé mise à part sur cet ordinateur, pour recevoir celle de l’équipe';
export const RECEIVED_PROJECT_PURGE_SUMMARY = 'Projet effacé définitivement par un membre de l’équipe (nom, éléments, documents et fichiers)';

/** Objets effacés définitivement sur un autre ordinateur de l'équipe (D-532) : chaque module retire les siens ici. Mêmes règles de fichiers. */
export function dropReceived(s: WorkspaceSession, modules: readonly BackendModule[], kind: 'item' | 'survey', projectId: string, purgeId: string, itemIds: readonly string[]): void {
  if (kind === 'survey') {
    const gone = modules.flatMap((m) => m.trashSources?.find((source) => source.kind === kind)?.purge(s, projectId, itemIds) ?? []);
    eraseEvents(s.db, purgeId, projectId, [...itemIds, ...gone.flatMap((o) => o.entityIds ?? [])], itemIds);
    return;
  }
  // Le Journal de ce poste aussi, y compris ce qui n'y vient pas de l'équipe.
  eraseEvents(s.db, purgeId, projectId, [...itemIds, ...dropItemData(s, modules, projectId, purgeId, itemIds)], itemIds);
}

/** Ce que chaque module garde d'éléments supprimés pour de bon ailleurs ; fichiers notés, à retirer après la transaction. Rend les objets partis avec eux. */
export function dropItemData(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, purgeId: string, itemIds: readonly string[]): string[] {
  const owned: PurgeOwned[] = [];
  for (const m of modules) if (m.purgeItemData) owned.push(m.purgeItemData(s, { projectId, itemIds }));
  for (const m of modules) m.onTrashPurged?.(s, projectId);
  const items = new Set(itemIds);
  const paths = new Set(owned.flatMap((o) => o.files ?? []).flatMap((rel) => purgeableFile(rel, items)?.join('/') ?? []));
  const contents = new Set(owned.flatMap((o) => o.contents ?? []).filter((sha) => /^[0-9a-f]{64}$/.test(sha)));
  notePendingFiles(s, purgeId, purgeId, [...[...paths].map((path) => ({ kind: 'file' as const, path })), ...[...contents].map((path) => ({ kind: 'content' as const, path }))]);
  return owned.flatMap((o) => o.entityIds ?? []);
}
