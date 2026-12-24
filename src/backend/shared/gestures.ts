/**
 * Gestes sur un dossier partagé : tout ce que l'application lui demande, exécuté dans un programme à part (`program.ts`) que la partie
 * locale peut arrêter. Demandes et réponses voyagent par message : des valeurs simples, jamais un contenu de fichier (sauf `small-files.ts`, les fiches de `team-files.ts`, et le début d'une copie chiffrée),
 * une fonction ni un accès à la base. Chaque geste est entier (« copier et relire », « retirer si rien n'a changé ») : ses contrôles contre les liens restent
 * collés à l'accès qu'ils protègent, et un seul aller-retour suffit.
 */
import { lstat, mkdir, readdir, realpath, rmdir, stat, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PROJECT_FOLDER_DIRS, PROJECT_FOLDER_MARKER, type MarkerReading, type ProjectFolderCause, type ProjectFolderDir, type ProjectFolderMarker } from '../../core/contracts/project-folder';
import { readZoneId, writeZoneMark } from '../util/zone-mark';
import { sweepLeftovers, temporaryFor, TEMP_SUFFIX } from '../util/temp-files';
import { MANIFEST_FILE } from '../workspace/layout';
import { isNetworkDirectory } from '../workspace/network';
import { contentOf, copyChecked, copyToNew, markZone, requirePlain, stampOf, type Content } from './files-io';
import { folderPresence, isExpected, PROBE_HOOKS, projectFolderCause, writeRefusal, type Expected } from './folder-probe';
import { fetchChosen, lookAtTarget, whereAre } from './chosen';
import { dropAppFile, leaveVersionsDir, listAppFiles, publishAppFile, readStart, setAsideAppFile, stageAppFile } from './app-files';
import { depositNew, folderWritable, putBack } from './deposit';
import { depositTree, depositWhole, lookAtCopies, rotateCopies, settleCopy } from './backup-files';
import { lookAtPlace } from './place';
import { copyDocuments } from './documents-copy';
import { ensureDir, inspectDirs, isAbsent, lstatOrNull, readMarker, temporaryIn, writeMarker } from './marker';
import { listReserved } from './project-list';
import { lookAtLevels, readWhole } from './inspect';
import { publish, stage, undo } from './publish';
import { lookAtReserved } from './reserved';
import { listKeyFiles, readSmallFile, writeSmallFile } from './small-files';
import { dropTeamFiles, findTeamFiles, listTeamDirs, openTeamFolder, placeTeamFile, readTeamSheets, sizeTeamFiles, weighTeamDevice, writeTeamSheet } from './team-files';
import type { Tick } from './tick';

/** Fichier d'un dossier de projet : `name` peut contenir des « / », et n'est jamais atteint à travers un lien. */
export interface Under {
  root: string;
  name: string;
  /** Les dossiers du chemin ont été réglés ou jugés ailleurs (la personne a pu choisir un lien) : seul le fichier est contrôlé. */
  judged?: boolean | undefined;
}
const pathOf = ({ root, name }: Under): string => join(root, ...name.split('/'));
const requireNoLink = ({ root, name, judged }: Under): Promise<void> => (judged ? Promise.resolve() : requirePlain(root, name));

/** Dossiers qui contiennent `path`, du plus proche à la racine. */
function parentsOf(path: string): string[] {
  const parents: string[] = [];
  for (let below = path, at = dirname(path); at !== below; below = at, at = dirname(at)) parents.push(at);
  return parents;
}

/** Identité d'un dossier sur son disque ; `null` si le système n'en donne pas (certains serveurs). */
async function identityOf(path: string): Promise<string | null> {
  try {
    const st = await stat(path, { bigint: true });
    return st.ino === 0n ? null : `${st.dev}:${st.ino}`;
  } catch {
    return null;
  }
}

/** Dossier montré par la personne, tel qu'il est : ses refus se jugent ensuite, avec la base. */
export type FolderLook =
  | { absent: ProjectFolderCause }
  | {
      real: string;
      empty: boolean;
      network: boolean;
      workspaceReal: string;
      /** Un dossier qui contient l'Espace de travail, atteint par un autre chemin. */
      aroundWorkspace: boolean;
      /** Le dossier, ou un dossier au-dessus de lui, est un Espace de travail ; ou un dossier au-dessus est celui d'un projet. */
      inside: 'workspace' | 'project' | null;
      dirs: { existing: ProjectFolderDir[]; blocked: string | null };
      marker: MarkerReading | null;
    };

