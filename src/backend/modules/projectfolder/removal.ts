/**
 * Retrait de ce que l'application a posé dans un dossier de projet : retour dans l'Espace de travail, ou effacement définitif. Jamais un
 * fichier de la personne ; jamais dans un dossier dont la fiche n'est plus la nôtre.
 */
import { readdir, rmdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_DIRS, PROJECT_FOLDER_MARKER, type ProjectFolderCause, type ProjectFolderDir } from '../../../core/contracts/project-folder';
import type { FolderRemovalReport, ProjectFilesDir } from '../../workspace/project-folders';
import type { FolderAccess } from './access';
import { contentOf, COPY_HOOKS, requirePlain, within } from './files-io';
import { TEMP_SUFFIX } from '../../util/files';
import { isAbsent, readMarker } from './marker';
import { isExpected } from './probe';

export interface FolderTarget {
  project_id: string;
  folder_id: string;
  folder: string;
  real_folder: string;
  created_dirs: string;
}
export interface PlacedFile {
  dir: ProjectFilesDir;
  file_name: string;
  /** Contenu attendu : un fichier modifié depuis est laissé. `null` : retiré quel que soit son contenu (effacement demandé). */
  sha256: string | null;
}
export interface Cleared {
  cause: ProjectFolderCause | null;
  /** Tenus par un autre logiciel, ou refusés par le système. */
  left: string[];
  /** Les mêmes, à retirer plus tard ; avec leur contenu s'il a pu être lu : un autre fichier posé là entre-temps sera gardé. */
  again: PlacedFile[];
  /** Modifiés depuis leur contrôle : gardés. */
  edited: PlacedFile[];
  /** Fichiers de clé et copies du projet encore dans « .project-os » : à retirer plus tard. */
  copiesLeft: number;
  /** Ce qui n'est pas à l'application. */
  others: number;
}

/** Le dossier peut répondre plus tard ; pour les autres causes, il n'y a plus rien que l'on puisse y retirer. */
export const mayComeBack = (cause: ProjectFolderCause): boolean => ['otherStation', 'location', 'noAnswer', 'notChecked', 'noAccess', 'noWrite', 'notAFolder', 'full'].includes(cause);

const entries = (path: string): Promise<string[]> => within(readdir(path)).catch(() => []);

/** `inUse` : ce nom est de nouveau celui d'un fichier suivi, il est laissé. `whole` : retire aussi la fiche et les sous-dossiers vides ; `unlessEdited` : seulement si aucun document ni pièce jointe n'a été modifié (un compte rendu se réécrit depuis Project OS). */
export async function clearFolder(access: FolderAccess, target: FolderTarget, files: readonly PlacedFile[], whole: boolean, unlessEdited = false, inUse: (f: PlacedFile) => boolean = () => false): Promise<Cleared> {
  const expected = access.expected(target);
  const cause = await access.contact(target, false);
  const out: Cleared = { cause, left: [], again: [], edited: [], copiesLeft: 0, others: 0 };
  if (cause !== null) return out;
  for (const f of files) {
    access.requireOwned();
    const root = join(target.folder, PROJECT_FOLDER_DIRS[f.dir]);
    const path = join(root, ...f.file_name.split('/'));
    try {
      await requirePlain(root, f.file_name);
      if (f.sha256 !== null) {
        const now = await contentOf(path);
        if (now === null) continue;
        if (now.sha256 !== f.sha256) {
          out.edited.push(f);
          continue;
        }
      }
      await COPY_HOOKS.step?.('remove', path);
      if (inUse(f)) continue;
      await within(unlink(path));
    } catch (e) {
      if (isAbsent(e)) continue;
      out.left.push(f.file_name);
      const sha256 = f.sha256 ?? (await requirePlain(root, f.file_name).then(() => contentOf(path)).catch(() => null))?.sha256 ?? null;
      out.again.push({ ...f, sha256 });
    }
  }
  if (whole && out.left.length === 0 && !(unlessEdited && out.edited.some((f) => f.dir !== 'minutes'))) {
    // Avant la fiche : sans elle, plus rien ne prouverait que ce dossier est à ce projet, et le reste ne pourrait plus être repris.
    const copies = await access.clearCopies?.(target);
    if (copies !== undefined) {
      out.left.push(...copies.left);
      out.copiesLeft = copies.left.length;
      out.others += copies.others;
    }
  }
  if (whole && out.left.length === 0 && !(unlessEdited && out.edited.some((f) => f.dir !== 'minutes'))) {
    access.requireOwned();
    const reading = await readMarker(target.folder).catch(() => null);
    if (reading?.kind === 'ok' && isExpected(reading.marker, expected)) {
      await within(unlink(join(target.folder, PROJECT_FOLDER_MARKER))).catch(() => out.left.push(PROJECT_FOLDER_MARKER));
    }
    // Fichiers provisoires laissés par une coupure du serveur : ce suffixe n'est qu'à l'application.
    for (const dir of Object.values(PROJECT_FOLDER_DIRS)) {
      for (const name of await entries(join(target.folder, dir))) if (name.endsWith(TEMP_SUFFIX)) await within(unlink(join(target.folder, dir, name))).catch(() => undefined);
    }
    // Un dossier qui garde un fichier n'est pas vide : le système refuse de le retirer.
    for (const dir of JSON.parse(target.created_dirs) as ProjectFolderDir[]) await rmdir(join(target.folder, PROJECT_FOLDER_DIRS[dir])).catch(() => undefined);
  }
  const ours = new Set<string>([PROJECT_FOLDER_MARKER, ...Object.values(PROJECT_FOLDER_DIRS)]);
  const present = await entries(target.folder);
  out.others += present.filter((name) => !ours.has(name)).length;
  for (const name of [PROJECT_FOLDER_DIRS.documents, PROJECT_FOLDER_DIRS.minutes, PROJECT_FOLDER_DIRS.attachments]) if (present.includes(name)) out.others += (await entries(join(target.folder, name))).length;
  out.others -= out.left.filter((name) => name !== PROJECT_FOLDER_MARKER).length - out.copiesLeft;
  return out;
}

