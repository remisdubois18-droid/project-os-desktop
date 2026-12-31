/**
 * Dernière copie des fichiers d'un projet (D-485, question 6) : la rotation « garder les N dernières » ne retire jamais la dernière
 * sauvegarde programmée qui contient des fichiers que les suivantes n'ont pas, parce que le dossier du projet ne répondait pas ou que ces
 * fichiers y manquaient. Chaque sauvegarde programmée note ce qui lui manque, d'après son propre contenu (`absent`) ; sans cette note, elle
 * contient tout.
 *
 * Un projet ou un élément effacé définitivement n'est plus dans la base : il ne retient plus aucune sauvegarde. L'effacement et les durées
 * de conservation (D-326, D-379, D-421) passent donc avant cette règle.
 */
import { DOCUMENT_USES } from '../../workspace/document-contents';
import { createHash } from 'node:crypto';
import type { ScheduleView } from '../../../core/contracts/api/backup';
import type { ProjectFolderBackupReport } from '../../../core/contracts/project-folder';
import type { Db } from '../../db/sqlite';
import { declaredLostFiles, documentsFolderOf, lostKey, requiredFiles, type FileProblem, type RequiredFile } from '../../workspace/integrity';
import { TRASHED_PIECE } from '../../../core/contracts/api/backup';
import { keptName } from '../../workspace/kept-contents';
import { labelOf, pieceLabel } from './piece-labels';
import type { AbsentFiles, ScheduleEntry, ScheduleWrittenFile } from './schedule-store';
import type { TrackedProject } from './last-holders';

export { lastCopies, type HeldFor, type TrackedProject } from './last-holders';

/** Projets qui avaient leur dossier avant une restauration et ne l'ont pas repris. Leurs fichiers sont dans l'Espace de travail, ou manquent. */
export const WAITING_PROJECTS = 'SELECT project_id FROM project_folder_traces WHERE project_id NOT IN (SELECT project_id FROM project_folders)';

/**
 * Fichiers dont la perte se verrait : ceux d'un dossier de projet, documents compris, et les pièces jointes de tous les projets. Un document
 * rangé dans l'Espace de travail repart de sa dernière version : il n'est suivi que si le projet a ou avait son dossier.
 * L'état du poste est en clair : un fichier y est désigné par une empreinte de son identifiant, jamais par son nom.
 */
export function trackedProjects(db: Db): TrackedProject[] {
  const projects = new Map<string, TrackedProject>();
  for (const row of db.all<{ id: string; rel: string; since: string; projectId: string; name: string; folder: number; restored: number; fileName: string | null; placed: string | null; asleep: string | null }>(
    `SELECT x.id, x.rel, x.since, p.id AS projectId, p.name, x.fileName, f.file_name AS placed, x.asleep,
       p.id IN (SELECT project_id FROM project_folders) AS folder, p.id IN (${WAITING_PROJECTS}) AS restored
     FROM (
       SELECT a.id, a.relative_path AS rel, a.added_at AS since, a.file_name AS fileName, a.item_id AS item, i.project_id, IIF(i.deleted_at IS NULL, NULL, 'à la corbeille') AS asleep
         FROM card_files a JOIN items i ON i.id = a.item_id
       UNION ALL SELECT a.id, a.relative_path, a.added_at, a.file_name, a.meeting_id, i.project_id, IIF(i.deleted_at IS NULL, NULL, 'à la corbeille')
         FROM meeting_attachments a JOIN items i ON i.id = a.meeting_id
       UNION ALL SELECT d.document_id, d.working_path, d.created_at, NULL, d.document_id, d.project_id, CASE WHEN i.deleted_at IS NOT NULL THEN 'à la corbeille' WHEN d.archived_at IS NOT NULL THEN 'archivé' END
         FROM document_details d JOIN items i ON i.id = d.document_id
     ) x JOIN projects p ON p.id = x.project_id LEFT JOIN project_folder_files f ON f.rel = x.rel AND f.project_id = p.id
     WHERE x.rel LIKE 'files/%' ORDER BY p.name, x.rel`,
  )) {
    const place = row.folder === 1 ? 'folder' : row.restored === 1 ? 'restored' : 'workspace';
    // Sans nom noté : une pièce jointe rangée dans l'Espace de travail. Dans un dossier de projet, tout fichier suivi a le sien.
    if (row.placed === null && (row.fileName === null || place === 'folder')) continue;
    if (row.fileName === null && place === 'workspace') continue;
    const project = projects.get(row.projectId) ?? { projectId: row.projectId, name: row.name, place, files: [] };
    projects.set(row.projectId, project);
    const name = (row.placed ?? row.fileName!).split('/').at(-1)!;
    project.files.push({ key: createHash('sha256').update(row.id).digest('hex').slice(0, 16), rel: row.rel, name: row.asleep === null ? name : `${name} (${row.asleep})`, since: row.since });
  }
  return [...projects.values()];
}

