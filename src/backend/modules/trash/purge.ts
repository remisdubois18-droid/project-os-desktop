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
 *   5. les fichiers à retirer sont notés (`pending-files.ts`, D-841).
 *   Après la validation : fichiers retirés du disque, puis contenus rangés dans le magasin qui ne sont plus cités
 *   par aucune ligne. Un fichier verrouillé reste, est rendu dans `filesLeft` et repris à l'ouverture suivante, comme après un arrêt.
 * - `secure_delete` est actif sur la base (`db/sqlite.ts`) : les pages libérées sont écrasées par des zéros.
 * - Les sauvegardes déjà faites ne sont pas réécrites : elles gardent leur copie jusqu'à leur remplacement (limite écrite, D-326).
 */
import { forgetChainCheck } from '../../workspace/event-chain';
import { join } from 'node:path';
import { SHA256_HEX } from '../../../core/contracts/capture';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { isProjectTrashed } from '../../../core/domain/project-trash';
import { RETENTION_HOLDS_PORT, type RetentionHolds } from '../../../core/retention/port';
import { TRASH_KINDS, type PurgedEventData, type TrashEntry, type TrashKind, type TrashPurgeResult, type TrashTarget } from '../../../core/trash';
import type { Db } from '../../db/sqlite';
import { pruneDamagedFiles } from '../../workspace/file-checks';
import type { WorkspaceSession } from '../../workspace/session';
import { teamOfProject } from '../../workspace/shared-projects';
import type { BackendModule, PurgeOwned, TrashSource } from '../types';
import { OBJECT_FILE_DIRS, removeEmptyDirs } from './disk';
import { formerIds, leftOnDisk } from './files';
import { notePendingFiles, removePendingFiles } from './pending-files';

export const TRASH_IN_BATCH_MESSAGE = 'Une opération en plusieurs étapes est en cours : la suppression définitive se fait en dehors, rien n’a été effacé.';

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

export const TRASH_NOT_IN_TRASH_MESSAGE = 'Seul un objet déjà dans la corbeille de ce projet peut être supprimé définitivement : rien n’a été effacé.';

const PROTECTION_NAME = /_(no_update|no_delete|no_delete_published|immutable|frozen)$/;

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
  const restore = liftProtections(db);
  const out = fn();
  restore();
  return out;
}

/** Même retrait, rétabli par l'appelant avant la validation : la réunion des changements d'une équipe ne sait qu'en chemin si elle en a besoin (D-532). */
export function liftProtections(db: Db): () => void {
  if (!db.inTransaction) throw new Error('Les protections ne se lèvent que dans une transaction.');
  const triggers = db
    .all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL ORDER BY name")
    .filter((t) => PROTECTION_NAME.test(t.name) && /RAISE\s*\(\s*ABORT/i.test(t.sql));
  for (const t of triggers) db.exec(`DROP TRIGGER "${t.name.replace(/"/g, '""')}"`);
  return () => {
    for (const t of triggers) db.exec(t.sql);
  };
}

const CHUNK = 400;
function chunks<T>(values: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += CHUNK) out.push(values.slice(i, i + CHUNK));
  return out;
}

/** Efface le contenu des événements qui concernent les identifiants donnés (jeton). Rend le nombre d'événements touchés. */
export function eraseEvents(db: Db, purgeId: string, projectId: string, entityIds: readonly string[], citedIds: readonly string[]): number {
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
  // Identifiant cité ailleurs (lien, pièce, ligne d'un autre module) : même effacement.
  return n + eraseCitedEvents(db, token, citedIds, '(project_id = ? OR project_id IS NULL)', projectId);
}

/** Un identifiant du produit, à toute place du texte : deux identifiants accolés se lisent tous les deux. */
const UUID_ANYWHERE = /(?=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))/g;
const UUID_ALONE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** En dessous, une recherche par identifiant coûte moins qu'une lecture de tout le Journal. */
const FEW_IDS = 4;
const EVENTS_READ = 500;

/**
 * Efface le contenu des événements de cette portée qui citent l'un des identifiants (D-1320). Le Journal se lit une seule fois, quel que soit
 * leur nombre : le relire pour chaque élément bloquait l'application plus de deux minutes pour un projet de 2 800 éléments.
 */
