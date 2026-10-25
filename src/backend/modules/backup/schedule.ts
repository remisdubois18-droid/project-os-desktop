/**
 * Sauvegarde programmée (REV-DE-1, chantier SAV, tranche SAV-3) : calcul **pur** des échéances et du nom des fichiers.
 *
 * Rythmes en **heure locale du poste** : chaque jour à HH:MM, ou chaque semaine le jour J (1 = lundi … 7 = dimanche, ISO) à
 * HH:MM. Changements d'heure : une heure qui n'existe pas (passage à l'heure d'été) est reportée à la première minute valide
 * qui suit ; une heure en double (passage à l'heure d'hiver) ne compte qu'une fois, l'échéance étant une par jour.
 *
 * **Rattrapage unique** : seule la dernière échéance passée compte ; trois vendredis manqués (poste éteint, espace fermé)
 * donnent une seule sauvegarde au premier passage suivant. Écart assumé avec les planificateurs du point (O,
 * `hosting/backup-schedule.ts`) et des extensions (N, `extensions/scheduler.ts`), qui ne rattrapent rien : ici, « sans y
 * penser » le demande. Une échéance antérieure au réglage ne compte pas, sauf si un échec la laisse non couverte (réglage
 * refait après « clé absente », par exemple une lettre de lecteur changée). Après un échec, nouvelle tentative espacée :
 * 30 min, puis le double à chaque échec de la série, au plus 4 h (un disque plein ou une archive trop grande pour une clé
 * FAT32 ne relance pas une sauvegarde complète toutes les 30 min) ; après une annulation, rien avant l'échéance suivante.
 *
 * **Règle d'écriture de l'état (pour l'appelant, SAV-3)** : `lastAttemptAt` n'est écrit qu'à la **fin** d'une tentative,
 * avec son issue — réussite : `lastSuccessAt` et `lastAttemptAt` à l'heure de fin, `lastError` à `null`, série remise à
 * zéro ; échec : `lastError`, `lastAttemptAt` à l'heure de fin, série + 1 ; annulation **demandée par la personne** :
 * `lastAttemptAt` à l'heure de fin, `lastError` à `null`. Un arrêt brutal, une fermeture de l'application ou un abandon non
 * demandé n'écrit rien : la sauvegarde reste due. Une sauvegarde manuelle ne compte pas (sa destination diffère).
 *
 * Dates de l'état dans le futur (horloge du poste avancée puis corrigée) : au-delà de `now` + `FUTURE_SLACK_MS`, elles sont
 * ignorées (jamais une programmation coupée en silence) ; une date illisible aussi. Un rythme invalide lève.
 *
 * Limite écrite : le fuseau du poste est lu par le moteur au démarrage ; un changement de fuseau pendant que l'application
 * tourne ne vaut qu'après son redémarrage (au pire une sauvegarde de plus ou un décalage de quelques heures).
 */
