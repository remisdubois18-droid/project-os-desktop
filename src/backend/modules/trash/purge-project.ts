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
 * Après la validation : fichiers du projet retirés (pièces, documents, réunions, enregistrements, imports), puis contenus rangés
 * qui ne sont plus cités. Le code du projet redevient libre. Les sauvegardes déjà faites gardent leur copie (limite écrite).
 */
import { forgetChainCheck } from '../../workspace/event-chain';
import { existsSync, lstatSync, realpathSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { isProjectTrashed } from '../../../core/domain/project-trash';
import type { ProjectPurgeResult, PurgedEventData } from '../../../core/trash';
import { quoteIdent } from '../../db/sqlite';
import { removeQuietly } from '../../util/files';
import { workspacePaths } from '../../workspace/layout';
import type { WorkspaceSession } from '../../workspace/session';
import { pruneDamagedFiles } from '../../workspace/file-checks';
import { projectRowQueries } from '../projectfile/select';
import type { BackendModule, PurgeOwned } from '../types';
import { purgeableFile, safeOnDisk, TRASH_IN_BATCH_MESSAGE, withProtectionsLifted } from './purge';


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

/** Dossier `files/<dir>/<id>/` d'un objet effacé : retiré s'il n'est ni un lien ni hors du dossier `files/` réel de l'espace. */
function removeObjectDir(directory: string, dir: string, id: string): 'removed' | 'left' | 'none' {
  if (!/^[A-Za-z0-9_-]+$/.test(id) || !/^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*$/.test(dir)) return 'none';
  const parts = ['files', ...dir.split('/'), id];
  let at = directory;
  try {
    for (const p of parts) {
      at = join(at, p);
      if (!existsSync(at)) return 'none';
      if (lstatSync(at).isSymbolicLink()) return 'none';
    }
    const root = realpathSync(join(directory, 'files'));
    if (!realpathSync(at).startsWith(root + sep)) return 'none';
    rmSync(at, { recursive: true, force: true });
  } catch {
    /* fichier retenu par un autre programme : rendu dans `filesLeft` */
  }
  return existsSync(at) ? 'left' : 'removed';
}

export function purgeProject(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, confirmName: string): ProjectPurgeResult {
  const project = s.projects.get(projectId);
  if (!isProjectTrashed(project)) throw new PosError('VALIDATION', PROJECT_NOT_TRASHED_MESSAGE);
  if (project.status !== 'active') throw new PosError('FORBIDDEN', PROJECT_NOT_ACTIVE_MESSAGE);
  s.projects.assertLentConfirmed(project);
  if (confirmName.trim() !== project.name.trim()) throw new PosError('VALIDATION', PROJECT_NAME_MISMATCH_MESSAGE);
  if (s.inBatch) throw new PosError('CONFLICT', TRASH_IN_BATCH_MESSAGE);
  s.authorizeServiceWrite('status', 'projects.delete', { projectId });

  const queries = projectRowQueries(s.db, modules, projectId);
  const purgeId = newId();
  const files = new Set<string>();
  const contents = new Set<string>();
  const objectDirs: { dir: string; id: string }[] = [];
  const itemIds = s.db.all<{ id: string }>('SELECT id FROM items WHERE project_id = ?', projectId).map((r) => r.id);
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
      const owned: PurgeOwned[] = [];
      for (let i = 0; i < itemIds.length; i += CHUNK) {
        const part = itemIds.slice(i, i + CHUNK);
        for (const m of modules) if (m.purgeItemData) owned.push(m.purgeItemData(s, { projectId, itemIds: part }));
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
      const ids = [...entityIds];
      for (let i = 0; i < ids.length; i += CHUNK) {
        const part = ids.slice(i, i + CHUNK);
        n += db.run(
          `UPDATE events SET changes = '[]', data = ? WHERE entity_id IN (${placeholders(part.length)}) AND (data IS NULL OR data <> ?)`,
          token,
          ...part,
          token,
        ).changes;
      }
      for (const id of [projectId, ...itemIds]) {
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
      forgetChainCheck(s.db); // contenus déjà vérifiés remplacés par le jeton (D-397)
      s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: s.info.id,
        action: 'project_purged',
        data: { purgeId, items: itemIds.length, rows, events: n, summary: PROJECT_PURGE_SUMMARY, ...(earlierPurges.length > 0 ? { earlierPurges } : {}) },
      });
      return n;
    }),
  );

  // Après la validation : fichiers, dossiers d'objets, puis contenus rangés qui ne sont plus cités.
  const directory = s.info.directory;
  const filesLeft: string[] = [];
  let removed = 0;
  const purgedItems = new Set(itemIds);
  for (const rel of files) {
    const parts = purgeableFile(rel, purgedItems);
    if (!parts) continue;
    if (!safeOnDisk(directory, parts)) continue;
    const abs = join(directory, ...parts);
    removeQuietly(abs);
    if (existsSync(abs)) filesLeft.push(parts.join('/'));
    else removed++;
  }
  for (const { dir, id } of objectDirs) {
    const r = removeObjectDir(directory, dir, id);
    if (r === 'removed') removed++;
    else if (r === 'left') filesLeft.push(`files/${dir}/${id}`);
  }
  const store = workspacePaths(directory).contents;
  for (const sha of contents) {
    if (!/^[0-9a-f]{64}$/.test(sha) || stillCited(s, sha)) continue;
    const abs = join(store, sha);
    if (!existsSync(abs)) continue;
    removeQuietly(abs);
    if (existsSync(abs)) filesLeft.push(`files/.contents/${sha}`);
    else removed++;
  }
  pruneDamagedFiles(s.db);
  return { purgeId, items: itemIds.length, rows, events, files: removed, filesLeft };
}

/** Un contenu rangé n'est retiré que si aucune colonne d'empreinte ne le cite plus. */
function stillCited(s: WorkspaceSession, sha256: string): boolean {
  const tables = s.db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  for (const t of tables) {
    for (const c of s.db.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t.name).filter((x) => /sha256$/i.test(x.name))) {
      if (s.db.get(`SELECT 1 AS x FROM ${quoteIdent(t.name)} WHERE ${quoteIdent(c.name)} = ? LIMIT 1`, sha256)) return true;
    }
  }
  return false;
}
