/**
 * Corbeille commune et suppression définitive (audit du 2026-12-11, DATA-03, DATA-05 ; D-326).
 *
 * - **Lecture** (`trash.list`) : lignes rendues par le crochet `trashSources` de chaque module, le plus récemment supprimé d'abord.
 * - **Suppression définitive** (`trash.purge`, `trash.empty`) : seuls des objets **déjà en corbeille** du projet ; projet modifiable
 *   exigé. Dans **une** transaction :
 *   1. les protections d'ajout seul (déclencheurs `*_no_update`, `*_no_delete`, `*_immutable`, `*_frozen`) sont levées, puis
 *      rétablies telles qu'elles étaient (même texte SQL) avant la validation ; un échec annule tout, protections comprises ;
 *   2. chaque module efface ses données rattachées aux éléments effacés (`purgeItemData`), puis chaque genre efface ses objets ;
 *   3. les événements du journal qui concernent un objet effacé (entité effacée, ou identifiant cité dans `data` ou `changes`)
 *      gardent leur ligne (seq, id, date, auteur, nature de l'entité et de l'action) mais leur contenu est remplacé par un jeton
 *      `{"purged": "<id de la suppression>"}` et `changes` par `[]` ; le journal garde ainsi sa suite sans trou ;
 *   4. une trace minimale (`trash_purges` : qui, quand, combien) et un événement « purged » du projet, sans contenu effacé.
 *   Après la validation : fichiers retirés du disque, puis contenus rangés (`files/.contents/<sha256>`) qui ne sont plus cités
 *   par aucune ligne. Un fichier verrouillé reste et est rendu dans `filesLeft`.
 * - `secure_delete` est actif sur la base (`db/sqlite.ts`) : les pages libérées sont écrasées par des zéros.
 * - Les sauvegardes déjà faites ne sont pas réécrites : elles gardent leur copie jusqu'à leur remplacement (limite écrite, D-326).
 */
import { forgetChainCheck } from '../../workspace/event-chain';
import { existsSync, lstatSync, readdirSync, realpathSync, rmdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { isProjectTrashed } from '../../../core/domain/project-trash';
import { TRASH_KINDS, type PurgedEventData, type TrashEntry, type TrashKind, type TrashPurgeResult, type TrashTarget } from '../../../core/trash';
import type { Db } from '../../db/sqlite';
import { removeQuietly } from '../../util/files';
import { pruneDamagedFiles } from '../../workspace/file-checks';
import { workspacePaths } from '../../workspace/layout';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, PurgeOwned, TrashSource } from '../types';

export const TRASH_IN_BATCH_MESSAGE = 'Une opération en plusieurs étapes est en cours : la suppression définitive se fait en dehors, rien n’a été effacé.';

/** Dossiers de fichiers rangés par objet : `files/<dossier>/<id de l'élément>/…` (cartes, réunions, documents, enregistrements). */
const OBJECT_FILE_DIRS = new Set(['cards', 'meetings', 'documents', 'recordings']);

/**
 * Chemin relatif d'un fichier à effacer, ou `null` s'il ne doit pas être touché. Le chemin vient d'une ligne de la base, qui peut
 * avoir été reçue d'un autre poste : il n'est retenu que s'il est **sous le dossier d'un élément effacé**
 * (`files/<cards|meetings|documents|recordings>/<id effacé>/…`), sans segment vide, `.` ou `..` (séparateurs `/` et `\` admis,
 * un enregistrement fait sous Windows s'écrit avec `\`).
 */
export function purgeableFile(rel: string, purgedItemIds: ReadonlySet<string>): string[] | null {
  const parts = rel.split(/[\\/]/);
  if (parts.length < 4 || parts.some((p) => p === '' || p === '.' || p === '..' || p.includes(':'))) return null;
  if (parts[0] !== 'files' || !OBJECT_FILE_DIRS.has(parts[1]!) || !purgedItemIds.has(parts[2]!)) return null;
  return parts;
}

/**
 * Vrai si aucun maillon de `files/…/<fichier>` n'est un lien (lien symbolique, jonction Windows) et si le dossier parent réel reste
 * sous le dossier `files/` réel de l'espace : un dossier remplacé par un lien ne fait jamais effacer un fichier hors de l'espace.
 */
export function safeOnDisk(directory: string, parts: readonly string[]): boolean {
  try {
    let at = directory;
    for (const p of parts) {
      at = join(at, p);
      if (!existsSync(at)) return false;
      if (lstatSync(at).isSymbolicLink()) return false;
    }
    const root = realpathSync(join(directory, 'files'));
    const parent = realpathSync(join(directory, ...parts.slice(0, -1)));
    return parent === root || parent.startsWith(root + sep);
  } catch {
    return false;
  }
}

