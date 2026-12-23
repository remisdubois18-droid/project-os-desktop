/** Ce qu'un geste mené sur une vue (`view.ts`) a besoin de savoir d'un partage : relevé de chaque niveau d'un chemin, empreinte, contenu. */
import { lstat, realpath, stat } from 'node:fs/promises';
import type { BigIntStats } from 'node:fs';
import { join } from 'node:path';
import { isSilent } from '../util/temp-files';
import { contentOf, copyToNew, stampOf, type Content } from './files-io';
import { codeOf } from './rename';
import { sideBySide } from './side-by-side';
import type { Tick } from './tick';

/** Champs d'un relevé, en texte : un message ne perd aucun chiffre. */
export const STAT_FIELDS = ['dev', 'ino', 'mode', 'nlink', 'uid', 'gid', 'rdev', 'size', 'blksize', 'blocks', 'atimeNs', 'mtimeNs', 'ctimeNs', 'birthtimeNs'] as const;
export type StatFields = Record<(typeof STAT_FIELDS)[number], string>;
/** Partie du mode qui dit le genre d'un élément. */
export const S_IFMT = 0o170000;
export const kindOf = (s: Pick<StatFields, 'mode'>): 'file' | 'dir' | 'link' | 'other' =>
  ({ [0o100000]: 'file', [0o040000]: 'dir', [0o120000]: 'link' } as const)[Number(s.mode) & S_IFMT] ?? 'other';
export const fieldsOf = (st: BigIntStats): StatFields => Object.fromEntries(STAT_FIELDS.map((f) => [f, String(st[f] ?? 0)])) as StatFields;

/** Ce qui fait reconnaître un dossier choisi : le même chemin peut mener ailleurs demain (lecteur relié à un autre partage). */
export interface FolderId {
  /** Numéro du dossier sur son disque. */
  ino: string;
  /** Date de création. */
  born: string;
  /** Numéro de série du disque, ou du partage ; absent ou `0` : le système n'en donne pas. */
  volume?: string;
}
/** Seul Windows rend un numéro de série : ailleurs, ce champ est un rang, qu'un autre disque branché plus tard peut reprendre. */
export const FOLDER_ID = { hasSerial: process.platform === 'win32' };
export const folderIdOf = (s: Pick<StatFields, 'dev' | 'ino' | 'birthtimeNs'>): FolderId => ({ ino: s.ino, born: s.birthtimeNs, volume: FOLDER_ID.hasSerial ? s.dev : '0' });
/**
 * Tout ce qui est connu des deux côtés doit être égal : la racine de chaque disque porte souvent le même numéro. Dans le doute, ce n'est
 * pas le même, et rien n'est oublié. Seule la date de création est laissée de côté quand le disque et le numéro suffisent : un serveur qui
 * ne la garde pas (Samba sans « store dos attributes ») la tire des autres dates, et elle change à chaque écriture dans le dossier.
 */
export function sameFolder(a: FolderId, b: FolderId): boolean {
  const known = (k: keyof FolderId) => (a[k] ?? '0') !== '0' && (b[k] ?? '0') !== '0';
  const keys = known('volume') && known('ino') ? (['volume', 'ino'] as const) : (['volume', 'ino', 'born'] as const).filter(known);
  return keys.some((k) => k !== 'volume') && keys.every((k) => a[k] === b[k]);
}

/** Un niveau d'un chemin : son relevé et son chemin réel (`null` : il ne se lit pas), ou le code du refus du système. */
export type Level = { code: string } | { stat: StatFields; real: string | null };

async function levelOf(path: string, read: (path: string) => Promise<BigIntStats>): Promise<Level> {
  try {
    const st = await read(path);
    if (st.isSymbolicLink()) return { stat: fieldsOf(st), real: null };
    const real = await realpath(path).catch((e: unknown) => {
      if (isSilent(e)) throw e;
      return null;
    });
    return { stat: fieldsOf(st), real };
  } catch (e) {
    return { code: codeOf(e) || 'EIO' };
  }
}

/**
 * Relève chaque niveau de chemins situés sous `root` (suivie : la personne l'a choisie). Le premier lien rencontré est rendu et rien
 * n'est relevé à travers lui : il peut mener à un serveur que la personne n'a pas choisi.
 */
export async function lookAtLevels({ root, names }: { root: string; names: readonly string[] }, tick: Tick): Promise<Record<string, Level>> {
  const found: Record<string, Level> = { '': await levelOf(root, (p) => stat(p, { bigint: true })) };
  const paths = names.map((name) => name.split('/'));
  // Un étage après l'autre : ce qui est au-dessus dit s'il faut descendre.
  for (let depth = 1; ; depth++) {
    const here = new Set(paths.filter((p) => p.length >= depth).map((p) => p.slice(0, depth).join('/')));
    if (here.size === 0) return found;
    await sideBySide([...here], async (rel) => {
      tick.alive();
      const above = found[depth === 1 ? '' : rel.slice(0, rel.lastIndexOf('/'))]!;
      if ('code' in above) found[rel] = above;
      else if (depth > 1 && kindOf(above.stat) === 'link') found[rel] = { code: 'ELOOP' };
      else found[rel] = await levelOf(join(root, ...rel.split('/')), (p) => lstat(p, { bigint: true }));
    });
  }
}

export type FileFacts = { code: string } | { level: Level; content: Pick<Content, 'size' | 'sha256'> };

/** Empreinte d'un fichier, ou son contenu apporté dans `target` ; son relevé est celui des octets lus. */
export async function readWhole({ path, target }: { path: string; target: string | null }, tick: Tick): Promise<FileFacts> {
  try {
    const content = target === null ? await contentOf(path, tick) : await copyToNew(path, target, tick);
    if (content === null) return { code: 'ENOENT' };
    const level = await levelOf(path, (p) => lstat(p, { bigint: true }));
    tick.alive();
    if ('code' in level && isSilent(level)) return level;
    // Modifié pendant la lecture : ce qui a été lu n'est ni l'ancien ni le nouveau.
    if ('code' in level || stampOfFields(level.stat) !== content.stamp) return { code: 'EBUSY' };
    return { level, content: { size: content.size, sha256: content.sha256 } };
  } catch (e) {
    return { code: codeOf(e) === 'VALIDATION' ? 'ELOOP' : codeOf(e) || 'EIO' };
  }
}

export const stampOfFields = (s: StatFields): string => stampOf({ ino: BigInt(s.ino), size: BigInt(s.size), mtimeNs: BigInt(s.mtimeNs), ctimeNs: BigInt(s.ctimeNs) } as BigIntStats);
