/** Fichiers et destinations que la personne choisit hors des dossiers réglés (import, export) : relevés, apportés, regardés avant un dépôt. */
import { lstat, readdir, realpath, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { isSilent } from '../util/temp-files';
import { readZoneId, writeZoneMark } from '../util/zone-mark';
import { copyToNew, stampOf } from './files-io';
import { isAbsent, lstatOrNull } from './marker';
import type { Tick } from './tick';

/** Où mène un chemin : même règle que `realPathOf`, mais un serveur coupé n'y passe pas pour un chemin absent. */
export interface Whereabouts {
  real: string;
  link: boolean;
}

async function realOf(path: string): Promise<string> {
  const missing: string[] = [];
  for (let at = resolve(path); ; at = dirname(at)) {
    try {
      return join(await realpath(at), ...missing);
    } catch (e) {
      if (isSilent(e)) throw e;
      if (dirname(at) === at) return resolve(path);
      missing.unshift(basename(at));
    }
  }
}

export const whereAre = ({ paths }: { paths: readonly string[] }): Promise<Whereabouts[]> =>
  Promise.all(paths.map(async (path) => ({ real: await realOf(path), link: await linkAt(path) })));

async function linkAt(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isSymbolicLink();
  } catch (e) {
    if (isSilent(e)) throw e;
    return false;
  }
}

export type Fetched = 'copied' | 'absent' | 'dir' | 'link' | { tooBig: number };

/** Apporte un fichier choisi à une place libre du poste, avec sa date et sa marque « venu d'Internet ». */
export async function fetchChosen({ path, target, maxBytes }: { path: string; target: string; maxBytes: number | null }, tick: Tick): Promise<Fetched> {
  const st = await lstatOrNull(path);
  if (st === null) return 'absent';
  if (st.isSymbolicLink()) return 'link';
  if (st.isDirectory()) return 'dir';
  const { size } = await stat(path);
  if (maxBytes !== null && size > maxBytes) return { tooBig: size };
  tick.alive();
  if ((await copyToNew(path, target, tick, maxBytes ?? Infinity)) === null) return 'absent';
  const zone = readZoneId(path);
  if (zone !== null) writeZoneMark(target, zone);
  return 'copied';
}

export interface Occupant {
  name: string;
  kind: 'file' | 'dir' | 'link';
  mode: number;
  stamp: string;
}
/** Destination d'un export : son dossier, et ce qui porte déjà ce nom, ou ce nom suivi d'une extension que l'export ajouterait. */
export type TargetLook = { folder: 'absent' | 'notAFolder' } | { folder: 'there'; real: string; occupants: Occupant[] };

export async function lookAtTarget({ path }: { path: string }, tick: Tick): Promise<TargetLook> {
  const folder = dirname(path);
  try {
    if (!(await stat(folder)).isDirectory()) return { folder: 'notAFolder' };
  } catch (e) {
    if (isAbsent(e)) return { folder: 'absent' };
    throw e;
  }
  tick.alive();
  const wanted = basename(path);
  const fold = (name: string) => name.normalize('NFC').toLowerCase();
  const names = new Set([wanted, ...(await readdir(folder)).filter((name) => fold(name).startsWith(`${fold(wanted)}.`))]);
  const occupants: Occupant[] = [];
  for (const name of names) {
    tick.alive();
    let st;
    try {
      st = await lstat(join(folder, name), { bigint: true });
    } catch (e) {
      if (isAbsent(e)) continue;
      throw e;
    }
    occupants.push({ name, kind: st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'dir' : 'file', mode: Number(st.mode) & 0o777, stamp: stampOf(st) });
  }
  return { folder: 'there', real: await realOf(folder), occupants };
}