/** Retire les dossiers **vides** laissés sous `files/<dossier>/<id effacé>/` (jamais un lien, jamais un dossier qui garde un fichier). */
function removeEmptyDirs(abs: string): void {
  try {
    if (!existsSync(abs) || lstatSync(abs).isSymbolicLink() || !lstatSync(abs).isDirectory()) return;
    for (const name of readdirSync(abs)) removeEmptyDirs(join(abs, name));
    if (readdirSync(abs).length === 0) rmdirSync(abs);
  } catch {
    // Dossier verrouillé ou disparu : il reste, sans effet sur la suppression.
  }
}

export const TRASH_NOT_IN_TRASH_MESSAGE = 'Seul un objet déjà dans la corbeille de ce projet peut être supprimé définitivement : rien n’a été effacé.';

const PROTECTION_NAME = /_(no_update|no_delete|immutable|frozen)$/;

function sourcesOf(modules: readonly BackendModule[]): Map<TrashKind, TrashSource> {
  const out = new Map<TrashKind, TrashSource>();
  for (const m of modules) for (const src of m.trashSources ?? []) out.set(src.kind, src);
  return out;
}

const byDeletedDesc = (a: TrashEntry, b: TrashEntry) =>
  b.deletedAt.localeCompare(a.deletedAt) || (a.ref ?? a.title).localeCompare(b.ref ?? b.title, 'fr', { numeric: true });

export function listTrash(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string): TrashEntry[] {
  s.projects.get(projectId); // NOT_FOUND pour un projet inconnu
  const out: TrashEntry[] = [];
  for (const src of sourcesOf(modules).values()) out.push(...src.list(s, projectId));
  return out.sort(byDeletedDesc);
}

export function restoreFromTrash(s: WorkspaceSession, modules: readonly BackendModule[], kind: TrashKind, id: string): TrashEntry {
  const src = sourcesOf(modules).get(kind);
  if (!src?.restore) throw new PosError('VALIDATION', 'Ce genre d’objet se restaure depuis sa fiche.', { kind });
  return src.restore(s, id);
}

/**
 * Lève les protections d'ajout seul le temps de `fn`, dans la transaction ouverte, et les rétablit à l'identique. Les instructions
 * DDL de SQLite sont transactionnelles : un échec de `fn` annule aussi le retrait des déclencheurs.
 */
export function withProtectionsLifted<T>(db: Db, fn: () => T): T {
  if (!db.inTransaction) throw new Error('withProtectionsLifted() doit être appelé dans une transaction.');
  const triggers = db
    .all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL ORDER BY name")
    .filter((t) => PROTECTION_NAME.test(t.name) && /RAISE\s*\(\s*ABORT/i.test(t.sql));
  for (const t of triggers) db.exec(`DROP TRIGGER "${t.name.replace(/"/g, '""')}"`);
  const out = fn();
  for (const t of triggers) db.exec(t.sql);
  return out;
}

const CHUNK = 400;
function chunks<T>(values: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += CHUNK) out.push(values.slice(i, i + CHUNK));
  return out;
}

/** Efface le contenu des événements qui concernent les identifiants donnés (jeton). Rend le nombre d'événements touchés. */
function eraseEvents(db: Db, purgeId: string, projectId: string, entityIds: readonly string[], citedIds: readonly string[]): number {
  const token = JSON.stringify({ purged: purgeId } satisfies PurgedEventData);
  let n = 0;
  for (const part of chunks(entityIds)) {
    n += db.run(
      `UPDATE events SET changes = '[]', data = ? WHERE entity_id IN (${part.map(() => '?').join(', ')}) AND (data IS NULL OR data <> ?)`,
      token,
      ...part,
      token,
    ).changes;
  }
  // Identifiant cité ailleurs (lien, pièce, ligne d'un autre module) : même effacement. Les identifiants sont des UUID.
  for (const id of citedIds) {
    n += db.run(
      `UPDATE events SET changes = '[]', data = ? WHERE (project_id = ? OR project_id IS NULL) AND (instr(data, ?) > 0 OR instr(changes, ?) > 0) AND (data IS NULL OR data <> ?)`,
      token,
      projectId,
      id,
      id,
      token,
    ).changes;
  }
  return n;
}

/** Colonnes d'empreinte de toutes les tables : un contenu rangé n'est retiré que si aucune ligne ne le cite plus. */
function contentStillCited(db: Db, sha256: string): boolean {
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  for (const t of tables) {
    const cols = db.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, t.name).filter((c) => /sha256$/i.test(c.name));
    for (const c of cols) {
      if (db.get(`SELECT 1 AS x FROM "${t.name.replace(/"/g, '""')}" WHERE "${c.name.replace(/"/g, '""')}" = ? LIMIT 1`, sha256)) return true;
    }
  }
  return false;
}

