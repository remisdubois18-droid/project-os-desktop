/**
 * Dossier synchronisé par un service de nuage (REV-DE-3 e, chantier SAV, tranche SAV-6) : un dossier proposé pour un
 * espace (création, restauration) ou pour la sauvegarde programmée peut se trouver sous OneDrive ou un service semblable ;
 * le logiciel le **dit** et propose un dossier du PC — jamais un refus.
 *
 * Détection **textuelle** sur le chemin réel (`realPathOf`, aide commune : l'ancêtre existant le plus proche est résolu, le
 * dossier proposé n'existant pas encore) comparé aux racines connues : variables de OneDrive, dossiers racines des services
 * sous le profil, lecteur virtuel de Google Drive, `~/Library/CloudStorage` sous macOS. Aucun accès réseau, aucune liste de
 * dossier, jamais d'exception. Fonction pure (sans import d'un autre fichier du module) : déplaçable vers une aide commune.
 *
 * Limites écrites : un service non reconnu n'est pas signalé ; une bibliothèque SharePoint synchronisée n'est reconnue que
 * sous un dossier racine reconnu ; une racine qui est un lien n'est reconnue que par son nom ou sa cible connue ; la casse est
 * ignorée sous Windows et macOS (systèmes de fichiers par défaut).
 */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import { realPathOf } from '../../util/paths';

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
  return rel === '' || (!rel.startsWith('..') && !p.isAbsolute(rel));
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
    const real = resolve(path);
    for (const v of ONEDRIVE_VARS) {
      const root = env[v];
      if (root && p.isAbsolute(root) && (within(root, real, platform) || within(resolve(root), real, platform))) return { service: 'OneDrive', root };
    }
    const underHome = segmentsUnder(home, real, platform);
    if (underHome.length > 0) {
      const top = underHome[0]!;
      const hit = HOME_ROOTS.find((r) => r.test.test(top));
      if (hit) return { service: hit.service, root: p.join(home, top) };
      if (platform === 'darwin' && top === 'Library' && underHome.length >= 3) {
        if (underHome[1] === 'CloudStorage') {
          const cloud = CLOUD_STORAGE.find((r) => r.test.test(underHome[2]!));
          if (cloud) return { service: cloud.service, root: p.join(home, 'Library', 'CloudStorage', underHome[2]!) };
        }
        if (underHome[1] === 'Mobile Documents' && underHome[2] === 'com~apple~CloudDocs') {
          return { service: 'iCloud Drive', root: p.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs') };
        }
      }
    }
    if (platform === 'win32') {
      const parsed = win32.parse(real);
      const first = real.slice(parsed.root.length).split(win32.sep)[0] ?? '';
      if (/^[A-Za-z]:\\$/.test(parsed.root) && GOOGLE_DRIVE_TOP.test(first)) return { service: 'Google Drive', root: win32.join(parsed.root, first) };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Dossier du PC proposé à la place d'un dossier synchronisé : `<profil>/Project OS/<nom>`, où `<nom>` est le dernier
 * segment du dossier proposé (déjà nettoyé par `workspace.suggestDirectory` : aucun second nettoyage ici), numéroté
 * « (n) » s'il existe déjà, comme la proposition de l'accueil. `null` si ce dossier serait lui-même synchronisé.
 */
export function suggestLocalAlternative(suggested: string, opts: SyncedFolderOptions = {}): string | null {
  const platform = opts.platform ?? process.platform;
  const p = api(platform);
  const home = opts.home ?? homedir();
  const exists = opts.exists ?? existsSync;
  const name = p.basename(p.resolve(suggested)) || 'Mon espace';
  const base = p.join(home, 'Project OS');
  let candidate = p.join(base, name);
  for (let i = 2; exists(candidate); i++) candidate = p.join(base, `${name} (${i})`);
  return detectSyncedFolder(candidate, opts) ? null : candidate;
}
