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
import { type BigIntStats, closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, unlinkSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { isPortableSegment, portableFileName } from '../../../core/domain/archive-paths';
import { BACKUP_EXTENSION } from '../../../core/backup/format';
import { isTransientFsError } from '../../../core/backup/errors';
import { PosError } from '../../../core/contracts/errors';
import { READ_NONBLOCK } from '../../util/bounded-file';
import { publishWithoutReplace } from '../../util/files';
import { isWithinDirectory, realPathOf } from '../../util/paths';
import { renameWithRetrySync } from './archive';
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

/** Effacements au plus par passage (opérations synchrones : un disque réseau lent ne fige pas l'application longtemps). */
export const ROTATION_MAX_DELETIONS = 20;
/** Fichiers mis à l'écart repris au plus par passage. */
export const ROTATION_MAX_RECOVERIES = 20;
/** Préfixe des fichiers mis à l'écart avant effacement : `.efface-<12 hex>-<nom d'origine>`. */
export const PARKED_PREFIX = '.efface-';
const PARKED = /^\.efface-[0-9a-f]{12}-(.+)$/;
const NAME_MAX_BYTES = 200;
const RESTORE_TRIES = 20;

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
   * Au-delà de N mais **gardés dans la liste** pour un passage suivant : `cap` (plafond d'effacements du passage atteint),
   * `error` (fichier retenu, droits, effacement refusé), `absent` (pas dans ce dossier : autre clé insérée au même chemin, ou
   * effacé à la main), `elsewhere` (autre dossier, ou dossier absent).
   */
  kept: Array<PruneFile & { reason: 'cap' | 'error' | 'absent' | 'elsewhere' }>;
  /** Avant la dernière incohérence de la liste : jamais effacés tant qu'elle y reste (voir `anomaly`). */
  frozen: PruneFile[];
  /**
   * Fichiers trouvés ou laissés sous un nom de mise à l'écart : `restored` (remis sous leur nom), `renamed` (remis sous un
   * nom visible voisin, leur nom étant pris), `extra-link-removed` (second nom d'un fichier déjà remis en place),
   * `stuck` (resté sous le nom de mise à l'écart : à signaler).
   */
  parked: Array<PruneFile & { parkedName: string; outcome: 'restored' | 'renamed' | 'extra-link-removed' | 'stuck' }>;
  /** Incohérence trouvée dans la liste (à signaler à la personne) ; les entrées d'avant sont dans `frozen`. */
  anomaly: PruneAnomaly | null;
}

/** Essais seulement : points d'injection (échecs, course, casse des systèmes Windows et macOS). */
export interface PruneHooks {
  unlink?: (path: string) => void;
  rename?: (from: string, to: string) => void;
  publish?: (from: string, to: string) => void;
  afterPark?: (parked: string) => void;
  open?: (path: string, flags: number) => number;
  foldCase?: boolean;
}

const CONTROL_OR_RESERVED = /[\u0000-\u001f\u007f*?"<>|\\/:]/;
/** Nom d'un seul fichier, portable, sans séparateur, caractère de contrôle ni remontée : jamais un chemin. */
const safeName = (name: string) =>
  isPortableSegment(name) && basename(name) === name && !CONTROL_OR_RESERVED.test(name) && Buffer.byteLength(name) <= NAME_MAX_BYTES;

const errno = (e: unknown) => (e as NodeJS.ErrnoException)?.code;
const sleepSync = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Publication sans remplacement, refaite quelques fois si l'antivirus ou l'indexation retient le fichier (Windows). */
function publishWithRetry(from: string, to: string): void {
  for (let attempt = 0; ; attempt++) {
    try {
      publishWithoutReplace(from, to);
      return;
    } catch (e) {
      if (attempt >= 8 || !isTransientFsError(errno(e))) throw e;
      sleepSync(50 * (attempt + 1));
    }
  }
}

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
    const header = readPosencHeader(fd)?.header;
    return header && header.kind === 'posbackup' && header.kdf.salt === f.salt && header.cipher.noncePrefix === f.noncePrefix ? 'match' : 'other';
  } catch (e) {
    // En-tête illisible : identité non prouvée ; erreur de lecture : on ne sait pas.
    return PosError.is(e) ? 'other' : 'error';
  } finally {
    closeSync(fd);
  }
}

