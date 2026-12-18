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
import { homedir, hostname } from 'node:os';
import { posix, win32 } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { isNetworkPath, realPathOf } from './paths';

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
   * Racine d'un disque ou d'un partage acceptée (dossier des documents : un partage ou un lecteur réseau dédié, `\\nas\ProjectOS`
   * ou `P:\`, peut déjà ranger les documents d'une équipe). Un dossier du système ou qui contient le dossier personnel reste refusé.
   */
  allowRoot?: boolean;
}

/**
 * Forme Windows ordinaire d'un chemin écrit autrement (relecture) : préfixes de périphérique `\\?\C:\…`, `\\.\C:\…`,
 * `\\?\UNC\serveur\partage` et partage administratif de ce poste (`\\localhost\C$\…`, `\\127.0.0.1\C$`, `\\<nom du poste>\C$`)
 * ramenés à `C:\…` ou `\\serveur\partage` : sinon `\\?\C:\Windows` échapperait à la comparaison avec `C:\Windows`.
 */
function plainWindowsPath(p: string): string {
  let t = p.replace(/\//g, '\\');
  if (/^\\\\[?.]\\UNC\\/i.test(t)) t = `\\\\${t.slice(8)}`;
  else if (/^\\\\[?.]\\[a-z]:/i.test(t)) t = t.slice(4);
  const loopback = new Set(['localhost', '127.0.0.1', '[::1]', '::1', hostname().toLowerCase()]);
  const admin = /^\\\\([^\\]+)\\([a-z])\$(?:\\(.*))?$/i.exec(t);
  if (admin && loopback.has(admin[1]!.toLowerCase())) t = `${admin[2]}:\\${admin[3] ?? ''}`;
  return t;
}

/**
 * Raison pour laquelle `path` (chemin complet d'un dossier) est trop large ou du système, `null` sinon : `home` s'il contient le
 * dossier personnel (vérifié en premier), `root` pour la racine d'un disque (ou d'un partage réseau), `system` pour un dossier du
 * système, ce qu'il contient, un dossier qui en contient un (racine du disque système, même avec `allowRoot`), ou un point de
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
  // Formes d'un chemin : son texte et, sur la plateforme du poste, son chemin réel (jamais pour un chemin réseau, jamais touché ici).
  const forms = (p: string): string[] => {
    const given = mod.resolve(platform === 'win32' ? plainWindowsPath(p) : p);
    if (!host || isNetworkPath(given, platform)) return [given];
    const real = realPathOf(given);
    return real === given ? [given] : [given, real];
  };
  const candidates = forms(path);
  const homeGiven = opts.home ?? (host ? homedir() : null);
  const homes = homeGiven === null ? [] : forms(homeGiven);
  for (const c of candidates) if (homes.some((h) => within(c, h))) return 'home';
  if (!opts.allowRoot) for (const c of candidates) if (isRoot(c)) return 'root';
  const sys = systemDirs(platform, opts.env ?? process.env);
  // Exemption du dossier personnel : seulement pour le dossier du système qui le contient lui-même, jamais quand il est une racine.
  const exempt = (d: string, c: string) => homes.some((h) => !isRoot(h) && within(d, h) && within(h, c));
  for (const c of candidates) {
    for (const d of sys.exact.flatMap(forms)) if (fold(d) === fold(c) && !exempt(d, c)) return 'system';
    for (const d of sys.within.flatMap(forms)) {
      if (within(d, c) && !exempt(d, c)) return 'system';
      // Dossier qui contient un dossier du système (racine du disque système acceptée comme racine) : trop large aussi.
      if (within(c, d)) return 'system';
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