async function look({ folder, workspace }: { folder: string; workspace: string }, tick: Tick): Promise<FolderLook> {
  await PROBE_HOOKS.before?.(folder);
  const absent = await folderPresence(folder);
  if (absent !== null) return { absent };
  let real: string;
  let entries: string[];
  try {
    real = await realpath(folder);
    entries = await readdir(folder);
  } catch {
    return { absent: 'noAccess' };
  }
  tick.alive();
  const workspaceReal = await realpath(workspace).catch(() => workspace);
  const mine = await identityOf(real);
  let aroundWorkspace = false;
  if (mine !== null) for (const at of parentsOf(workspaceReal)) if ((await identityOf(at)) === mine) aroundWorkspace = true;
  let inside: 'workspace' | 'project' | null = null;
  for (const at of [real, ...parentsOf(real)]) {
    if ((await lstatOrNull(join(at, MANIFEST_FILE)).catch(() => null)) !== null) inside = 'workspace';
    else if (at !== real && (await lstatOrNull(join(at, PROJECT_FOLDER_MARKER)).catch(() => null)) !== null) inside = 'project';
    if (inside !== null) break;
  }
  tick.alive();
  return { real, empty: entries.length === 0, network: isNetworkDirectory(real), workspaceReal, aroundWorkspace, inside, dirs: await inspectDirs(folder), marker: await readMarker(folder) };
}

/** Avant la fiche : le dossier s'écrit, ses sous-dossiers existent. `blocked` : un fichier ou un lien occupe la place de l'un d'eux. */
async function prepareDirs({ folder, dirs }: { folder: string; dirs: readonly ProjectFolderDir[] }, tick: Tick): Promise<{ refused: ProjectFolderCause } | { blocked: string } | null> {
  await PROBE_HOOKS.before?.(folder);
  tick.alive();
  const refused = await writeRefusal(folder);
  if (refused !== null) return { refused };
  for (const dir of dirs) {
    tick.alive();
    if (!(await ensureDir(folder, dir))) return { blocked: PROJECT_FOLDER_DIRS[dir] };
  }
  return null;
}

/** Un dossier repris garde son identifiant : seul l'Espace de travail dit alors à qui est la fiche. */
type MarkerOwner = Pick<ProjectFolderMarker, 'folderId' | 'workspaceId'>;
const isMarkerOf = (found: MarkerReading | null, owner: MarkerOwner): boolean => found?.kind === 'ok' && found.marker.folderId === owner.folderId && found.marker.workspaceId === owner.workspaceId;

/** Écrit la fiche puis la relit. `replacing` : à qui est celle que l'on remplace ; `null` : il ne doit pas y en avoir. */
async function putMarker({ folder, marker, replacing }: { folder: string; marker: ProjectFolderMarker; replacing: MarkerOwner | null }, tick: Tick): Promise<'written' | 'changed' | 'unreadable'> {
  const present = await readMarker(folder);
  if (replacing === null ? present !== null : !isMarkerOf(present, replacing)) return 'changed';
  tick.alive();
  await writeMarker(folder, marker, { replace: replacing !== null, expired: tick.late });
  tick.alive();
  return isMarkerOf(await readMarker(folder), marker) ? 'written' : 'unreadable';
}

/** Contenu d'un fichier ; `null` s'il est absent. */
async function content(file: Under, tick: Tick): Promise<Content | null> {
  await requireNoLink(file);
  return contentOf(pathOf(file), tick);
}

export interface CopyIntoFolder {
  /** Fichier du poste. */
  source: string;
  /** Dossier du projet : le provisoire est écrit dans son `.project-os/`. */
  folder: string;
  to: Under;
  /** Marque « venu d'Internet » posée sur le fichier neuf ; 0 : aucune. */
  zone: number;
}

/** Copie un fichier du poste sous un nom libre du dossier, puis le relit. `EEXIST` : ce nom est pris. */
async function copyIn({ source, folder, to, zone }: CopyIntoFolder, tick: Tick): Promise<Content | null> {
  await requireNoLink(to);
  const target = pathOf(to);
  await mkdir(dirname(target), { recursive: true });
  const temp = temporaryIn(folder);
  sweepLeftovers(dirname(temp));
  tick.alive();
  const copied = await copyChecked(source, temp, target, tick);
  if (copied !== null) await markZone(target, zone);
  return copied;
}

/** Apporte un fichier du dossier à une place libre du poste. `reread` : le relit une fois posé, sous un nom provisoire jusque-là. */
async function bring({ from, target, reread, maxBytes }: { from: Under; target: string; reread: boolean; maxBytes?: number | undefined }, tick: Tick): Promise<Content | null> {
  await requireNoLink(from);
  tick.alive();
  return reread ? copyChecked(pathOf(from), temporaryFor(target), target, tick) : copyToNew(pathOf(from), target, tick, maxBytes);
}

/** Retire un fichier s'il est resté tel qu'il vient d'être lu (`stamp`) ; `null` : quel que soit son contenu. */
async function remove({ file, stamp }: { file: Under; stamp: string | null }): Promise<'removed' | 'absent' | 'edited'> {
  await requireNoLink(file);
  const path = pathOf(file);
  try {
    if (stamp !== null && stampOf(await lstat(path, { bigint: true })) !== stamp) return 'edited';
    await unlink(path);
    return 'removed';
  } catch (e) {
    if (isAbsent(e)) return 'absent';
    throw e;
  }
}

