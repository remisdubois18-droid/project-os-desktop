/**
 * Sauvegarde programmée (REV-DE-1, chantier SAV, tranche SAV-3) : calcul **pur** des échéances et du nom des fichiers ;
 * en fin de fichier, le **branchement** (chantier P8b) : `ScheduleRunner` (réglage, passage, rotation) et le minuteur.
 *
 * Rythmes en **heure locale du poste** : chaque jour à HH:MM, ou chaque semaine le jour J (1 = lundi … 7 = dimanche, ISO) à
 * HH:MM. Changements d'heure : une heure qui n'existe pas (passage à l'heure d'été) est reportée à la première minute valide
 * qui suit ; une heure en double (passage à l'heure d'hiver) ne compte qu'une fois, l'échéance étant une par jour.
 *
 * **Rattrapage unique** : seule la dernière échéance passée compte ; trois vendredis manqués (poste éteint, espace fermé)
 * donnent une seule sauvegarde au premier passage suivant. Écart assumé avec les planificateurs du point (O,
 * `hosting/backup-schedule.ts`) et des extensions (N, `extensions/scheduler.ts`), qui ne rattrapent rien : ici, « sans y
 * penser » le demande. Une échéance antérieure au réglage ne compte pas, sauf si un échec la laisse non couverte, ou si elle
 * était déjà en retard quand le réglage a été refait (`lateSlotAt`, V-04) : un réglage enregistré ne fait jamais disparaître
 * un retard, même en changeant de rythme ; dans l'application de bureau, la sauvegarde en retard se fait aussitôt après
 * l'enregistrement, avec les nouveaux réglages. Après un échec, nouvelle tentative espacée :
 * 30 min, puis le double à chaque échec de la série, au plus 4 h (un disque plein ou une archive trop grande pour une clé
 * FAT32 ne relance pas une sauvegarde complète toutes les 30 min) ; après une annulation, rien avant l'échéance suivante.
 *
 * **Règle d'écriture de l'état (pour l'appelant, SAV-3)** : `lastAttemptAt` n'est écrit qu'à la **fin** d'une tentative,
 * avec son issue — réussite : `lastSuccessAt` et `lastAttemptAt` à l'heure de fin, `lastError` à `null`, série remise à
 * zéro ; échec : `lastError`, `lastAttemptAt` à l'heure de fin, série + 1 ; annulation **demandée par la personne** :
 * `lastAttemptAt` à l'heure de fin, `lastError` à `null`. Un arrêt brutal, une fermeture de l'application ou un abandon non
 * demandé n'écrit rien : la sauvegarde reste due. Une sauvegarde manuelle ne compte pas pour l'échéance (sa destination
 * diffère) ; elle compte pour le rappel « Sauvegarde ancienne » (`freshness`, décision D-251).
 *
 * Dates de l'état dans le futur (horloge du poste avancée puis corrigée) : au-delà de `now` + `FUTURE_SLACK_MS`, elles sont
 * ignorées (jamais une programmation coupée en silence) ; une date illisible aussi. Un rythme invalide lève.
 *
 * Limite écrite : le fuseau du poste est lu par le moteur au démarrage ; un changement de fuseau pendant que l'application
 * tourne ne vaut qu'après son redémarrage (au pire une sauvegarde de plus ou un décalage de quelques heures).
 */
import { stationKeyOf } from '../../workspace/keys';
import { randomBytes } from 'node:crypto';
import { type BigIntStats, closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { isPortableSegment, portableFileName } from '../../../core/domain/archive-paths';
import { BACKUP_EXTENSION } from '../../../core/backup/format';
import type { BackupFreshness, ScheduleFailureKind, ScheduleStatus, ScheduleView } from '../../../core/contracts/api/backup';
import { withoutInvisibleChars } from '../../../core/contracts/capture';
import { PosError } from '../../../core/contracts/errors';
import { isVaultLockedError, vaultLockedError } from '../../app/secrets';
import { READ_NONBLOCK } from '../../util/bounded-file';
import { isWithinDirectory, realPathOf, refuseInsideDirectory } from '../../util/paths';
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext } from '../types';
import { createArchive, publishOnReservedName } from './archive';
import { explainBackupRefusal } from './damaged-files';
import { peekPosencHeader, readPosencHeader } from './crypto';
import type { OperationTracker } from './operation';
import {
  HHMM,
  SCHEDULE_FILES_MAX,
  ScheduleStore,
  isPortableAbsolute,
  scheduleVaultState,
  schedulePasswordKey,
  type ScheduleEntry,
  type ScheduleRhythm,
  type ScheduleVault,
  type ScheduleWrittenFile,
} from './schedule-store';
import { detectSyncedFolder, suggestLocalAlternative } from './synced-folder';
import { ReminderStore, SNOOZE_DAYS, createdInFuture, unscheduledState } from './reminder';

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
 * Dernière sauvegarde chiffrée faite à la main de l'espace ouvert (§ 4.A 8, décision D-251) : ligne `backup.created` du
 * journal avec `data.encrypted = true` et l'identifiant de cet espace (lecture SQL simple, index `events_entity`, sans
 * `audit.ts`). Ne comptent pas : l'instantané interne en clair, les lignes de l'espace d'origine d'une copie restaurée
 * (autre identifiant), une date illisible ou au-delà de l'heure du poste (marge `FUTURE_SLACK_MS`).
 */
function lastManualEncryptedBackup(s: WorkspaceSession, now: Date): { at: string; t: number } | null {
  const rows = s.db.all<{ at: string }>(
    "SELECT at FROM events WHERE entity_id = ? AND entity_kind = 'workspace' AND action = 'backup.created' AND json_extract(data, '$.encrypted') = 1",
    s.info.id,
  );
  let best: { at: string; t: number } | null = null;
  for (const row of rows) {
    const t = stateTime(row.at, now);
    if (t !== null && (best === null || t > best.t)) best = { at: new Date(t).toISOString(), t };
  }
  return best;
}

type DueState = Pick<ScheduleEntry, 'rhythm' | 'configuredAt' | 'lateSlotAt' | 'lastSuccessAt' | 'lastAttemptAt' | 'lastError' | 'failureStreak'>;

/**
 * Échéance passée que rien n'a couverte : la dernière échéance du rythme si elle compte (postérieure au réglage, ou laissée
 * non couverte par un échec), sinon le retard constaté à l'enregistrement du réglage (`lateSlotAt`). Une réussite depuis la
 * couvre ; une tentative sans erreur ni réussite (annulée par la personne) attend l'échéance suivante. `failedAt` : fin de la
 * tentative en échec depuis cette échéance, ou `null` si aucune tentative n'a eu lieu depuis.
 */
