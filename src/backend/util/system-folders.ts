/**
 * Dossiers trop larges ou du système (SEC-N11, D-425 ; D-461) : règle unique de la confirmation d'un chemin tapé
 * (`shell.confirmPath`, processus principal) et des dossiers où l'application crée ou range un espace (création, restauration,
 * dossier des documents).
 *
 * Trop large : un dossier qui contient le dossier personnel (dossier personnel lui-même, dossier des utilisateurs, racine du
 * disque système), la racine d'un disque, un point de montage général (`/mnt`, `/media`, `/Volumes`, `/opt`, `/srv`), un dossier
 * du système ou ce qu'il contient (Windows, Program Files, ProgramData ; `/etc`, `/usr`, `/var`, `/run`, `/root`…).
 * Comparaison sur le texte du chemin (casse ignorée sous Windows) et, sur la plateforme du poste, aussi sur son chemin réel (un
 * lien vers `/etc` est vu comme `/etc`). Un chemin réseau Windows n'est jamais touché ici (jamais de chemin réel : le toucher contacterait le serveur).
 */
import { homedir, hostname, networkInterfaces } from 'node:os';
import { posix, win32 } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { isNetworkPath, realPathOf } from './paths';
import { isInProgramFolder } from './program-folder';

export type BroadFolder = 'home' | 'root' | 'system';
const BROAD_WHY = 'Ce dossier est la racine d’un disque ou un dossier du système';

/**
 * Disques et partages montés par le bureau de Linux sous `/run` (dossier du système) : `/run/media/<personne>/<disque>/…` (clé USB,
 * udisks2) et `/run/user/<n>/gvfs/<partage>/…` (partage ouvert dans le gestionnaire de fichiers). Ce qu'ils contiennent n'est pas un
 * dossier du système (comme `/mnt/cle` ou `/media/<personne>/<disque>`) ; `/run/media` et `/run/media/<personne>` eux-mêmes, si.
 */
const POSIX_MOUNT_AREAS = [/^\/run\/media\/[^/]+\/[^/]+(\/|$)/, /^\/run\/user\/[^/]+\/gvfs\/[^/]+(\/|$)/];

/** Dossiers du système : `within` (le dossier et tout ce qu'il contient), `exact` (le dossier lui-même seulement). */
function systemDirs(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): { within: string[]; exact: string[] } {
  if (platform === 'win32') {
    // Valeurs de repli si une variable manque (environnement vidé) : le disque système (`%SystemDrive%`, sinon `C:`) et ses dossiers
    // ordinaires. Sans elles, la racine du disque système ne serait plus reconnue comme contenant un dossier du système.
    const drive = /^[a-z]:/i.test(env.SystemDrive ?? '') ? env.SystemDrive!.slice(0, 2) : 'C:';
    const within = [
      env.SystemRoot || env.windir || `${drive}\\Windows`,
      env.ProgramFiles || `${drive}\\Program Files`,
      env['ProgramFiles(x86)'] || `${drive}\\Program Files (x86)`,
      env.ProgramData || `${drive}\\ProgramData`,
    ];
    return { within, exact: [] };
  }
  return {
    within: ['/etc', '/usr', '/bin', '/sbin', '/lib', '/boot', '/proc', '/sys', '/dev', '/var', '/run', '/root', '/snap', '/private', '/System', '/Library', '/Applications'],
    exact: ['/mnt', '/media', '/Volumes', '/opt', '/srv'],
  };
}

export interface BroadFolderOptions {
  /** Plateforme (essais : Windows simulé sous Linux). */
  platform?: NodeJS.Platform;
  /** Dossier personnel (essais). */
  home?: string;
  /** Variables d'environnement qui situent les dossiers du système de Windows (essais). */
  env?: NodeJS.ProcessEnv;
  /**
   * Racine d'un disque ou d'un partage acceptée (dossier des documents : un disque USB dédié `E:\`, un disque de données `D:\`, un
   * partage `\\nas\ProjectOS` ou un lecteur `P:\` relié à un partage peuvent ranger les documents, comme avant D-461), sauf si elle
   * contient un dossier du système (racine du disque système, même écrite `\\localhost\C$`) ou le dossier personnel. Jamais pour
   * l'espace lui-même (création, restauration).
   */
  allowRoot?: boolean;
  /** Chemin réel de `path`, déjà relevé ailleurs : le dossier, peut-être sur un serveur coupé, n'est alors pas touché ici. */
  real?: string | undefined;
}

/**
 * Adresse IPv4 écrite sous une forme acceptée par le système (`127.0.0.1`, formes courtes `127.1` ou `127.0.1`, nombres en
 * hexadécimal `0x7f.1` ou en octal `0177.1`, nombre seul `2130706433`) : sa valeur sur 32 bits, `null` si ce n'en est pas une.
 */
