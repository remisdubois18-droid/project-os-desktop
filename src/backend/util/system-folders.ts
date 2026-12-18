/**
 * Dossiers trop larges ou du système (SEC-N11, D-425 ; D-461) : règle unique de la confirmation d'un chemin tapé
 * (`shell.confirmPath`, processus principal) et des dossiers où l'application crée ou range un espace (création, restauration,
 * dossier des documents).
 *
 * Trop large : un dossier qui contient le dossier personnel (dossier personnel lui-même, dossier des utilisateurs, racine du
 * disque système), la racine d'un disque, un point de montage général (`/mnt`, `/media`, `/Volumes`, `/opt`, `/srv`), un dossier
 * du système ou ce qu'il contient (Windows, Program Files, ProgramData ; `/etc`, `/usr`, `/var`…). Comparaison sur le texte du
 * chemin (casse ignorée sous Windows) et, sur la plateforme du poste, aussi sur son chemin réel (un lien vers `/etc` est vu
 * comme `/etc`). Un chemin réseau Windows n'est jamais touché ici (jamais de chemin réel : le toucher contacterait le serveur).
 */
import { homedir, hostname, networkInterfaces } from 'node:os';
import { posix, win32 } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { isNetworkPath, realPathOf } from './paths';
import { isNetworkDirectory } from '../workspace/network';

export type BroadFolder = 'home' | 'root' | 'system';

/** Dossiers du système : `within` (le dossier et tout ce qu'il contient), `exact` (le dossier lui-même seulement). */
function systemDirs(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): { within: string[]; exact: string[] } {
  if (platform === 'win32') {
    const within = [env.SystemRoot ?? env.windir, env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData].filter((d): d is string => !!d);
    return { within, exact: [] };
  }
  return { within: ['/etc', '/usr', '/bin', '/sbin', '/lib', '/boot', '/proc', '/sys', '/dev', '/var', '/System', '/Library', '/Applications'], exact: ['/mnt', '/media', '/Volumes', '/opt', '/srv'] };
}

export interface BroadFolderOptions {
  /** Plateforme (essais : Windows simulé sous Linux). */
  platform?: NodeJS.Platform;
  /** Dossier personnel (essais). */
  home?: string;
  /** Variables d'environnement qui situent les dossiers du système de Windows (essais). */
  env?: NodeJS.ProcessEnv;
  /**
   * Racine d'un partage ou d'un lecteur **réseau** acceptée (dossier des documents : `\\nas\ProjectOS` ou `P:\` relié à un partage
   * peut déjà ranger les documents d'une équipe), jugée sur le chemin ramené à sa forme ordinaire (`\\localhost\D$` est `D:\`, un
   * disque du poste). La racine d'un disque du poste, un dossier du système ou qui contient le dossier personnel restent refusés.
   */
  allowNetworkRoot?: boolean;
}

/** Noms et adresses qui désignent ce poste dans un chemin réseau (partage administratif `\\<ce poste>\C$`). */
function loopbackNames(): Set<string> {
  const host = hostname().toLowerCase();
  const names = new Set(['localhost', '::1', '[::1]', '0--1.ipv6-literal.net', host, host.split('.')[0]!]);
  try {
    for (const list of Object.values(networkInterfaces())) for (const a of list ?? []) names.add(a.address.toLowerCase());
  } catch {
    /* adresses illisibles : les noms suffisent */
  }
  return names;
}

/**
 * Forme Windows ordinaire d'un chemin écrit autrement (relectures) : préfixes de périphérique `\\?\C:\…`, `\\.\C:\…`,
 * `\\?\UNC\serveur\partage` et partage administratif de ce poste (`\\localhost\C$\…`, `\\127.x.x.x\C$`, `\\<nom ou adresse du
 * poste>\C$`) ramenés à `C:\…` ou `\\serveur\partage` : sinon `\\?\C:\Windows` échapperait à la comparaison avec `C:\Windows`.
 * Une autre écriture de périphérique (`\\?\Volume{…}`, `\\?\GLOBALROOT\…`, `\\.\PhysicalDrive0`) : `null`, refusée.
 */