function uncoveredSlot(entry: DueState, now: Date): { slot: Date; failedAt: number | null } | null {
  const success = stateTime(entry.lastSuccessAt, now);
  const attempt = stateTime(entry.lastAttemptAt, now);
  const configured = stateTime(entry.configuredAt, now);
  const check = (at: number): { slot: Date; failedAt: number | null } | null => {
    if (success !== null && success >= at) return null;
    if (attempt === null || attempt < at) return { slot: new Date(at), failedAt: null };
    return entry.lastError === null ? null : { slot: new Date(at), failedAt: attempt };
  };
  const slot = lastSlot(entry.rhythm, now);
  if (slot) {
    const found = check(slot.getTime());
    if (found && (configured === null || slot.getTime() > configured || found.failedAt !== null)) return found;
  }
  const late = stateTime(entry.lateSlotAt ?? null, now);
  return late === null ? null : check(late);
}

/** Une sauvegarde est-elle due maintenant ? Échéance non couverte (`uncoveredSlot`), le délai de la série d'échecs passé. */
export function isDue(entry: DueState, now: Date): { due: false } | { due: true; slot: Date; reason: DueReason } {
  const found = uncoveredSlot(entry, now);
  if (!found) return { due: false };
  if (found.failedAt === null) return { due: true, slot: found.slot, reason: 'slot' };
  return now.getTime() - found.failedAt >= retryDelay(entry.failureStreak) ? { due: true, slot: found.slot, reason: 'retry' } : { due: false };
}

/**
 * Nom de l'espace tel qu'il entre dans le nom d'une sauvegarde programmée (lot D, D-274, CH-245). Ce nom est le rempart
 * contre un nom trompeur (U+202E : « …exe.png » affiché pour un nom finissant par « gnp.exe »). Dans l'ordre : NFC ; chaque
 * suite de blancs (tabulation, sauts de ligne, U+2028, U+2029, U+FEFF compris) devient une espace, sinon la règle suivante
 * les retirerait et collerait deux mots ; puis la règle unique des noms de fichiers, `withoutInvisibleChars` de `capture.ts`
 * (contrôles C0, DEL, marques de direction, points de code ignorables, liants des emoji compris, sélecteur de variante
 * hors de sa place, moitiés isolées). La règle commune `portableFileName` passe ensuite. Seuls les **nouveaux** noms
 * changent : la rotation suit l'état, et `CONTROL_OR_RESERVED` garde les noms déjà inscrits.
 */
const cleanWorkspaceName = (workspaceName: string) => withoutInvisibleChars(workspaceName.normalize('NFC').replace(/\s+/g, ' '));

/**
 * Nom du fichier d'une sauvegarde programmée : `<espace> <AAAA-MM-JJ HHhMMmSS> <8 derniers caractères de l'id>
 * (programmée).posbackup`, nom portable (règle commune `portableFileName`, NFC, invisibles retirés). `at` est l'**heure de
 * création** de l'archive en heure locale (égale au `createdAt` du manifeste), jamais l'échéance : un rattrapage du lundi
 * porte la date du lundi. Les 8 derniers caractères de l'identifiant (aléatoires dans un UUID v7, les premiers n'étant
 * qu'un horodatage) distinguent deux espaces de même nom dans un même dossier. L'appelant enregistre dans l'état le nom
 * **final** rendu par la publication (« (2) » compris) : la rotation de SAV-5 s'appuie sur l'état, jamais sur ce motif.
 */