function looseIpv4(text: string): number | null {
  const parts = text.split('.');
  if (parts.length < 1 || parts.length > 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    let n: number;
    if (/^0x[0-9a-f]+$/i.test(part)) n = parseInt(part.slice(2), 16);
    else if (/^0[0-7]*$/.test(part)) n = parseInt(part, 8);
    else if (/^[1-9][0-9]*$/.test(part)) n = parseInt(part, 10);
    else return null;
    if (!Number.isFinite(n)) return null;
    nums.push(n);
  }
  const last = nums.pop()!;
  if (nums.some((n) => n > 255) || last >= 2 ** (8 * (4 - nums.length))) return null;
  return nums.reduce((acc, n, i) => acc + n * 2 ** (8 * (3 - i)), 0) + last;
}

/**
 * Vrai si le nom de serveur d'un chemin réseau désigne ce poste (partage administratif `\\<ce poste>\C$`) : `localhost` (avec ou
 * sans point final), toute adresse de bouclage `127.x.y.z` sous toutes ses écritures, `::1`, les adresses du poste, son nom court ou
 * son nom complet (`<nom>.<domaine>`, premier composant égal au nom du poste, casse ignorée).
 */
function isThisStation(server: string): boolean {
  const name = server.toLowerCase().replace(/\.$/, '');
  const ip = looseIpv4(name);
  const ip6 = canonicalIpv6(name);
  if (ip !== null) {
    if (Math.floor(ip / 2 ** 24) === 127) return true;
  } else if (ip6 !== null) {
    if (ip6 === '::1') return true;
  } else {
    const host = hostname().toLowerCase().replace(/\.$/, '');
    const short = host.split('.')[0]!;
    if (name === 'localhost' || name === host || (short !== '' && name.split('.')[0] === short)) return true;
  }
  if (ip === null && ip6 === null) return false;
  // Adresses du poste, comparées par leur valeur (toutes les écritures d'une même adresse).
  try {
    for (const list of Object.values(networkInterfaces())) {
      for (const a of list ?? []) {
        if (ip !== null && looseIpv4(a.address) === ip) return true;
        if (ip6 !== null && canonicalIpv6(a.address) === ip6) return true;
      }
    }
  } catch {
    /* adresses illisibles : les noms suffisent */
  }
  return false;
}

/**
 * Forme ordinaire d'une adresse IPv6 écrite `::1`, `[::1]` ou en nom `0--1.ipv6-literal.net` (écriture des chemins réseau de
 * Windows, `s` devant la zone) ; `null` si ce n'en est pas une. La zone (`%12`) est ignorée.
 */
function canonicalIpv6(text: string): string | null {
  let t = text.replace(/^\[|\]$/g, '');
  if (t.endsWith('.ipv6-literal.net')) t = t.slice(0, -'.ipv6-literal.net'.length).replace(/-/g, ':').replace(/s[0-9a-z]+$/, '');
  t = t.replace(/%.*$/, '');
  if (!t.includes(':') || !/^[0-9a-f:.]+$/.test(t)) return null;
  try {
    return new URL(`http://[${t}]/`).hostname.replace(/^\[|\]$/g, '');
  } catch {
    return null;
  }
}

/**
 * Forme Windows ordinaire d'un chemin écrit autrement (relectures) : préfixes de périphérique `\\?\C:\…`, `\\.\C:\…`,
 * `\\?\UNC\serveur\partage` et partage administratif de ce poste (`\\localhost\C$\…`, `\\127.x.x.x\C$`, `\\<nom ou adresse du
 * poste>\C$`) ramenés à `C:\…` ou `\\serveur\partage` : sinon `\\?\C:\Windows` échapperait à la comparaison avec `C:\Windows`.
 * `\\<ce poste>\ADMIN$` est le dossier de Windows (`systemRoot`). Une autre écriture de périphérique (`\\?\Volume{…}`,
 * `\\?\GLOBALROOT\…`, `\\.\PhysicalDrive0`) ou un autre partage caché de ce poste (`IPC$`, `PRINT$`…) : `null`, refusé.
 */