function plainWindowsPath(p: string): string | null {
  let t = p.replace(/\//g, '\\');
  if (/^\\\\[?.]\\UNC\\/i.test(t)) t = `\\\\${t.slice(8)}`;
  else if (/^\\\\[?.]\\[a-z]:/i.test(t)) t = t.slice(4);
  else if (/^\\\\[?.]\\/.test(t)) return null;
  const admin = /^\\\\([^\\]+)\\([a-z])\$(?:\\(.*))?$/i.exec(t);
  if (admin) {
    const server = admin[1]!.toLowerCase();
    if (/^127\.\d+\.\d+\.\d+$/.test(server) || loopbackNames().has(server)) t = `${admin[2]}:\\${admin[3] ?? ''}`;
  }
  return t;
}

/**
 * Raison pour laquelle `path` (chemin complet d'un dossier) est trop large ou du système, `null` sinon : `home` s'il contient le
 * dossier personnel (vérifié en premier), `root` pour la racine d'un disque (ou d'un partage réseau), `system` pour un dossier du
 * système, ce qu'il contient, un dossier qui en contient un (racine du disque système, même reliée en lecteur réseau), une écriture
 * de périphérique non reconnue, ou un point de
 * montage général. Un chemin situé dans un dossier personnel lui-même rangé dans un dossier du système n'est pas refusé pour ce
 * dossier-là (dossier personnel sous `/var/home`, comme sur Fedora Silverblue). Sur la plateforme du poste, chemins réels comparés
 * aussi, des deux côtés (`/etc` est `/private/etc` sous macOS).
 */
export function broadFolderOf(path: string, opts: BroadFolderOptions = {}): BroadFolder | null {
  const platform = opts.platform ?? process.platform;
  const host = platform === process.platform;
  const mod = platform === 'win32' ? win32 : posix;
  const fold = (p: string) => (platform === 'win32' ? p.toLowerCase() : p);
  const within = (dir: string, target: string): boolean => {
    const rel = mod.relative(fold(dir), fold(target));
    return rel === '' || (!mod.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${mod.sep}`));
  };
  const isRoot = (c: string) => mod.parse(c).root === c || mod.parse(c).root === `${c}${mod.sep}`;
  // Texte d'un chemin, ramené à sa forme ordinaire sous Windows ; `null` pour une écriture de périphérique non reconnue.
  const text = (p: string): string | null => {
    const plain = platform === 'win32' ? plainWindowsPath(p) : p;
    return plain === null ? null : mod.resolve(plain);
  };
  // Formes d'un chemin : son texte et, sur la plateforme du poste, son chemin réel (jamais pour un chemin réseau, jamais touché ici).
  const forms = (p: string): string[] => {
    const given = text(p);
    if (given === null) return [];
    if (!host || isNetworkPath(given, platform)) return [given];
    // Chemin réel ramené lui aussi à sa forme ordinaire (`Z:\` relié à `\\localhost\C$` est `C:\`).
    const real = text(realPathOf(given)) ?? realPathOf(given);
    return real === given ? [given] : [given, real];
  };
  if (text(path) === null) return 'system';
  const candidates = forms(path);
  const homeGiven = opts.home ?? (host ? homedir() : null);
  const homes = homeGiven === null ? [] : forms(homeGiven);
  for (const c of candidates) if (homes.some((h) => within(c, h))) return 'home';
  for (const c of candidates) if (isRoot(c) && !(opts.allowNetworkRoot && isNetworkDirectory(c, platform))) return 'root';
  const sys = systemDirs(platform, opts.env ?? process.env);
  // Exemption du dossier personnel : seulement pour le dossier du système qui le contient lui-même, jamais quand il est une racine.
  const exempt = (d: string, c: string) => homes.some((h) => !isRoot(h) && within(d, h) && within(h, c));
  for (const c of candidates) {
    for (const d of sys.exact.flatMap(forms)) if (fold(d) === fold(c) && !exempt(d, c)) return 'system';
    for (const d of sys.within.flatMap(forms)) if (within(d, c) && !exempt(d, c)) return 'system';
    // Dossier qui contient un dossier du système (racine du disque système, même relié en lecteur réseau) : trop large aussi.
    // Comparé au texte des dossiers du système seulement (un ProgramData déplacé par une jonction ne rend pas sa cible « du système »).
    for (const d of sys.within) {
      const t = text(d);
      if (t !== null && within(c, t)) return 'system';
    }
  }
  return null;
}

/**
 * Refus d'un dossier trop large ou du système pour y créer ou y ranger un espace (D-461) : `what` dit ce qui serait rangé
 * (« un espace de travail », « le dossier des documents »…), `after` termine la phrase (« Rien n’a été créé. »).
 */
export function refuseBroadFolder(path: string, what: string, after: string, opts: BroadFolderOptions = {}): void {
  const reason = broadFolderOf(path, opts);
  if (reason === null) return;
  const why = reason === 'home' ? 'Ce dossier contient votre dossier personnel' : 'Ce dossier est la racine d’un disque ou un dossier du système';
  throw new PosError('VALIDATION', `${why} : ${what} ne peut pas s’y trouver. Choisissez ou créez un dossier à vous, par exemple dans vos Documents. ${after}`, {
    path,
    broadFolder: reason,
  });
}