/** Nom visible voisin pour un fichier dont le nom est pris : « nom (récupéré).ext », puis « (récupéré 2) »… */
function recoveredName(name: string, i: number): string {
  const dot = name.lastIndexOf('.');
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  return `${stem} (récupéré${i === 1 ? '' : ` ${i}`})${ext}`;
}

/** Remet un fichier mis à l'écart sous son nom, **sans jamais remplacer** un fichier présent ; sinon sous un nom voisin. */
function restoreParked(parked: string, dir: string, name: string, publish: (from: string, to: string) => void): { outcome: 'restored' | 'renamed' | 'stuck'; name: string } {
  for (let i = 0; i <= RESTORE_TRIES; i++) {
    const target = i === 0 ? name : recoveredName(name, i);
    if (!safeName(target)) break;
    try {
      publish(parked, join(dir, target));
      return { outcome: i === 0 ? 'restored' : 'renamed', name: target };
    } catch (e) {
      if (!(PosError.is(e) && e.code === 'CONFLICT')) break;
    }
  }
  return { outcome: 'stuck', name };
}

/**
 * Reprise des mises à l'écart d'un passage interrompu (arrêt brutal, remise en place refusée) : chaque `.efface-*` du
 * dossier est remis sous son nom d'origine, sans remplacement, ou sous un nom voisin visible ; **rien n'y est effacé**, sauf
 * un second nom d'un fichier déjà remis en place (même fichier, aucune donnée perdue). La rotation qui suit l'efface s'il
 * le faut, après les mêmes contrôles d'identité.
 */
function recoverParked(dir: string, result: PruneResult, hooks: Required<Pick<PruneHooks, 'unlink' | 'publish'>>): void {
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
    if (handled++ >= ROTATION_MAX_RECOVERIES) break;
    const parked = join(dir, parkedName);
    const name = m[1]!;
    let st: BigIntStats;
    try {
      st = lstatSync(parked, { bigint: true });
    } catch {
      continue;
    }
    if (!st.isFile()) continue;
    if (!safeName(name)) {
      result.parked.push({ directory: dir, name, parkedName, outcome: 'stuck' });
      continue;
    }
    try {
      const t = lstatSync(join(dir, name), { bigint: true });
      if (st.nlink >= 2n && t.dev === st.dev && t.ino === st.ino) {
        hooks.unlink(parked);
        result.parked.push({ directory: dir, name, parkedName, outcome: 'extra-link-removed' });
        continue;
      }
    } catch {
      /* nom libre ou illisible : remise en place ci-dessous, sans remplacement */
    }
    const back = restoreParked(parked, dir, name, hooks.publish);
    result.parked.push({ directory: dir, name: back.name, parkedName, outcome: back.outcome });
  }
}

/**
 * Début de la suite cohérente qui finit la liste : en remontant depuis la fin, la première entrée en double, à date
 * illisible, postérieure à `now` + `FUTURE_SLACK_MS` ou plus récente que la suivante arrête la suite.
 */