function plainWindowsPath(p: string, systemRoot: string): string | null {
  let t = p.replace(/\//g, '\\');
  if (/^\\\\[?.]\\UNC\\/i.test(t)) t = `\\\\${t.slice(8)}`;
  else if (/^\\\\[?.]\\[a-z]:/i.test(t)) t = t.slice(4);
  else if (/^\\\\[?.]\\/.test(t)) return null;
  const hidden = /^\\\\([^\\]+)\\([^\\]+)\$(?:\\(.*))?$/.exec(t);
  if (hidden && isThisStation(hidden[1]!)) {
    const share = hidden[2]!.toLowerCase();
    const rest = hidden[3] ?? '';
    if (/^[a-z]$/.test(share)) t = `${share.toUpperCase()}:\\${rest}`;
    else if (share === 'admin') t = rest === '' ? systemRoot : `${systemRoot}\\${rest}`;
    else return null;
  }
  return t;
}

/**
 * Raison pour laquelle `path` (chemin complet d'un dossier) est trop large ou du système, `null` sinon : `home` s'il contient le
 * dossier personnel (vérifié en premier), `root` pour la racine d'un disque ou d'un partage réseau (sauf `allowRoot`), `system`
 * pour un dossier du système, ce qu'il contient, un dossier qui en contient un (racine du disque système, même écrite en partage
 * administratif ou reliée en lecteur réseau), une écriture de périphérique non reconnue, ou un point de montage général. Un
 * chemin situé dans un dossier personnel lui-même rangé dans un dossier du système n'est pas refusé pour ce dossier-là (dossier
 * personnel sous `/var/home`, comme sur Fedora Silverblue ; jamais quand le dossier personnel est lui-même un dossier du système),
 * ni un disque ou un partage monté par le bureau sous `/run` (`POSIX_MOUNT_AREAS`). Sur la plateforme du poste, chemins réels
 * comparés aussi, des deux côtés (`/etc` est `/private/etc` sous macOS).
 */
export function broadFolderOf(path: string, opts: BroadFolderOptions = {}): BroadFolder | null {
  const platform = opts.platform ?? process.platform;
  const host = platform === process.platform;
  const mod = platform === 'win32' ? win32 : posix;
  const fold = (p: string) => (platform === 'win32' ? p.toLowerCase() : p);
  const sys = systemDirs(platform, opts.env ?? process.env);
  const systemRoot = sys.within[0] ?? 'C:\\Windows';
  const within = (dir: string, target: string): boolean => {
    const rel = mod.relative(fold(dir), fold(target));
    return rel === '' || (!mod.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${mod.sep}`));
  };
  const isRoot = (c: string) => mod.parse(c).root === c || mod.parse(c).root === `${c}${mod.sep}`;
  // Texte d'un chemin, ramené à sa forme ordinaire sous Windows ; `null` pour une écriture de périphérique non reconnue.
  const text = (p: string): string | null => {
    const plain = platform === 'win32' ? plainWindowsPath(p, systemRoot) : p;
    return plain === null ? null : mod.resolve(plain);
  };
  // Formes d'un chemin : son texte et, sur la plateforme du poste, son chemin réel (jamais pour un chemin réseau, jamais touché ici).
  const forms = (p: string): string[] => {
    const given = text(p);
    if (given === null) return [];
    if (!host || isNetworkPath(given, platform)) return [given];
    // Chemin réel ramené lui aussi à sa forme ordinaire (`Z:\` relié à `\\localhost\C$` est `C:\`).
    const found = opts.real !== undefined && p === path ? opts.real : realPathOf(given);
    const real = text(found) ?? found;
    return real === given ? [given] : [given, real];
  };
  if (text(path) === null) return 'system';
  const candidates = forms(path);
  const homeGiven = opts.home ?? (host ? homedir() : null);
  const homes = homeGiven === null ? [] : forms(homeGiven);
  for (const c of candidates) if (homes.some((h) => within(c, h))) return 'home';
  // Racine d'un disque ou d'un partage : acceptée seulement avec `allowRoot`, et encore refusée plus bas si elle contient un dossier
  // du système (racine du disque système).
  if (!opts.allowRoot) for (const c of candidates) if (isRoot(c)) return 'root';
  const mountArea = (c: string) => platform !== 'win32' && POSIX_MOUNT_AREAS.some((re) => re.test(c));
  // Exemption du dossier personnel : seulement pour le dossier du système qui le contient (strictement), jamais quand il est une
  // racine ni quand il est lui-même un dossier du système (`HOME=/root`).
  const exempt = (d: string, c: string) => homes.some((h) => !isRoot(h) && fold(h) !== fold(d) && within(d, h) && within(h, c));
  for (const c of candidates) {
    for (const d of sys.exact.flatMap(forms)) if (fold(d) === fold(c) && !exempt(d, c)) return 'system';
    for (const d of sys.within.flatMap(forms)) if (within(d, c) && !exempt(d, c) && !mountArea(c)) return 'system';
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
 * Refus d'un dossier trop large, du système (D-461) ou du programme (D-1300) pour y créer ou y ranger un espace : `what` dit ce qui serait
 * rangé (« un espace de travail », « le dossier des documents »…), `after` termine la phrase (« Rien n’a été créé. »).
 */
export function refuseBroadFolder(path: string, what: string, after: string, opts: BroadFolderOptions & { execPath?: string } = {}): void {
  const reason = broadFolderOf(path, opts) ?? (isInProgramFolder(path, opts) ? 'program' : null);
  if (reason === null) return;
  const why = { home: 'Ce dossier contient votre dossier personnel', program: 'Ce dossier est celui où Project OS est installé', root: BROAD_WHY, system: BROAD_WHY }[reason];
  throw new PosError('VALIDATION', `${why} : ${what} ne peut pas s’y trouver. Choisissez ou créez un dossier à vous, par exemple dans vos Documents. ${after}`, {
    path,
    broadFolder: reason,
  });
}