/**
 * Projet effacé : sa carte n'existe plus, aucune phrase ne peut y renvoyer. Une autre cause garde la sienne, qui ne parle que du lecteur,
 * du serveur ou des droits.
 */
const ERASED: Partial<Record<ProjectFolderCause, string>> = {
  otherStation: 'Il a été choisi sur un autre ordinateur, et Project OS ne l’a pas contacté.',
  markerNewer: 'Sa fiche vient d’une version plus récente de Project OS.',
  markerDamaged: 'Sa fiche est illisible : rien ne prouve plus qu’il est à ce projet.',
  linkedDir: 'Un lien ou un fichier y occupe la place d’un sous-dossier de Project OS.',
  noMarker: 'Il n’a plus sa fiche : rien ne prouve plus qu’il est à ce projet.',
  otherProject: 'C’est maintenant le dossier d’un autre projet.',
  otherFolder: 'Il a été repris par un autre Espace de travail, ou remplacé.',
};

/** Pourquoi les fichiers sont restés, et ce que la personne peut faire ; `again` : Project OS réessaiera. */
function explain(cause: ProjectFolderCause, folder: string, erased: boolean, again: boolean): string {
  const left = `Les fichiers du dossier « ${folder} » n’ont pas été retirés.`;
  if (cause === 'gone') return `${left} Il n’est plus à sa place : remettez-l’y, ou effacez-le vous-même.`;
  const why = (erased ? ERASED[cause] : undefined) ?? PROJECT_FOLDER_CAUSES[cause].message;
  return `${left} ${why}${again ? '' : ' Si ces fichiers sont bien ceux du projet, effacez-les vous-même.'}`;
}

interface RemovalRow extends FolderTarget {
  id: string;
  files: string;
  whole: number;
}

const running = new WeakMap<FolderAccess, Promise<FolderRemovalReport[]>>();

/** Reprend tous les retraits notés. Un dossier qui ne répond pas garde les siens pour la prochaine ouverture. */
export function finishRemovals(access: FolderAccess): Promise<FolderRemovalReport[]> {
  const before = running.get(access) ?? Promise.resolve([]);
  const run = before.catch(() => []).then(() => removeAll(access));
  running.set(access, run);
  return run;
}

async function removeAll(access: FolderAccess): Promise<FolderRemovalReport[]> {
  const { s } = access;
  if (s.isClosed || s.lockLost) return [];
  const reports: FolderRemovalReport[] = [];
  for (const row of s.db.all<RemovalRow>('SELECT *, of_project AS project_id FROM project_folder_removals ORDER BY rowid')) {
    // Copie d'une pièce en cours : elle est à retirer seulement si elle n'aboutit pas.
    if (access.placing.has(row.id)) continue;
    const done = await clearFolder(access, row, JSON.parse(row.files) as PlacedFile[], row.whole === 1, false, (f) => access.uses(row, f));
    // Un effacement demandé n'est pas oublié parce que le dossier a été renommé ou déplacé : il peut reprendre sa place.
    // Projet effacé, dossier jamais accepté ici : plus aucune carte ne permettra de l'accepter.
    const erased = s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', row.project_id) === undefined;
    const again = done.cause === null ? done.left.length > 0 : done.cause === 'gone' || (mayComeBack(done.cause) && !(erased && done.cause === 'otherStation'));
    let message: string | null = null;
    if (done.cause !== null) message = explain(done.cause, row.folder, erased, again);
    else if (done.left.length > 0) message = `Des fichiers n’ont pas pu être retirés du dossier : ${done.left.join(', ')}.`;
    if (message !== null && again) message += ' Project OS réessaiera à la prochaine ouverture de l’Espace de travail.';
    reports.push({ projectId: row.project_id, folder: row.folder, message, others: done.others });
    await access.write(() => {
      if (!again) s.db.run('DELETE FROM project_folder_removals WHERE id = ?', row.id);
      else if (done.cause === null) s.db.run('UPDATE project_folder_removals SET files = ? WHERE id = ?', JSON.stringify(done.again), row.id);
    });
  }
  return reports;
}
