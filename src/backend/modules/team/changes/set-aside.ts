/**
 * La copie d'ici d'un projet de l'équipe devient un projet à part (D-548). Ses lignes restent où elles sont, sous d'autres identifiants : rien n'est à
 * recopier, donc rien n'est à oublier. Le Journal, lui, ne se réécrit pas : le projet à part reprend ses événements à la suite, et ceux d'origine
 * perdent leur contenu, comme pour toute copie retirée. Chaque table du schéma est lue, sauf celles nommées ici.
 */
import { join } from 'node:path';
import { PosError } from '../../../../core/contracts/errors';
import { newId, UUID_PATTERN } from '../../../../core/domain/ids';
import { TRASH_PORT, type TrashPort } from '../../../../core/trash/port';
import { quoteIdent as q, type Db } from '../../../db/sqlite';
import { closeSync, constants, copyFileSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readdirSync, unlinkSync } from '../../../util/fs';
import { checksumOf } from '../../../util/hash';
import { extendEventChain, lastEventSeq } from '../../../workspace/event-chain';
import { documentPath, documentsFolderOf } from '../../../workspace/integrity';
import type { WorkspaceSession } from '../../../workspace/session';
import { onShares } from '../../../workspace/share-run';
import { planProject, type PlannedTable } from '../../projectfile/select';
import { primaryKeyOf, readSchema, type TableInfo } from '../../projectfile/schema-info';
import { notePendingFiles } from '../../trash/pending-files';
import type { BackendModule } from '../../types';
import { TEAM_TABLES } from './catalog';
import { eraseHere, removeNotedFiles } from './copies';
import { teamChangesOf } from './service';

type Rename = (text: string) => string;
type Cells = Record<string, string | number | null>;

/** Ce que l'équipe échange pour tous, et ce qui n'appartient à aucun projet : l'écrire ici ferait un écart avec les autres ordinateurs. */
const LEFT_ALONE: ReadonlySet<string> = new Set([...TEAM_TABLES, 'events', 'event_chain', '_migrations', 'trash_pending_files']);
/** Identifiants qui ne sont pas la clé de leur ligne ; celui d'un questionnaire ou d'un formulaire est unique dans tout l'Espace de travail. */
const OTHER_IDS: Readonly<Record<string, readonly string[]>> = { events: ['id', 'correlation_id'], meeting_details: ['series_id'], survey_defs: ['form_key'], form_defs: ['form_key'] };
/** Un identifiant, ou le même sans tirets : la clé d'un tableau ajouté en est tirée. */
const IDS = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|[0-9a-f]{32}/g;
const BATCH = 1000;

/**
 * Un identifiant neuf pour chaque objet du projet, dans le même ordre ; ceux déjà donnés (`ids`) restent les mêmes. Ceux des données propres à ce
 * poste ne changent pas : aucune autre copie ne les porte.
 */
function renaming(db: Db, tables: readonly PlannedTable[], ids: Map<string, string>): Rename {
  const keys: string[] = [];
  for (const t of tables) {
    const own = t.name === 'events' ? ['id'] : t.key.length === 1 ? t.key : [];
    for (const column of new Set([...own, ...(OTHER_IDS[t.name] ?? [])])) {
      for (const { v } of db.all<{ v: string | number }>(`SELECT DISTINCT t.${q(column)} AS v FROM ${t.from} AND t.${q(column)} IS NOT NULL ORDER BY v`, ...t.params)) {
        const id = String(v);
        if (own.includes(column)) keys.push(id);
        if (ids.has(id) || !UUID_PATTERN.test(id)) continue;
        const fresh = newId();
        ids.set(id, fresh).set(id.replaceAll('-', ''), fresh.replaceAll('-', ''));
      }
    }
  }
  const rename: Rename = (text) => text.replace(IDS, (id) => ids.get(id) ?? id);
  // Une clé gardée telle quelle ferait refuser la même ligne quand l'équipe l'enverra.
  if (keys.some((id) => rename(id) === id)) throw new PosError('INTERNAL', 'Cette copie porte un identifiant que cette version ne sait pas changer. Rien n’a changé.');
  return rename;
}

interface Rewrite {
  sql: string;
  values: unknown[];
}

/** Lignes d'une table qui citent un identifiant changé, à écrire plus tard : une portée se lit à travers d'autres tables. */
function rewrites(db: Db, info: TableInfo, from: string, params: readonly string[], rename: Rename): Rewrite[] {
  const pk = primaryKeyOf(info);
  const key = pk.length > 0 ? pk.map(q) : ['rowid'];
  const texts = info.columns.filter((c) => !/INT|REAL/i.test(c.type)).map((c) => c.name);
  if (texts.length === 0) return [];
  const select = [...key.map((k, i) => `t.${k} AS ${q(`key ${i}`)}`), ...texts.map((c) => `t.${q(c)} AS ${q(c)}`)].join(', ');
  return db.all<Cells>(`SELECT ${select} FROM ${from}`, ...params).flatMap((row): Rewrite[] => {
    const now = Object.fromEntries(texts.flatMap((c) => (typeof row[c] === 'string' && rename(row[c]) !== row[c] ? [[c, rename(row[c])]] : [])));
    // L'empreinte d'un compte rendu publié suit son texte.
    if (info.name === 'meeting_minutes' && now.sections !== undefined && row.checksum === checksumOf(JSON.parse(String(row.sections)))) now.checksum = checksumOf(JSON.parse(now.sections));
    const changed = Object.keys(now);
    if (changed.length === 0) return [];
    return [{ sql: `UPDATE ${q(info.name)} SET ${changed.map((c) => `${q(c)} = ?`).join(', ')} WHERE ${key.map((k) => `${k} = ?`).join(' AND ')}`, values: [...changed.map((c) => now[c]), ...key.map((_, i) => row[`key ${i}`])] }];
  });
}