export function scheduledFileName(workspaceName: string, workspaceId: string, at: Date): string {
  const name = portableFileName(cleanWorkspaceName(workspaceName), 'Espace', NAME_MAX);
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
 * Passage **à blanc** de la rotation, pour l'écran (D-30, O-8 et O-11) : ni effacement, ni mise à l'écart, ni écriture, et
 * aucune nouvelle version du fichier d'état. `frozen` : entrées de la liste que la rotation ne touchera plus jamais (avant la
 * dernière incohérence, ou de même identité qu'une telle entrée) et dont le fichier est encore là sous ce nom ; `listFull` :
 * la liste suivie a atteint `SCHEDULE_FILES_MAX`, les plus anciennes sortent de la liste sans être effacées. Rotation
 * inactive (`keep` nul) : rien à dire.
 */
export function previewRotation(files: readonly ScheduleWrittenFile[], keep: number | null, now: Date): { frozen: number; listFull: number } {
  if (keep === null) return { frozen: 0, listFull: 0 };
  const foldCase = process.platform === 'win32' || process.platform === 'darwin';
  const { start } = coherentStart(files, now, foldCase);
  const salts = new Set(files.slice(0, start).map((f) => f.salt));
  const present = (f: ScheduleWrittenFile) => {
    if (!safeName(f.name)) return false;
    try {
      return lstatSync(join(f.directory, f.name)).isFile();
    } catch {
      return false;
    }
  };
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
 * - `gone` : plus là (effacée à la main ou par la rotation).
 * Aucun contenu n'est lu : seuls les attributs des fichiers et des dossiers.
 */
export type CopyPlacement = 'rotated' | 'outside' | 'unreachable' | 'gone';

export function copiesPlacement(files: readonly ScheduleWrittenFile[], destination: string, workspaceDir: string, now: Date): Map<ScheduleWrittenFile, CopyPlacement> {
  const foldCase = process.platform === 'win32' || process.platform === 'darwin';
  const sameText = (a: string, b: string) => (foldCase ? a.toLowerCase() === b.toLowerCase() : a === b);
  let destinationReal: string | null = null;
  try {
    const d = lstatSync(destination);
    if (!d.isSymbolicLink() && d.isDirectory()) destinationReal = realPathOf(destination);
  } catch {
    destinationReal = null;
  }
  const locate = locator(destinationReal, workspaceDir, sameText);
  const { start } = coherentStart(files, now, foldCase);
  const frozenSalts = new Set(files.slice(0, start).map((f) => f.salt));
  const isFile = (path: string) => {
    try {
      return lstatSync(path).isFile();
    } catch {
      return false;
    }
  };
  const reachable = (dir: string) => {
    try {
      return lstatSync(dir).isDirectory();
    } catch {
      return false;
    }
  };
  const out = new Map<ScheduleWrittenFile, CopyPlacement>();
  files.forEach((f, i) => {
    const where = locate(f);
    const path = where === 'elsewhere' || where === 'unsafe' ? join(f.directory, f.name) : where;
    let place: CopyPlacement;
    if (where !== 'elsewhere' && where !== 'unsafe' && i >= start && !frozenSalts.has(f.salt) && presentAt(where, f)) place = 'rotated';
    else if (isFile(path)) place = 'outside';
    else if (where === 'elsewhere' && !reachable(f.directory)) place = 'unreachable';
    else place = 'gone';
    out.set(f, place);
  });
  return out;
}

/** Emplacement d'une entrée : chemin sûr dans le dossier réel de la destination, `'elsewhere'` ou `'unsafe'`. */
type Locate = (f: ScheduleWrittenFile) => string | 'elsewhere' | 'unsafe';

/** Règle commune à la rotation et à son calcul à blanc : où se trouve une entrée de la liste. */
function locator(destinationReal: string | null, workspaceDir: string, sameText: (a: string, b: string) => boolean): Locate {
  return (f) => {
    if (!safeName(f.name)) return 'unsafe';
    // Dossier changé, absent (clé retirée) ou devenu un lien : rien n'est effacé ; l'entrée reste (le dossier peut revenir).
    if (destinationReal === null || !sameText(f.directory, destinationReal)) return 'elsewhere';
    const path = join(destinationReal, f.name);
    return relative(destinationReal, path) !== f.name || isWithinDirectory(workspaceDir, path) ? 'unsafe' : path;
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
export function trackedPresentCount(files: readonly ScheduleWrittenFile[], destination: string, workspaceDir: string, now: Date): number | null {
  const foldCase = process.platform === 'win32' || process.platform === 'darwin';
  const sameText = (a: string, b: string) => (foldCase ? a.toLowerCase() === b.toLowerCase() : a === b);
  let destinationReal: string;
  try {
    const d = lstatSync(destination);
    if (d.isSymbolicLink() || !d.isDirectory()) return null;
    destinationReal = realPathOf(destination);
  } catch {
    return null;
  }
  // Sauvegarde fictive datée au bout de la marge du futur : une sauvegarde déjà écrite jusqu'à `FUTURE_SLACK_MS` dans le futur
  // (horloge reculée) ne crée pas ici une anomalie que la vraie rotation, plus tard, n'aurait pas (relecture C de T-C r1).
  const newest: ScheduleWrittenFile = { directory: destinationReal, name: '\u0000prochaine', size: 0, salt: '\u0000prochaine', noncePrefix: '', createdAt: new Date(now.getTime() + FUTURE_SLACK_MS).toISOString() };
  const all = [...files, newest];
  const { start } = coherentStart(all, now, foldCase);
  const frozenSalts = new Set(all.slice(0, start).map((f) => f.salt));
  const suffix = all.slice(start);
  const locate = locator(destinationReal, workspaceDir, sameText);
  const presence = new Map<ScheduleWrittenFile, boolean>();
  const present = (f: ScheduleWrittenFile) => {
    let p = presence.get(f);
    if (p === undefined) {
      const where = locate(f);
      p = where !== 'unsafe' && where !== 'elsewhere' && presentAt(where, f);
      presence.set(f, p);
    }
    return p;
  };
  const isNewest = (f: ScheduleWrittenFile) => f === newest;
  const erased = (keep: number) =>
    suffix.slice(0, keptWindowStart(suffix, keep, isNewest, present)).filter((f) => !isNewest(f) && !frozenSalts.has(f.salt) && present(f)).length;
  const total = erased(1);
  for (let keep = 2; keep <= 99; keep++) if (erased(keep) !== Math.max(0, total - (keep - 1))) return null;
  return total;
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

/* ------------------------------------------------------------------ passage programmé (branchement, P8b) */

/** Au-delà de ce nombre de jours sans réussite, le bandeau « sauvegarde ancienne » s'affiche (REV-DE-1). */
export const FRESHNESS_DAYS = 7;
/** Période du minuteur (même gabarit que `hosting/backup-schedule.ts`) et délai du premier passage après l'ouverture. */
export const SCHEDULE_TICK_MS = 5 * 60 * 1000;
export const SCHEDULE_FIRST_PASS_MS = 2 * 60 * 1000;
/**
 * Retard au-delà duquel une échéance due est dite **manquée** (FSE-02, audit du 21/12/2026) : application ouverte, le minuteur
 * l'aurait déjà faite ; elle l'a donc été pendant que l'application ou l'espace étaient fermés.
 */
export const MISSED_AFTER_MS = 2 * SCHEDULE_TICK_MS;
/** Rythme par défaut proposé à l'écran : vendredi à 12:00 (décision par défaut de la fiche P8b). */
export const DEFAULT_RHYTHM: ScheduleRhythm = { kind: 'weekly', day: 5, time: '12:00' };
/** Un refus de droit n'est retracé au journal qu'une fois par heure et par compte (le minuteur passe toutes les 5 minutes). */
const DENIAL_RETRACE_MS = 60 * 60 * 1000;

const STATUS_MESSAGES: Record<Exclude<ScheduleStatus, 'off' | 'ready'>, string> = {
  'vault-locked': 'Le coffre du poste est verrouillé : déverrouillez-le (« Coffre à mots de passe »). Aucune sauvegarde programmée n’est faite tant qu’il l’est ; elle reprend dès son déverrouillage.',
  'vault-unusable':
    'Le mot de passe de la sauvegarde programmée ne peut pas être gardé ni relu : aucun coffre chiffré n’est utilisable sur ce poste (ou le stockage en clair a été accepté). Ouvrez « Coffre à mots de passe », créez ou déclarez un coffre chiffré, puis refaites le réglage.',
  'other-account': 'Cette sauvegarde a été programmée par un autre compte : seul ce compte la déclenche sur ce poste. Refaites le réglage avec votre compte pour la reprendre.',
  'not-allowed': 'Votre compte n’a pas le droit de créer des sauvegardes de cet espace : la sauvegarde programmée est suspendue. Demandez le droit à un administrateur.',
  'other-host': 'Ce réglage a été fait sur un autre poste : il ne sauvegarde pas ici. Refaites le réglage sur ce PC.',
  moved: 'L’espace n’est plus dans le dossier où la sauvegarde avait été réglée (déplacé ou copié) : refaites le réglage.',
  unreadable: 'Le réglage de la sauvegarde programmée est illisible (une copie est gardée à côté) : refaites-le.',
  newer: 'Le réglage a été écrit par une version plus récente de Project OS : mettez le logiciel à jour.',
};

/** Nombre annoncé avant de baisser N (SAV-5b) : absent sans réglage et quand il est inconnu (destination absente, cas incohérent). */
function trackedNote(entry: ScheduleEntry | null | undefined, workspaceDir: string, now: Date): { trackedCount?: number } {
  if (!entry) return {};
  const tracked = trackedPresentCount(entry.files, entry.destination, workspaceDir, now);
  return tracked === null ? {} : { trackedCount: tracked };
}

/** Messages de rotation de l'écran : champs ajoutés seulement quand ils valent plus que zéro (absents = zéro). */
function rotationNotes(entry: ScheduleEntry | null | undefined, now: Date): { frozenCount?: number; listFullCount?: number } {
  if (!entry) return {};
  const { frozen, listFull } = previewRotation(entry.files, entry.keep, now);
  return { ...(frozen > 0 ? { frozenCount: frozen } : {}), ...(listFull > 0 ? { listFullCount: listFull } : {}) };
}

const sameHost = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const oneLine = (text: string, max = 1000) => (text.replace(/\s+/g, ' ').trim() || 'Échec sans précision.').slice(0, max);

/** Cause d'un échec de passage, pour un message adapté ; ne cite jamais un mot de passe (aucun n'entre dans une erreur). */
function classifyFailure(e: unknown): { kind: ScheduleFailureKind; message: string } {
  const code = String((PosError.is(e) ? (e.details as { code?: unknown } | undefined)?.code : (e as NodeJS.ErrnoException)?.code) ?? '');
  const text = e instanceof Error ? e.message : String(e);
  let kind: ScheduleFailureKind = 'other';
  if (['ENOSPC', 'EDQUOT', 'EFBIG'].includes(code)) kind = 'disk';
  else if (['EACCES', 'EPERM', 'EROFS'].includes(code)) kind = 'access';
  else if (['ENOENT', 'ENOTDIR', 'ENODEV', 'ENXIO', 'EIO'].includes(code) || /introuvable|retiré|déconnecté/.test(text)) kind = 'destination';
  return { kind, message: oneLine(text) };
}

interface Evaluated {
  session: WorkspaceSession;
  entry: ScheduleEntry | null;
  status: ScheduleStatus;
  vault: ScheduleVault;
  read: ReturnType<ScheduleStore['get']>;
}

/**
 * Sauvegarde programmée d'une application : réglage, état, passage et minuteur. Un exemplaire par module (`createHandlers`) ;
 * le suivi des opérations longues (`ops`) est celui des autres sauvegardes : un passage ne croise jamais une sauvegarde
 * manuelle, une restauration ou un export. Le mot de passe n'est lu qu'au passage et n'est jamais écrit hors du coffre.
 */
export class ScheduleRunner {
  private readonly denials = new Map<string, number>();

  constructor(
    private readonly ctx: ModuleContext,
    private readonly ops: OperationTracker,
    private readonly host?: string,
  ) {}

  /**
   * Passages dont l'état n'a pas pu être écrit (disque plein, fichier retenu) : sans cette mémoire, la copie déjà publiée
   * n'étant ni comptée ni notée, le minuteur en referait une toutes les 5 minutes. Tenue en mémoire seulement ; la reprise
   * suit le délai des échecs (`retryDelay`).
   */
  private readonly unsaved = new Map<string, { at: number; streak: number }>();

  private now = (): Date => this.ctx.app.opts.clock?.() ?? new Date();
  private reminders = (): ReminderStore => new ReminderStore(this.ctx.app.opts.settingsDir);
  private store = (): ScheduleStore => new ScheduleStore(this.ctx.app.opts.settingsDir, this.now, this.host);

  /* ---------------------------------------------------------------- contexte */

  private async accountId(): Promise<string | null> {
    // V1 sans comptes (D-312) : profil du poste.
    return this.ctx.app.profile().id;
  }

  private async vaultState(): Promise<ScheduleVault> {
    let hasVault = true;
    let status: { status?: string } = {};
    try {
      status = (await this.ctx.app.call('vault.status')) as { status?: string };
    } catch (e) {
      if (!(PosError.is(e) && e.code === 'NOT_FOUND')) throw e;
      hasVault = false;
    }
    return scheduleVaultState(async () => status, hasVault, () => this.ctx.secrets.available());
  }

  private async evaluate(): Promise<Evaluated> {
    const session = this.ctx.requireSession();
    const read = this.store().get(session.info.id, session.info.createdAt);
    const vault = await this.vaultState();
    const base = { session, vault, read, entry: read.entry };
    if (read.newer) return { ...base, status: 'newer' };
    if (read.unreadable) return { ...base, status: 'unreadable' };
    const entry = read.entry;
    if (!entry) return { ...base, status: 'off' };
    if (!sameHost(entry.host, this.store().host)) return { ...base, status: 'other-host' };
    if (entry.workspaceDir !== realPathOf(session.info.directory)) return { ...base, status: 'moved' };
    if ((await this.accountId()) !== entry.accountId) return { ...base, status: 'other-account' };
    if (vault === 'locked') return { ...base, status: 'vault-locked' };
    if (vault !== 'usable') return { ...base, status: 'vault-unusable' };
    return { ...base, status: 'ready' };
  }

  /** Droit de sauvegarder pour le compte courant (mode équipe) ; refus retracé au plus une fois par heure. */
  private async allowed(entry: ScheduleEntry): Promise<boolean> {
    const key = `${this.ctx.requireSession().info.id}:${entry.accountId}`;
    const until = this.denials.get(key);
    if (until !== undefined && until > this.now().getTime()) return false;
    try {
      await this.ctx.app.checkAccess('backup.create', { destination: entry.destination });
      this.denials.delete(key);
      return true;
    } catch (e) {
      if (PosError.is(e) && e.code === 'FORBIDDEN') {
        this.denials.set(key, this.now().getTime() + DENIAL_RETRACE_MS);
        return false;
      }
      throw e;
    }
  }

  /* ---------------------------------------------------------------- lecture */

  private passwordSet(): boolean | null {
    try {
      return this.ctx.secrets.get(schedulePasswordKey(this.ctx.requireSession().info.id)) !== null;
    } catch (e) {
      if (isVaultLockedError(e)) return null;
      if (PosError.is(e) && (e.code === 'UNSUPPORTED' || e.code === 'VALIDATION')) return false;
      throw e;
    }
  }

  async view(): Promise<ScheduleView> {
    const ev = await this.evaluate();
    const { entry } = ev;
    let status = ev.status;
    const now = this.now();
    const synced = entry ? detectSyncedFolder(entry.destination) : null;
    const alternative = entry && synced ? suggestLocalAlternative(entry.destination, { name: 'Sauvegardes' }) : null;
    return {
      status,
      statusMessage: status === 'off' || status === 'ready' ? null : STATUS_MESSAGES[status],
      settings: entry ? { destination: entry.destination, rhythm: entry.rhythm, keep: entry.keep, configuredAt: entry.configuredAt } : null,
      passwordSet: entry ? this.passwordSet() : null,
      vault: ev.vault,
      nextSlotAt: entry ? nextSlot(entry.rhythm, now).toISOString() : null,
      due: entry ? isDue(entry, now).due : false,
      lastSuccessAt: entry?.lastSuccessAt ?? null,
      lastAttemptAt: entry?.lastAttemptAt ?? null,
      lastError: entry?.lastError ?? null,
      failureStreak: entry?.failureStreak ?? 0,
      lastFileName: entry?.files.at(-1)?.name ?? null,
      ...rotationNotes(entry, now),
      ...trackedNote(entry, this.ctx.requireSession().info.directory, now),
      automatic: this.ctx.app.opts.desktop === true,
      synced: synced ? { service: synced.service, root: synced.root } : null,
      localAlternative: alternative,
    };
  }

  /**
   * Rappel « Sauvegarde ancienne » (§ 4.A 8) : seulement si une programmation est réglée ; dernière réussite = la plus
   * récente de la sauvegarde programmée et d'une sauvegarde chiffrée faite à la main (décision du propriétaire D-251,
   * option (b)) ; sans aucune, l'âge se compte depuis le réglage. Une date au-delà de l'heure du poste est ignorée pour les
   * deux sources (`stateTime`, comme `isDue`) ; un réglage daté dans le futur compte comme fait maintenant.
   */
  freshness(): BackupFreshness {
    const session = this.ctx.requireSession();
    const entry = this.store().get(session.info.id, session.info.createdAt).entry;
    if (!entry) {
      // Sans programmation (D-371) : proposition de création et rappel « jamais sauvegardé » / « il y a N jours ».
      const now = this.now();
      const reminders = this.reminders();
      let answers = reminders.get(session.info.id);
      // Création datée dans le futur (horloge du poste avancée à la création) : première vue notée une fois, sur ce poste.
      if (createdInFuture(session.info.createdAt, now.getTime()) && !answers.firstSeenAt) {
        answers = { ...answers, firstSeenAt: now.toISOString() };
        try {
          reminders.set(session.info.id, { firstSeenAt: answers.firstSeenAt });
        } catch {
          /* réglages non inscriptibles : recompté à la lecture suivante, jamais bloquant */
        }
      }
      const reminder = unscheduledState({ now: now.getTime(), createdAt: session.info.createdAt, lastManual: lastManualEncryptedBackup(session, now)?.t ?? null, answers });
      return { configured: false, lastSuccessAt: null, daysSince: null, thresholdDays: FRESHNESS_DAYS, stale: false, ...reminder };
    }
    const now = this.now();
    const scheduledAt = stateTime(entry.lastSuccessAt, now);
    const scheduled = scheduledAt === null ? null : { at: new Date(scheduledAt).toISOString(), t: scheduledAt };
    const manual = lastManualEncryptedBackup(session, now);
    const last = manual !== null && (scheduled === null || manual.t > scheduled.t) ? manual : scheduled;
    const lastSuccessAt = last?.at ?? null;
    // Réglage refait pendant un retard (V-04) : l'âge se compte depuis l'échéance manquée, jamais depuis le nouveau réglage.
    const reference = last?.t ?? Math.min(Date.parse(entry.configuredAt), stateTime(entry.lateSlotAt ?? null, now) ?? Infinity, now.getTime());
    const days = Math.max(0, Math.floor((now.getTime() - reference) / 86_400_000));
    return {
      configured: true,
      lastSuccessAt,
      daysSince: days,
      thresholdDays: FRESHNESS_DAYS,
      stale: now.getTime() - reference > FRESHNESS_DAYS * 86_400_000,
      offer: false,
      unscheduled: null,
    };
  }

  /**
   * Fraîcheur avec l'échéance manquée (FSE-02, audit du 21/12/2026), pour le bandeau de tête : programmation réglée, dernière
   * échéance (postérieure au réglage) passée depuis plus de `MISSED_AFTER_MS` sans sauvegarde réussie depuis. `automatic` : le
   * minuteur la rattrape de lui-même dans les minutes qui suivent (programmation prête, application de bureau, aucun échec
   * depuis l'échéance) ; sinon `blockedMessage` dit pourquoi : état de la programmation, hors de l'application de bureau, ou
   * échec du rattrapage (le bandeau reste tant qu'aucune sauvegarde n'a réussi). Rien n'est dit pendant un passage programmé
   * en cours, ni après une annulation voulue par la personne (rien avant l'échéance suivante). Lecture seule ; `missed` est
   * absent quand rien n'est en retard ou que l'état est illisible (coffre, réglage).
   */
  async freshnessView(): Promise<BackupFreshness> {
    const f = this.freshness();
    if (!f.configured) return f;
    let ev: Evaluated;
    try {
      ev = await this.evaluate();
    } catch {
      return f;
    }
    const entry = ev.entry;
    if (!entry || ev.status === 'off' || this.ops.scheduledRunning()) return f;
    const now = this.now();
    // Même règle que le passage (`isDue`) : échéance qui compte, ou retard gardé d'un réglage à l'autre ; rien après une annulation.
    const found = uncoveredSlot(entry, now);
    if (!found || now.getTime() - found.slot.getTime() < MISSED_AFTER_MS) return f;
    const failedSince = found.failedAt !== null;
    const desktop = this.ctx.app.opts.desktop === true;
    const blockedMessage =
      ev.session.lockLost
        ? TAKEN_OVER_MESSAGE
        : ev.status !== 'ready'
          ? STATUS_MESSAGES[ev.status]
          : failedSince
            ? `La dernière tentative a échoué : ${entry.lastError!.message.replace(/[.\s]*$/, '.')} ${desktop ? 'Une nouvelle tentative a lieu d’elle-même ; « Sauvegarder maintenant » réessaie tout de suite.' : 'Ouvrez « Sauvegarde et restauration » et utilisez « Sauvegarder maintenant ».'}`
            : desktop
              ? null
              : 'Hors de l’application de bureau, rien ne se lance seul : ouvrez « Sauvegarde et restauration » et utilisez « Sauvegarder maintenant ».';
    return { ...f, missed: { slotAt: found.slot.toISOString(), automatic: blockedMessage === null, blockedMessage } };
  }

  /**
   * Programmation de l'espace ouvert pour dire quelles sauvegardes gardent un élément effacé (D-421) : réglage, programmation
   * en marche sur ce poste (état « prête ») et heure du poste. Lecture seule.
   */
  async scheduleForCopies(): Promise<{ entry: ScheduleEntry | null; running: boolean; now: Date; session: WorkspaceSession }> {
    try {
      const ev = await this.evaluate();
      // Même règle que l'écran (`automatic`) : la programmation ne tourne que dans l'application de bureau.
      const running = ev.status === 'ready' && this.ctx.app.opts.desktop === true;
      return { entry: ev.status === 'newer' || ev.status === 'unreadable' ? null : ev.entry, running, now: this.now(), session: ev.session };
    } catch (e) {
      if (isVaultLockedError(e)) throw e;
      // État du coffre ou du compte illisible : le réglage seul, sans promettre de date de remplacement.
      const session = this.ctx.requireSession();
      const read = this.store().get(session.info.id, session.info.createdAt);
      return { entry: read.newer || read.unreadable ? null : read.entry, running: false, now: this.now(), session };
    }
  }

  /** Réponse au rappel sans programmation (D-371) : « Plus tard » (proposition) ou report de 30 jours (bandeau), sur ce poste. */
  answerReminder(answer: 'later' | 'snooze'): BackupFreshness {
    const session = this.ctx.requireSession();
    const now = this.now();
    this.reminders().set(
      session.info.id,
      answer === 'later' ? { offerAnsweredAt: now.toISOString() } : { snoozedUntil: new Date(now.getTime() + SNOOZE_DAYS * 86_400_000).toISOString() },
    );
    return this.freshness();
  }

  /* ---------------------------------------------------------------- réglage */

  async set(p: { destination: string; rhythm: ScheduleRhythm; keep: number | null; password?: string | undefined }): Promise<ScheduleView> {
    const s = this.ctx.requireSession();
    const destination = resolve(p.destination);
    if (!isPortableAbsolute(destination)) throw new PosError('VALIDATION', 'Choisissez un dossier avec son chemin complet (par exemple « E:\\Sauvegardes »).', { destination });
    refuseInsideDirectory(s.info.directory, destination, 'Le dossier des sauvegardes programmées');
    try {
      if (!statSync(destination).isDirectory()) throw new Error('pas un dossier');
    } catch {
      throw new PosError('VALIDATION', 'Ce dossier n’existe pas (ou n’est pas accessible) : créez-le ou branchez le support, puis choisissez-le de nouveau.', { destination });
    }
    // Le coffre doit pouvoir garder le mot de passe : sinon la programmation ne pourrait jamais s'exécuter (REV-DE-1).
    const vault = await this.vaultState();
    if (vault === 'locked') throw vaultLockedError();
    if (vault !== 'usable') {
      throw new PosError('VALIDATION', STATUS_MESSAGES['vault-unusable'], { vaultRequired: true, vaultMissing: true });
    }
    const key = schedulePasswordKey(s.info.id);
    if (p.password === undefined && this.ctx.secrets.get(key) === null) {
      throw new PosError('VALIDATION', 'Choisissez un mot de passe pour les sauvegardes programmées : sans lui les fichiers seraient illisibles, aucune récupération possible.');
    }
    const accountId = await this.accountId();
    if (accountId === null) throw new PosError('FORBIDDEN', 'Choisissez d’abord votre compte sur ce poste pour programmer une sauvegarde.');
    // Le passage en cours ne saurait plus où noter son résultat : sa copie ne serait pas comptée, puis refaite (V-04).
    if (this.ops.scheduledWorkspaceId() === s.info.id) {
      throw new PosError('CONFLICT', 'Une sauvegarde programmée est en cours : attendez sa fin ou annulez-la, puis enregistrez de nouveau. Votre réglage n’a pas changé.', { scheduled: true });
    }
    // V-09 : espace repris ailleurs : refus avant de toucher au coffre et au réglage.
    s.requireLockOwned();
    const store = this.store();
    const previous = store.get(s.info.id, s.info.createdAt).entry;
    const at = this.now().toISOString();
    // Le mot de passe va au coffre d'abord : un réglage ne doit jamais exister sans lui.
    const hadPassword = this.ctx.secrets.get(key) !== null;
    if (p.password !== undefined) this.ctx.secrets.set(key, p.password);
    try {
      this.storeSettings(store, s, { accountId, destination, previous, at, rhythm: p.rhythm, keep: p.keep, passwordChanged: p.password !== undefined });
    } catch (e) {
      // Réglage non enregistré : un premier mot de passe ne reste pas orphelin dans le coffre.
      if (!hadPassword && p.password !== undefined) {
        try {
          this.ctx.secrets.delete(key);
        } catch {
          /* coffre reverrouillé : la clé sera écrasée au prochain réglage */
        }
      }
      throw e;
    }
    // Ni dossier ni chemin au journal (fiche SAV, § 4.A 13) : le dossier reste dans le réglage, lisible par `scheduleGet` seulement.
    this.record(s, 'backup.schedule_set', { rhythm: p.rhythm, keep: p.keep, passwordChanged: p.password !== undefined });
    // D-371 : une programmation réglée répond à la proposition « Où garder une copie ? » (pas de retour si elle est retirée).
    try {
      if (!this.reminders().get(s.info.id).offerAnsweredAt) this.reminders().set(s.info.id, { offerAnsweredAt: at });
    } catch {
      /* réponse non notée : sans effet tant que la programmation reste réglée */
    }
    this.catchUpAfterSetting(s);
    return this.view();
  }

  private storeSettings(
    store: ScheduleStore,
    s: WorkspaceSession,
    v: { accountId: string; destination: string; previous: ScheduleEntry | null; at: string; rhythm: ScheduleRhythm; keep: number | null; passwordChanged: boolean },
  ): void {
    const { accountId, destination, previous, at } = v;
    // Retard déjà constaté avec l'ancien réglage : il reste dû (V-04). Un tout premier réglage n'est jamais en retard.
    const late = previous ? uncoveredSlot(previous, new Date(at)) : null;
    const workspaceDir = realPathOf(s.info.directory);
    // Série d'échecs gardée si rien de ce qui a pu la causer ne change (dossier, mot de passe, poste, place de l'espace).
    const sameCause = previous !== null && !v.passwordChanged && previous.destination === destination && sameHost(previous.host, store.host) && previous.workspaceDir === workspaceDir;
    const failing = sameCause && previous.lastError !== null;
    store.set(s.info.id, {
      host: store.host,
      workspaceDir,
      accountId,
      destination,
      rhythm: v.rhythm,
      keep: v.keep,
      configuredAt: at,
      ...(late ? { lateSlotAt: late.slot.toISOString() } : {}),
      // Un nouveau réglage garde l'historique des réussites et des fichiers écrits (la rotation et le bandeau y tiennent).
      lastSuccessAt: previous?.lastSuccessAt ?? null,
      lastAttemptAt: failing ? previous.lastAttemptAt : null,
      lastError: failing ? previous.lastError : null,
      failureStreak: failing ? previous.failureStreak : 0,
      pendingReservation: previous?.pendingReservation ?? null,
      files: previous?.files ?? [],
    });
  }

  async clear(): Promise<ScheduleView> {
    const s = this.ctx.requireSession();
    s.requireLockOwned();
    const had = this.store().remove(s.info.id);
    try {
      this.ctx.secrets.delete(schedulePasswordKey(s.info.id));
    } catch (e) {
      // Coffre verrouillé : le réglage est retiré, le mot de passe resterait ; l'écran le dit (passwordSet).
      if (!isVaultLockedError(e)) throw e;
    }
    if (had) this.record(s, 'backup.schedule_cleared', {});
    return this.view();
  }

  /* ---------------------------------------------------------------- passage */

  /** Appelé par le minuteur : un passage si une sauvegarde est due ; jamais d'erreur ni de bruit quand rien n'est dû. */
  async tick(): Promise<'ran' | 'idle'> {
    if (!this.ctx.app.currentSession || this.ctx.app.currentSession.isClosed) return 'idle';
    // Lot atomique ouvert (D-314) : la copie de la base (VACUUM INTO) ne peut pas se faire dans une transaction ; au passage suivant.
    if (this.ctx.app.currentSession.inBatch) return 'idle';
    // V-09 : espace repris ailleurs : c'est à l'autre poste de le sauvegarder ; celui-ci n'écrit plus rien, pas même un échec.
    if (this.ctx.app.currentSession.lockLost) return 'idle';
    const ev = await this.evaluate();
    if (ev.status !== 'ready' || !ev.entry) return 'idle';
    if (!isDue(ev.entry, this.now()).due) return 'idle';
    const unsaved = this.unsaved.get(unsavedKey(ev.session, ev.entry));
    if (unsaved && this.now().getTime() - unsaved.at < retryDelay(unsaved.streak)) return 'idle';
    if (!(await this.allowed(ev.entry))) return 'idle';
    try {
      await this.pass(ev.session, ev.entry);
    } catch (e) {
      // Une autre opération longue est en cours : on réessaie au passage suivant, sans rien écrire.
      if (PosError.is(e) && e.code === 'CONFLICT') return 'idle';
      throw e;
    }
    return 'ran';
  }

  /**
   * Sauvegarde en retard faite aussitôt après l'enregistrement d'un réglage (V-04), sans attendre le minuteur ni le délai
   * d'une série d'échecs : la personne vient d'agir. Application de bureau seulement, comme le minuteur. En arrière-plan
   * (barre d'avancement de la sauvegarde programmée) ; empêchée (autre opération, lot, coffre), elle reste due au passage suivant.
   */
  private catchUpAfterSetting(s: WorkspaceSession): void {
    if (this.ctx.app.opts.desktop !== true) return;
    const run = async () => {
      const ev = await this.evaluate();
      if (ev.session !== s || s.inBatch || s.lockLost || ev.status !== 'ready' || !ev.entry || !uncoveredSlot(ev.entry, this.now())) return;
      if (await this.allowed(ev.entry)) await this.pass(ev.session, ev.entry);
    };
    void run().catch((e: unknown) => {
      if (this.ctx.app.currentSession !== s || s.isClosed || (PosError.is(e) && e.code === 'CONFLICT')) return;
      console.error('[backup] sauvegarde en retard', e instanceof Error ? e.message : e);
    });
  }

  /** « Sauvegarder maintenant » : hors échéance ; refus expliqué si le passage ne peut pas se faire. */
  async runNow(): Promise<ScheduleView> {
    const ev = await this.evaluate();
    if (ev.status === 'off' || !ev.entry) throw new PosError('VALIDATION', 'Aucune sauvegarde programmée n’est réglée pour cet espace.');
    if (ev.status === 'vault-locked') throw vaultLockedError();
    if (ev.status !== 'ready') throw new PosError('VALIDATION', STATUS_MESSAGES[ev.status as Exclude<ScheduleStatus, 'off' | 'ready'>]);
    if (!(await this.allowed(ev.entry))) throw new PosError('FORBIDDEN', STATUS_MESSAGES['not-allowed']);
    ev.session.requireLockOwned();
    await this.pass(ev.session, ev.entry);
    return this.view();
  }

  private record(s: WorkspaceSession, action: string, data: Record<string, unknown>): void {
    // L'espace a pu être fermé pendant le passage : la sauvegarde reste valable, sans inscription au journal.
    if (this.ctx.app.currentSession !== s || s.isClosed) return;
    s.tx(() => s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action, data }));
  }

  /** Écrit l'issue d'un passage selon la « règle d'écriture » de l'en-tête ; sans effet si le réglage a été refait entre-temps. */
  private writeState(s: WorkspaceSession, entry: ScheduleEntry, fn: Parameters<ScheduleStore['update']>[2]): ScheduleEntry | null {
    if (this.ctx.app.currentSession !== s || s.isClosed) return null;
    return this.store().update(s.info.id, entry.configuredAt, fn);
  }

  private pass(s: WorkspaceSession, entry: ScheduleEntry): Promise<void> {
    return this.ops.run('create', 'Sauvegarde programmée', async (ctl) => {
      const store = this.store();
      // Réglage refait entre l'évaluation et le début du passage : la sauvegarde reste due, avec le nouveau.
      if (store.get(s.info.id, s.info.createdAt).entry?.configuredAt !== entry.configuredAt) return;
      const key = schedulePasswordKey(s.info.id);
      let password: string | null;
      try {
        password = this.ctx.secrets.get(key);
      } catch (e) {
        // Coffre reverrouillé entre l'évaluation et la lecture : ni échec ni tentative, la sauvegarde reste due.
        if (isVaultLockedError(e)) return;
        // Coffre incapable de garder un secret ou clé refusée : le mot de passe est introuvable, échec lisible (jamais silencieux).
        if (!(PosError.is(e) && (e.code === 'UNSUPPORTED' || e.code === 'VALIDATION'))) throw e;
        password = null;
      }
      const fail = (failure: { kind: ScheduleFailureKind; message: string }) => {
        // Geste de l'écran en cours (lot atomique, D-314) : l'échec n'est pas inscrit dans le lot (il serait annulé avec lui) ;
        // le passage est retenté au suivant.
        if (s.inBatch) throw new PosError('CONFLICT', 'Une opération en plusieurs étapes est en cours : la sauvegarde sera retentée.');
        const end = this.now().toISOString();
        let next: ScheduleEntry | null;
        try {
          next = this.writeState(s, entry, (st) => ({ ...st, lastAttemptAt: end, lastError: { ...failure, at: end }, failureStreak: st.failureStreak + 1 }));
        } catch (e) {
          // Le réglage ne s'écrit pas non plus : la tentative est retenue en mémoire (reprise espacée), l'erreur reste dite.
          const key = unsavedKey(s, entry);
          this.unsaved.set(key, { at: this.now().getTime(), streak: (this.unsaved.get(key)?.streak ?? 0) + 1 });
          throw e;
        }
        // Une ligne par série d'échecs (la première après une réussite), sans dossier ni cause : le Journal est lisible par
        // tout compte qui lit l'espace ; la cause reste dans l'état réservé (`scheduleGet`) (fiche SAV, § 4.A 12 et 13).
        if (next && next.failureStreak === 1) this.record(s, 'backup.schedule_failed', { kind: failure.kind });
      };
      if (password === null) {
        return fail({ kind: 'vault', message: 'Le mot de passe de la sauvegarde programmée est introuvable dans le coffre de ce poste : refaites le réglage en le saisissant de nouveau.' });
      }
      try {
        refuseInsideDirectory(s.info.directory, entry.destination, 'Le dossier des sauvegardes programmées');
        let isDirectory = false;
        try {
          isDirectory = statSync(entry.destination).isDirectory();
        } catch {
          /* absent : message ci-dessous */
        }
        if (!isDirectory) {
          return fail({ kind: 'destination', message: 'Le dossier des sauvegardes est introuvable (support retiré, lecteur réseau déconnecté ?). La sauvegarde sera retentée automatiquement.' });
        }
        this.dropEmptyReservation(store, s, entry);
        const started = this.now();
        const target = join(entry.destination, scheduledFileName(s.info.name, s.info.id, started));
        const info = await createArchive(
          {
            db: s.db,
            directory: s.info.directory,
            destination: target,
            appVersion: s.appVersion,
            createdBy: s.actor,
            reason: 'manual',
            now: started,
            encryption: { password },
            // Clé de la base dans l'archive chiffrée (D-315) : restaurable sur un autre poste avec le seul mot de passe.
            workspaceKey: stationKeyOf(this.ctx.app.keys, s.info.directory),
            // Jamais de remplacement : le nom est réservé, noté dans l'état, puis l'archive y est renommée.
            publish: (archive, destination) =>
              publishOnReservedName(archive, destination, (reserved) => {
                this.writeState(s, entry, (st) => ({ ...st, pendingReservation: { path: reserved, at: this.now().toISOString() } }));
              }),
          },
          ctl,
        );
        const header = peekPosencHeader(info.path);
        if (!header) throw new PosError('INTERNAL', 'La sauvegarde écrite n’a pas l’en-tête chiffré attendu : elle n’est pas comptée.');
        const written: ScheduleWrittenFile = {
          directory: realPathOf(dirname(info.path)),
          name: basename(info.path),
          size: statSync(info.path).size,
          createdAt: info.createdAt,
          salt: header.kdf.salt,
          noncePrefix: header.cipher.noncePrefix,
        };
        const end = this.now().toISOString();
        const saved = this.writeState(s, entry, (st) => ({
          lastSuccessAt: end,
          lastAttemptAt: end,
          lastError: null,
          failureStreak: 0,
          pendingReservation: null,
          files: [...st.files, written],
        }));
        if (saved) this.unsaved.delete(unsavedKey(s, entry));
        // Repris ailleurs pendant la copie (V-09) : l'archive est bonne et compte, seul le journal de l'espace ne se remplit plus ici.
        if (!s.lockLost) this.record(s, 'backup.scheduled_created', { fileName: written.name, size: written.size });
        if (saved && saved.keep !== null) this.rotate(s, saved, written);
      } catch (e) {
        if (isVaultLockedError(e)) return;
        // Espace fermé ou repris ailleurs pendant le passage, ou arrêt : rien n'est écrit, la sauvegarde reste due.
        if (this.ctx.app.currentSession !== s || s.isClosed || s.lockLost) return;
        if (PosError.is(e) && e.code === 'CANCELLED') {
          // Annulation demandée par la personne : tentative terminée sans erreur, rien avant l'échéance suivante.
          const end = this.now().toISOString();
          this.writeState(s, entry, ({ lateSlotAt: _late, ...st }) => ({ ...st, lastAttemptAt: end, lastError: null, pendingReservation: null }));
          return;
        }
        // F2 (DATA-R01) : pièce conservée en cause nommée, avec la sortie (« Fichiers à vérifier »).
        fail(classifyFailure(explainBackupRefusal(s.db, e)));
      }
    }, { scheduled: true, workspaceId: s.info.id });
  }

  /** Réservation vide laissée par un arrêt brutal (nom noté dans l'état) : retirée si c'est encore un fichier vide, jamais autre chose. */
  private dropEmptyReservation(store: ScheduleStore, s: WorkspaceSession, entry: ScheduleEntry): void {
    const reserved = entry.pendingReservation;
    if (!reserved) return;
    try {
      const st = lstatSync(reserved.path);
      if (st.isFile() && st.size === 0 && isWithinDirectory(entry.destination, reserved.path)) unlinkSync(reserved.path);
    } catch {
      /* déjà absente ou retenue : rien n'est effacé sans preuve */
    }
    store.update(s.info.id, entry.configuredAt, (st) => ({ ...st, pendingReservation: null }));
  }

  /** Rotation « garder les N dernières » : seulement si N est choisi ; un échec n'invalide pas la sauvegarde qui vient d'être écrite. */
  private rotate(s: WorkspaceSession, saved: ScheduleEntry, written: ScheduleWrittenFile): void {
    try {
      const result = pruneScheduledFiles({ files: saved.files, justWritten: written, keep: saved.keep, destination: saved.destination, workspaceDir: s.info.directory, now: this.now() });
      this.writeState(s, saved, (st) => ({ ...st, files: result.files }));
      if (result.deleted.length > 0 && !s.lockLost) this.record(s, 'backup.pruned', { count: result.deleted.length, names: result.deleted.map((f) => f.name).slice(0, 20), keep: saved.keep });
    } catch (e) {
      console.error('[backup] rotation de la sauvegarde programmée', e instanceof Error ? e.message : e);
    }
  }
}

/** Bandeau de sauvegarde en retard sur un poste évincé (V-09). Texte vérifié par les essais. */
export const TAKEN_OVER_MESSAGE =
  'Cet espace a été repris depuis un autre poste ou une autre fenêtre du logiciel : il n’est plus sauvegardé d’ici. Fermez-le, puis rouvrez-le quand l’autre poste l’aura fermé.';

function unsavedKey(s: WorkspaceSession, entry: ScheduleEntry): string {
  return `${s.info.id}|${entry.configuredAt}`;
}

/** Minuteurs par application (une fois) ; l'application n'est tenue que faiblement, comme `hosting/backup-schedule.ts`. */
const timers = new WeakMap<object, { interval: NodeJS.Timeout; first: NodeJS.Timeout | null; off: () => void }>();
const runners = new WeakMap<object, ScheduleRunner>();

/** Passage du minuteur pour une application (les essais l'appellent directement, horloge injectée). */
export async function runScheduleTick(app: object): Promise<'ran' | 'idle'> {
  return (await runners.get(app)?.tick()) ?? 'idle';
}

/**
 * Rattache la sauvegarde programmée à l'application. Avec `timer` (application de bureau seulement) : vérification toutes
 * les 5 minutes et premier passage 2 minutes après l'ouverture d'un espace ; aucune tâche planifiée du système, aucun
 * minuteur hors de l'application. Sans minuteur (essais, processus du point) : seuls `runScheduleTick` et « Sauvegarder
 * maintenant » exécutent. `periodMs`/`firstMs` : essais.
 */
export function attachSchedule(
  app: ModuleContext['app'],
  runner: ScheduleRunner,
  opts: { timer: boolean; periodMs?: number; firstMs?: number },
): void {
  runners.set(app, runner);
  if (!opts.timer || timers.has(app)) return;
  const ref = new WeakRef(app);
  const tick = () => {
    const current = ref.deref();
    if (!current) return;
    void runScheduleTick(current).catch((e: unknown) => {
      if (current.currentSession && !current.currentSession.isClosed) console.error('[backup] sauvegarde programmée', e instanceof Error ? e.message : e);
    });
  };
  const interval = setInterval(() => {
    if (!ref.deref()) clearInterval(interval);
    else tick();
  }, opts.periodMs ?? SCHEDULE_TICK_MS);
  interval.unref?.();
  const entry = { interval, first: null as NodeJS.Timeout | null, off: () => {} };
  entry.off = app.onWorkspaceChanged((w) => {
    if (entry.first) clearTimeout(entry.first);
    entry.first = null;
    if (!w) return;
    entry.first = setTimeout(tick, opts.firstMs ?? SCHEDULE_FIRST_PASS_MS);
    entry.first.unref?.();
  });
  timers.set(app, entry);
}