/**
 * Pièces conservées (versions, modèles, enregistrements, imports, extensions) dont une sauvegarde peut se faire sans (D-1032), suivies comme
 * les fichiers d'un projet, sous ce nom qui n'est celui d'aucun : la dernière sauvegarde qui en contient une reste. Une version plus ancienne
 * du logiciel l'ignore. Déclarée perdue ou effacée, une pièce n'est plus exigée et ne retient plus rien.
 */
export const KEPT_PIECES = 'pieces-conservees';
const pieceKey = (f: RequiredFile): string => createHash('sha256').update(lostKey(f)).digest('hex').slice(0, 16);
const CREATED: Readonly<Record<string, string>> = {
  document_versions: 'SELECT relative_path AS path, MIN(created_at) AS at FROM document_versions GROUP BY relative_path',
  document_template_versions: 'SELECT relative_path AS path, MIN(created_at) AS at FROM document_template_versions GROUP BY relative_path',
  recordings: 'SELECT file_path AS path, MIN(created_at) AS at FROM recordings GROUP BY file_path',
  import_batches: 'SELECT stored_path AS path, MIN(created_at) AS at FROM import_batches GROUP BY stored_path',
  extension_versions: "SELECT 'files/' || stored_path AS path, MIN(installed_at) AS at FROM extension_versions GROUP BY stored_path",
};
function trackedPieces(db: Db): TrackedProject {
  const dates = new Map(Object.entries(CREATED).flatMap(([table, sql]) => db.all<{ path: string; at: string | null }>(sql).map((r) => [`${table}\n${r.path}`, r.at ?? ''] as const)));
  const files = new Map(requiredFiles(db).map((f) => [pieceKey(f), { key: pieceKey(f), rel: f.path, name: f.path.split('/').at(-1)!.replace(/^v\d+-/, ''), since: dates.get(`${f.table}\n${f.path}`) ?? '' }]));
  return { projectId: KEPT_PIECES, name: '', place: 'workspace', files: [...files.values(), ...trackedTrash(db)] };
}
/** Pièces jointes retirées (D-1031), par leur contenu dans le magasin ; une sauvegarde d'avant le retrait les a sur leur élément. */
const trackedTrash = (db: Db): TrackedProject['files'] =>
  db
    .all<{ id: string; name: string; sha256: string; since: string }>('SELECT id, file_name AS name, sha256, added_at AS since FROM trash_files')
    .map((r) => ({ key: createHash('sha256').update(r.id).digest('hex').slice(0, 16), rel: keptName(r.sha256), name: `${r.name} (à la corbeille)`, since: r.since }));
/** Tout ce que la rotation ne doit pas perdre. */
export const trackedFiles = (db: Db): TrackedProject[] => [...trackedProjects(db), trackedPieces(db)];

/** Ce qu'il faut faire quand des fichiers manquent, selon l'endroit où ils devraient être. */
const WHY_MISSING: Record<TrackedProject['place'], string> = {
  folder: 'Introuvable dans son dossier.',
  restored: 'Des fichiers manquent depuis une restauration. Retrouvez le dossier du projet depuis sa « Fiche projet ».',
  workspace: 'Introuvable dans l’Espace de travail.',
};

/** Ce qu'une sauvegarde publiée contient : tous ses chemins, et ceux qu'elle a pris dans un dossier de projet. `damaged` : originaux abîmés, laissés ; `leftOut` : pièces laissées de côté. */
export interface WrittenPaths {
  all: ReadonlySet<string>;
  fromFolders: ReadonlySet<string>;
  damaged?: readonly string[];
  leftOut?: readonly FileProblem[];
}

/**
 * Ce qui manque à une sauvegarde qui vient d'être écrite, d'après la liste de ce qu'elle contient ; `undefined` : rien. `tracked` : fichiers
 * suivis au moment de l'instantané de la base, pour qu'un fichier renommé ou ajouté depuis ne soit pas dit absent. `all` est réservé au
 * dossier injoignable : ailleurs, un fichier ajouté ensuite au suivi pourrait y être.
 */
function absentFrom(tracked: readonly TrackedProject[], trashed: readonly string[], reports: readonly ProjectFolderBackupReport[], written: WrittenPaths): AbsentFiles[] | undefined {
  const out = reports.filter((p) => !p.taken).map((p): AbsentFiles => ({ projectId: p.projectId, files: 'all', ...(p.message ? { why: p.message.slice(0, 500) } : {}) }));
  for (const { projectId, place, files } of tracked) {
    if (out.some((a) => a.projectId === projectId)) continue;
    // Une vieille copie restée dans l'Espace de travail ne remplace pas le fichier du dossier.
    const has = place === 'folder' ? written.fromFolders : written.all;
    const missing = files.filter((f) => !has.has(f.rel));
    if (missing.length > 0) out.push({ projectId, files: missing.map((f) => f.key), why: WHY_MISSING[place] });
  }
  const keys = [...new Set([...(written.leftOut ?? []).map(pieceKey), ...trashed])];
  if (keys.length > 0) out.push({ projectId: KEPT_PIECES, files: keys });
  return out.length === 0 ? undefined : out;
}

