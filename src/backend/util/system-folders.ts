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
import { homedir } from 'node:os';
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
 * Raison pour laquelle `path` (chemin complet d'un dossier) est trop large ou du système, `null` sinon : `home` s'il contient le
 * dossier personnel (vérifié en premier), `root` pour la racine d'un disque (ou d'un partage réseau), `system` pour un dossier du
 * système ou un point de montage général. Un chemin réellement situé dans le dossier personnel n'est jamais un dossier du système
 * (dossier personnel rangé sous `/var/home`, comme sur Fedora Silverblue). Sur la plateforme du poste, chemins réels comparés aussi,
 * des deux côtés (`/etc` est `/private/etc` sous macOS).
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
  // Formes d'un chemin : son texte et, sur la plateforme du poste, son chemin réel (jamais pour un chemin réseau, jamais touché ici).
  const forms = (p: string): string[] => {
    const given = mod.resolve(p);
    if (!host || isNetworkPath(given, platform)) return [given];
    const real = realPathOf(given);
    return real === given ? [given] : [given, real];
  };
  const candidates = forms(path);
  const homeGiven = opts.home ?? (host ? homedir() : null);
  const homes = homeGiven === null ? [] : forms(homeGiven);
  for (const c of candidates) if (homes.some((h) => within(c, h))) return 'home';
  if (!opts.allowRoot) for (const c of candidates) if (mod.parse(c).root === c || mod.parse(c).root === `${c}${mod.sep}`) return 'root';
  const sys = systemDirs(platform, opts.env ?? process.env);
  const exact = sys.exact.flatMap(forms);
  const inside = sys.within.flatMap(forms);
  for (const c of candidates) {
    if (homes.some((h) => within(h, c))) continue;
    if (exact.some((d) => fold(d) === fold(c)) || inside.some((d) => within(d, c))) return 'system';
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
