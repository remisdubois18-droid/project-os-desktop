/**
 * Marche d'ascendance d'un chemin de l'espace (chantier K ; revues MC49-K-2, MC50-K-1, MC50-K-2, MC52-K-1,
 * MC53-L-7, MC54-L-1, MC55-K-1, choix R-42 de la coordination). Extraite du magasin des contenus
 * (`content-store/store.ts`) pour être partagée avec les écritures confinées de `util/files.ts`
 * (CH-80 / SEC-01, constat D-6) : `util` n'a pas le droit d'importer le magasin — seul
 * `backend/app/backend-app.ts` le construit (frontière contrôlée par `scripts/check-boundaries.mjs`).
 *
 * Politique POSIX : voir `requireTrustedAncestry`. Sous Windows la marche est éteinte (`null`) :
 * limites écrites du chantier K — le contrôle de liens y est fait par le relevé `lstat` de chaque
 * élément (jonctions refusées), à la charge de l'appelant (`util/files.ts`, `requireConfinedPath`).
 */
import { lstatSync, readlinkSync, statSync, type BigIntStats, type Stats } from 'node:fs';
import { dirname, isAbsolute, join, parse, resolve, sep } from 'node:path';
import { PosError } from '../../core/contracts/errors';

/** Caractères échappés dans un message (revues MC49-K-7, MC50-K-5) : contrôle, sens d'écriture, ignorables. */
const ESCAPED_IN_MESSAGE = /[\p{Cc}\p{Default_Ignorable_Code_Point}\u061c\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu;

export function escaped(text: string): string {
  return JSON.stringify(text).replace(ESCAPED_IN_MESSAGE, (c) => {
    const cp = c.codePointAt(0)!;
    return cp > 0xffff ? `\\u{${cp.toString(16)}}` : `\\u${cp.toString(16).padStart(4, '0')}`;
  });
}

/** Chemin montré dans un message : entier, ou sa **fin** s'il est long, jamais coupé au milieu (revue MC50-K-2). */
function shownPath(path: string): string {
  const cps = [...path];
  return cps.length > 120 ? `…${escaped(cps.slice(-119).join(''))}` : escaped(path);
}

/** `lstat` sans suivre de lien ; `null` quand l'élément (ou un parent) est absent. */
export function lstatOrNull(path: string): Stats | null {
  try {
    return lstatSync(path);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw e;
  }
}

export function lstatBig(path: string): BigIntStats | null {
  try {
    return lstatSync(path, { bigint: true });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw e;
  }
}

/** Objet d'un contrôle : un refus de lecture dit « accès refusé », jamais « écriture refusée » (revue MC52-K-5). */
export type Purpose = 'write' | 'read';
const REFUSED: Record<Purpose, string> = {
  write: 'écriture refusée (un autre compte pourrait la détourner)',
  read: 'accès refusé (un autre compte pourrait substituer le contenu)',
};
/** Liens suivis au plus pendant la résolution d'un chemin (comme `MAXSYMLINKS` de Linux). */
const MAX_LINKS = 40;

/**
 * POSIX (revues MC49-K-2, MC50-K-1, MC50-K-2 ; choix R-42 révisé de la coordination) : un dossier par lequel le magasin
 * écrit ou lit est **sûr** s'il appartient à l'utilisateur ou à l'administrateur (`uid` 0) et n'est pas inscriptible par
 * tous sans bit collant. L'écriture par le **groupe** est admise (umask 002, groupe privé, dossier de groupe `2775`) :
 * limite écrite (un membre du groupe peut détourner une écriture). Sous Windows : limite écrite seulement.
 */
export function requireTrustedDir(path: string, purpose: Purpose, st: Stats | BigIntStats = statSync(path)): void {
  if (process.platform === 'win32' || typeof process.getuid !== 'function') return;
  const uid = Number(st.uid);
  const mode = Number(st.mode);
  if (uid !== process.getuid() && uid !== 0) throw new PosError('VALIDATION', `Dossier ${shownPath(path)} d’un autre compte : ${REFUSED[purpose]}.`);
  if ((mode & 0o002) !== 0 && (mode & 0o1000) === 0) throw new PosError('VALIDATION', `Dossier ${shownPath(path)} inscriptible par tous les comptes : ${REFUSED[purpose]}.`);
}

/** Identité d'un élément du chemin, **sans suivre** de lien (revue MC54-L-1) : `dev`, `ino`, et s'il est un dossier. */
export interface Ident {
  dev: bigint;
  ino: bigint;
  dir: boolean;
}

export function identOf(path: string): Ident | null {
  const st = lstatBig(path);
  return st ? identOfStat(st) : null;
}

export function identOfStat(st: BigIntStats): Ident {
  return { dev: st.dev, ino: st.ino, dir: st.isDirectory() };
}

/**
 * Chaque élément est toujours **le même** (même `dev`/`ino`, même nature) : un dossier remplacé par un lien, déplacé ou
 * recréé est vu, sans jamais comparer des chaînes de chemin (revue MC54-L-1).
 */
export function sameIdents(paths: readonly string[], ids: readonly Ident[]): boolean {
  try {
    return paths.every((p, i) => {
      const now = identOf(p);
      const was = ids[i]!;
      return !!now && now.dev === was.dev && now.ino === was.ino && now.dir === was.dir;
    });
  } catch {
    return false;
  }
}

/**
 * Résultat de la marche : chemin réel atteint ; si elle est **incomplète** (élément absent ou qui n'est pas un dossier),
 * l'indice, dans le chemin donné, de l'élément dont la résolution s'est arrêtée (`stoppedAt`), et si l'arrêt est venu
 * de la cible d'un lien (`inLink`).
 */
export interface Walk {
  real: string;
  stoppedAt: number | null;
  inLink: boolean;
  /** Arrêt sur un élément qui existe mais n'est pas un dossier (fichier ordinaire, par exemple). */
  notDir: boolean;
  /** Nombre d'éléments du chemin donné. */
  given: number;
  /**
   * Identité de chaque élément du chemin donné, relevée par le **même** `lstat` que son contrôle (revue MC55-K-1) ;
   * `null` pour un élément non atteint.
   */
  idents: (Ident | null)[];
}

/**
 * Le chemin `dir` résolu **pas à pas** comme le fait le système (revue MC52-K-1, choix R-42 de la coordination) : chaque
 * **lien rencontré pendant la résolution** — du chemin donné, de la cible d'un lien (absolue ou relative), d'une chaîne
 * de liens — doit appartenir à l'utilisateur ou à l'administrateur (un lien posé par un autre compte, même caché derrière
 * un lien de l'utilisateur ou de root, pourrait être rebasculé à tout moment), et chaque **vrai dossier** traversé doit
 * être sûr (`requireTrustedDir`, sur le `lstat` déjà fait, revue MC53-L-7) : ainsi le chemin donné **et** le chemin réel
 * sont contrôlés (revue MC50-K-2). Un lien n'est **jamais** refusé en soi (macOS `/var`, `/tmp`, Fedora Atomic `/home` :
 * liens de root). Une cible de lien est lue en **octets** : une cible qui n'est pas de l'UTF-8 exact est refusée (revue
 * MC53-L-2 : décodée avec perte, elle ferait croire l'élément absent). Au-delà de `MAX_LINKS` liens : refus. La marche
 * s'arrête au premier élément absent (lien sans cible compris) et le **rend** : une marche incomplète n'admet jamais une
 * lecture par le chemin donné (revue MC53-L-1, choix R-42 de la coordination). Rend `null` sous Windows (aucun contrôle).
 * `uid` : compte dont les liens sont admis (avec root) ; `process.getuid()` par défaut, lu une fois ; paramètre exposé
 * pour l'essai hors root (revue MC54-L-3). Les dossiers restent comparés au compte du processus.
 */
export function requireTrustedAncestry(dir: string, purpose: Purpose = 'write', uid: number | null = typeof process.getuid === 'function' ? process.getuid() : null): Walk | null {
  if (process.platform === 'win32' || uid === null) return null;
  const full = resolve(dir);
  const given = full.split(sep).filter((p) => p.length > 0);
  const pending = given.map((part, at) => ({ part, at, inLink: false })).reverse();
  let real = parse(full).root;
  requireTrustedDir(real, purpose);
  const idents: (Ident | null)[] = given.map(() => null);
  const stop = (at: number, inLink: boolean, notDir: boolean): Walk => ({ real, stoppedAt: at, inLink, notDir, given: given.length, idents });
  let links = 0;
  while (pending.length > 0) {
    const { part, at, inLink } = pending.pop()!;
    if (part === '.') continue;
    if (part === '..') {
      real = dirname(real);
      continue;
    }
    const next = join(real, part);
    const l = lstatBig(next);
    if (!l) return stop(at, inLink, false);
    if (!inLink) idents[at] = identOfStat(l);
    if (l.isSymbolicLink()) {
      if (Number(l.uid) !== uid && Number(l.uid) !== 0) throw new PosError('VALIDATION', `Lien ${shownPath(next)} d’un autre compte dans le chemin de l’Espace de travail : ${REFUSED[purpose]}.`);
      links += 1;
      if (links > MAX_LINKS) throw new PosError('VALIDATION', `Chemin de l’Espace de travail : plus de ${MAX_LINKS} liens enchaînés, refusé.`);
      const raw = readlinkSync(next, { encoding: 'buffer' });
      const target = raw.toString('utf8');
      if (!Buffer.from(target, 'utf8').equals(raw)) throw new PosError('VALIDATION', `Lien ${shownPath(next)} : nom de lien illisible (cible hors UTF-8), ${REFUSED[purpose]}.`);
      if (isAbsolute(target)) real = parse(target).root;
      pending.push(...target.split(sep).filter((p) => p.length > 0).map((p) => ({ part: p, at, inLink: true })).reverse());
      continue;
    }
    if (!l.isDirectory()) return stop(at, inLink, true);
    real = next;
    requireTrustedDir(real, purpose, l);
  }
  return { real, stoppedAt: null, inLink: false, notDir: false, given: given.length, idents };
}
