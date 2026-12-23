/**
 * Rotation « garder les N dernières » de la sauvegarde programmée (SAV-5), et ce que l'écran en dit. Sans la base : pour un dossier partagé,
 * la rotation est menée par le programme à part (`shared/backup-files.ts`), et l'écran lit ce que ce programme a vu (`Sight`).
 */
import { randomBytes } from 'node:crypto';
import { type BigIntStats, closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readSync, renameSync, unlinkSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { isPortableSegment } from '../../../core/domain/archive-paths';
import { PosError } from '../../../core/contracts/errors';
import { READ_NONBLOCK } from '../../util/bounded-file';
import { isWithinDirectory, realPathOf } from '../../util/paths';
import { lastCopies, type HeldFor, type TrackedProject } from './last-holders';
import { readPosencHeader } from './posenc-header';
import { publishOnReservedName } from './reserved-name';
import { FUTURE_SLACK_MS } from './schedule-due';
import { SCHEDULE_FILES_MAX, type ScheduleWrittenFile } from './schedule-store';

/** Mises à l'écart au plus par passage (opérations synchrones : un disque réseau lent ne fige pas l'application longtemps). */
export const ROTATION_MAX_DELETIONS = 20;
/** Fichiers mis à l'écart repris au plus par passage. */
export const ROTATION_MAX_RECOVERIES = 20;
/**
 * Échecs au plus par passage (effacement refusé, remise en place refusée) : chacun peut coûter jusqu'à 1,8 s de reprises
 * contre l'antivirus ; au-delà, le passage s'arrête et le reste attend le passage suivant (l'application ne se fige pas).
 */
export const ROTATION_MAX_FAILURES = 3;
/**
 * Durée au plus d'un passage (reprises contre l'antivirus comprises), vérifiée avant chaque mise à l'écart et chaque
 * reprise : au-delà, le reste attend le passage suivant. Une opération commencée va à son terme (au plus 1,8 s de reprises).
 */
export const ROTATION_TIME_BUDGET_MS = 2000;
/** Préfixe des fichiers mis à l'écart avant effacement : `.efface-<12 hex>-<nom d'origine>`. */
export const PARKED_PREFIX = '.efface-';
const PARKED = /^\.efface-[0-9a-f]{12}-(.+)$/;
const NAME_MAX_BYTES = 200;

export type PruneAnomaly = 'order' | 'duplicate' | 'just-written-missing';

/** Un fichier de la liste : le nom seul serait ambigu entre deux dossiers. */
export interface PruneFile {
  directory: string;
  name: string;
}

export interface PruneResult {
  /** Liste à enregistrer dans l'état. */
  files: ScheduleWrittenFile[];
  /** Effacés (identité vérifiée deux fois : sous son nom, puis sous le nom de mise à l'écart). */
  deleted: PruneFile[];
  /**
   * Sortis de la liste **sans être effacés** : `unsafe` (nom qui n'est pas un seul nom de fichier, ou chemin dans l'espace),
   * `other-file` (un autre fichier porte ce nom), `list-full` (au-delà de `SCHEDULE_FILES_MAX`, les plus anciens).
   */
  dropped: Array<PruneFile & { reason: 'unsafe' | 'other-file' | 'list-full' }>;
  /** Mis en lecture seule par la personne : jamais effacés, sortis de la liste (la personne a choisi de les garder). */
  protectedFiles: PruneFile[];
  /**
   * Au-delà des N gardées mais **gardés dans la liste** pour un passage suivant : `cap` (plafond du passage atteint),
   * `error` (fichier retenu, droits, effacement refusé), `absent` (pas dans ce dossier : autre clé insérée au même chemin, ou
   * effacé à la main), `elsewhere` (autre dossier, ou dossier absent), `last-copy` (dernière à contenir des fichiers d'un projet).
   */
  kept: Array<PruneFile & { reason: 'cap' | 'error' | 'absent' | 'elsewhere' | 'last-copy' }>;
  /** Avant la dernière incohérence de la liste, ou de même identité qu'une entrée d'avant : jamais effacés (voir `anomaly`). */
  frozen: PruneFile[];
  /**
   * Fichiers trouvés ou laissés sous un nom de mise à l'écart : `restored` (remis sous leur nom), `renamed` (remis sous un
   * nom voisin « (2) », « (3) »…, leur nom étant pris ; l'entrée de la liste suit le nouveau nom quand c'est la sauvegarde),
   * `extra-link-removed` (second nom d'un fichier déjà remis en place), `stuck` (resté sous le nom de mise à l'écart : à
   * signaler).
   */
  parked: Array<PruneFile & { parkedName: string; outcome: 'restored' | 'renamed' | 'extra-link-removed' | 'stuck' }>;
  /** Incohérence trouvée dans la liste (à signaler à la personne) ; les entrées d'avant sont dans `frozen`. */
  anomaly: PruneAnomaly | null;
}

/** Essais seulement : points d'injection (échecs, course, casse des systèmes Windows et macOS). */
export interface PruneHooks {
  unlink?: (path: string) => void;
  rename?: (from: string, to: string) => void;
  /** Publication sans remplacement ; rend le chemin final. */
  publish?: (from: string, to: string) => string;
  afterPark?: (parked: string) => void;
  open?: (path: string, flags: number) => number;
  /** Horloge du budget de temps (millisecondes). */
  clock?: () => number;
  foldCase?: boolean;
}

const CONTROL_OR_RESERVED = /[\u0000-\u001f\u007f*?"<>|\\/:]/;
/** Nom d'un seul fichier, portable, sans séparateur, caractère de contrôle ni remontée : jamais un chemin. */
const safeName = (name: string) =>
  isPortableSegment(name) && basename(name) === name && !CONTROL_OR_RESERVED.test(name) && Buffer.byteLength(name) <= NAME_MAX_BYTES;

const errno = (e: unknown) => (e as NodeJS.ErrnoException)?.code;

type Identity = 'match' | 'protected' | 'other' | 'absent' | 'error';

/**
 * Identité du fichier à `path` comparée à l'entrée : un seul descripteur, ouvert sans suivre de lien, sert à la fois aux
 * attributs et à l'en-tête (pas d'échange possible entre les deux lectures). Pas d'appui sur le numéro de nœud : il n'est
 * pas stable sur FAT32 ou exFAT, support visé (clé USB).
 */
function identityAt(path: string, f: ScheduleWrittenFile, open: (path: string, flags: number) => number): Identity {
  let fd: number;
  try {
    if (lstatSync(path).isSymbolicLink()) return 'other';
    fd = open(path, READ_NONBLOCK | (constants.O_NOFOLLOW ?? 0));
  } catch (e) {
    const code = errno(e);
    if (code === 'ENOENT') return 'absent';
    return code === 'ELOOP' ? 'other' : 'error';
  }
  try {
    const st = fstatSync(fd, { bigint: true });
    if (!st.isFile() || st.size !== BigInt(f.size)) return 'other';
    // Lecture seule (Windows : attribut rendu en 0o444 par libuv ; à vérifier dans la recette Windows).
    if ((st.mode & 0o200n) === 0n) return 'protected';
    // Lecture d'essai : une erreur d'E/S (clé défaillante, fichier « en ligne seulement » hors connexion) n'est pas un
    // en-tête invalide, que `readPosencHeader` ne distinguerait pas.
    readSync(fd, Buffer.alloc(1), 0, 1, 0);
    const header = readPosencHeader(fd)?.header;
    return header && header.kind === 'posbackup' && header.kdf.salt === f.salt && header.cipher.noncePrefix === f.noncePrefix ? 'match' : 'other';
  } catch (e) {
    // En-tête invalide : identité réfutée ; erreur de lecture : on ne sait pas.
    return PosError.is(e) ? 'other' : 'error';
  } finally {
    closeSync(fd);
  }
}

/**
 * Présence d'une sauvegarde de la fenêtre des N, par ses **attributs seuls** (fichier ordinaire, pas un lien, même taille,
 * inscriptible) : aucune lecture de contenu (un fichier « en ligne seulement » d'un dossier synchronisé n'est pas
 * téléchargé). Risque accepté : un fichier étranger de même nom et de même taille compte comme présent — une sauvegarde de
 * moins est gardée, jamais la sauvegarde écrite effacée ; les candidates gardent la double preuve complète.
 */
function presentAt(path: string, f: ScheduleWrittenFile, sight: Sight = ON_DISK): boolean {
  const seen = sight.file(path);
  return seen !== null && seen.size === f.size && seen.writable;
}

/** Ce que l'on voit des dossiers de sauvegardes sans rien y lire : attributs seuls. */
export interface Sight {
  /** Chemin réel d'un dossier ; `null` : absent, un lien, autre chose qu'un dossier, ou il ne répond pas. */
  folder(dir: string): string | null;
  /** Fichier ordinaire ; `null` : absent, un lien, autre chose, ou son dossier ne répond pas. */
  file(path: string): { size: number; writable: boolean } | null;
  inWorkspace(workspaceDir: string, path: string): boolean;
}

/** Relevé direct, pour le disque du poste, une clé USB, et dans le programme des dossiers partagés. */
export const ON_DISK: Sight = {
  folder: (dir) => {
    try {
      const st = lstatSync(dir);
      return st.isDirectory() ? realPathOf(dir) : null;
    } catch {
      return null;
    }
  },
  file: (path) => {
    try {
      const st = lstatSync(path);
      return st.isFile() ? { size: st.size, writable: (st.mode & 0o200) !== 0 } : null;
    } catch {
      return null;
    }
  },
  inWorkspace: (workspaceDir, path) => isWithinDirectory(workspaceDir, path),
};

/** Cette copie, écrite par nous et connue de l'état, est-elle bien là, entière ? */
export const isOurCopy = (f: ScheduleWrittenFile): boolean => identityAt(join(f.directory, f.name), f, (p, flags) => openSync(p, flags)) === 'match';

interface Pass {
  files: ScheduleWrittenFile[];
  result: PruneResult;
  unlink: (path: string) => void;
  publish: (from: string, to: string) => string;
  open: (path: string, flags: number) => number;
  sameText: (a: string, b: string) => boolean;
  failures: number;
  /** Vrai quand le budget du passage (échecs ou temps) est épuisé. */
  spent: () => boolean;
}

/**
 * Remet un fichier mis à l'écart sous son nom, **sans jamais remplacer** un fichier présent ni dépendre des liens physiques
 * (réservation exclusive du nom, `publishOnReservedName`) ; nom pris : « (2) », « (3) »… Un échec compte dans le budget du
 * passage.
 */
function restoreParked(pass: Pass, parked: string, dir: string, name: string): { outcome: 'restored' | 'renamed' | 'stuck'; name: string } {
  try {
    const final = basename(pass.publish(parked, join(dir, name)));
    return { outcome: final === name ? 'restored' : 'renamed', name: final };
  } catch {
    pass.failures++;
    return { outcome: 'stuck', name };
  }
}

/** L'entrée suit sa sauvegarde remise sous un nom voisin (même identité) : jamais une sauvegarde orpheline. */
function followRename(pass: Pass, entry: ScheduleWrittenFile, name: string): void {
  const i = pass.files.indexOf(entry);
  if (i >= 0) pass.files[i] = { ...entry, name };
}

/**
 * Reprise des mises à l'écart d'un passage interrompu (arrêt brutal, remise en place refusée) : chaque `.efface-*` du
 * dossier est remis sous son nom d'origine, sans remplacement, ou sous un nom voisin ; **rien n'y est effacé**, sauf un
 * second nom d'un fichier déjà remis en place (même nœud, même taille : aucune donnée perdue). La rotation qui suit l'efface
 * s'il le faut, après les mêmes contrôles d'identité.
 */
function recoverParked(pass: Pass, dir: string): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  let handled = 0;
  for (const parkedName of names) {
    const m = PARKED.exec(parkedName);
    if (!m) continue;
    if (pass.spent()) return;
    const parked = join(dir, parkedName);
    const name = m[1]!;
    let st: BigIntStats;
    try {
      st = lstatSync(parked, { bigint: true });
    } catch {
      continue;
    }
    if (!st.isFile()) continue;
    if (handled++ >= ROTATION_MAX_RECOVERIES) return;
    if (!safeName(name)) {
      pass.result.parked.push({ directory: dir, name, parkedName, outcome: 'stuck' });
      continue;
    }
    let extraLink = false;
    try {
      const t = lstatSync(join(dir, name), { bigint: true });
      extraLink = st.nlink >= 2n && t.isFile() && t.dev === st.dev && t.ino === st.ino && t.size === st.size;
    } catch {
      /* nom libre ou illisible : remise en place ci-dessous, sans remplacement */
    }
    if (extraLink) {
      try {
        pass.unlink(parked);
        pass.result.parked.push({ directory: dir, name, parkedName, outcome: 'extra-link-removed' });
      } catch {
        pass.failures++;
        pass.result.parked.push({ directory: dir, name, parkedName, outcome: 'stuck' });
      }
      continue;
    }
    const entry = pass.files.find((f) => pass.sameText(f.directory, dir) && pass.sameText(f.name, name));
    const ours = entry !== undefined && identityAt(parked, entry, pass.open) === 'match';
    const back = restoreParked(pass, parked, dir, name);
    if (ours && back.outcome === 'renamed') followRename(pass, entry, back.name);
    pass.result.parked.push({ directory: dir, name: back.name, parkedName, outcome: back.outcome });
  }
}

/**
 * Début de la suite cohérente qui finit la liste : en remontant depuis la fin, la première entrée en double (même nom, ou
 * même sel : une copie de la même sauvegarde), à date illisible, postérieure à `now` + `FUTURE_SLACK_MS` ou plus récente
 * que la suivante arrête la suite.
 */
function coherentStart(files: readonly ScheduleWrittenFile[], now: Date, foldCase: boolean): { start: number; anomaly: PruneAnomaly | null } {
  const key = (f: ScheduleWrittenFile) => (foldCase ? `${f.directory}\u0000${f.name}`.toLowerCase() : `${f.directory}\u0000${f.name}`);
  const seen = new Set<string>();
  const salts = new Set<string>();
  let next = Infinity;
  for (let i = files.length - 1; i >= 0; i--) {
    const f = files[i]!;
    if (seen.has(key(f)) || salts.has(f.salt)) return { start: i + 1, anomaly: 'duplicate' };
    const t = Date.parse(f.createdAt);
    if (!Number.isFinite(t) || t > now.getTime() + FUTURE_SLACK_MS || t > next) return { start: i + 1, anomaly: 'order' };
    seen.add(key(f));
    salts.add(f.salt);
    next = t;
  }
  return { start: 0, anomaly: null };
}

/**
 * Passage **à blanc** de la rotation, pour l'écran (D-30, O-8 et O-11) : ni effacement, ni mise à l'écart, ni écriture, et
 * aucune nouvelle version du fichier d'état. `frozen` : entrées de la liste que la rotation ne touchera plus jamais (avant la
 * dernière incohérence, ou de même identité qu'une telle entrée) et dont le fichier est encore là sous ce nom ; `listFull` :
 * la liste suivie a atteint `SCHEDULE_FILES_MAX`, les plus anciennes sortent de la liste sans être effacées. Rotation
 * inactive (`keep` nul) : rien à dire.
 */
export function previewRotation(files: readonly ScheduleWrittenFile[], keep: number | null, now: Date, sight: Sight = ON_DISK): { frozen: number; listFull: number } {
  if (keep === null) return { frozen: 0, listFull: 0 };
  const foldCase = process.platform === 'win32' || process.platform === 'darwin';
  const { start } = coherentStart(files, now, foldCase);
  const salts = new Set(files.slice(0, start).map((f) => f.salt));
  const present = (f: ScheduleWrittenFile) => safeName(f.name) && sight.file(join(f.directory, f.name)) !== null;
  const frozen = files.filter((f, i) => (i < start || salts.has(f.salt)) && present(f)).length;
  return { frozen, listFull: files.length >= SCHEDULE_FILES_MAX ? files.length : 0 };
}

/**
 * Place d'une entrée de la liste vis-à-vis de la rotation, pour dire après un effacement quelles sauvegardes programmées le
 * gardent (D-421, lecture seule, mêmes règles que la rotation : `coherentStart`, `locator`, `presentAt`) :
 * - `rotated` : dans le dossier réel de la destination, présente par ses attributs (`presentAt` : fichier ordinaire, même
 *   taille, inscriptible), ni gelée ni de nom non sûr : la rotation la compte et l'effacera ;
 * - `outside` : présente mais que la rotation n'effacera jamais (gelée après une incohérence, ancien dossier, nom non sûr,
 *   lecture seule ou taille changée : la rotation la sort de sa liste sans l'effacer) ;
 * - `unreachable` : son dossier est injoignable maintenant (clé débranchée, dossier absent ou devenu un lien) : elle y est
 *   peut-être encore, sans date ;
 * - `held` : comme `rotated`, mais gardée au-delà du nombre choisi : la dernière à contenir des fichiers d'un projet (`lastCopies`) ;
 * - `gone` : plus là (effacée à la main ou par la rotation).
 * Aucun contenu n'est lu : seuls les attributs des fichiers et des dossiers.
 */
export type CopyPlacement = 'rotated' | 'held' | 'outside' | 'unreachable' | 'gone';

export function copiesPlacement(files: readonly ScheduleWrittenFile[], destination: string, workspaceDir: string, now: Date, projects: TrackedProjects = none, sight: Sight = ON_DISK): Map<ScheduleWrittenFile, CopyPlacement> {
  const foldCase = process.platform === 'win32' || process.platform === 'darwin';
  const sameText = (a: string, b: string) => (foldCase ? a.toLowerCase() === b.toLowerCase() : a === b);
  const locate = locator(sight.folder(destination), workspaceDir, sameText, sight);
  const { start } = coherentStart(files, now, foldCase);
  const frozenSalts = new Set(files.slice(0, start).map((f) => f.salt));
  const out = new Map<ScheduleWrittenFile, CopyPlacement>();
  files.forEach((f, i) => {
    const where = locate(f);
    const path = where === 'elsewhere' || where === 'unsafe' ? join(f.directory, f.name) : where;
    let place: CopyPlacement;
    if (where !== 'elsewhere' && where !== 'unsafe' && i >= start && !frozenSalts.has(f.salt) && presentAt(where, f, sight)) place = 'rotated';
    else if (sight.file(path) !== null) place = 'outside';
    else if (where === 'elsewhere' && sight.folder(f.directory) === null) place = 'unreachable';
    else place = 'gone';
    out.set(f, place);
  });
  for (const f of dryRun(files, 'next', destination, workspaceDir, now, projects, sight)?.held.keys() ?? []) if (out.get(f) === 'rotated') out.set(f, 'held');
  return out;
}

/** Emplacement d'une entrée : chemin sûr dans le dossier réel de la destination, `'elsewhere'` ou `'unsafe'`. */
type Locate = (f: ScheduleWrittenFile) => string | 'elsewhere' | 'unsafe';

/** Règle commune à la rotation et à son calcul à blanc : où se trouve une entrée de la liste. */
function locator(destinationReal: string | null, workspaceDir: string, sameText: (a: string, b: string) => boolean, sight: Sight = ON_DISK): Locate {
  return (f) => {
    if (!safeName(f.name)) return 'unsafe';
    // Dossier changé, absent (clé retirée) ou devenu un lien : rien n'est effacé ; l'entrée reste (le dossier peut revenir).
    if (destinationReal === null || !sameText(f.directory, destinationReal)) return 'elsewhere';
    const path = join(destinationReal, f.name);
    return relative(destinationReal, path) !== f.name || sight.inWorkspace(workspaceDir, path) ? 'unsafe' : path;
  };
}

/**
 * Règle commune à la rotation et à son calcul à blanc : la fenêtre des N gardées. En remontant depuis la plus récente,
 * `newest` (la sauvegarde qui vient d'être écrite) compte toujours ; les autres comptent seulement si `present` les
 * retrouve dans le dossier. Rend l'indice de la première entrée de la fenêtre : les entrées d'avant sont les candidates.
 */
function keptWindowStart(suffix: readonly ScheduleWrittenFile[], keep: number, newest: (f: ScheduleWrittenFile) => boolean, present: (f: ScheduleWrittenFile) => boolean): number {
  let counted = 0;
  for (let i = suffix.length - 1; i >= 0; i--) {
    if (counted >= keep) return i + 1;
    const f = suffix[i]!;
    // Jamais de sortie de la liste dans la fenêtre : une lecture manquée ne rend pas la liste orpheline.
    if (newest(f) || present(f)) counted++;
  }
  return 0;
}

/**
 * Sauvegardes que la rotation effacerait (SAV-5b, T-C r1), **à blanc** comme `previewRotation` : ni effacement, ni
 * écriture, aucune nouvelle version du fichier d'état ; calculé quel que soit `keep` (l'écran l'annonce avant de baisser N).
 *
 * Le passage suivant est rejoué avec **les mêmes règles que la rotation** (`coherentStart`, `locator`, `keptWindowStart`) :
 * une sauvegarde fictive, datée `now`, est ajoutée en dernier ; pour chaque N de 1 à 99, sont comptées les candidates
 * effaçables (au nom sûr, dans le dossier réel de la destination, hors de l'espace, de sel différent des gelées, présentes
 * par leurs attributs : `presentAt`). L'écran annonce `max(0, T − (N − 1))` (contrat `trackedCount`, inchangé) : `T` est
 * rendu seulement si cette formule donne **exactement** le nombre effacé pour **chaque** N ; sinon (liste incohérente avec une
 * copie d'une gelée parmi les récentes : le nombre dépend de N d'une façon que la formule ne suit pas) `null`, comme quand la
 * destination est absente (clé débranchée), n'est pas un dossier ou est un lien : nombre **inconnu**, l'écran confirme sans
 * nombre. Ne comptent pas : une sauvegarde effacée à la main, mise en lecture seule (jamais effacée), gelée, dans un autre
 * dossier (jamais effacée tant que la destination n'y revient pas). Le plafond par passage (`ROTATION_MAX_DELETIONS`) n'est
 * pas appliqué : le nombre est le total, l'écran dit que l'effacement se fait sur plusieurs passages. Risque accepté (celui
 * de la fenêtre) : un fichier étranger de même nom, même taille et inscriptible compte comme effaçable (la rotation, qui lit
 * l'en-tête, ne l'efface pas) : le nombre annoncé peut alors dépasser le nombre effacé, jamais l'inverse.
 */
export function trackedPresentCount(files: readonly ScheduleWrittenFile[], destination: string, workspaceDir: string, now: Date, sight: Sight = ON_DISK): number | null {
  const run = dryRun(files, 'next', destination, workspaceDir, now, none, sight);
  if (run === null) return null;
  const total = run.erased(1).length;
  for (let keep = 2; keep <= 99; keep++) if (run.erased(keep).length !== Math.max(0, total - (keep - 1))) return null;
  return total;
}

/**
 * Nombre de sauvegardes que la rotation effacerait au prochain passage pour chaque N (rang 0 : N = 1), quand la dernière copie des
 * fichiers d'un projet en retient (D-485) : la formule de `trackedPresentCount` ne suit plus. `null` : rien n'est retenu, ou nombre inconnu.
 */
export function erasedByKeep(files: readonly ScheduleWrittenFile[], destination: string, workspaceDir: string, now: Date, projects: TrackedProjects, sight: Sight = ON_DISK): number[] | null {
  const run = dryRun(files, 'next', destination, workspaceDir, now, projects, sight);
  return run === null || run.held.size === 0 ? null : Array.from({ length: 99 }, (_, i) => run.erased(i + 1).length);
}

/** Sauvegardes au-delà des N gardées aujourd'hui, retenues parce qu'elles sont les dernières à contenir des fichiers d'un projet. */
export function heldCopies(files: readonly ScheduleWrittenFile[], keep: number | null, destination: string, workspaceDir: string, now: Date, projects: TrackedProjects, sight: Sight = ON_DISK): [ScheduleWrittenFile, HeldFor[]][] {
  const run = keep === null ? null : dryRun(files, 'last', destination, workspaceDir, now, projects, sight);
  return run === null ? [] : run.beyond(keep!).flatMap((f): [ScheduleWrittenFile, HeldFor[]][] => (run.held.has(f) ? [[f, run.held.get(f)!]] : []));
}

export type TrackedProjects = () => readonly TrackedProject[];
const none: TrackedProjects = () => [];

interface DryRun {
  /** Sauvegardes présentes au-delà des N gardées, retenues ou non. */
  beyond(keep: number): ScheduleWrittenFile[];
  /** Celles que la rotation effacerait. */
  erased(keep: number): ScheduleWrittenFile[];
  held: Map<ScheduleWrittenFile, HeldFor[]>;
}

/**
 * Rotation à blanc : telle qu'après la dernière sauvegarde (`last`), ou telle qu'au passage suivant (`next`), rejoué avec une sauvegarde
 * fictive à qui manquent les mêmes fichiers qu'à la dernière. `null` : destination absente, ou un lien.
 */
function dryRun(files: readonly ScheduleWrittenFile[], when: 'last' | 'next', destination: string, workspaceDir: string, now: Date, projects: TrackedProjects, sight: Sight): DryRun | null {
  const foldCase = process.platform === 'win32' || process.platform === 'darwin';
  const sameText = (a: string, b: string) => (foldCase ? a.toLowerCase() === b.toLowerCase() : a === b);
  const destinationReal = sight.folder(destination);
  if (destinationReal === null) return null;
  // Sauvegarde fictive datée au bout de la marge du futur : une sauvegarde déjà écrite jusqu'à `FUTURE_SLACK_MS` dans le futur
  // (horloge reculée) ne crée pas ici une anomalie que la vraie rotation, plus tard, n'aurait pas (relecture C de T-C r1).
  const last = files.at(-1);
  if (when === 'last' && last === undefined) return null;
  const newest: ScheduleWrittenFile =
    when === 'last'
      ? last!
      : {
          directory: destinationReal,
          name: '\u0000prochaine',
          size: 0,
          salt: '\u0000prochaine',
          noncePrefix: '',
          createdAt: new Date(now.getTime() + FUTURE_SLACK_MS).toISOString(),
          ...(last?.absent ? { absent: last.absent } : {}),
        };
  const all = when === 'last' ? files : [...files, newest];
  const { start } = coherentStart(all, now, foldCase);
  const frozenSalts = new Set(all.slice(0, start).map((f) => f.salt));
  const suffix = all.slice(start);
  const locate = locator(destinationReal, workspaceDir, sameText, sight);
  const presence = new Map<ScheduleWrittenFile, boolean>();
  const present = (f: ScheduleWrittenFile) => {
    let p = presence.get(f);
    if (p === undefined) {
      const where = locate(f);
      p = where !== 'unsafe' && where !== 'elsewhere' && presentAt(where, f, sight);
      presence.set(f, p);
    }
    return p;
  };
  const isNewest = (f: ScheduleWrittenFile) => f === newest;
  const held = lastCopies(suffix, present, projects);
  const beyond = (keep: number) => suffix.slice(0, keptWindowStart(suffix, keep, isNewest, present)).filter((f) => !isNewest(f) && !frozenSalts.has(f.salt) && present(f));
  return { held, beyond, erased: (keep) => beyond(keep).filter((f) => !held.has(f)) };
}

/**
 * Rotation « garder les N dernières » (R-14, REV-DE-1 : rien n'est effacé sauf ce choix explicite). À appeler **seulement
 * après une sauvegarde programmée réussie et relue**, `justWritten`, déjà ajoutée **en dernier** à `files`, avec `now` pris
 * **après** l'écriture. `keep: null` (tout garder, par défaut) : rien n'est effacé, aucune cohérence n'est exigée.
 *
 * Ordre : celui de la liste (ordre réel d'écriture), jamais l'horloge. Seule la suite cohérente qui finit la liste est
 * tournée ; les entrées d'avant la dernière incohérence (doublon de nom ou de sel, date illisible, reculée ou dans le futur)
 * sont gelées, jamais effacées, et `anomaly` le dit ; la rotation reprend d'elle-même sur les sauvegardes suivantes.
 *
 * **N compte les sauvegardes présentes** : en remontant depuis la plus récente, seules comptent celles qu'on retrouve dans
 * le dossier (attributs : `presentAt`) ; `justWritten` compte toujours ; rien n'y sort de la liste. Une sauvegarde absente (autre clé insérée au même chemin,
 * effacée à la main), illisible ou dans un autre dossier ne compte pas : il en reste N sur la clé insérée (« N par clé »),
 * jamais moins parce que la personne en a effacé à la main. Les plus anciennes au-delà sont les candidates, dans l'ordre de
 * la liste ; `justWritten` n'est jamais effacée. `justWritten` absente ou pas en dernier : rien n'est fait.
 *
 * Une candidate qui est la dernière à contenir des fichiers d'un projet reste, en plus des N (D-485, `lastCopies`) : seules comptent
 * alors les sauvegardes retrouvées, et l'identité d'une candidate est vérifiée ; `projects` : projets et fichiers suivis, d'après la base.
 *
 * Une candidate n'est effacée que si : son nom est un seul nom de fichier portable ; le dossier de destination est le même
 * dossier réel que celui de l'écriture et n'est pas un lien ; le fichier est ordinaire, hors de l'espace, de même taille,
 * **inscriptible** (un fichier mis en lecture seule par la personne n'est jamais effacé), et porte un en-tête POSENC
 * `posbackup` de même sel et même préfixe de nonce. Il est alors renommé `.efface-<aléa>-<nom>` dans le même dossier, son
 * identité est **revérifiée sous ce nom**, puis il est effacé ; sinon il reprend son nom, sans jamais remplacer un fichier
 * apparu entre-temps. Un passage commence par reprendre les mises à l'écart laissées par un passage interrompu.
 *
 * Seules sortent de la liste sans effacement les entrées dont l'identité est **réfutée** (autre fichier sous ce nom, nom
 * non sûr), les protégées, et les plus anciennes au-delà de `SCHEDULE_FILES_MAX` ; une entrée seulement reportée
 * (plafond, erreur, fichier absent, autre dossier) reste. Au plus `ROTATION_MAX_DELETIONS` mises à l'écart,
 * `ROTATION_MAX_FAILURES` échecs et `ROTATION_TIME_BUDGET_MS` par passage (une opération commencée va à son terme).
 *
 * Limites écrites : une copie conforme sur une autre clé insérée au même chemin, ou dans un dossier recréé au même endroit,
 * peut être effacée (même identité ; aucune donnée unique perdue) ; les sauvegardes sorties de la liste (au-delà de
 * `SCHEDULE_FILES_MAX`, en « tout garder » notamment) ne sont plus jamais tournées ; une mise à l'écart dans un ancien
 * dossier n'est reprise que si la destination y revient ; deux passages simultanés sur un même dossier partagé (deux
 * postes) peuvent annoncer un effacement que l'autre a fait ; course résiduelle de quelques microsecondes entre la seconde
 * vérification et l'effacement ; le dossier est lu en entier à chaque passage (reprise) ; un arrêt brutal entre la
 * réservation du nom et la remise en place laisse un fichier vide sous ce nom (la sauvegarde va sous « (2) ») ; un
 * contenu écrit par un autre programme dans la réservation, pendant la remise en place, serait remplacé ; deux copies
 * d'une même sauvegarde mises à l'écart en même temps : une seule est suivie par l'entrée.
 */
export function pruneScheduledFiles(input: PruneInput): PruneResult {
  return prune(input, {});
}

export interface PruneInput {
  files: readonly ScheduleWrittenFile[];
  justWritten: ScheduleWrittenFile;
  keep: number | null;
  destination: string;
  workspaceDir: string;
  now: Date;
  projects?: TrackedProjects;
}

/** Essais seulement : la rotation avec ses points d'injection. */
export function pruneScheduledFilesForTests(input: PruneInput, hooks: PruneHooks): PruneResult {
  return prune(input, hooks);
}

function prune(input: PruneInput, hooks: PruneHooks): PruneResult {
  if (input.keep !== null && !(Number.isInteger(input.keep) && input.keep >= 1 && input.keep <= 99)) {
    throw new PosError('VALIDATION', 'Nombre de sauvegardes à garder invalide (1 à 99).', { keep: input.keep });
  }
  const keep = input.keep;
  const rename = hooks.rename ?? renameSync;
  const foldCase = hooks.foldCase ?? (process.platform === 'win32' || process.platform === 'darwin');
  const sameText = (a: string, b: string) => (foldCase ? a.toLowerCase() === b.toLowerCase() : a === b);
  const sameFile = (a: ScheduleWrittenFile, b: ScheduleWrittenFile) => sameText(a.directory, b.directory) && sameText(a.name, b.name) && a.salt === b.salt;
  const clock = hooks.clock ?? Date.now;
  const started = clock();
  const result: PruneResult = { files: [], deleted: [], dropped: [], protectedFiles: [], kept: [], frozen: [], parked: [], anomaly: null };
  const pass: Pass = {
    files: [...input.files],
    result,
    unlink: hooks.unlink ?? unlinkSync,
    publish: hooks.publish ?? ((from, to) => publishOnReservedName(from, to)),
    open: hooks.open ?? ((p, flags) => openSync(p, flags)),
    sameText,
    failures: 0,
    spent: () => pass.failures >= ROTATION_MAX_FAILURES || clock() - started > ROTATION_TIME_BUDGET_MS,
  };
  const item = (f: ScheduleWrittenFile): PruneFile => ({ directory: f.directory, name: f.name });

  const destinationReal = ON_DISK.folder(input.destination);
  if (destinationReal !== null && !isWithinDirectory(input.workspaceDir, destinationReal)) recoverParked(pass, destinationReal);

  const leave = new Set<ScheduleWrittenFile>();
  const files = pass.files;
  if (keep !== null) {
    const last = files[files.length - 1];
    if (!last || !sameFile(last, input.justWritten)) {
      result.anomaly = 'just-written-missing';
      result.files = files;
      return result;
    }
    const { start, anomaly } = coherentStart(files, input.now, foldCase);
    result.anomaly = anomaly;
    result.frozen = files.slice(0, start).map(item);
    const frozenSalts = new Set(files.slice(0, start).map((f) => f.salt));
    const suffix = files.slice(start);

    const locate = locator(destinationReal, input.workspaceDir, sameText);
    const drop = (f: ScheduleWrittenFile, reason: 'unsafe' | 'other-file') => {
      leave.add(f);
      result.dropped.push({ ...item(f), reason });
    };

    // Les N gardées : en remontant depuis la plus récente, seules comptent les sauvegardes présentes (règle commune avec le
    // calcul à blanc `trackedPresentCount`).
    const boundary = keptWindowStart(
      suffix,
      keep,
      (f) => sameFile(f, input.justWritten),
      (f) => {
        const where = locate(f);
        return where !== 'unsafe' && where !== 'elsewhere' && presentAt(where, f);
      },
    );
    const held = lastCopies(
      suffix,
      (f) => {
        const where = locate(f);
        if (where === 'unsafe' || where === 'elsewhere') return false;
        // L'en-tête n'est lu que pour une candidate : sur un support lent ou en ligne, chaque lecture coûte.
        return suffix.indexOf(f) >= boundary ? presentAt(where, f) : identityAt(where, f, pass.open) === 'match';
      },
      input.projects ?? none,
    );
    // Candidates : les plus anciennes au-delà, dans l'ordre de la liste (le plafond efface d'abord les plus anciennes).
    let parks = 0;
    for (const f of suffix.slice(0, boundary)) {
      if (sameFile(f, input.justWritten)) continue;
      const where = locate(f);
      if (where === 'unsafe') {
        drop(f, 'unsafe');
        continue;
      }
      if (where === 'elsewhere') {
        result.kept.push({ ...item(f), reason: 'elsewhere' });
        continue;
      }
      if (frozenSalts.has(f.salt)) {
        result.frozen.push(item(f));
        continue;
      }
      if (parks >= ROTATION_MAX_DELETIONS || pass.spent()) {
        result.kept.push({ ...item(f), reason: 'cap' });
        continue;
      }
      const verdict = identityAt(where, f, pass.open);
      if (verdict === 'other') {
        drop(f, 'other-file');
        continue;
      }
      if (verdict === 'protected') {
        leave.add(f);
        result.protectedFiles.push(item(f));
        continue;
      }
      if (verdict === 'absent' || verdict === 'error') {
        result.kept.push({ ...item(f), reason: verdict });
        continue;
      }
      if (held.has(f)) {
        result.kept.push({ ...item(f), reason: 'last-copy' });
        continue;
      }
      const parkedName = `${PARKED_PREFIX}${randomBytes(6).toString('hex')}-${f.name}`;
      const parked = join(destinationReal!, parkedName);
      try {
        // Sans reprises : un fichier verrouillé (macOS « Verrouillé », partage) est refusé tout de suite, sans figer.
        rename(where, parked);
      } catch {
        result.kept.push({ ...item(f), reason: 'error' });
        continue;
      }
      parks++;
      hooks.afterPark?.(parked);
      const putBack = () => {
        const back = restoreParked(pass, parked, destinationReal!, f.name);
        if (back.outcome !== 'restored') result.parked.push({ directory: destinationReal!, name: back.name, parkedName, outcome: back.outcome });
        // Remise sous un nom voisin : l'entrée le suit si c'est bien la sauvegarde (jamais une sauvegarde orpheline).
        const followed = back.outcome === 'renamed' && identityAt(join(destinationReal!, back.name), f, pass.open) === 'match';
        if (followed) followRename(pass, f, back.name);
        return { ...back, followed };
      };
      // Revérifié sous le nom de mise à l'écart : c'est ce nom-là qui est effacé.
      const again = identityAt(parked, f, pass.open);
      if (again === 'absent') {
        // Repris entre-temps (autre passage) : rien à remettre, l'entrée reste.
        result.kept.push({ ...item(f), reason: 'error' });
        continue;
      }
      if (again !== 'match') {
        const back = putBack();
        if (again === 'other') drop(f, 'other-file');
        else if (again === 'protected') {
          leave.add(f);
          result.protectedFiles.push(item(f));
        } else result.kept.push({ ...item(f), name: back.followed ? back.name : f.name, reason: 'error' });
        continue;
      }
      try {
        pass.unlink(parked);
        leave.add(f);
        result.deleted.push(item(f));
      } catch {
        // Effacement refusé : le fichier reprend son nom (ou un nom voisin, que l'entrée suit) et reste dans la liste.
        pass.failures++;
        const back = putBack();
        result.kept.push({ ...item(f), name: back.followed ? back.name : f.name, reason: 'error' });
      }
    }
  }
  let left = files.filter((f) => !leave.has(f));
  if (left.length > SCHEDULE_FILES_MAX) {
    const out = new Set(left.slice(0, left.length - SCHEDULE_FILES_MAX).filter((f) => !sameFile(f, input.justWritten)));
    for (const f of out) result.dropped.push({ ...item(f), reason: 'list-full' });
    left = left.filter((f) => !out.has(f));
    const stillThere = (k: PruneFile) => left.some((f) => f.directory === k.directory && f.name === k.name);
    result.kept = result.kept.filter(stillThere);
    result.frozen = result.frozen.filter(stillThere);
  }
  result.files = left;
  return result;
}
