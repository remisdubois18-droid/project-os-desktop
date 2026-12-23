/** Fichier ou dossier choisi pour une sauvegarde : ce qui s'y trouve, et s'il est sur un réseau. */
import { lstat, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { isWithinDirectory, realPathOf } from '../util/paths';
import { MANIFEST_FILE } from '../workspace/layout';
import { isNetworkDirectory } from '../workspace/network';
import { stampOf } from './files-io';
import { isAbsent, lstatOrNull } from './marker';
import type { Tick } from './tick';

export interface PlaceLook {
  /** Ce que porte ce nom ; un lien est vu comme ce à quoi il mène, et dit par `link`. */
  kind: 'absent' | 'file' | 'dir' | 'other';
  link: boolean;
  size: number;
  /** Repère du fichier vu : un remplacement attend celui-là. */
  stamp: string | null;
  /** Chemin réel, même absent. */
  real: string;
  /** Le dossier qui le contient. */
  folder: 'there' | 'absent' | 'notAFolder';
  folderLink: boolean;
  network: boolean;
  /** Dans l'Espace de travail ouvert. */
  inWorkspace: boolean;
  /** Dans un Espace de travail, ouvert ou non. */
  inAnyWorkspace: boolean;
}

/** `workspace` : dossier de l'Espace de travail ouvert, où aucune sauvegarde ne s'écrit. */
export async function lookAtPlace({ path, workspace }: { path: string; workspace: string | null }, tick: Tick): Promise<PlaceLook> {
  const absolute = resolve(path);
  const parent = dirname(absolute);
  let folder: PlaceLook['folder'];
  let folderLink = false;
  try {
    folderLink = (await lstat(parent)).isSymbolicLink();
    folder = (await stat(parent)).isDirectory() ? 'there' : 'notAFolder';
  } catch (e) {
    if (!isAbsent(e)) throw e;
    folder = 'absent';
  }
  tick.alive();
  const seen: Pick<PlaceLook, 'kind' | 'link' | 'size' | 'stamp'> = { kind: 'absent', link: false, size: 0, stamp: null };
  try {
    const named = await lstat(absolute, { bigint: true });
    seen.link = named.isSymbolicLink();
    seen.stamp = stampOf(named);
    const st = seen.link ? await stat(absolute, { bigint: true }) : named;
    seen.kind = st.isFile() ? 'file' : st.isDirectory() ? 'dir' : 'other';
    seen.size = Number(st.size);
  } catch (e) {
    if (!isAbsent(e)) throw e;
  }
  tick.alive();
  const real = await realpath(absolute).catch(() => realPathOf(absolute));
  tick.alive();
  // Un dossier absent ne dit pas s'il est sur un réseau : le premier de ses parents qui existe le dit pour lui.
  let standing = seen.kind === 'dir' ? absolute : parent;
  while (standing !== dirname(standing) && (await lstatOrNull(standing).catch(() => null)) === null) {
    standing = dirname(standing);
    tick.alive();
  }
  let inAnyWorkspace = false;
  for (let at = real, below = ''; at !== below && !inAnyWorkspace; below = at, at = dirname(at)) {
    inAnyWorkspace = (await lstatOrNull(join(at, MANIFEST_FILE)).catch(() => null)) !== null;
    tick.alive();
  }
  return { ...seen, real, folder, folderLink, inAnyWorkspace, network: isNetworkDirectory(standing), inWorkspace: workspace !== null && isWithinDirectory(workspace, real) };
}