/** À brancher sur une sauvegarde (`createArchive`) pour savoir, une fois publiée, ce qui lui manque. */
export function watchBackup(db: Db) {
  let tracked: TrackedProject[] = [];
  let trash: TrackedProject['files'] = [];
  let written: WrittenPaths = { all: new Set(), fromFolders: new Set() };
  const lostTrash = () => trash.filter((f) => !written.all.has(f.rel)).map((f) => f.key);
  return {
    hooks: { onSnapshot: () => {
      tracked = trackedProjects(db);
      trash = trackedTrash(db);
    }, onWritten: (paths: WrittenPaths) => void (written = paths) },
    absent: (reports: readonly ProjectFolderBackupReport[] | undefined) => absentFrom(tracked, lostTrash(), reports ?? [], written),
    /** Pièces exigées, absentes ou modifiées, que la sauvegarde n'a pas. */
    leftOut: () => written.leftOut ?? [],
    /** Avec les pièces de la corbeille dont le contenu n'est plus bon. */
    leftOutCount: () => (written.leftOut?.length ?? 0) + lostTrash().length,
    /** Nombre d'originaux abîmés, laissés hors de la sauvegarde. Le Journal n'en garde que le nombre : un nom y survivrait à l'effacement. */
    damagedCount: () => written.damaged?.length ?? 0,
    /** Noms des pièces jointes et des documents importés dont l'original est abîmé. */
    damagedNames: () =>
      (written.damaged ?? []).flatMap((sha256) =>
        db
          .all<{ name: string | null }>(
            `SELECT file_name AS name FROM card_files WHERE sha256 = ? UNION SELECT file_name FROM meeting_attachments WHERE sha256 = ?
             UNION SELECT json_extract(e.data, '$.original.fileName') FROM stored_contents c JOIN document_versions v ON v.id = c.owner_id JOIN events e ON e.entity_id = v.document_id
              WHERE c.use = ? AND c.sha256 = ? AND e.action IN ('documents.imported', 'documents.version_imported') AND json_extract(e.data, '$.original.versionId') = v.id
             UNION SELECT 'Fichier mis de côté à la reprise d’un projet' FROM project_files_aside WHERE sha256 = ?`,
            sha256, sha256, DOCUMENT_USES.original, sha256, sha256,
          )
          .flatMap((r) => (typeof r.name === 'string' ? [r.name] : [])),
      ),
  };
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
  const tracked = absent === undefined ? [] : trackedProjects(db);
  const folders: ProjectFolderBackupReport[] = [];
  let others = 0;
  for (const { id, name, deleted } of db.all<{ id: string; name: string; deleted: number }>('SELECT id, name, deleted_at IS NOT NULL AS deleted FROM projects WHERE created_at <= ?', createdAt)) {
    const missing = absent?.find((a) => a.projectId === id);
    if (missing === undefined && !chosen.has(id)) {
      if (deleted === 0) others++;
      continue;
    }
    const files = missing?.files;
    const project = tracked.find((p) => p.projectId === id);
    const names = Array.isArray(files) ? files.map((key) => project?.files.find((f) => f.key === key)?.name ?? 'un fichier retiré depuis') : [];
    // Restauré sans aucun de ses fichiers : les nommer un par un n'apprendrait rien.
    const none = files === 'all' || (project?.place === 'restored' && project.files.every((f) => files?.includes(f.key)));
    folders.push({ projectId: id, name, taken: !none, message: missing?.why ?? null, missing: none ? [] : names });
  }
  const sure = !absent?.some((a) => a.projectId === KEPT_PIECES) && documentsFolderOf(db) === null && declaredLostFiles(db).length === 0;
  folders.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return { folders, others: sure ? others : 0 };
}

/** L'état du poste ne garde que des empreintes : une pièce effacée, ou déclarée perdue depuis, n'a plus de nom à montrer. */
function namesOfPieces(db: Db, keys: readonly string[]): string[] {
  const wanted = new Set(keys);
  return [...new Set([
    ...requiredFiles(db).filter((f) => wanted.has(pieceKey(f))).map((f) => pieceLabel(labelOf(db, { ...f, problem: 'missing' }), f)),
    ...trackedTrash(db).filter((f) => wanted.has(f.key)).map((f) => `${TRASHED_PIECE} « ${f.name.replace(/ \(à la corbeille\)$/, '')} »`),
  ])];
}

/** Compte rendu de la dernière sauvegarde programmée ; vide si aucun projet n'a son dossier et si rien ne manque. */
export function lastFoldersNote(entry: ScheduleEntry | null, db: Db): Pick<ScheduleView, 'lastFolders' | 'lastOthers' | 'lastLeftOut'> {
  const last = entry?.files.at(-1);
  if (last === undefined) return {};
  const { folders, others } = folderReport(db, last.absent, last.createdAt);
  const missing = last.absent?.find((a) => a.projectId === KEPT_PIECES)?.files;
  const leftOut = Array.isArray(missing) ? namesOfPieces(db, missing) : [];
  return { ...(folders.length === 0 ? {} : { lastFolders: folders, lastOthers: others }), ...(leftOut.length === 0 ? {} : { lastLeftOut: leftOut }) };
}