import { randomBytes } from 'node:crypto';
import { type BigIntStats, closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readSync, renameSync, unlinkSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { isPortableSegment, portableFileName } from '../../../core/domain/archive-paths';
import { BACKUP_EXTENSION } from '../../../core/backup/format';
import { PosError } from '../../../core/contracts/errors';
import { READ_NONBLOCK } from '../../util/bounded-file';
import { isWithinDirectory, realPathOf } from '../../util/paths';
import { publishOnReservedName } from './archive';
import { readPosencHeader } from './crypto';
import { HHMM, SCHEDULE_FILES_MAX, type ScheduleEntry, type ScheduleRhythm, type ScheduleWrittenFile } from './schedule-store';

/** Délai avant la première nouvelle tentative après un échec, application ouverte ; doublé à chaque échec de la série. */
export const SCHEDULE_RETRY_MS = 30 * 60 * 1000;
/** Délai maximal entre deux tentatives d'une série d'échecs. */
export const SCHEDULE_RETRY_MAX_MS = 4 * 60 * 60 * 1000;
/** Marge au-delà de laquelle une date de l'état postérieure à `now` est ignorée. */
export const FUTURE_SLACK_MS = 10 * 60 * 1000;
/** Jours examinés autour de `now` (un fuseau peut sauter un jour du calendrier). */
const SEARCH_DAYS = 15;
/** Longueur bornée de la partie « nom de l'espace » du fichier. */
const NAME_MAX = 60;

const pad = (n: number) => String(n).padStart(2, '0');
const isoWeekday = (d: Date) => d.getDay() || 7;

function requireRhythm(rhythm: ScheduleRhythm): void {
  if (!HHMM.test(rhythm.time) || (rhythm.kind === 'weekly' && !(Number.isInteger(rhythm.day) && rhythm.day >= 1 && rhythm.day <= 7))) {
    throw new Error('Rythme de sauvegarde programmée invalide.');
  }
}

/** Échéance du jour civil local de `day` (minuit local) : l'heure de `time`, ou la première minute valide qui suit. */
export function slotOn(day: Date, time: string): Date {
  if (!HHMM.test(time)) throw new Error('Heure de sauvegarde programmée invalide.');
  const [h, m] = time.split(':').map(Number) as [number, number];
  const y = day.getFullYear();
  const mo = day.getMonth();
  const d = day.getDate();
  const at = new Date(y, mo, d, h, m, 0, 0);
  if (at.getHours() === h && at.getMinutes() === m && at.getDate() === d) return at;
  // Heure absente ce jour-là (heure d'été) : le moteur l'a décalée ; on prend la première minute valide après h:m.
  for (let minutes = h * 60 + m + 1; minutes < 24 * 60; minutes++) {
    const candidate = new Date(y, mo, d, Math.floor(minutes / 60), minutes % 60, 0, 0);
    if (candidate.getDate() === d && candidate.getHours() * 60 + candidate.getMinutes() === minutes) return candidate;
  }
  return new Date(y, mo, d + 1, 0, 0, 0, 0);
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayShift = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const matches = (rhythm: ScheduleRhythm, day: Date) => rhythm.kind === 'daily' || isoWeekday(day) === rhythm.day;

/** Dernière échéance passée ou égale à `now`, ou `null`. */
export function lastSlot(rhythm: ScheduleRhythm, now: Date): Date | null {
  requireRhythm(rhythm);
  for (let i = 0; i <= SEARCH_DAYS; i++) {
    const day = dayShift(startOfDay(now), -i);
    if (!matches(rhythm, day)) continue;
    const at = slotOn(day, rhythm.time);
    if (at.getTime() <= now.getTime()) return at;
  }
  return null;
}

/** Prochaine échéance strictement après `now`. */
export function nextSlot(rhythm: ScheduleRhythm, now: Date): Date {
  requireRhythm(rhythm);
  for (let i = 0; i <= SEARCH_DAYS; i++) {
    const day = dayShift(startOfDay(now), i);
    if (!matches(rhythm, day)) continue;
    const at = slotOn(day, rhythm.time);
    if (at.getTime() > now.getTime()) return at;
  }
  // Inatteignable pour un rythme valide (une échéance au moins par semaine).
  throw new Error('Rythme sans échéance.');
}

export type DueReason = 'slot' | 'retry';

/** Délai avant la tentative suivante après `streak` échecs consécutifs (30 min, 1 h, 2 h, 4 h, puis 4 h). */
export function retryDelay(streak: number): number {
  const n = Math.max(1, Math.floor(streak));
  return Math.min(SCHEDULE_RETRY_MS * 2 ** Math.min(n - 1, 10), SCHEDULE_RETRY_MAX_MS);
}

/** Date de l'état utilisable : lisible et pas dans le futur au-delà de la marge, sinon `null` (ignorée). */
function stateTime(value: string | null, now: Date): number | null {
  if (value === null) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) && t <= now.getTime() + FUTURE_SLACK_MS ? t : null;
}

/**
 * Une sauvegarde est-elle due maintenant ? Voir l'en-tête : dernière échéance passée, postérieure au réglage (ou laissée
 * non couverte par un échec), sans réussite ni tentative depuis — ou dernière tentative en échec depuis au moins le délai
 * de la série. Une tentative sans erreur ni réussite (annulée par la personne) attend l'échéance suivante.
 */
export function isDue(
  entry: Pick<ScheduleEntry, 'rhythm' | 'configuredAt' | 'lastSuccessAt' | 'lastAttemptAt' | 'lastError' | 'failureStreak'>,
  now: Date,
): { due: false } | { due: true; slot: Date; reason: DueReason } {
  const slot = lastSlot(entry.rhythm, now);
  if (!slot) return { due: false };
  const at = slot.getTime();
  const success = stateTime(entry.lastSuccessAt, now);
  const attempt = stateTime(entry.lastAttemptAt, now);
  const configured = stateTime(entry.configuredAt, now);
  const failing = entry.lastError !== null && attempt !== null && attempt >= at;
  if (configured !== null && at <= configured && !failing) return { due: false };
  if (success !== null && success >= at) return { due: false };
  if (attempt === null || attempt < at) return { due: true, slot, reason: 'slot' };
  if (failing && now.getTime() - attempt >= retryDelay(entry.failureStreak)) return { due: true, slot, reason: 'retry' };
  return { due: false };
}

/**
 * Caractères invisibles ou qui inversent l'affichage (U+202E : « …exe.png » affiché pour un nom finissant par « gnp.exe »),
 * largeur nulle, DEL : retirés du nom de l'espace avant la règle commune, qui les garde (demande D-27 à son responsable).
 */
const INVISIBLE = /[\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;

/**
 * Nom du fichier d'une sauvegarde programmée : `<espace> <AAAA-MM-JJ HHhMMmSS> <8 derniers caractères de l'id>
 * (programmée).posbackup`, nom portable (règle commune `portableFileName`, NFC, invisibles retirés). `at` est l'**heure de
 * création** de l'archive en heure locale (égale au `createdAt` du manifeste), jamais l'échéance : un rattrapage du lundi
 * porte la date du lundi. Les 8 derniers caractères de l'identifiant (aléatoires dans un UUID v7, les premiers n'étant
 * qu'un horodatage) distinguent deux espaces de même nom dans un même dossier. L'appelant enregistre dans l'état le nom
 * **final** rendu par la publication (« (2) » compris) : la rotation de SAV-5 s'appuie sur l'état, jamais sur ce motif.
 */
export function scheduledFileName(workspaceName: string, workspaceId: string, at: Date): string {
  const name = portableFileName(workspaceName.normalize('NFC').replace(INVISIBLE, ''), 'Espace', NAME_MAX);
  const stamp = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}h${pad(at.getMinutes())}m${pad(at.getSeconds())}`;
  const tag = portableFileName(workspaceId.slice(-8), 'espace', 8);
  const file = `${name} ${stamp} ${tag} (programmée).${BACKUP_EXTENSION}`;
  if (!isPortableSegment(file)) throw new Error('Nom de sauvegarde programmée non portable.');
  return file;
}

/* ------------------------------------------------------------------ rotation « garder les N dernières » (SAV-5) */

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
   * effacé à la main), `elsewhere` (autre dossier, ou dossier absent).
   */
  kept: Array<PruneFile & { reason: 'cap' | 'error' | 'absent' | 'elsewhere' }>;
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
function presentAt(path: string, f: ScheduleWrittenFile): boolean {
  try {
    const st = lstatSync(path, { bigint: true });
    return st.isFile() && st.size === BigInt(f.size) && (st.mode & 0o200n) !== 0n;
  } catch {
    return false;
  }
}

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

  let destinationReal: string | null = null;
  try {
    const d = lstatSync(input.destination);
    if (!d.isSymbolicLink() && d.isDirectory()) destinationReal = realPathOf(input.destination);
  } catch {
    destinationReal = null;
  }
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

    /** Chemin sûr de l'entrée dans le dossier de destination, `'elsewhere'` ou `'unsafe'`. */
    const locate = (f: ScheduleWrittenFile): string | 'elsewhere' | 'unsafe' => {
      if (!safeName(f.name)) return 'unsafe';
      // Dossier changé, absent (clé retirée) ou devenu un lien : rien n'est effacé ; l'entrée reste (le dossier peut revenir).
      if (destinationReal === null || !sameText(f.directory, destinationReal)) return 'elsewhere';
      const path = join(destinationReal, f.name);
      return relative(destinationReal, path) !== f.name || isWithinDirectory(input.workspaceDir, path) ? 'unsafe' : path;
    };
    const drop = (f: ScheduleWrittenFile, reason: 'unsafe' | 'other-file') => {
      leave.add(f);
      result.dropped.push({ ...item(f), reason });
    };

    // Les N gardées : en remontant depuis la plus récente, seules comptent les sauvegardes présentes, identité prouvée.
    let counted = 0;
    let boundary = 0;
    for (let i = suffix.length - 1; i >= 0; i--) {
      if (counted >= keep) {
        boundary = i + 1;
        break;
      }
      const f = suffix[i]!;
      if (sameFile(f, input.justWritten)) {
        counted++;
        continue;
      }
      // Jamais de sortie de la liste dans la fenêtre : une lecture manquée ne rend pas la liste orpheline.
      const where = locate(f);
      if (where !== 'unsafe' && where !== 'elsewhere' && presentAt(where, f)) counted++;
    }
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