/** Retire la fiche si elle est la nôtre, les provisoires de l'application et ses sous-dossiers vides. `false` : la fiche est restée. */
async function leaveFolder({ folder, expected, dirs }: { folder: string; expected: Expected; dirs: readonly ProjectFolderDir[] }, tick: Tick): Promise<boolean> {
  let left = true;
  const reading = await readMarker(folder).catch(() => null);
  if (reading?.kind === 'ok' && isExpected(reading.marker, expected)) await unlink(join(folder, PROJECT_FOLDER_MARKER)).catch(() => (left = false));
  // Fichiers provisoires laissés par une coupure du serveur : ce suffixe n'est qu'à l'application.
  for (const dir of Object.values(PROJECT_FOLDER_DIRS)) {
    tick.alive();
    for (const name of (await names({ dir: join(folder, dir) })) ?? []) if (name.endsWith(TEMP_SUFFIX)) await unlink(join(folder, dir, name)).catch(() => undefined);
  }
  // Un dossier qui garde un fichier n'est pas vide : le système refuse de le retirer.
  for (const dir of dirs) await rmdir(join(folder, PROJECT_FOLDER_DIRS[dir])).catch(() => undefined);
  return left;
}

/** Noms d'un dossier ; `null` s'il est absent. */
async function names({ dir }: { dir: string }): Promise<string[] | null> {
  try {
    return await readdir(dir);
  } catch (e) {
    if (isAbsent(e)) return null;
    throw e;
  }
}

/** Premier de ces fichiers qui a ce contenu. */
async function sameContent({ root, among, sha256 }: { root: string; among: readonly string[]; sha256: string }, tick: Tick): Promise<string | null> {
  for (const name of among) if ((await contentOf(join(root, name), tick).catch(() => null))?.sha256 === sha256) return name;
  return null;
}

export const GESTURES = {
  /** Répond-il ? Une erreur est une réponse. */
  touch: ({ path }: { path: string }): Promise<null> => stat(path).then(() => null, () => null),
  state: projectFolderCause,
  look,
  prepareDirs,
  putMarker,
  makeDir: ({ dir }: { dir: string }): Promise<null> => mkdir(dir, { recursive: true }).then(() => null),
  names,
  /** Chemins réels ; une erreur est rendue telle quelle. */
  realPaths: ({ paths }: { paths: readonly string[] }): Promise<string[]> => Promise.all(paths.map((p) => realpath(p))),
  /** Un fichier est là, ou pas ; un lien compte comme un fichier. Une erreur est rendue telle quelle. */
  present: (file: Under): Promise<boolean> => lstatOrNull(pathOf(file)).then((st) => st !== null),
  content,
  /** Identité et dates de fichiers ; `null` : absent. */
  stamps: ({ paths }: { paths: readonly string[] }): Promise<(string | null)[]> =>
    Promise.all(paths.map((p) => lstat(p, { bigint: true }).then(stampOf, (e: unknown) => {
      if (isAbsent(e)) return null;
      throw e;
    }))),
  sameContent,
  copyIn,
  bring,
  remove,
  /** Marque « venu d'Internet » sur un fichier que la personne va ouvrir ; `false` : le dossier ne la garde pas. */
  markOrigin: async ({ path, zone }: { path: string; zone: number }): Promise<boolean> => writeZoneMark(path, zone),
  /** Marque « venu d'Internet » d'un fichier que la personne a choisi ; `null` : aucune. */
  readOrigin: async ({ path }: { path: string }): Promise<number | null> => readZoneId(path),
  leaveFolder,
  writable: folderWritable,
  reserved: lookAtReserved,
  listReserved,
  depositNew,
  putBack,
  whereAre,
  fetchChosen,
  lookAtTarget,
  copyDocuments,
  lookAtLevels,
  readWhole,
  stage,
  publish,
  undo,
  readSmallFile,
  writeSmallFile,
  listKeyFiles,
  listAppFiles,
  readStart,
  stageAppFile,
  publishAppFile,
  dropAppFile,
  setAsideAppFile,
  leaveVersionsDir,
  /** Le programme est lancé et répond ; aucun disque n'est touché. */
  ready: async (): Promise<null> => null,
  lookAtPlace,
  depositWhole,
  depositTree,
  lookAtCopies,
  settleCopy,
  rotateCopies,
  openTeamFolder,
  readTeamSheets,
  writeTeamSheet,
  listTeamDirs,
  placeTeamFile,
  dropTeamFiles,
  findTeamFiles,
  sizeTeamFiles,
  weighTeamDevice,
} satisfies Record<string, (args: never, tick: Tick) => Promise<unknown>>;

export type Gestures = typeof GESTURES;
export type GestureName = keyof Gestures;
export type GestureArgs<N extends GestureName> = Parameters<Gestures[N]>[0];
export type GestureResult<N extends GestureName> = Awaited<ReturnType<Gestures[N]>>;