export function purgeTrash(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, targets: readonly TrashTarget[] | 'all'): TrashPurgeResult {
  const project = s.projects.get(projectId);
  // D-379 (DATA-N07) : la corbeille d'un projet supprimé (resté actif) peut se vider ; clôturé, archivé ou prêté : refus inchangé.
  if (isProjectTrashed(project) && project.status === 'active') s.projects.assertLentConfirmed(project);
  else s.projects.assertWritable(project);
  // Dans un lot, la transaction n'est qu'un point de reprise : un lot annulé rendrait les lignes sans leurs fichiers déjà effacés.
  if (s.inBatch) throw new PosError('CONFLICT', TRASH_IN_BATCH_MESSAGE);
  const sources = sourcesOf(modules);
  const inTrash = new Map<string, TrashKind>();
  for (const e of listTrash(s, modules, projectId)) inTrash.set(`${e.kind}:${e.id}`, e.kind);
  const wanted = targets === 'all' ? [...inTrash.keys()].map((k) => ({ kind: inTrash.get(k)!, id: k.slice(k.indexOf(':') + 1) })) : targets;
  const byKind = new Map<TrashKind, string[]>();
  for (const t of wanted) {
    if (!inTrash.has(`${t.kind}:${t.id}`)) throw new PosError('VALIDATION', TRASH_NOT_IN_TRASH_MESSAGE, { kind: t.kind, id: t.id });
    const ids = byKind.get(t.kind) ?? [];
    if (!ids.includes(t.id)) ids.push(t.id);
    byKind.set(t.kind, ids);
  }
  const purgeId = newId();
  const counts = TRASH_KINDS.filter((k) => byKind.has(k)).map((kind) => ({ kind, count: byKind.get(kind)!.length }));
  if (counts.length === 0) return { purgeId, purged: [], events: 0, files: 0, filesLeft: [] };

  const files = new Set<string>();
  const contents = new Set<string>();
  const events = s.tx(() =>
    withProtectionsLifted(s.db, () => {
      const owned: PurgeOwned[] = [];
      const itemIds = byKind.get('item') ?? [];
      if (itemIds.length > 0) for (const m of modules) if (m.purgeItemData) owned.push(m.purgeItemData(s, { projectId, itemIds }));
      for (const kind of TRASH_KINDS) {
        const ids = byKind.get(kind);
        if (ids) owned.push(sources.get(kind)!.purge(s, projectId, ids));
      }
      for (const m of modules) m.onTrashPurged?.(s, projectId);
      const targetIds = [...byKind.values()].flat();
      const entityIds = new Set(targetIds);
      for (const o of owned) {
        for (const id of o.entityIds ?? []) entityIds.add(id);
        for (const f of o.files ?? []) files.add(f);
        for (const c of o.contents ?? []) contents.add(c);
      }
      const n = eraseEvents(s.db, purgeId, projectId, [...entityIds], targetIds);
      forgetChainCheck(s.db); // contenus déjà vérifiés remplacés par le jeton (D-397)
      s.db.run('INSERT INTO trash_purges (id, project_id, at, by, counts, events) VALUES (?, ?, ?, ?, ?, ?)', purgeId, projectId, s.now(), s.actor.name, JSON.stringify(counts), n);
      s.record({
        projectId,
        entityKind: 'project',
        entityId: projectId,
        action: 'purged',
        data: { purgeId, counts, events: n, summary: purgeSummary(counts) },
      });
      return n;
    }),
  );

  // Après la validation : fichiers, puis contenus rangés qui ne sont plus cités. Un fichier verrouillé reste (rendu dans `filesLeft`).
  const directory = s.info.directory;
  const filesLeft: string[] = [];
  let removed = 0;
  const purgedItems = new Set(byKind.get('item') ?? []);
  for (const rel of files) {
    const parts = purgeableFile(rel, purgedItems);
    if (!parts || !safeOnDisk(directory, parts)) continue;
    const abs = join(directory, ...parts);
    removeQuietly(abs);
    if (existsSync(abs)) filesLeft.push(parts.join('/'));
    else removed++;
  }
  for (const id of purgedItems) for (const dir of OBJECT_FILE_DIRS) removeEmptyDirs(join(directory, 'files', dir, id));
  const store = workspacePaths(directory).contents;
  for (const sha of contents) {
    if (!/^[0-9a-f]{64}$/.test(sha) || contentStillCited(s.db, sha)) continue;
    const abs = join(store, sha);
    if (!existsSync(abs)) continue;
    removeQuietly(abs);
    if (existsSync(abs)) filesLeft.push(`files/.contents/${sha}`);
    else removed++;
  }
  pruneDamagedFiles(s.db);
  return { purgeId, purged: counts, events, files: removed, filesLeft };
}

const KIND_WORDS: Record<TrashKind, [string, string]> = {
  item: ['élément', 'éléments'],
  report: ['point d’avancement', 'points d’avancement'],
  survey: ['sondage', 'sondages'],
};

export function purgeSummary(counts: readonly { kind: TrashKind; count: number }[]): string {
  const parts = counts.map((c) => `${c.count} ${KIND_WORDS[c.kind][c.count > 1 ? 1 : 0]}`);
  return `Suppression définitive depuis la corbeille : ${parts.join(', ')}`;
}
