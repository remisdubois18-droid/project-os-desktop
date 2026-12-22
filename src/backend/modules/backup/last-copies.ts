/**
 * Dernière copie des fichiers d'un projet (D-485, question 6) : la rotation « garder les N dernières » ne retire jamais la dernière
 * sauvegarde programmée qui contient des fichiers que les suivantes n'ont pas, parce que le dossier du projet ne répondait pas ou que ces
 * fichiers y manquaient. Chaque sauvegarde programmée note ce qui lui manque, d'après son propre contenu (`absent`) ; sans cette note, elle
 * contient tout.
 *
 * Un projet ou un élément effacé définitivement n'est plus dans la base : il ne retient plus aucune sauvegarde. L'effacement et les durées
 * de conservation (D-326, D-379, D-421) passent donc avant cette règle.
 */
import { createHash } from 'node:crypto';
import type { ScheduleView } from '../../../core/contracts/api/backup';
import type { ProjectFolderBackupReport } from '../../../core/contracts/project-folder';
import type { Db } from '../../db/sqlite';
import { DOCUMENTS_FILES_PREFIX, declaredLostFiles, documentsFolderOf } from '../../workspace/integrity';
import type { AbsentFiles, ScheduleEntry, ScheduleWrittenFile } from './schedule-store';

export interface TrackedProject {
  projectId: string;
  name: string;
  /** Restauré sans avoir repris son dossier. */
  waiting: boolean;
  /** `rel` : chemin dans l'Espace de travail ; `key` : ce qui le désigne dans l'état du poste ; `since` : date de son ajout au projet. */
  files: { key: string; rel: string; name: string; since: string }[];
}

/**
 * Projets qui ont leur dossier, ou l'attendent encore après une restauration faite sans leurs fichiers, avec leurs fichiers suivis.
 * L'état du poste est en clair : un fichier y est désigné par une empreinte de son identifiant, jamais par son nom.
 */
export function trackedProjects(db: Db): TrackedProject[] {
  const known = new Map<string, { id: string; since: string }>();
  for (const row of db.all<{ id: string; rel: string; since: string }>(
    `SELECT id, relative_path AS rel, added_at AS since FROM card_files
     UNION ALL SELECT id, relative_path, added_at FROM meeting_attachments
     UNION ALL SELECT d.document_id, d.working_path, i.created_at FROM document_details d JOIN items i ON i.id = d.document_id`,
  ))
    known.set(row.rel, row);
  const projects = new Map<string, TrackedProject>();
  for (const row of db.all<{ projectId: string; name: string; waiting: number; rel: string; fileName: string }>(
    `SELECT f.project_id AS projectId, p.name, f.project_id NOT IN (SELECT project_id FROM project_folders) AS waiting, f.rel, f.file_name AS fileName
     FROM project_folder_files f JOIN projects p ON p.id = f.project_id
     WHERE f.project_id IN (SELECT project_id FROM project_folders) OR f.project_id IN (${WAITING_PROJECTS})
     ORDER BY p.name, f.rel`,
  )) {
    const project = projects.get(row.projectId) ?? { projectId: row.projectId, name: row.name, waiting: row.waiting === 1, files: [] };
    projects.set(row.projectId, project);
    // Retiré du projet depuis : son nom reste noté pour l'ancien dossier, mais il n'est plus à sauvegarder.
    const file = known.get(row.rel);
    if (file === undefined) continue;
    project.files.push({
      key: createHash('sha256').update(file.id).digest('hex').slice(0, 16),
      rel: row.rel,
      name: row.fileName.split('/').at(-1)!,
      since: file.since,
    });
  }
  return [...projects.values()];
}

/** Projets qui avaient leur dossier avant une restauration et ne l'ont pas repris. Leurs fichiers sont dans l'Espace de travail, ou manquent. */
export const WAITING_PROJECTS = 'SELECT project_id FROM project_folder_traces WHERE project_id NOT IN (SELECT project_id FROM project_folders)';

