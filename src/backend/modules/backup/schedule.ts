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
import { lstatSync, renameSync, unlinkSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { isPortableSegment, portableFileName } from '../../../core/domain/archive-paths';
import { BACKUP_EXTENSION } from '../../../core/backup/format';
import { PosError } from '../../../core/contracts/errors';
import { isWithinDirectory, realPathOf } from '../../util/paths';
import { peekPosencHeader } from './crypto';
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

/** Fichiers gardés dans la liste au-delà de N (les plus anciens en sortent sans être effacés). */
export const ROTATION_LIST_MARGIN = 20;
/** Effacements au plus par passage (opérations synchrones : un disque réseau lent ne fige pas l'application longtemps). */
export const ROTATION_MAX_DELETIONS = 20;

export type PruneAnomaly = 'order' | 'duplicate' | 'just-written-missing';

export interface PruneResult {
  /** Liste à enregistrer dans l'état. */
  files: ScheduleWrittenFile[];
  /** Effacés (identité vérifiée). */
  deleted: string[];
  /** Sortis de la liste **sans être effacés** (identité non prouvée, nom non sûr, au-delà de la borne). */
  dropped: string[];
  /** Mis en lecture seule par la personne : jamais effacés, sortis de la liste (la personne a choisi de les garder). */
  protectedFiles: string[];
  /** Encore dans la liste au-delà de N (effacement à refaire : fichier retenu, clé retirée, erreur passagère). */
  kept: string[];
  /** Liste incohérente : **rien n'a été effacé** ni retiré (à signaler à la personne). */
  anomaly: PruneAnomaly | null;
}

const foldCase = process.platform === 'win32' || process.platform === 'darwin';
const sameText = (a: string, b: string) => (foldCase ? a.toLowerCase() === b.toLowerCase() : a === b);
const fileKey = (f: ScheduleWrittenFile) => (foldCase ? `${f.directory}\u0000${f.name}`.toLowerCase() : `${f.directory}\u0000${f.name}`);
const sameFile = (a: ScheduleWrittenFile, b: ScheduleWrittenFile) => sameText(a.directory, b.directory) && sameText(a.name, b.name) && a.salt === b.salt;
/** Nom d'un seul fichier, portable, sans séparateur ni remontée : jamais un chemin. */
const safeName = (name: string) => isPortableSegment(name) && basename(name) === name && !/[\\/:]/.test(name);
const TRANSIENT = new Set(['EBUSY', 'EIO', 'EACCES', 'EPERM', 'EAGAIN', 'ETIMEDOUT', 'ENOTCONN', 'EHOSTDOWN']);

/**
 * Rotation « garder les N dernières » (R-14, REV-DE-1 : rien n'est effacé sauf ce choix explicite). À appeler **seulement
 * après une sauvegarde programmée réussie et relue**, `justWritten`, déjà ajoutée **en dernier** à `files`. `keep: null`
 * (tout garder, par défaut) : rien n'est effacé.
 *
 * Ordre : celui de la liste (ordre réel d'écriture), jamais l'horloge. Liste incohérente — entrée en double, dates qui
 * contredisent l'ordre ou postérieures à `now` + `FUTURE_SLACK_MS`, `justWritten` absente ou pas en dernier — : **rien n'est
 * effacé ni retiré**, `anomaly` le dit. `justWritten` n'est jamais effacée.
 *
 * Un fichier n'est effacé que si : son nom est un seul nom de fichier portable ; le dossier de destination est le même
 * dossier réel que celui de l'écriture et n'est pas un lien ; le fichier est ordinaire, hors de l'espace, de même taille,
 * **inscriptible** (un fichier mis en lecture seule par la personne n'est jamais effacé), et porte un en-tête POSENC
 * `posbackup` de même sel et même préfixe de nonce. Il est alors renommé sous un nom aléatoire du même dossier, et effacé
 * seulement si ce nom désigne toujours le même fichier (appareil et nœud) — la fenêtre de course se réduit au renommage.
 * Identité non prouvée, ou fichier absent alors que le dossier est là : sorti de la liste, jamais effacé. Erreur passagère
 * (fichier retenu, clé retirée, droits) : gardé dans la liste pour la fois suivante. Au plus `ROTATION_MAX_DELETIONS`
 * effacements par passage. Liste bornée à N + 20.
 *
 * Limites écrites : une copie conforme sur une autre clé insérée au même chemin, ou dans un dossier recréé au même endroit,
 * peut être effacée (même identité ; aucune donnée unique perdue) ; avec deux clés en alternance, les entrées de la clé
 * absente finissent par sortir de la liste sans être tournées.
 */
export function pruneScheduledFiles(
  input: { files: readonly ScheduleWrittenFile[]; justWritten: ScheduleWrittenFile; keep: number | null; destination: string; workspaceDir: string; now: Date },
  /** Effacement d'un fichier (essais : injection d'un échec). */
  unlink: (path: string) => void = unlinkSync,
  /** Essais seulement : appelé juste après la mise à l'écart, pour simuler un fichier remplacé à cet instant. */
  afterPark?: (parked: string) => void,
): PruneResult {
  const files = [...input.files];
  const result: PruneResult = { files, deleted: [], dropped: [], protectedFiles: [], kept: [], anomaly: null };
  if (input.keep !== null && !(Number.isInteger(input.keep) && input.keep >= 1 && input.keep <= 99)) {
    throw new PosError('VALIDATION', 'Nombre de sauvegardes à garder invalide (1 à 99).', { keep: input.keep });
  }
  // Cohérence de la liste, avant tout effacement.
  const keys = new Set(files.map(fileKey));
  if (keys.size !== files.length) return { ...result, anomaly: 'duplicate' };
  const last = files[files.length - 1];
  if (!last || !sameFile(last, input.justWritten)) return { ...result, anomaly: 'just-written-missing' };
  let previous = -Infinity;
  for (const f of files) {
    const t = Date.parse(f.createdAt);
    if (!Number.isFinite(t) || t < previous || t > input.now.getTime() + FUTURE_SLACK_MS) return { ...result, anomaly: 'order' };
    previous = t;
  }
  if (input.keep === null) {
    const out = files.slice(0, Math.max(0, files.length - SCHEDULE_FILES_MAX));
    result.dropped.push(...out.map((f) => f.name));
    result.files = files.slice(-SCHEDULE_FILES_MAX);
    return result;
  }
  // Candidats : les plus anciens au-delà de N, dans l'ordre de la liste ; jamais la sauvegarde qui vient d'être écrite.
  const candidates = files.slice(0, Math.max(0, files.length - input.keep)).filter((f) => !sameFile(f, input.justWritten));
  let destinationReal: string | null = null;
  try {
    const d = lstatSync(input.destination);
    if (!d.isSymbolicLink() && d.isDirectory()) destinationReal = realPathOf(input.destination);
  } catch {
    destinationReal = null;
  }
  const leave = new Set<ScheduleWrittenFile>();
  let deletions = 0;
  for (const f of candidates) {
    if (!safeName(f.name)) {
      leave.add(f);
      result.dropped.push(f.name);
      continue;
    }
    // Dossier changé, absent (clé retirée) ou devenu un lien : rien n'est effacé ; l'entrée reste (le dossier peut revenir).
    if (destinationReal === null || !sameText(f.directory, destinationReal) || deletions >= ROTATION_MAX_DELETIONS) continue;
    const path = join(destinationReal, f.name);
    if (!sameText(dirname(path), destinationReal) || isWithinDirectory(input.workspaceDir, path)) {
      leave.add(f);
      result.dropped.push(f.name);
      continue;
    }
    let verdict: 'delete' | 'drop' | 'protect' | 'keep';
    let st: ReturnType<typeof lstatSync> | null = null;
    try {
      st = lstatSync(path);
      if (!st.isFile() || st.size !== f.size) verdict = 'drop';
      else if ((st.mode & 0o200) === 0) verdict = 'protect';
      else {
        const header = peekPosencHeader(path);
        verdict = header && header.kind === 'posbackup' && header.kdf.salt === f.salt && header.cipher.noncePrefix === f.noncePrefix ? 'delete' : 'drop';
      }
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      // Absent alors que le dossier est là, ou en-tête illisible : identité non prouvée. Erreur passagère : gardé.
      verdict = code === 'ENOENT' || PosError.is(e) ? 'drop' : code && TRANSIENT.has(code) ? 'keep' : 'keep';
    }
    if (verdict === 'drop') {
      leave.add(f);
      result.dropped.push(f.name);
      continue;
    }
    if (verdict === 'protect') {
      leave.add(f);
      result.protectedFiles.push(f.name);
      continue;
    }
    if (verdict === 'keep' || st === null) continue;
    // Renommage sous un nom aléatoire du même dossier, puis effacement seulement si c'est toujours le même fichier.
    const parked = join(destinationReal, `.efface-${randomBytes(6).toString('hex')}`);
    try {
      renameSync(path, parked);
    } catch {
      continue;
    }
    afterPark?.(parked);
    let same = false;
    try {
      const again = lstatSync(parked);
      same = again.isFile() && again.dev === st.dev && again.ino === st.ino && again.size === st.size;
    } catch {
      same = false;
    }
    if (!same) {
      // Un autre fichier a pris ce nom entre-temps : il reprend sa place, rien n'est effacé.
      try {
        renameSync(parked, path);
      } catch {
        /* reste sous le nom de mise à l'écart, jamais effacé */
      }
      leave.add(f);
      result.dropped.push(f.name);
      continue;
    }
    try {
      unlink(parked);
      deletions++;
      leave.add(f);
      result.deleted.push(f.name);
    } catch {
      // Effacement refusé : le fichier reprend son nom et reste dans la liste.
      try {
        renameSync(parked, path);
      } catch {
        /* reste sous le nom de mise à l'écart */
      }
    }
  }
  let left = files.filter((f) => !leave.has(f));
  const bound = input.keep + ROTATION_LIST_MARGIN;
  if (left.length > bound) {
    const out = new Set(left.slice(0, left.length - bound).filter((f) => !sameFile(f, input.justWritten)));
    for (const f of out) result.dropped.push(f.name);
    left = left.filter((f) => !out.has(f));
  }
  result.files = left;
  // « Gardés pour la fois suivante » : candidats encore dans la liste finale.
  result.kept = candidates.filter((f) => left.includes(f)).map((f) => f.name);
  return result;
}