function coherentStart(files: readonly ScheduleWrittenFile[], now: Date, foldCase: boolean): { start: number; anomaly: PruneAnomaly | null } {
  const key = (f: ScheduleWrittenFile) => (foldCase ? `${f.directory}\u0000${f.name}`.toLowerCase() : `${f.directory}\u0000${f.name}`);
  const seen = new Set<string>();
  let next = Infinity;
  for (let i = files.length - 1; i >= 0; i--) {
    const f = files[i]!;
    if (seen.has(key(f))) return { start: i + 1, anomaly: 'duplicate' };
    const t = Date.parse(f.createdAt);
    if (!Number.isFinite(t) || t > now.getTime() + FUTURE_SLACK_MS || t > next) return { start: i + 1, anomaly: 'order' };
    seen.add(key(f));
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
 * tournée ; les entrées d'avant la dernière incohérence (doublon, date illisible, reculée ou dans le futur) sont gelées,
 * jamais effacées, et `anomaly` le dit ; la rotation reprend d'elle-même sur les sauvegardes suivantes. N compte les
 * entrées de la suite cohérente, tous dossiers confondus (« N en tout » : avec deux clés en alternance au même chemin,
 * chacune garde à peu près N/2 sauvegardes). `justWritten` absente ou pas en dernier : rien n'est fait. `justWritten`
 * n'est jamais effacée.
 *
 * Un fichier n'est effacé que si : son nom est un seul nom de fichier portable ; le dossier de destination est le même
 * dossier réel que celui de l'écriture et n'est pas un lien ; le fichier est ordinaire, hors de l'espace, de même taille,
 * **inscriptible** (un fichier mis en lecture seule par la personne n'est jamais effacé), et porte un en-tête POSENC
 * `posbackup` de même sel et même préfixe de nonce. Il est alors renommé `.efface-<aléa>-<nom>` dans le même dossier, son
 * identité est **revérifiée sous ce nom**, puis il est effacé ; sinon il reprend son nom, sans jamais remplacer un fichier
 * apparu entre-temps. Un passage commence par reprendre les mises à l'écart laissées par un passage interrompu.
 *
 * Seules sortent de la liste sans effacement les entrées dont l'identité est **réfutée** (autre fichier sous ce nom, nom
 * non sûr), les protégées, et les plus anciennes au-delà de `SCHEDULE_FILES_MAX` ; une entrée seulement reportée
 * (plafond, erreur, fichier absent, autre dossier) reste. Au plus `ROTATION_MAX_DELETIONS` effacements par passage.
 *
 * Limites écrites : une copie conforme sur une autre clé insérée au même chemin, ou dans un dossier recréé au même endroit,
 * peut être effacée (même identité ; aucune donnée unique perdue) ; les sauvegardes sorties de la liste (au-delà de
 * `SCHEDULE_FILES_MAX`, en « tout garder » notamment) ne sont plus jamais tournées ; une sauvegarde effacée à la main reste
 * dans la liste (« absente ») jusqu'à en sortir par l'ancienneté.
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
  const unlink = hooks.unlink ?? unlinkSync;
  const rename = hooks.rename ?? renameWithRetrySync;
  const publish = hooks.publish ?? publishWithRetry;
  const open = hooks.open ?? ((p: string, flags: number) => openSync(p, flags));
  const foldCase = hooks.foldCase ?? (process.platform === 'win32' || process.platform === 'darwin');
  const sameText = (a: string, b: string) => (foldCase ? a.toLowerCase() === b.toLowerCase() : a === b);
  const sameFile = (a: ScheduleWrittenFile, b: ScheduleWrittenFile) => sameText(a.directory, b.directory) && sameText(a.name, b.name) && a.salt === b.salt;
  const files = [...input.files];
  const result: PruneResult = { files, deleted: [], dropped: [], protectedFiles: [], kept: [], frozen: [], parked: [], anomaly: null };
  if (input.keep !== null && !(Number.isInteger(input.keep) && input.keep >= 1 && input.keep <= 99)) {
    throw new PosError('VALIDATION', 'Nombre de sauvegardes à garder invalide (1 à 99).', { keep: input.keep });
  }
  const item = (f: ScheduleWrittenFile): PruneFile => ({ directory: f.directory, name: f.name });

  let destinationReal: string | null = null;
  try {
    const d = lstatSync(input.destination);
    if (!d.isSymbolicLink() && d.isDirectory()) destinationReal = realPathOf(input.destination);
  } catch {
    destinationReal = null;
  }
  if (destinationReal !== null && !isWithinDirectory(input.workspaceDir, destinationReal)) recoverParked(destinationReal, result, { unlink, publish });

  const leave = new Set<ScheduleWrittenFile>();
  if (input.keep !== null) {
    const last = files[files.length - 1];
    if (!last || !sameFile(last, input.justWritten)) return { ...result, anomaly: 'just-written-missing' };
    const { start, anomaly } = coherentStart(files, input.now, foldCase);
    result.anomaly = anomaly;
    result.frozen = files.slice(0, start).map(item);
    const suffix = files.slice(start);
    // Candidats : les plus anciens de la suite cohérente au-delà de N ; jamais la sauvegarde qui vient d'être écrite.
    const candidates = suffix.slice(0, Math.max(0, suffix.length - input.keep)).filter((f) => !sameFile(f, input.justWritten));
    let deletions = 0;
    for (const f of candidates) {
      if (!safeName(f.name)) {
        leave.add(f);
        result.dropped.push({ ...item(f), reason: 'unsafe' });
        continue;
      }
      // Dossier changé, absent (clé retirée) ou devenu un lien : rien n'est effacé ; l'entrée reste (le dossier peut revenir).
      if (destinationReal === null || !sameText(f.directory, destinationReal)) {
        result.kept.push({ ...item(f), reason: 'elsewhere' });
        continue;
      }
      const path = join(destinationReal, f.name);
      if (relative(destinationReal, path) !== f.name || isWithinDirectory(input.workspaceDir, path)) {
        leave.add(f);
        result.dropped.push({ ...item(f), reason: 'unsafe' });
        continue;
      }
      if (deletions >= ROTATION_MAX_DELETIONS) {
        result.kept.push({ ...item(f), reason: 'cap' });
        continue;
      }
      const verdict = identityAt(path, f, open);
      if (verdict === 'other') {
        leave.add(f);
        result.dropped.push({ ...item(f), reason: 'other-file' });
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
      const parked = join(destinationReal, parkedName);
      try {
        rename(path, parked);
      } catch {
        result.kept.push({ ...item(f), reason: 'error' });
        continue;
      }
      hooks.afterPark?.(parked);
      // Revérifié sous le nom de mise à l'écart : c'est ce nom-là qui est effacé.
      if (identityAt(parked, f, open) !== 'match') {
        // Un autre fichier a pris ce nom entre-temps (ou lecture impossible) : il reprend sa place, rien n'est effacé.
        const back = restoreParked(parked, destinationReal, f.name, publish);
        if (back.outcome !== 'restored') result.parked.push({ directory: destinationReal, name: back.name, parkedName, outcome: back.outcome });
        leave.add(f);
        result.dropped.push({ ...item(f), reason: 'other-file' });
        continue;
      }
      try {
        unlink(parked);
        deletions++;
        leave.add(f);
        result.deleted.push(item(f));
      } catch {
        // Effacement refusé : le fichier reprend son nom et reste dans la liste.
        const back = restoreParked(parked, destinationReal, f.name, publish);
        if (back.outcome !== 'restored') result.parked.push({ directory: destinationReal, name: back.name, parkedName, outcome: back.outcome });
        result.kept.push({ ...item(f), reason: 'error' });
      }
    }
  }
  let left = files.filter((f) => !leave.has(f));
  if (left.length > SCHEDULE_FILES_MAX) {
    const out = new Set(left.slice(0, left.length - SCHEDULE_FILES_MAX).filter((f) => !sameFile(f, input.justWritten)));
    for (const f of out) result.dropped.push({ ...item(f), reason: 'list-full' });
    left = left.filter((f) => !out.has(f));
    const stillThere = new Set(left);
    result.kept = result.kept.filter((k) => [...stillThere].some((f) => f.directory === k.directory && f.name === k.name));
    result.frozen = result.frozen.filter((k) => [...stillThere].some((f) => f.directory === k.directory && f.name === k.name));
  }
  result.files = left;
  return result;
}