const SINCE_RESTORE = 'Des fichiers manquent depuis une restauration. Retrouvez le dossier du projet depuis sa « Fiche projet ».';

/**
 * Ce qui manque à une sauvegarde qui vient d'être écrite, d'après la liste de ce qu'elle contient ; `undefined` : rien. `tracked` : fichiers
 * suivis au moment de l'instantané de la base, pour qu'un fichier renommé ou ajouté depuis ne soit pas dit absent.
 */
function absentFrom(db: Db, tracked: readonly TrackedProject[], reports: readonly ProjectFolderBackupReport[], written: ReadonlySet<string>): AbsentFiles[] | undefined {
  const out = reports.filter((p) => !p.taken).map((p): AbsentFiles => ({ projectId: p.projectId, files: 'all', ...(p.message ? { why: p.message.slice(0, 500) } : {}) }));
  // Rangés dans le « Dossier des documents » de l'entreprise : jamais dans une sauvegarde, l'écran le dit à part.
  const elsewhere = documentsFolderOf(db) !== null;
  for (const { projectId, waiting, files } of tracked) {
    if (out.some((a) => a.projectId === projectId)) continue;
    const missing = files.filter((f) => !written.has(f.rel) && !(waiting && elsewhere && f.rel.startsWith(DOCUMENTS_FILES_PREFIX)));
    if (missing.length === 0) continue;
    out.push({ projectId, files: waiting && missing.length === files.length ? 'all' : missing.map((f) => f.key), ...(waiting ? { why: SINCE_RESTORE } : {}) });
  }
  return out.length === 0 ? undefined : out;
}

/** À brancher sur une sauvegarde (`createArchive`) pour savoir, une fois publiée, ce qui lui manque. */
export function watchBackup(db: Db) {
  let tracked: TrackedProject[] = [];
  let written: ReadonlySet<string> = new Set();
  return {
    hooks: { onSnapshot: () => void (tracked = trackedProjects(db)), onWritten: (paths: ReadonlySet<string>) => void (written = paths) },
    absent: (reports: readonly ProjectFolderBackupReport[] | undefined) => absentFrom(db, tracked, reports ?? [], written),
  };
}

/** Ce pour quoi une sauvegarde est retenue : un projet, et les noms de ses fichiers qui ne sont que là (`null` : tous). */
export interface HeldFor {
  projectId: string;
  name: string;
  files: string[] | null;
}

/** Un fichier ajouté pendant une sauvegarde, datée de son début, peut y être. */
const ADDED_DURING_MS = 60 * 60_000;

/**
 * Pour chaque sauvegarde qui est la dernière à contenir des fichiers d'un projet, alors qu'une plus récente ne les a pas : lesquels.
 * `copies` : dans l'ordre d'écriture. `present` : seules comptent les sauvegardes retrouvées dans le dossier ; demandé seulement si besoin.
 *
 * Une sauvegarde plus ancienne qu'un fichier ne l'a pas. Une date d'ajout démentie (postérieure à la dernière sauvegarde, ou à une
 * sauvegarde où il manquait déjà) vient d'une horloge avancée : dans le doute, la sauvegarde est réputée l'avoir, et reste.
 */
