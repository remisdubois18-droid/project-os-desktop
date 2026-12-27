/**
 * Retrait de ce que l'application a posé dans un dossier de projet : retour dans l'Espace de travail, ou effacement définitif. Jamais un
 * fichier de la personne ; jamais dans un dossier dont la fiche n'est plus la nôtre.
 */
import { join } from 'node:path';
import { PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_DIRS, PROJECT_FOLDER_MARKER, type ProjectFolderCause, type ProjectFolderDir } from '../../../core/contracts/project-folder';
import { COPY_HOOKS } from '../../shared/files-io';
import type { FolderRemovalReport, ProjectFilesDir } from '../../workspace/project-folders';
import type { FolderAccess } from './access';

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
  /** Produit par Project OS, qui sait le refaire : retouché, il reste sans rien retenir. */
  made?: true;
}
/** Compte rendu ou dessin : se réécrit depuis Project OS. */
export const isRemade = (f: PlacedFile): boolean => f.dir === 'minutes' || f.made === true;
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

/** `inUse` : ce nom est de nouveau celui d'un fichier suivi, il est laissé. `whole` : retire aussi la fiche et les sous-dossiers vides (`keepMarker` : sauf la fiche, dont un autre retrait a encore besoin) ; `unlessEdited` : seulement si aucun document ni pièce jointe n'a été modifié (`isRemade` : les autres se réécrivent depuis Project OS). */
export async function clearFolder(access: FolderAccess, target: FolderTarget, files: readonly PlacedFile[], whole: boolean, unlessEdited = false, inUse: (f: PlacedFile) => boolean = () => false, keepMarker = false): Promise<Cleared> {
  const cause = await access.contact(target, false);
  const out: Cleared = { cause, left: [], again: [], edited: [], copiesLeft: 0, others: 0 };
  if (cause !== null) return out;
  for (const f of files) {
    access.requireOwned();
    const root = join(target.folder, PROJECT_FOLDER_DIRS[f.dir]);
    const file = { root, name: f.file_name };
    try {
      let stamp: string | null = null;
      if (f.sha256 !== null) {
        const now = await access.ask(target, 'content', file);
        if (now === null) continue;
        if (now.sha256 !== f.sha256) {
          out.edited.push(f);
          continue;
        }
        stamp = now.stamp;
      }
      await COPY_HOOKS.step?.('remove', join(root, ...f.file_name.split('/')));
      if (inUse(f)) continue;
      if ((await access.ask(target, 'remove', { file, stamp })) === 'edited') out.edited.push(f);
    } catch {
      out.left.push(f.file_name);
      const sha256 = f.sha256 ?? (await access.ask(target, 'content', file).catch(() => null))?.sha256 ?? null;
      out.again.push({ ...f, sha256 });
    }
  }
  // Projet effacé : un document tenu par un autre logiciel ne retient pas sa clé, ses copies et ses anciennes versions.
  const erased = access.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', target.project_id) === undefined;
  if (whole && (erased || out.left.length === 0) && !(unlessEdited && out.edited.some((f) => !isRemade(f)))) {
    // Avant la fiche : sans elle, plus rien ne prouverait que ce dossier est à ce projet, et le reste ne pourrait plus être repris.
    const copies = await access.clearCopies?.(target);
    if (copies !== undefined) {
      out.left.push(...copies.left);
      out.copiesLeft = copies.left.length;
      out.others += copies.others;
    }
  }
  if (whole && !keepMarker && out.left.length === 0 && !(unlessEdited && out.edited.some((f) => !isRemade(f)))) {
    access.requireOwned();
    const gone = await access.ask(target, 'leaveFolder', { folder: target.folder, expected: access.expected(target), dirs: JSON.parse(target.created_dirs) as ProjectFolderDir[] }).catch(() => false);
    if (!gone) out.left.push(PROJECT_FOLDER_MARKER);
  }
  const entries = (dir: string): Promise<string[]> => access.ask(target, 'names', { dir }).then((names) => names ?? [], () => []);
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
  /** Dossiers dont un retrait reste à faire, et ce qui en a été dit. */
  const waiting = new Map<string, FolderRemovalReport>();
  for (const row of s.db.all<RemovalRow>('SELECT *, of_project AS project_id FROM project_folder_removals ORDER BY rowid')) {
    // Le dossier a pu revenir entre deux retraits, ou un fichier y est tenu. Sa fiche part en dernier : sans elle, ce qui reste d'un retrait
    // d'avant y resterait pour toujours. Tout le reste part.
    const before = row.whole === 1 ? waiting.get(row.folder_id) : undefined;
    const done = await clearFolder(access, row, JSON.parse(row.files) as PlacedFile[], row.whole === 1, false, (f) => access.uses(row, f), before !== undefined);
    // Un effacement demandé n'est pas oublié parce que le dossier a été renommé ou déplacé : il peut reprendre sa place.
    // Projet effacé, dossier jamais accepté ici : plus aucune carte ne permettra de l'accepter.
    const erased = s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', row.project_id) === undefined;
    const again = done.cause === null ? done.left.length > 0 || before !== undefined : done.cause === 'gone' || (mayComeBack(done.cause) && !(erased && done.cause === 'otherStation'));
    let message: string | null = null;
    if (done.cause !== null) message = explain(done.cause, row.folder, erased, again);
    else if (done.left.length > 0) message = `Des fichiers n’ont pas pu être retirés du dossier : ${done.left.join(', ')}.`;
    else if (before !== undefined) ({ message } = before);
    if (message !== null && again && message !== before?.message) message += ' Project OS réessaiera à la prochaine ouverture de l’Espace de travail.';
    const report = { projectId: row.project_id, folder: row.folder, message, others: done.others };
    reports.push(report);
    if (again) waiting.set(row.folder_id, report);
    await access.write(() => {
      if (!again) s.db.run('DELETE FROM project_folder_removals WHERE id = ?', row.id);
      else if (done.cause === null) s.db.run('UPDATE project_folder_removals SET files = ? WHERE id = ?', JSON.stringify(done.again), row.id);
    });
  }
  return reports;
}
