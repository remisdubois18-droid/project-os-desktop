/**
 * Dossier synchronisé par un service de nuage (REV-DE-3 e, chantier SAV, tranche SAV-6) : un dossier proposé pour un
 * espace (création, restauration) ou pour la sauvegarde programmée peut se trouver sous OneDrive ou un service semblable ;
 * le logiciel le **dit** et propose un dossier du PC — jamais un refus.
 *
 * Détection **textuelle** sur le chemin réel (`realPathOf`, aide commune : l'ancêtre existant le plus proche est résolu, le
 * dossier proposé n'existant pas encore) comparé aux racines connues : variables de OneDrive, dossiers racines des services
 * sous le profil (profil pris tel quel et résolu), bibliothèques SharePoint synchronisées (`<profil>\<organisation>\…`, où
 * `<organisation>` vient d'un `OneDrive - <organisation>` connu), lecteur virtuel de Google Drive, `~/Library/CloudStorage`
 * sous macOS. Aucune liste de dossier, jamais d'exception ; un chemin relatif ou, sous Windows, réseau (UNC, aucune
 * résolution : pas d'accès au serveur) rend `null`. Fonction sans import d'un autre fichier du module : déplaçable vers une
 * aide commune.
 *
 * Limites écrites : un service non reconnu n'est pas signalé (MEGA, Sync, Tresorit, Proton Drive, pCloud en lecteur virtuel,
 * Google Drive en dossier miroir, Dropbox déplacée hors du profil, « Bureau et Documents » d'iCloud sous macOS) ; une
 * bibliothèque SharePoint n'est reconnue que si l'organisation est connue par une variable de OneDrive dont la racine est
 * dans le profil, et un dossier local du profil au nom de l'organisation est alors signalé aussi (faux positif accepté) ; une
 * racine qui est un lien n'est reconnue que par son nom ou sa cible connue ; un lecteur réseau attribué (`Z:\…`) est résolu
 * (le système peut interroger le serveur) ; `\\?\…` n'est pas reconnu ; la casse est ignorée sous Windows et macOS
 * (systèmes de fichiers par défaut).
 */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import { realPathOf } from '../../util/paths';
import { isInProgramFolder } from '../../util/program-folder';

export interface SyncedFolder {
  /** Nom du service, pour le message (« OneDrive », « Dropbox »…). */
  service: string;
  /** Racine synchronisée reconnue (texte du chemin, tel que configuré). */
  root: string;
}

export interface SyncedFolderOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  home?: string;
  /** Chemin réel d'un chemin peut-être absent (par défaut `realPathOf`) ; injecté pour les essais. */
  resolve?: (path: string) => string;
  /** Existence d'un chemin (par défaut `existsSync`) ; sert à numéroter la proposition. */
  exists?: (path: string) => boolean;
}

/** Dossiers racines reconnus sous le profil (premier niveau). */
const HOME_ROOTS: { test: RegExp; service: string }[] = [
  { test: /^OneDrive(?: - .+)?$/i, service: 'OneDrive' },
  { test: /^Dropbox(?: \(.+\))?$/i, service: 'Dropbox' },
  { test: /^Google Drive$/i, service: 'Google Drive' },
  { test: /^iCloud ?Drive$/i, service: 'iCloud Drive' },
  { test: /^Nextcloud$/i, service: 'Nextcloud' },
  { test: /^ownCloud$/i, service: 'ownCloud' },
  { test: /^pCloud ?Drive$/i, service: 'pCloud' },
  { test: /^Box(?: Sync)?$/i, service: 'Box' },
];

/** Dossiers de `~/Library/CloudStorage` (macOS) : préfixe du nom → service. */
const CLOUD_STORAGE: { test: RegExp; service: string }[] = [
  { test: /^OneDrive/i, service: 'OneDrive' },
  { test: /^GoogleDrive/i, service: 'Google Drive' },
  { test: /^Dropbox/i, service: 'Dropbox' },
  { test: /^Box/i, service: 'Box' },
];

/** Premier niveau d'un lecteur de Google Drive pour ordinateur (`G:\Mon Drive`, `G:\Drive partagés`…). */
const GOOGLE_DRIVE_TOP = /^(?:Mon Drive|My Drive|Drive partagés|Shared drives|Autres ordinateurs|Other computers)$/i;

