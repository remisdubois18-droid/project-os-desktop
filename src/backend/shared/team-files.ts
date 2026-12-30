/**
 * Gestes sur un dossier d'équipe (D-534 ; disposition : `modules/team/transport/folder/layout.ts`). Un ordinateur n'écrit que dans son propre
 * sous-dossier, sauf pour remettre les lots qu'un autre y avait (D-546). Chaque geste contrôle d'abord que le dossier est bien celui de l'équipe :
 * un lecteur débranché, dont il ne reste que le point de montage vide, n'est jamais pris pour un dossier où tout aurait disparu, ni rempli à la
 * place du vrai. Aucun lien n'est suivi.
 */
import { lstat, mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { teamFolderRefusal } from '../modules/team/transport/folder/causes';
import { FOLDER_LIMITS, HEAD_FILE, isDeviceId, MAX_DEVICES, markerText, parseMarker, PULSE_FILE, RECEIVED_FILE, TEAM_DIR, TEAM_MARKER, type SheetKind } from '../modules/team/transport/folder/layout';
import { removeTemporary, sweepLeftovers, TEMP_SUFFIX, temporaryFor } from '../util/temp-files';
import { contentOf, copyToNew, stampOf } from './files-io';
import { folderPresence } from './folder-probe';
import { codeOf, isAbsent, lstatOrNull, readSmall } from './marker';
import { placeNew, renameOver } from './rename';
import { sideBySide } from './side-by-side';
import type { Tick } from './tick';

/** Dossier choisi par l'équipe, et l'équipe qu'on y attend. */
export interface TeamPlace {
  folder: string;
  teamId: string;
}
/** Dossier d'un ordinateur dans l'équipe, ou un de ses sous-dossiers. */
export interface TeamSub extends TeamPlace {
  deviceId: string;
  /** Sous-dossiers traversés : portée, puis contenus. */
  sub: readonly string[];
}

const pathOf = ({ folder, deviceId, sub }: TeamSub): string => join(folder, TEAM_DIR, deviceId, ...sub);

/** Un dossier ordinaire est-il là ? Un lien ou un fichier à sa place est refusé. */
async function isDir(path: string): Promise<boolean> {
  const st = await lstatOrNull(path);
  if (st !== null && !st.isDirectory()) throw teamFolderRefusal('notAFolder', path);
  return st !== null;
}

/** De quelle équipe est ce dossier ; `null` : aucune. */
async function teamOf(folder: string): Promise<string | null> {
  if (!(await isDir(join(folder, TEAM_DIR)))) return null;
  const bytes = await readSmall(join(folder, TEAM_DIR, TEAM_MARKER), FOLDER_LIMITS.markerBytes);
  // Vide : une création arrêtée en route. Elle se reprend.
  if (bytes === null || (bytes !== 'unfit' && bytes.length === 0)) return null;
  const found = bytes === 'unfit' ? 'markerDamaged' : parseMarker(bytes.toString('utf8'));
  if (typeof found === 'string') throw teamFolderRefusal(found);
  return found.teamId;
}

async function requireTeam({ folder, teamId }: TeamPlace): Promise<void> {
  const found = await teamOf(folder);
  if (found === teamId) return;
  if (found !== null) throw teamFolderRefusal('otherTeam');
  throw teamFolderRefusal((await folderPresence(folder)) === null ? 'noTeam' : await absence(folder));
}
async function absence(folder: string): Promise<'gone' | 'location' | 'noAccess'> {
  const cause = await folderPresence(folder);
  return cause === 'location' || cause === 'noAccess' ? cause : 'gone';
}

/** Chaque dossier traversé existe et n'est pas un lien ; `make` : créé s'il manque. `false` : l'un d'eux manque. */
async function reach(at: TeamSub, make: boolean): Promise<boolean> {
  let path = join(at.folder, TEAM_DIR);
  for (const name of [at.deviceId, ...at.sub]) {
    path = join(path, name);
    if (await isDir(path)) continue;
    if (!make) return false;
    await mkdir(path).catch((e: unknown) => (codeOf(e) === 'EEXIST' ? undefined : Promise.reject(e as Error)));
    await isDir(path);
  }
  return true;
}
/** Juste avant de donner son nom à un fichier : le dossier est toujours là, et n'est pas devenu un lien. */
async function requireSame(at: TeamSub): Promise<void> {
  await requireTeam(at);
  if (!(await reach(at, false))) throw teamFolderRefusal('notAFolder', pathOf(at));
}

/** Ce que le système pose de lui-même, et ce que laisse une création arrêtée en route : le dossier reste vide pour la personne. */
const SYSTEM_NAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini', 'lost+found', '$recycle.bin', 'system volume information']);
async function isBare(folder: string): Promise<boolean> {
  const others = (await readdir(folder)).filter((name) => !SYSTEM_NAMES.has(name.toLowerCase()) && !name.endsWith(TEMP_SUFFIX));
  if (others.length !== 1 || others[0] !== TEAM_DIR) return others.length === 0;
  return (await readdir(join(folder, TEAM_DIR))).every((name) => name === TEAM_MARKER || name.endsWith(TEMP_SUFFIX));
}

/**
 * Donne à `temp` son nom dans le dossier de l'équipe. Windows refuse avec le même code (`EPERM`) un fichier tenu par un autre programme, un fichier
 * en lecture seule et un manque de droit. Ici, le provisoire vient d'être écrit dans ce dossier : le droit d'écrire est là, c'est donc un fichier qui est
 * tenu ou protégé. Celui qui est déjà à cette place ou, pour un nom neuf, celui qui vient d'être créé.
 * Limite : le droit de renommer, contrôlé au choix du dossier (`folderWritable`) et perdu depuis, est dit de même. La phrase renvoie alors à la
 * personne qui gère le dossier.
 */
async function nameOwn(place: typeof renameOver, temp: string, target: string): Promise<void> {
  try {
    await place(temp, target);
  } catch (e) {
    if (!['EACCES', 'EPERM', 'EBUSY'].includes(codeOf(e))) throw e;
    const there = await lstatOrNull(target);
    if (there === null || there.isFile()) throw teamFolderRefusal('busy', target);
    // Un dossier ou un lien occupe la place : ce n'est pas un fichier tenu.
    throw e;
  }
}

/**
 * Regarde un dossier choisi : de quelle équipe est-il ? `create` : en fait celui de cette équipe s'il n'est à aucune. `isBare` : à aucune, et rien d'autre
 * n'y est rangé.
 */
export async function openTeamFolder({ folder, create }: { folder: string; create: string | null }, tick: Tick): Promise<{ teamId: string | null; isBare: boolean }> {
  if ((await folderPresence(folder)) !== null) throw teamFolderRefusal(await absence(folder));
  tick.alive();
  const found = await teamOf(folder);
  tick.alive();
  if (create === null) return { teamId: found, isBare: found === null && (await isBare(folder)) };
  if (found !== null && found !== create) throw teamFolderRefusal('otherTeam');
  if (found === null) {
    const dir = join(folder, TEAM_DIR);
    await mkdir(dir).catch((e: unknown) => (codeOf(e) === 'EEXIST' ? undefined : Promise.reject(e as Error)));
    await isDir(dir);
    sweepLeftovers(dir);
    tick.alive();
    const temp = temporaryFor(join(dir, TEAM_MARKER));
    try {
      await writeFile(temp, markerText(create), { flag: 'wx', flush: true });
      tick.alive();
      // Deux créations en même temps : la première garde la place, la relecture dit laquelle.
      const marker = join(dir, TEAM_MARKER);
      if ((await lstatOrNull(marker))?.size === 0) await nameOwn(renameOver, temp, marker);
      else await nameOwn(placeNew, temp, marker).catch((e: unknown) => (codeOf(e) === 'EEXIST' ? undefined : Promise.reject(e as Error)));
    } finally {
      removeTemporary(temp);
    }
    tick.alive();
    await requireTeam({ folder, teamId: create });
  }
  return { teamId: create, isBare: false };
}

export interface Sheet {
  deviceId: string;
  /** Repère de la fiche lue ; `null` : elle est là, mais tenue ou illisible à cet instant. */
  stamp: string | null;
  /** Date donnée par le serveur (ms) : la même horloge pour tous les ordinateurs. */
  at: number;
  /** `null` : la même que `known`, pas relue. */
  text: string | null;
}

const SHEETS: Readonly<Record<SheetKind, { name: string; max: number }>> = {
  head: { name: HEAD_FILE, max: FOLDER_LIMITS.headBytes },
  received: { name: RECEIVED_FILE, max: FOLDER_LIMITS.receivedBytes },
  pulse: { name: PULSE_FILE, max: FOLDER_LIMITS.pulseBytes },
};
const notAFile = (path: string): PosError => new PosError('VALIDATION', 'Un lien, un dossier ou un fichier trop gros occupe la place d’une fiche.', { path });

/** Dossiers d'ordinateurs, `prefer` d'abord. `whole` faux : il y en a trop pour les regarder tous. */
async function deviceDirs({ folder, prefer }: { folder: string; prefer: readonly string[] }): Promise<{ devices: string[]; whole: boolean }> {
  const there = new Set((await readdir(join(folder, TEAM_DIR))).filter(isDeviceId).sort());
  const devices = [...new Set([...prefer.filter((id) => there.has(id)), ...there])];
  return { devices: devices.slice(0, FOLDER_LIMITS.looked), whole: devices.length <= FOLDER_LIMITS.looked };
}

/**
 * La fiche de chaque ordinateur qui en a une. Un dossier sans fiche ne compte pas. `whole` faux : trop de fiches ou de dossiers, certains n'ont pas
 * été lus. Au-delà de `sheetsBytes` au total, une fiche est rendue comme illisible.
 */
export async function readTeamSheets({ known, prefer, sheet: kind, ...place }: TeamPlace & { known: Record<string, string>; prefer: readonly string[]; sheet: SheetKind }, tick: Tick): Promise<{ sheets: Sheet[]; whole: boolean }> {
  await requireTeam(place);
  tick.alive();
  const { name, max } = SHEETS[kind];
  const { devices, ...seen } = await deviceDirs({ ...place, prefer });
  let { whole } = seen;
  let bytesLeft: number = FOLDER_LIMITS.sheetsBytes;
  const sheets: Sheet[] = [];
  const keep = (sheet: Sheet): void => {
    if (sheets.length < MAX_DEVICES) sheets.push(sheet);
    else whole = false;
  };
  await sideBySide(devices, async (deviceId) => {
    tick.alive();
    if (sheets.length >= MAX_DEVICES && !whole) return;
    const at = { ...place, deviceId, sub: [] };
    try {
      if (!(await reach(at, false))) return;
      const path = join(pathOf(at), name);
      const st = await lstat(path, { bigint: true });
      const stamp = stampOf(st);
      const same = known[deviceId] === stamp;
      const size = same ? 0 : Math.min(Number(st.size), max);
      if (size > bytesLeft) {
        whole = false;
        keep({ deviceId, stamp: null, at: 0, text: null });
        return;
      }
      bytesLeft -= size;
      const bytes = same ? null : await readSmall(path, max);
      if (!same && !(bytes instanceof Buffer)) throw notAFile(path);
      keep({ deviceId, stamp, at: Number(st.mtimeMs), text: bytes instanceof Buffer ? bytes.toString('utf8') : null });
    } catch (e) {
      if (isAbsent(e)) return;
      if (!PosError.is(e) && !['EACCES', 'EPERM', 'EBUSY'].includes(codeOf(e))) throw e;
      keep({ deviceId, stamp: null, at: 0, text: null });
    }
    tick.alive();
  });
  return { sheets: sheets.sort((a, b) => (a.deviceId < b.deviceId ? -1 : 1)), whole };
}

/** Remplace d'un coup une fiche de cet ordinateur. */
export async function writeTeamSheet({ text, sheet, ...at }: TeamPlace & { deviceId: string; text: string; sheet: SheetKind }, tick: Tick): Promise<null> {
  await requireTeam(at);
  const own = { ...at, sub: [] };
  await reach(own, true);
  const target = join(pathOf(own), SHEETS[sheet].name);
  // Le témoin du contrôle et celui d'`equipe.json`, s'ils étaient tenus alors, puis ceux d'ici.
  sweepLeftovers(at.folder);
  sweepLeftovers(join(at.folder, TEAM_DIR));
  sweepLeftovers(dirname(target));
  tick.alive();
  const temp = temporaryFor(target);
  try {
    await writeFile(temp, text, { flag: 'wx', flush: true });
    tick.alive();
    await requireSame(own);
    await nameOwn(renameOver, temp, target);
  } finally {
    removeTemporary(temp);
  }
  return null;
}

/** Noms de plusieurs dossiers d'ordinateurs ; un dossier absent est vide. Le dossier de l'équipe est contrôlé avant et après. */
export async function listTeamDirs({ dirs, ...place }: TeamPlace & { dirs: readonly Pick<TeamSub, 'deviceId' | 'sub'>[] }, tick: Tick): Promise<string[][]> {
  await requireTeam(place);
  const out: string[][] = [];
  for (const dir of dirs) {
    tick.alive();
    const at = { ...place, ...dir };
    out.push((await reach(at, false)) ? await readdir(pathOf(at)).catch((e: unknown) => (isAbsent(e) ? [] : Promise.reject(e as Error))) : []);
  }
  tick.alive();
  await requireTeam(place);
  return out;
}

/**
 * Pose un fichier entier et relu dans le dossier de cet ordinateur. `same` : le même contenu y est déjà ; `taken` : un autre contenu a ce nom, et
 * `replace` ne permet pas de le remplacer.
 */
export async function placeTeamFile({ source, name, replace, ...at }: TeamSub & { source: string; name: string; replace: boolean }, tick: Tick): Promise<'written' | 'same' | 'taken'> {
  await requireTeam(at);
  tick.alive();
  await reach(at, true);
  const target = join(pathOf(at), name);
  const present = await lstatOrNull(target);
  // Un dossier ne se remplace pas par un fichier : quelqu'un doit le retirer.
  if (present?.isDirectory()) throw teamFolderRefusal('notAFolder', target);
  if (present !== null) {
    const wanted = await contentOf(source, tick);
    // Lien ou dossier à cette place : ce n'est pas notre contenu.
    if ((await contentOf(target, tick).catch(ifUnfit))?.sha256 === wanted?.sha256) return 'same';
    if (!replace) return 'taken';
  }
  sweepLeftovers(dirname(target));
  tick.alive();
  const temp = temporaryFor(target);
  try {
    const copied = await copyToNew(source, temp, tick);
    if (copied === null) throw new Error('Le fichier à déposer n’est plus sur ce poste.');
    if ((await contentOf(temp, tick))?.sha256 !== copied.sha256) throw new PosError('STORAGE', 'Un envoi à l’équipe ne se relit pas à l’identique : il n’a pas été gardé. Vérifiez le disque du serveur.', { reason: 'notReadBack' });
    tick.alive();
    await requireSame(at);
    await nameOwn(present === null ? placeNew : renameOver, temp, target);
    return 'written';
  } catch (e) {
    // Un envoi précédent, resté en suspens sur le serveur, vient d'arriver.
    if (codeOf(e) !== 'EEXIST') throw e;
    return (await contentOf(target, tick).catch(ifUnfit))?.sha256 === (await contentOf(source, tick))?.sha256 ? 'same' : 'taken';
  } finally {
    removeTemporary(temp);
  }
}
const ifUnfit = (e: unknown): null => {
  if (PosError.is(e)) return null;
  throw e;
};

/**
 * Retire des fichiers du dossier de cet ordinateur, dans l'ordre donné. Le premier qui est tenu arrête le geste : il ne reste ainsi jamais de
 * trou entre deux suites de lots. Rend le nombre de fichiers qui ne sont plus là. `under` : fichier qui contient tout ce qui part ; s'il n'est plus là, ou plus
 * le même (serveur remis à une sauvegarde), rien d'autre ne part.
 */
export async function dropTeamFiles({ names, under, ...at }: TeamSub & { names: readonly string[]; under?: { name: string; size: number; at: number } }, tick: Tick): Promise<number> {
  await requireTeam(at);
  if (!(await reach(at, false))) return names.length;
  let gone = 0;
  for (const name of names) {
    tick.alive();
    if (under !== undefined) {
      const st = await lstatOrNull(join(pathOf(at), under.name));
      if (!st?.isFile() || st.size !== under.size || st.mtimeMs !== under.at) return gone;
    }
    try {
      await unlink(join(pathOf(at), name));
    } catch (e) {
      if (['EACCES', 'EPERM', 'EBUSY'].includes(codeOf(e))) return gone;
      if (!isAbsent(e)) throw e;
    }
    gone += 1;
  }
  return gone;
}

/** Taille et date de fichiers de cet ordinateur ; `null` : absent. Un dossier ou un lien à cette place a une taille sans fin : il ne sera jamais réuni. */
export async function sizeTeamFiles({ names, ...at }: TeamSub & { names: readonly string[] }, tick: Tick): Promise<({ size: number; at: number } | null)[]> {
  await requireTeam(at);
  if (!(await reach(at, false))) return names.map(() => null);
  const out: ({ size: number; at: number } | null)[] = names.map(() => null);
  await sideBySide([...names.entries()], async ([i, name]) => {
    tick.alive();
    const st = await lstatOrNull(join(pathOf(at), name));
    if (st !== null) out[i] = { size: st.isFile() ? st.size : Number.MAX_SAFE_INTEGER, at: st.mtimeMs };
  });
  return out;
}

/** Octets de tout ce qu'un ordinateur a déposé, dont `within` : ceux des sous-dossiers de ce nom. Ce qui part ou se refuse pendant la mesure ne compte pas. */
export async function weighTeamDevice({ within, ...at }: TeamSub & { within: string }, tick: Tick): Promise<{ total: number; within: number }> {
  await requireTeam(at);
  const weight = { total: 0, within: 0 };
  if (!(await reach(at, false))) return weight;
  const dirs = [pathOf(at)];
  for (let dir = dirs.pop(); dir !== undefined; dir = dirs.pop()) {
    const path = dir;
    tick.alive();
    const entries = await readdir(path, { withFileTypes: true }).catch(ifAway);
    // Un lien n'est ni un dossier ni un fichier : il n'est pas suivi.
    dirs.push(...entries.filter((x) => x.isDirectory()).map((x) => join(path, x.name)));
    await sideBySide(entries.filter((x) => x.isFile()), async ({ name }) => {
      tick.alive();
      const st = await lstat(join(path, name)).catch(ifAway);
      if (!('size' in st)) return;
      weight.total += st.size;
      if (basename(path) === within) weight.within += st.size;
    });
  }
  return weight;
}
const ifAway = (e: unknown): never[] => {
  if (isAbsent(e) || ['EACCES', 'EPERM', 'EBUSY'].includes(codeOf(e))) return [];
  throw e;
};

/** Fichiers d'un même sous-dossier chez tous les ordinateurs, avec leur taille ; `name` : celui-là seulement. */
export async function findTeamFiles({ prefer, sub, name, ...place }: TeamPlace & { prefer: readonly string[]; sub: readonly string[]; name: string | null }, tick: Tick): Promise<{ deviceId: string; name: string; size: number }[]> {
  await requireTeam(place);
  const { devices } = await deviceDirs({ ...place, prefer });
  const having = new Set<string>();
  const found: { deviceId: string; name: string; size: number }[] = [];
  await sideBySide(devices, async (deviceId) => {
    const at = { ...place, deviceId, sub };
    tick.alive();
    try {
      if (!(await reach(at, false))) return;
      for (const file of name === null ? await readdir(pathOf(at)) : [name]) {
        tick.alive();
        const st = await lstatOrNull(join(pathOf(at), file));
        if (!st?.isFile()) continue;
        if (having.size >= MAX_DEVICES && !having.has(deviceId)) return;
        having.add(deviceId);
        found.push({ deviceId, name: file, size: st.size });
      }
    } catch (e) {
      // Un lien ou un refus chez l'un ne cache pas ce que les autres ont déposé.
      if (!PosError.is(e) && !isAbsent(e) && !['EACCES', 'EPERM', 'EBUSY'].includes(codeOf(e))) throw e;
    }
  });
  tick.alive();
  await requireTeam(place);
  return found.sort((a, b) => (a.deviceId + a.name < b.deviceId + b.name ? -1 : 1));
}
