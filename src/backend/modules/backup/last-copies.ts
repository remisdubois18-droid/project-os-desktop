/**
 * Dernière copie des fichiers d'un projet (D-485, question 6) : la rotation « garder les N dernières » ne retire jamais la dernière
 * sauvegarde programmée qui contient des fichiers que les suivantes n'ont pas, parce que le dossier du projet ne répondait pas ou que ces
 * fichiers y manquaient. Chaque sauvegarde programmée note ce qui lui manque (`absent`) ; sans cette note, elle contient tout.
 *
 * Un projet ou un élément effacé définitivement n'est plus dans la base : il ne retient plus aucune sauvegarde. L'effacement et les durées
 * de conservation (D-326, D-379, D-421) passent donc avant cette règle.
 */
import { createHash } from 'node:crypto';
import type { ScheduleView } from '../../../core/contracts/api/backup';
import type { ProjectFolderBackupReport } from '../../../core/contracts/project-folder';
import type { Db } from '../../db/sqlite';
import type { FolderBackup } from '../../workspace/project-folders';
import { ABSENT_FILES_MAX, type AbsentFiles, type ScheduleEntry, type ScheduleWrittenFile } from './schedule-store';

export interface TrackedProject {
  projectId: string;
  name: string;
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
  for (const row of db.all<{ projectId: string; name: string; rel: string; fileName: string; since: string }>(
    `SELECT f.project_id AS projectId, p.name, f.rel, f.file_name AS fileName, p.created_at AS since
     FROM project_folder_files f JOIN projects p ON p.id = f.project_id
     WHERE f.project_id IN (SELECT project_id FROM project_folders) OR f.project_id IN (${WAITING_PROJECTS})
     ORDER BY p.name, f.rel`,
  )) {
    const project = projects.get(row.projectId) ?? { projectId: row.projectId, name: row.name, files: [] };
    projects.set(row.projectId, project);
    const file = known.get(row.rel);
    project.files.push({
      key: createHash('sha256').update(file?.id ?? row.rel).digest('hex').slice(0, 16),
      rel: row.rel,
      name: row.fileName.split('/').at(-1)!,
      since: file?.since ?? row.since,
    });
  }
  return [...projects.values()];
}

/** Projets restaurés sans les fichiers de leur dossier, tant que ce dossier n'a pas été repris. */
const WAITING_PROJECTS = 'SELECT project_id FROM project_folder_traces WHERE taken = 0 AND project_id NOT IN (SELECT project_id FROM project_folders)';

/** Ce qui manque à une sauvegarde qui vient d'être écrite ; `undefined` : rien. */
export function absentFrom(db: Db, reports: readonly ProjectFolderBackupReport[], absent: FolderBackup['absent']): AbsentFiles[] | undefined {
  const out: AbsentFiles[] = reports.filter((p) => !p.taken).map((p) => ({ projectId: p.projectId, files: 'all', ...(p.message ? { why: p.message.slice(0, 500) } : {}) }));
  for (const { project_id } of db.all<{ project_id: string }>(WAITING_PROJECTS)) {
    out.push({ projectId: project_id, files: 'all', why: 'Ses fichiers manquent depuis une restauration. Retrouvez son dossier depuis la page du projet.' });
  }
  if (absent.length > 0) {
    const keys = new Map(trackedProjects(db).flatMap((p) => p.files.map((f) => [f.rel, f.key])));
    for (const projectId of new Set(absent.map((a) => a.projectId))) {
      const files = absent.filter((a) => a.projectId === projectId).flatMap((a) => keys.get(a.rel) ?? []);
      if (files.length > 0) out.push({ projectId, files: files.length > ABSENT_FILES_MAX ? 'many' : files });
    }
  }
  return out.length === 0 ? undefined : out;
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
 * `copies` : dans l'ordre d'écriture. `present` : seules comptent les sauvegardes retrouvées dans le dossier.
 */
export function lastCopies(copies: readonly ScheduleWrittenFile[], present: (f: ScheduleWrittenFile) => boolean, projects: () => readonly TrackedProject[]): Map<ScheduleWrittenFile, HeldFor[]> {
  const held = new Map<ScheduleWrittenFile, HeldFor[]>();
  // La plus récente a tout : rien à retenir, la base n'est pas lue.
  if (copies.at(-1)?.absent === undefined) return held;
  const newestFirst = [...copies].reverse().filter((f, i) => i === 0 || present(f));
  for (const { projectId, name, files } of projects()) {
    const hold = (f: ScheduleWrittenFile, only: string[] | null) => {
      if (f !== newestFirst[0]) held.set(f, [...(held.get(f) ?? []), { projectId, name, files: only }]);
    };
    let needed = files;
    let partial = false;
    for (const copy of newestFirst) {
      if (needed.length === 0) break;
      const missing = copy.absent?.find((a) => a.projectId === projectId)?.files;
      if (missing === 'all') continue;
      const until = new Date(Date.parse(copy.createdAt) + ADDED_DURING_MS).toISOString();
      if (missing === 'many') {
        // On ne sait plus dire ce qu'elle a : la plus récente de ce genre reste, et ne dispense de garder aucune autre.
        if (!partial && needed.some((f) => f.since <= until)) hold(copy, null);
        partial = true;
        continue;
      }
      const has = new Set(needed.filter((f) => f.since <= until && !missing?.includes(f.key)));
      if (has.size === 0) continue;
      hold(copy, has.size === files.length ? null : [...has].map((f) => f.name));
      needed = needed.filter((f) => !has.has(f));
    }
  }
  return held;
}

/** La raison n'est gardée que pour la dernière sauvegarde : c'est la seule que l'écran raconte. */
export const withoutReasons = (f: ScheduleWrittenFile): ScheduleWrittenFile => (f.absent ? { ...f, absent: f.absent.map(({ projectId, files }) => ({ projectId, files })) } : f);

/** Compte rendu de la dernière sauvegarde programmée, projet par projet, pour ceux qui ont leur dossier ; vide s'il n'y en a aucun. */
export function lastFoldersNote(entry: ScheduleEntry | null, db: Db): Pick<ScheduleView, 'lastFolders' | 'lastOthers'> {
  const last = entry?.files.at(-1);
  if (last === undefined) return {};
  const projects = trackedProjects(db);
  const rows = db.all<{ id: string; name: string }>(
    `SELECT id, name FROM projects WHERE id IN (SELECT project_id FROM project_folders WHERE chosen_at <= ?) OR id IN (${WAITING_PROJECTS}) ORDER BY name`,
    last.createdAt,
  );
  if (rows.length === 0) return {};
  const folders = rows.map(({ id, name }): ProjectFolderBackupReport => {
    const absent = last.absent?.find((a) => a.projectId === id);
    const files = absent && Array.isArray(absent.files) ? absent.files : [];
    const names = projects.find((p) => p.projectId === id)?.files.filter((f) => files.includes(f.key)).map((f) => f.name) ?? [];
    return {
      projectId: id,
      name,
      taken: absent?.files !== 'all',
      message: absent?.why ?? null,
      missing: absent?.files === 'many' ? [`plus de ${ABSENT_FILES_MAX} fichiers`] : names,
    };
  });
  const all = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM projects WHERE created_at <= ?', last.createdAt)!.n;
  return { lastFolders: folders, lastOthers: Math.max(0, all - rows.length) };
}