export function lastCopies(copies: readonly ScheduleWrittenFile[], present: (f: ScheduleWrittenFile) => boolean, projects: () => readonly TrackedProject[]): Map<ScheduleWrittenFile, HeldFor[]> {
  const held = new Map<ScheduleWrittenFile, HeldFor[]>();
  const newest = copies.at(-1);
  // La plus récente a tout : rien à retenir, la base n'est pas lue.
  if (newest?.absent === undefined) return held;
  const known = new Map<ScheduleWrittenFile, boolean>([[newest, true]]);
  const isPresent = (f: ScheduleWrittenFile) => known.get(f) ?? (known.set(f, present(f)), known.get(f)!);
  const until = (f: ScheduleWrittenFile) => new Date(Date.parse(f.createdAt) + ADDED_DURING_MS).toISOString();
  for (const { projectId, name, files } of projects()) {
    const missingFrom = (f: ScheduleWrittenFile) => f.absent?.find((a) => a.projectId === projectId)?.files;
    const lists = copies.flatMap((f) => {
      const missing = missingFrom(f);
      return Array.isArray(missing) ? [{ until: until(f), missing: new Set(missing) }] : [];
    });
    const wrongDate = (f: TrackedProject['files'][number]) => f.since > until(newest) || lists.some((l) => f.since > l.until && l.missing.has(f.key));
    let needed = files.map((f) => ({ ...f, since: wrongDate(f) ? '' : f.since }));
    for (const copy of [...copies].reverse()) {
      if (needed.length === 0) break;
      const missing = missingFrom(copy);
      if (missing === 'all') continue;
      const absent = new Set(missing);
      const has = new Set(needed.filter((f) => f.since <= until(copy) && !absent.has(f.key)));
      if (has.size === 0 || !isPresent(copy)) continue;
      if (copy !== newest) held.set(copy, [...(held.get(copy) ?? []), { projectId, name, files: has.size === files.length ? null : [...has].map((f) => f.name) }]);
      needed = needed.filter((f) => !has.has(f));
    }
  }
  return held;
}

/** La raison n'est gardée que pour la dernière sauvegarde : c'est la seule que l'écran raconte. */
export const withoutReasons = (f: ScheduleWrittenFile): ScheduleWrittenFile => (f.absent ? { ...f, absent: f.absent.map(({ projectId, files }) => ({ projectId, files })) } : f);

/**
 * Compte rendu d'une sauvegarde, projet par projet : ceux qui avaient leur dossier et ceux à qui il manque des fichiers. Il part de ce qui
 * manquait à cette sauvegarde, jamais de la seule place actuelle des projets. `others` : tous les autres, dont les fichiers y sont ; 0 aussi
 * quand on ne peut pas l'affirmer (dossier des documents de l'entreprise, fichiers déclarés perdus).
 */
export function folderReport(db: Db, absent: readonly AbsentFiles[] | undefined, createdAt: string): { folders: ProjectFolderBackupReport[]; others: number } {
  const chosen = new Set(db.all<{ id: string }>('SELECT project_id AS id FROM project_folders WHERE chosen_at <= ?', createdAt).map((r) => r.id));
  const tracked = trackedProjects(db);
  const folders: ProjectFolderBackupReport[] = [];
  let others = 0;
  for (const { id, name, deleted } of db.all<{ id: string; name: string; deleted: number }>('SELECT id, name, deleted_at IS NOT NULL AS deleted FROM projects WHERE created_at <= ? ORDER BY name', createdAt)) {
    const missing = absent?.find((a) => a.projectId === id);
    if (missing === undefined && !chosen.has(id)) {
      if (deleted === 0) others++;
      continue;
    }
    const files = missing?.files;
    const names = Array.isArray(files) ? files.map((key) => tracked.find((p) => p.projectId === id)?.files.find((f) => f.key === key)?.name ?? 'un fichier retiré depuis') : [];
    folders.push({ projectId: id, name, taken: files !== 'all', message: missing?.why ?? null, missing: names });
  }
  const sure = documentsFolderOf(db) === null && declaredLostFiles(db).length === 0;
  return { folders, others: sure ? others : 0 };
}

/** Compte rendu de la dernière sauvegarde programmée ; vide si aucun projet n'a ni n'avait son dossier. */
export function lastFoldersNote(entry: ScheduleEntry | null, db: Db): Pick<ScheduleView, 'lastFolders' | 'lastOthers'> {
  const last = entry?.files.at(-1);
  if (last === undefined) return {};
  const { folders, others } = folderReport(db, last.absent, last.createdAt);
  return folders.length === 0 ? {} : { lastFolders: folders, lastOthers: others };
}
