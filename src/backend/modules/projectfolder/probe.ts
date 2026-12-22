/** Contrôle d'un dossier de projet : existe-t-il, est-ce bien le sien, peut-on y écrire. Jamais synchrone, borné par `LocationGate`. */
import { readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { relative } from 'node:path';
import type { MarkerReading, ProjectFolderCause, ProjectFolderMarker } from '../../../core/contracts/project-folder';
import { locationOf, type LocationGate } from './location';
import { codeOf, ensureDir, hasLinkedDir, isAbsent, readMarker, temporaryIn } from './marker';
import { SHARED_FOLDER_RULES } from './shared-folder-rules';

/** Point d'injection des essais (emplacement muet, plateforme) ; le produit ne le change jamais. */
export const PROBE_HOOKS: { before?: ((folder: string) => Promise<void>) | undefined } = {};

const isDenied = (e: unknown) => ['EACCES', 'EPERM'].includes(codeOf(e));

/** Emplacement absent : sa racine ne répond pas, ou c'est un point de montage vide (disque retiré, sous Linux et macOS). */
async function locationAbsent(location: string): Promise<boolean> {
  try {
    await stat(location);
    return process.platform !== 'win32' && location !== '/' && (await readdir(location)).length === 0;
  } catch (e) {
    return !isDenied(e);
  }
}

/** Emplacements d'un dossier : celui du chemin choisi, et celui de son chemin réel (lecteur relié à un serveur, lien). */
const anyAbsent = async (folder: string, real: string): Promise<boolean> => (await locationAbsent(locationOf(folder))) || (locationOf(real) !== locationOf(folder) && (await locationAbsent(locationOf(real))));

/** Le dossier répond-il ? `null` : oui, c'est un dossier. `real` : son dernier chemin réel connu. */
export async function folderPresence(folder: string, real = folder): Promise<ProjectFolderCause | null> {
  try {
    if ((await stat(folder)).isDirectory()) return null;
    return 'gone';
  } catch (e) {
    if (isAbsent(e)) return (await anyAbsent(folder, real)) ? 'location' : 'gone';
    return isDenied(e) ? 'noAccess' : 'location';
  }
}

/** Essai d'écriture : un fichier provisoire dans `.project-os/`, retiré aussitôt. `null` : on peut écrire. */
export async function writeRefusal(folder: string): Promise<ProjectFolderCause | null> {
  try {
    if (!(await ensureDir(folder, 'app'))) return 'notAFolder';
    const witness = temporaryIn(folder);
    try {
      await writeFile(witness, 'controle', { flag: 'wx' });
    } catch (e) {
      // Disque plein : le fichier vide a pu être créé.
      await unlink(witness).catch(() => undefined);
      throw e;
    }
    await unlink(witness);
    return null;
  } catch (e) {
    if (['ENOSPC', 'EDQUOT'].includes(codeOf(e))) return 'full';
    // Toute autre erreur : l'emplacement vient de tomber, on ne sait plus rien du dossier.
    return isDenied(e) || codeOf(e) === 'EROFS' ? 'noWrite' : 'location';
  }
}

/** Ce que la fiche doit dire : ce projet, ce dossier, cet Espace de travail (une copie de l'Espace de travail n'a pas le sien). */
export interface Expected {
  projectId: string;
  folderId: string;
  workspaceId: string;
}

export const isExpected = (m: ProjectFolderMarker, expected: Expected): boolean =>
  m.projectId === expected.projectId && m.folderId === expected.folderId && m.workspaceId === expected.workspaceId;

export function markerCause(reading: MarkerReading, expected: Expected): ProjectFolderCause | null {
  if (reading.kind === 'newer') return 'markerNewer';
  if (reading.kind === 'damaged') return 'markerDamaged';
  if (reading.marker.projectId !== expected.projectId) return 'otherProject';
  return isExpected(reading.marker, expected) ? null : 'otherFolder';
}

/**
 * État du dossier connu d'un projet ; `null` : joignable, bon dossier. `write` : essaie aussi d'y écrire. Cet essai crée puis efface un
 * fichier, que les services de synchronisation voient passer : jamais à chaque rafraîchissement d'un écran.
 */
export async function probeProjectFolder(
  gate: LocationGate,
  { folder, real }: { folder: string; real: string },
  expected: Expected,
  own: string,
  write: boolean,
): Promise<ProjectFolderCause | null> {
  const answer = await gate.run<ProjectFolderCause | null>(
    locationOf(real),
    async (expired) => {
      await PROBE_HOOKS.before?.(folder);
      const absent = await folderPresence(folder, real);
      if (absent !== null) return absent;
      let reading: MarkerReading | null;
      try {
        reading = await readMarker(folder);
      } catch (e) {
        return isDenied(e) ? 'noAccess' : 'location';
      }
      // Le dossier du projet est lui-même le point de montage, et il est vide : le disque n'est pas là.
      if (reading === null) return relative(locationOf(real), real) === '' && (await locationAbsent(locationOf(real))) ? 'location' : 'noMarker';
      const wrong = markerCause(reading, expected);
      if (wrong !== null) return wrong;
      try {
        if (await hasLinkedDir(folder)) return 'linkedDir';
      } catch (e) {
        return isDenied(e) ? 'noAccess' : 'location';
      }
      if (!write || expired()) return null;
      return writeRefusal(folder);
    },
    { timeoutMs: SHARED_FOLDER_RULES.probeMs, own },
  );
  return 'silent' in answer ? answer.silent : answer.value;
}