const ONEDRIVE_VARS = ['OneDrive', 'OneDriveCommercial', 'OneDriveConsumer'] as const;

function api(platform: NodeJS.Platform) {
  return platform === 'win32' ? win32 : posix;
}

/** Vrai si `path` est `root` ou en dessous (comparaison de chemins, casse ignorée sous Windows et macOS). */
function within(root: string, path: string, platform: NodeJS.Platform): boolean {
  const p = api(platform);
  const fold = platform === 'win32' || platform === 'darwin' ? (s: string) => s.toLowerCase() : (s: string) => s;
  const rel = p.relative(fold(p.resolve(root)), fold(p.resolve(path)));
  // Règle commune (`util/paths.ts`) : « ..x » sous la racine est un enfant, pas une remontée.
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${p.sep}`) && !p.isAbsolute(rel));
}

/** Même dossier (casse repliée comme `within`). */
function sameDir(a: string, b: string, platform: NodeJS.Platform): boolean {
  const p = api(platform);
  return within(a, b, platform) && p.relative(p.resolve(a), p.resolve(b)).split(p.sep).filter((x) => x !== '').length === 0;
}

/** Segments de `path` sous `base` (vide si `path` n'est pas sous `base`). */
function segmentsUnder(base: string, path: string, platform: NodeJS.Platform): string[] {
  if (!within(base, path, platform)) return [];
  const p = api(platform);
  // Nombre de segments sous la base (casse repliée comme `within`), puis les segments d'origine de `path`.
  const fold = platform === 'win32' || platform === 'darwin' ? (s: string) => s.toLowerCase() : (s: string) => s;
  const rel = p.relative(fold(p.resolve(base)), fold(p.resolve(path)));
  if (rel === '') return [];
  const count = rel.split(p.sep).length;
  return p.resolve(path).split(p.sep).filter((x) => x !== '').slice(-count);
}

/** Service de nuage dont `path` (existant ou non) est un dossier synchronisé, sinon `null`. Jamais d'exception. */
export function detectSyncedFolder(path: string, opts: SyncedFolderOptions = {}): SyncedFolder | null {
  try {
    const platform = opts.platform ?? process.platform;
    const env = opts.env ?? process.env;
    const home = opts.home ?? homedir();
    const resolve = opts.resolve ?? realPathOf;
    const p = api(platform);
    // Chemin relatif (dépendrait du dossier courant) ou réseau (la résolution interrogerait le serveur) : rien n'est dit.
    if (!p.isAbsolute(path) || (platform === 'win32' && /^[\\/]{2}/.test(path))) return null;
    const real = resolve(path);
    const orgs = new Set<string>();
    for (const v of ONEDRIVE_VARS) {
      const root = env[v];
      if (!root || !p.isAbsolute(root)) continue;
      const org = /^OneDrive - (.+)$/i.exec(p.basename(root))?.[1];
      // « OneDrive - Personal » est le OneDrive personnel, pas une organisation ; racine hors du profil : pas de bibliothèque.
      if (org && !/^personal$/i.test(org) && (sameDir(p.dirname(root), home, platform) || sameDir(p.dirname(resolve(root)), resolve(home), platform))) orgs.add(org.toLowerCase());
      if (within(root, real, platform) || within(resolve(root), real, platform)) return { service: 'OneDrive', root };
    }
    const same = (a: string, b: string) => (platform === 'win32' || platform === 'darwin' ? a.toLowerCase() === b.toLowerCase() : a === b);
    for (const base of new Set([home, resolve(home)])) {
      const underHome = segmentsUnder(base, real, platform);
      if (underHome.length === 0) continue;
      const top = underHome[0]!;
      const hit = HOME_ROOTS.find((r) => r.test.test(top));
      if (hit) return { service: hit.service, root: p.join(base, top) };
      // Bibliothèque SharePoint synchronisée par OneDrive : `<profil>\<organisation>\<bibliothèque>`.
      if (orgs.has(top.toLowerCase()) && underHome.length >= 2) return { service: 'OneDrive (SharePoint)', root: p.join(base, top) };
      if (platform === 'darwin' && same(top, 'Library') && underHome.length >= 3) {
        if (same(underHome[1]!, 'CloudStorage')) {
          const cloud = CLOUD_STORAGE.find((r) => r.test.test(underHome[2]!));
          if (cloud) return { service: cloud.service, root: p.join(base, 'Library', 'CloudStorage', underHome[2]!) };
        }
        if (same(underHome[1]!, 'Mobile Documents') && same(underHome[2]!, 'com~apple~CloudDocs')) {
          return { service: 'iCloud Drive', root: p.join(base, 'Library', 'Mobile Documents', 'com~apple~CloudDocs') };
        }
      }
    }
    if (platform === 'win32') {
      const parsed = win32.parse(real);
      const first = real.slice(parsed.root.length).split(win32.sep)[0] ?? '';
      // Seulement à la racine d'un lecteur (`G:\`) : jamais un partage réseau (`\\srv\part\Mon Drive`) ni `\Mon Drive`.
      if (/^[A-Za-z]:[\\/]$/.test(parsed.root) && GOOGLE_DRIVE_TOP.test(first)) return { service: 'Google Drive', root: win32.join(parsed.root, first) };
    }
    return null;
  } catch {
    return null;
  }
}

/** Propositions numérotées essayées au plus, comme la limite de bon sens d'un dossier proposé. */
const ALTERNATIVE_TRIES = 100;

/**
 * Dossier du PC proposé à la place d'un dossier synchronisé : `<profil>/Project OS/<nom>`, où `<nom>` est `name` s'il est
 * fourni (nom de dossier déjà nettoyé par l'appelant, comme `workspace.suggestDirectory`), sinon le dernier segment du
 * dossier proposé, gardé tel quel (« Projets (2026) » reste entier), numéroté « (n) » s'il existe, comme la proposition de
 * l'accueil. `null` : chemin relatif, nom vide ou qui n'est pas un seul nom de dossier (séparateur, `:`, `..`, point ou
 * espace final), dossier lui-même synchronisé, aucune proposition libre ou existence illisible. Réservée au dossier d'un **espace** : pour la destination d'une sauvegarde, un dossier synchronisé
 * est seulement signalé (une archive chiffrée dans le nuage est une copie hors du PC valable).
 */
export function suggestLocalAlternative(suggested: string, opts: SyncedFolderOptions & { name?: string } = {}): string | null {
  try {
    const platform = opts.platform ?? process.platform;
    const p = api(platform);
    if (!p.isAbsolute(suggested)) return null;
    const home = opts.home ?? homedir();
    const exists = opts.exists ?? existsSync;
    const name = opts.name ?? p.basename(p.resolve(suggested));
    if (name === '' || name === '.' || name === '..' || /[\\/:]/.test(name) || /[. ]$/.test(name) || name !== name.trim() || p.basename(name) !== name) return null;
    const base = p.join(home, 'Project OS');
    let candidate = p.join(base, name);
    for (let i = 2; exists(candidate); i++) {
      if (i > ALTERNATIVE_TRIES) return null;
      candidate = p.join(base, `${name} (${i})`);
    }
    return detectSyncedFolder(candidate, opts) ? null : candidate;
  } catch {
    return null;
  }
}

/**
 * Dossier où l'accueil propose les nouveaux espaces (FSE-07, audit du 21/12/2026) : `<Documents>/<appName>` d'ordinaire ;
 * quand Documents est synchronisé par un service de nuage (redirection de la DSI vers OneDrive, par exemple), un dossier du
 * PC, `<profil>/<appName>`, est proposé d'abord, sauf s'il est lui-même synchronisé. La personne garde le choix : un dossier
 * synchronisé reste possible, avec l'avertissement de l'accueil. Jamais d'exception.
 */
export function defaultWorkspacesRoot(documents: string, home: string, appName: string, opts: SyncedFolderOptions & { execPath?: string } = {}): string {
  const platform = opts.platform ?? process.platform;
  const p = api(platform);
  const inDocuments = p.join(documents, appName);
  const local = p.join(home, appName);
  const syncOpts = { ...opts, home };
  // Jamais dans le dossier du programme, qui a pu être installé dans « Documents » (D-1300).
  if (isInProgramFolder(inDocuments, opts)) return local;
  return detectSyncedFolder(inDocuments, syncOpts) && !detectSyncedFolder(local, syncOpts) && !isInProgramFolder(local, opts) ? local : inDocuments;
}