export function eraseCitedEvents(db: Db, token: string, citedIds: readonly string[], scope: string, projectId: string): number {
  const uuids = new Set(citedIds.filter((id) => UUID_ALONE.test(id)));
  const oneByOne = uuids.size <= FEW_IDS ? citedIds : citedIds.filter((id) => !uuids.has(id));
  let n = 0;
  for (const id of new Set(oneByOne)) {
    n += db.run(`UPDATE events SET changes = '[]', data = ? WHERE ${scope} AND (instr(data, ?) > 0 OR instr(changes, ?) > 0) AND (data IS NULL OR data <> ?)`, token, projectId, id, id, token).changes;
  }
  if (uuids.size <= FEW_IDS) return n;
  const cites = (text: string | null): boolean => {
    if (text !== null) for (const m of text.matchAll(UUID_ANYWHERE)) if (uuids.has(m[1]!)) return true;
    return false;
  };
  // `NOT INDEXED` : la page suivante reprend après la dernière lue. Par l'index des projets, chaque page relirait et trierait tout ce qui reste.
  for (let after = -1; ; ) {
    const rows = db.all<{ seq: number; data: string | null; changes: string | null }>(
      `SELECT seq, data, changes FROM events NOT INDEXED WHERE seq > ? AND ${scope} AND (data IS NULL OR data <> ?) ORDER BY seq LIMIT ${EVENTS_READ}`,
      after,
      projectId,
      token,
    );
    if (rows.length === 0) return n;
    const found = rows.filter((r) => cites(r.data) || cites(r.changes)).map((r) => r.seq);
    if (found.length > 0) n += db.run("UPDATE events SET changes = '[]', data = ? WHERE seq IN (SELECT value FROM json_each(?))", token, JSON.stringify(found)).changes;
    after = rows.at(-1)!.seq;
  }
}

export function purgeTrash(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, targets: readonly TrashTarget[] | 'all'): TrashPurgeResult {
  const project = s.projects.get(projectId);
  // D-379 (DATA-N07) : la corbeille d'un projet supprimé (resté actif) peut se vider ; clôturé, archivé ou prêté : refus inchangé.
  if (isProjectTrashed(project) && project.status === 'active') s.projects.assertLentConfirmed(project);
  else s.projects.assertWritable(project);
  const held = s.service<RetentionHolds>(RETENTION_HOLDS_PORT, () => ({ reason: () => null })).reason(projectId);
  if (held !== null) throw new PosError('FORBIDDEN', `Ce projet est gelé (motif : ${held}) : dégelez-le dans « Durées de conservation » avant de vider sa corbeille. Rien n’a été effacé.`);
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

  const purgedItems = new Set(byKind.get('item') ?? []);
  const events = s.tx(() =>
    withProtectionsLifted(s.db, () => {
      const files = new Set<string>();
      const contents = new Set<string>();
      const owned: PurgeOwned[] = [];
      const itemIds = byKind.get('item') ?? [];
      for (const { id, path } of leftOnDisk(s, byKind.get('file') ?? [])) notePendingFiles(s, purgeId, id, [{ kind: 'file', path }]);
      const former = formerIds(s, byKind.get('file') ?? []);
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
      // Notés dans la transaction (D-841) : un arrêt, ou un fichier retenu par un autre logiciel, ne laisse pas un contenu effacé sur le disque.
      for (const rel of files) {
        const parts = purgeableFile(rel, purgedItems);
        if (parts) notePendingFiles(s, purgeId, parts[2]!, [{ kind: 'file', path: parts.join('/') }]);
      }
      notePendingFiles(s, purgeId, purgeId, [...contents].filter((sha) => SHA256_HEX.test(sha)).map((path) => ({ kind: 'content', path })));
      // Projet partagé, des pièces retirées seulement : elles ne sont que sur ce poste. Le Journal de l'équipe ne s'efface pas pour elles.
      if (teamOfProject(s.db, projectId) !== null && counts.every((c) => c.kind === 'file')) return 0;
      const n = eraseEvents(s.db, purgeId, projectId, [...entityIds], [...targetIds, ...former]);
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

  // Après la validation : fichiers, puis contenus rangés qui ne sont plus cités. Un fichier verrouillé reste noté (rendu dans `filesLeft`).
  const { removed, left: filesLeft } = removePendingFiles(s, purgeId);
  for (const id of purgedItems) for (const dir of OBJECT_FILE_DIRS) removeEmptyDirs(join(s.info.directory, 'files', dir, id));
  pruneDamagedFiles(s.db);
  return { purgeId, purged: counts, events, files: removed, filesLeft };
}

/** Voir `TrashPort.eraseRows`. */
export function eraseRows(s: WorkspaceSession, projectId: string, ids: readonly string[], summary: string, remove: () => void): void {
  s.projects.assertWritable(s.projects.get(projectId));
  if (s.inBatch) throw new PosError('CONFLICT', TRASH_IN_BATCH_MESSAGE);
  s.tx(() =>
    withProtectionsLifted(s.db, () => {
      remove();
      const purgeId = newId();
      const events = eraseEvents(s.db, purgeId, projectId, ids, ids);
      forgetChainCheck(s.db);
      // Sans cette trace, le contrôle du Journal prendrait les lignes vidées pour des lignes réécrites (D-397).
      s.record({ projectId, entityKind: 'project', entityId: projectId, action: 'purged', data: { purgeId, events, summary } });
    }),
  );
}

const KIND_WORDS: Record<TrashKind, [string, string]> = {
  item: ['élément', 'éléments'],
  report: ['point d’avancement', 'points d’avancement'],
  survey: ['sondage', 'sondages'],
  file: ['pièce jointe', 'pièces jointes'],
};

export function purgeSummary(counts: readonly { kind: TrashKind; count: number }[]): string {
  const parts = counts.map((c) => `${c.count} ${KIND_WORDS[c.kind][c.count > 1 ? 1 : 0]}`);
  return `Suppression définitive depuis la corbeille : ${parts.join(', ')}`;
}