/** Événements du projet repris à la suite du Journal ; rend le nouveau numéro de chacun. Une ligne d'équipe garde le repère de son acte : il ne se dit qu'une fois. */
function copyEvents(db: Db, info: TableInfo, projectId: string, rename: Rename): Map<number, number> {
  const last = lastEventSeq(db);
  const columns = info.columns.map((c) => c.name).filter((c) => c !== 'seq');
  const insert = `INSERT INTO events (${columns.map(q).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
  const seqs = new Map<number, number>();
  for (let after = 0; ; ) {
    const rows = db.all<Cells & { seq: number }>(`SELECT * FROM events WHERE project_id = ? AND seq > ? AND seq <= ? ORDER BY seq LIMIT ${BATCH}`, projectId, after, last);
    for (const row of rows) {
      seqs.set(Number(row.seq), Number(db.run(insert, ...columns.map((c) => (typeof row[c] === 'string' && !(c === 'correlation_id' && row.entity_kind === 'team') ? rename(row[c]) : row[c]))).lastInsertRowid));
      after = Number(row.seq);
    }
    if (rows.length < BATCH) break;
  }
  extendEventChain(db, last);
  return seqs;
}

/** Dossiers de l'Espace de travail qui portent l'identifiant d'un objet du projet. */
function foldersOf(directory: string, rename: Rename): string[] {
  const inside = (rel: string): string[] => readdirSync(join(directory, rel)).map((name) => `${rel}/${name}`).filter((path) => lstatSync(join(directory, path)).isDirectory());
  return inside('files').flatMap(inside).filter((rel) => rename(rel) !== rel);
}

/** Les documents que ce poste range dans le Dossier des documents. D'autres personnes y lisent peut-être l'original : il reste. */
interface Outside {
  versions: string;
  copies: string[];
}
const versionsOf = (db: Db, projectId: string) => db.all<{ id: string; rel: string; sha256: string }>('SELECT document_id AS id, relative_path AS rel, sha256 FROM document_versions WHERE project_id = ? ORDER BY id', projectId);

/** Mené sur la vue du dossier partagé (D-490) : peut être refait, et n'y écrit rien s'il échoue. */
function copyOutside(s: WorkspaceSession, projectId: string, rename: Rename): Outside {
  const folder = documentsFolderOf(s.db);
  const versions = versionsOf(s.db, projectId);
  const found = folder === null ? [] : [...new Set(versions.map((v) => v.id))].filter((id) => existsSync(join(folder, id)));
  // Aucun document lisible : le dossier est absent, la copie à part perdrait les siens.
  if (folder !== null && versions.length > 0 && found.length === 0 && !versions.some((v) => existsSync(documentPath(s.db, s.info.directory, { ...v, by: null })))) {
    throw new PosError('CONFLICT', 'Les documents de votre copie sont introuvables : le Dossier des documents de ce poste ne répond pas. Rien n’a changé.');
  }
  for (const id of found) copyFolder(join(folder!, id), join(folder!, rename(id)), rename, () => undefined);
  return { versions: JSON.stringify(versions), copies: found.map((id) => join(folder!, rename(id))) };
}

function copyFolder(from: string, to: string, rename: Rename, copied: (path: string) => void): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const [source, target] = [join(from, name), join(to, rename(name))];
    const st = lstatSync(source);
    if (st.isDirectory()) copyFolder(source, target, rename, copied);
    if (!st.isFile()) continue;
    copyFileSync(source, target, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
    copied(target);
  }
}
/** Une vue retire des fichiers, jamais un dossier : il reste vide. */
function emptyFolder(path: string): void {
  for (const name of readdirSync(path)) {
    const inside = join(path, name);
    if (lstatSync(inside).isDirectory()) emptyFolder(inside);
    else unlinkSync(inside);
  }
}
/** L'original part juste après : la copie doit être sur le disque avant lui. Un fichier en lecture seule s'écrit au rythme du système. */
function settle(path: string): void {
  let fd: number;
  try {
    fd = openSync(path, 'r+');
  } catch {
    return;
  }
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

/** « Site public (ma copie) », et un code libre : celui d'origine revient avec le projet de l'équipe. */
function freeNames(db: Db, project: { name: string; code: string | null }): { name: string; code: string | null } {
  const free = (column: 'name' | 'code', of: (n: number) => string): string => {
    for (let n = 1; ; n++) if (!db.get(`SELECT 1 AS x FROM projects WHERE ${column} = ?`, of(n))) return of(n);
  };
  return {
    name: free('name', (n) => `${project.name} (ma copie${n > 1 ? ` ${n}` : ''})`),
    code: project.code === null ? null : free('code', (n) => `${project.code}-COPIE${n > 1 ? `-${n}` : ''}`),
  };
}

const failed = (e: unknown): PosError => (PosError.is(e) ? e : new PosError('INTERNAL', 'Votre copie n’a pas pu être mise à part. Rien n’a changé.'));

/** Tout ou rien. Rend le projet à part ; l'original n'est plus ici. `check` : ce qui permet le geste, revu après la copie des documents partagés. */
export async function setCopyAside(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, check: () => void): Promise<{ id: string; name: string }> {
  check();
  const ids = new Map<string, string>();
  const rename = renaming(s.db, planProject(s.db, modules, projectId).tables, ids);
  let outside: Outside | null = null;
  try {
    outside = await onShares(s, () => copyOutside(s, projectId, rename));
    check();
    if (JSON.stringify(versionsOf(s.db, projectId)) !== outside.versions) throw new PosError('CONFLICT', 'Un document de votre copie vient de changer. Recommencez.');
    return moveRows(s, modules, projectId, ids);
  } catch (e) {
    const copies = outside?.copies ?? [];
    // Un dossier qui se tait garde ces copies, que rien ne cite.
    if (copies.length > 0) await Promise.resolve().then(() => onShares(s, () => copies.forEach(emptyFolder))).catch(() => undefined);
    throw failed(e);
  }
}

function moveRows(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string, ids: Map<string, string>): { id: string; name: string } {
  const { db } = s;
  const schema = readSchema(db);
  const { tables } = planProject(db, modules, projectId);
  const rename = renaming(db, tables, ids);
  const [id, step] = [rename(projectId), newId()];
  const folders = foldersOf(s.info.directory, rename);
  // Notées avant d'exister : un arrêt en chemin ne laisse pas de fichiers sans propriétaire.
  s.tx(() => notePendingFiles(s, step, step, folders.map((rel) => ({ kind: 'dir', path: rename(rel) }))));
  try {
    const names = freeNames(db, db.get<{ name: string; code: string | null }>('SELECT name, code FROM projects WHERE id = ?', projectId)!);
    for (const rel of folders) copyFolder(join(s.info.directory, rel), join(s.info.directory, rename(rel)), rename, settle);
    teamChangesOf(s).locally(() => {
      db.exec('PRAGMA defer_foreign_keys = ON');
      const restore = s.service<TrashPort>(TRASH_PORT, () => { throw new Error('La corbeille n’est pas prête.'); }).lift();
      const carried = new Map(tables.map((t) => [t.name, t]));
      const planned = [...schema.values()].flatMap((info) => {
        if (LEFT_ALONE.has(info.name) || info.name.startsWith('team_')) return [];
        // Un lien venu d'un autre projet suit la copie ; le reste du contenu des autres projets ne se touche pas.
        const own = info.name === 'links' ? undefined : carried.get(info.name);
        return rewrites(db, info, own?.from ?? `${q(info.name)} t`, own?.params ?? [], rename);
      });
      for (const { sql, values } of planned) db.run(sql, ...values);
      const before = lastEventSeq(db);
      const seqs = copyEvents(db, schema.get('events')!, projectId, rename);
      // Rien de neuf dans cette copie du Journal pour qui l'avait déjà lu.
      db.run('UPDATE activity_seen SET seq = ? WHERE seq >= ?', lastEventSeq(db), before);
      const project = s.projects.get(id);
      db.run('UPDATE projects SET name = ?, code = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', names.name, names.code, s.now(), s.actor.name, id);
      const changes = [{ field: 'name', before: project.name, after: names.name }, ...(names.code === null ? [] : [{ field: 'code', before: project.code, after: names.code }])];
      const { seq } = s.record({ projectId: id, entityKind: 'project', entityId: id, action: 'updated', changes, data: { summary: 'Copie mise à part, pour recevoir celle de l’équipe' } });
      // Un changement de méthode s'annule tant que rien ne l'a suivi : la mise à part ne compte pas.
      const lastOwn = [...seqs.keys()].at(-1) ?? 0;
      for (const m of db.all<{ id: string; at: number }>('SELECT id, event_seq AS at FROM project_migrations WHERE project_id = ?', id)) {
        db.run('UPDATE project_migrations SET event_seq = ? WHERE id = ?', Number(m.at) >= lastOwn ? seq : (seqs.get(Number(m.at)) ?? 0), m.id);
      }
      eraseHere(s, projectId, true);
      db.run('DELETE FROM trash_pending_files WHERE purge_id = ?', step);
      notePendingFiles(s, step, projectId, folders.map((rel) => ({ kind: 'dir', path: rel })));
      restore();
    });
    return { id, name: names.name };
  } finally {
    // Réussi : les fichiers d'origine. Sinon : ceux qui venaient d'être copiés.
    removeNotedFiles(s);
  }
}
