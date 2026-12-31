/**
 * Sauvegarde programmée (REV-DE-1, chantier SAV, tranche SAV-3) : nom des fichiers et rotation (échéances : `schedule-due.ts`) ;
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
import { lstatSync, statSync, unlinkSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { isPortableSegment, portableFileName } from '../../../core/domain/archive-paths';
import { BACKUP_EXTENSION } from '../../../core/backup/format';
import type { BackupFreshness, BackupInfo, ScheduleFailureKind, ScheduleStatus, ScheduleView } from '../../../core/contracts/api/backup';
import { withoutInvisibleChars } from '../../../core/contracts/capture';
import { PosError } from '../../../core/contracts/errors';
import { isVaultLockedError, vaultLockedError } from '../../app/secrets';
import { relationOf } from '../../util/folder-relation';
import { isWithinDirectory, realPathOf, refuseInsideDirectory } from '../../util/paths';
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext } from '../types';
import { createArchive, publishOnReservedName } from './archive';
import { explainBackupRefusal, noteLeftOut } from './damaged-files';
import type { HeldFor } from './last-holders';
import type { FileProblem } from '../../workspace/integrity';
import { peekPosencHeader } from './posenc-header';
import { folderReport, KEPT_PIECES, lastFoldersNote, trackedFiles, watchBackup, withoutReasons } from './last-copies';
import { erasedByKeep, heldCopies, previewRotation, pruneScheduledFiles, trackedPresentCount, type PruneResult, type Sight, type TrackedProjects } from './rotation';
import { recordAfterCopy } from './copy-journal';
import type { OperationTracker } from './operation';
import { requireOpen, type AwayPlaces } from './away';
import {
  ScheduleStore,
  isPortableAbsolute,
  scheduleVaultState,
  schedulePasswordKey,
  type ScheduleEntry,
  type ScheduleRhythm,
  type ScheduleVault,
  type ScheduleWrittenFile,
} from './schedule-store';
import { isDue, nextSlot, retryDelay, stateTime, uncoveredSlot } from './schedule-due';
import { suggestLocalAlternative } from './synced-folder';
import { ReminderStore, SNOOZE_DAYS, createdInFuture, lateFolders, noteSavedFolders, snoozeActive, unscheduledState } from './reminder';

export * from './rotation';
export { FUTURE_SLACK_MS, SCHEDULE_RETRY_MAX_MS, SCHEDULE_RETRY_MS, isDue, lastSlot, nextSlot, retryDelay, slotOn, type DueReason } from './schedule-due';

/** Longueur bornée de la partie « nom de l'espace » du fichier. */
const NAME_MAX = 60;

const pad = (n: number) => String(n).padStart(2, '0');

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

const STATUS_MESSAGES: Record<Exclude<ScheduleStatus, 'off' | 'ready'>, string> = {
  'vault-locked': 'Le coffre du poste est verrouillé : déverrouillez-le (« Protection et mots de passe »). Aucune sauvegarde programmée n’est faite tant qu’il l’est ; elle reprend dès son déverrouillage.',
  'vault-unusable':
    'Le mot de passe de la sauvegarde programmée ne peut pas être gardé ni relu : aucun coffre chiffré n’est utilisable sur ce poste (ou le stockage en clair a été accepté). Ouvrez « Protection et mots de passe », créez ou déclarez un coffre chiffré, puis refaites le réglage.',
  'other-host': 'Ce réglage a été fait sur un autre poste : il ne sauvegarde pas ici. Refaites le réglage sur ce PC.',
  moved: 'L’Espace de travail n’est plus dans le dossier où la sauvegarde avait été réglée (déplacé ou copié) : refaites le réglage.',
  unreadable: 'Le réglage de la sauvegarde programmée est illisible (une copie est gardée à côté) : refaites-le.',
  newer: 'Le réglage a été écrit par une version plus récente de Project OS : mettez le logiciel à jour.',
};

/** Nombre annoncé avant de baisser N (SAV-5b) : absent sans réglage et quand il est inconnu (destination absente, cas incohérent). */
function trackedNote(entry: ScheduleEntry | null | undefined, workspaceDir: string, now: Date, projects: TrackedProjects, sight: Sight): Pick<ScheduleView, 'trackedCount' | 'erasedByKeep' | 'heldCopies'> {
  if (!entry) return {};
  const tracked = trackedPresentCount(entry.files, entry.destination, workspaceDir, now, sight);
  const erased = erasedByKeep(entry.files, entry.destination, workspaceDir, now, projects, sight);
  const held = heldCopies(entry.files, entry.keep, entry.destination, workspaceDir, now, projects, sight);
  return {
    ...(tracked === null ? {} : { trackedCount: tracked }),
    ...(erased === null ? {} : { erasedByKeep: erased }),
    ...(held.length === 0 ? {} : { heldCopies: held.map(([f, why]) => ({ fileName: f.name, createdAt: f.createdAt, projects: why.filter((w) => w.projectId !== KEPT_PIECES).map(({ name, files }) => ({ name, files })), ...piecesOf(why) })) }),
  };
}

/** Pièces conservées qu'une sauvegarde est la dernière à contenir (D-1032). */
function piecesOf(why: readonly HeldFor[]): { pieces?: string[] | null } {
  const held = why.find((w) => w.projectId === KEPT_PIECES);
  return held ? { pieces: held.files } : {};
}

/** Messages de rotation de l'écran : champs ajoutés seulement quand ils valent plus que zéro (absents = zéro). */
function rotationNotes(entry: ScheduleEntry | null | undefined, now: Date, sight: Sight): { frozenCount?: number; listFullCount?: number } {
  if (!entry) return {};
  const { frozen, listFull } = previewRotation(entry.files, entry.keep, now, sight);
  return { ...(frozen > 0 ? { frozenCount: frozen } : {}), ...(listFull > 0 ? { listFullCount: listFull } : {}) };
}

const sameHost = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const oneLine = (text: string, max = 1000) => (text.replace(/\s+/g, ' ').trim() || 'Échec sans précision.').slice(0, max);

/** Cause d'un échec de passage, pour un message adapté ; ne cite jamais un mot de passe (aucun n'entre dans une erreur). */
function classifyFailure(e: unknown): { kind: ScheduleFailureKind; message: string } {
  const code = String((PosError.is(e) ? (e.details as { code?: unknown } | undefined)?.code : (e as NodeJS.ErrnoException)?.code) ?? '');
  const text = e instanceof Error ? e.message : String(e);
  let kind: ScheduleFailureKind = 'other';
  if (PosError.is(e) && (e.details as { reason?: unknown } | undefined)?.reason === 'notReachable') kind = 'destination';
  // « Le support est plein » accuserait le dossier des sauvegardes : ici, c'est le poste.
  else if (PosError.is(e) && (e.details as { stationFull?: unknown } | undefined)?.stationFull) kind = 'other';
  else if (['ENOSPC', 'EDQUOT', 'EFBIG'].includes(code)) kind = 'disk';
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
  constructor(
    private readonly ctx: ModuleContext,
    private readonly ops: OperationTracker,
    private readonly places: AwayPlaces,
    private readonly host?: string,
  ) {}

  /**
   * Passages dont l'état n'a pas pu être écrit (disque plein, fichier retenu) : sans cette mémoire, la copie déjà publiée
   * n'étant ni comptée ni notée, le minuteur en referait une toutes les 5 minutes. Tenue en mémoire seulement ; la reprise
   * suit le délai des échecs (`retryDelay`).
   */
  private readonly unsaved = new Map<string, { at: number; streak: number }>();

  /**
   * Copie envoyée à un serveur dont la fin n'a pas été entendue (coupure, arrêt demandé) : elle y est peut-être, entière. Reconnue au
   * passage suivant, elle est comptée au lieu d'être refaite. En mémoire seulement : après un redémarrage, elle reste dans le dossier sans
   * être suivie, et rien ne l'efface.
   */
  private readonly sent = new Map<string, ScheduleWrittenFile & { doubts?: number }>();

  private now = (): Date => this.ctx.app.opts.clock?.() ?? new Date();
  private reminders = (): ReminderStore => new ReminderStore(this.ctx.app.opts.settingsDir);
  private store = (): ScheduleStore => new ScheduleStore(this.ctx.app.opts.settingsDir, this.now, this.host);

  /* ---------------------------------------------------------------- contexte */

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
    if (vault === 'locked') return { ...base, status: 'vault-locked' };
    if (vault !== 'usable') return { ...base, status: 'vault-unusable' };
    return { ...base, status: 'ready' };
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
    const { entry, session } = ev;
    let status = ev.status;
    const now = this.now();
    const sight = await this.places.sightOf(entry?.files ?? [], entry?.destination ?? '');
    requireOpen(session);
    const synced = entry ? this.places.synced(entry.destination) : null;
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
      ...rotationNotes(entry, now, sight),
      ...trackedNote(entry, session.info.directory, now, () => trackedFiles(session.db), sight),
      ...lastFoldersNote(entry, session.db),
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
      // Faite à la main, la dernière sauvegarde est datée aussi : la page Sauvegarde dirait sinon qu'il n'y en a aucune.
      const manual = lastManualEncryptedBackup(session, now);
      const reminder = unscheduledState({ now: now.getTime(), createdAt: session.info.createdAt, lastManual: manual?.t ?? null, answers });
      return { configured: false, lastSuccessAt: manual?.at ?? null, daysSince: null, thresholdDays: FRESHNESS_DAYS, stale: false, ...reminder, ...(snoozeActive(answers, now.getTime()) ? {} : lateFolders(answers, session, now.getTime(), FRESHNESS_DAYS)) };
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
      ...lateFolders(this.reminders().get(session.info.id), session, now.getTime(), FRESHNESS_DAYS),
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
      // État du coffre illisible : le réglage seul, sans promettre de date de remplacement.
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
    const folder = await this.folderAt(s, destination, 'Votre réglage n’a pas changé.');
    requireOpen(s);
    if (folder === null) {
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
      throw new PosError('VALIDATION', 'Choisissez un mot de passe pour les sauvegardes programmées : sans lui ni clé de secours imprimée, les fichiers seraient illisibles.');
    }
    const accountId = this.ctx.app.profile().id;
    // Le passage en cours ne saurait plus où noter son résultat : sa copie ne serait pas comptée, puis refaite (V-04).
    if (this.ops.scheduledWorkspaceId() === s.info.id) {
      throw new PosError('CONFLICT', 'Une sauvegarde programmée est en cours : attendez sa fin, puis enregistrez de nouveau. Votre réglage n’a pas changé.', { scheduled: true });
    }
    // V-09 : espace repris ailleurs : refus avant de toucher au coffre et au réglage.
    s.requireLockOwned();
    const store = this.store();
    const previous = store.get(s.info.id, s.info.createdAt).entry;
    const at = this.now().toISOString();
    // Le mot de passe va au coffre d'abord : un réglage ne doit jamais exister sans lui.
    const oldPassword = this.ctx.secrets.get(key);
    if (p.password !== undefined) this.ctx.secrets.set(key, p.password);
    try {
      this.storeSettings(store, s, { accountId, destination, previous, at, rhythm: p.rhythm, keep: p.keep, passwordChanged: p.password !== undefined });
    } catch (e) {
      // Réglage non enregistré : l'ancien mot de passe reste celui des sauvegardes ; un premier ne reste pas orphelin dans le coffre.
      if (p.password !== undefined) {
        try {
          if (oldPassword === null) this.ctx.secrets.delete(key);
          else this.ctx.secrets.set(key, oldPassword);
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
      await this.pass(ev.session, ev.entry);
    };
    void run().catch((e: unknown) => {
      if (this.ctx.app.currentSession !== s || s.isClosed || (PosError.is(e) && e.code === 'CONFLICT')) return;
      console.error('[backup] sauvegarde en retard', e instanceof Error ? e.message : e);
    });
  }

  /** « Sauvegarder maintenant » : hors échéance ; refus expliqué si le passage ne peut pas se faire. */
  async runNow(): Promise<ScheduleView> {
    const ev = await this.evaluate();
    if (ev.status === 'off' || !ev.entry) throw new PosError('VALIDATION', 'Aucune sauvegarde programmée n’est réglée pour cet Espace de travail.');
    if (ev.status === 'vault-locked') throw vaultLockedError();
    if (ev.status !== 'ready') throw new PosError('VALIDATION', STATUS_MESSAGES[ev.status as Exclude<ScheduleStatus, 'off' | 'ready'>]);
    ev.session.requireLockOwned();
    const unmade = await this.pass(ev.session, ev.entry, true);
    if (unmade) {
      ev.session.requireLockOwned();
      throw unmade;
    }
    return this.view();
  }

  private record(s: WorkspaceSession, action: string, data: Record<string, unknown>): void {
    recordAfterCopy(this.ctx, s, action, data);
  }

  /** Écrit l'issue d'un passage selon la « règle d'écriture » de l'en-tête ; sans effet si le réglage a été refait entre-temps. */
  private writeState(s: WorkspaceSession, entry: ScheduleEntry, fn: Parameters<ScheduleStore['update']>[2]): ScheduleEntry | null {
    if (this.ctx.app.currentSession !== s || s.isClosed) return null;
    return this.store().update(s.info.id, entry.configuredAt, fn);
  }

  /** `asked` : la personne la demande, même si rien n'est dû. Rend `null` quand l'issue (réussite ou échec) est écrite dans l'état ; sinon pourquoi aucune sauvegarde n'a été faite. */
  private pass(s: WorkspaceSession, entry: ScheduleEntry, asked = false): Promise<PosError | null> {
    return this.ops.run('create', 'Sauvegarde programmée', async (ctl) => {
      const store = this.store();
      // Réglage refait entre l'évaluation et le début du passage : la sauvegarde reste due, avec le nouveau.
      if (store.get(s.info.id, s.info.createdAt).entry?.configuredAt !== entry.configuredAt) return new PosError('CONFLICT', 'Le réglage de la sauvegarde programmée vient de changer : relancez la sauvegarde.');
      const key = schedulePasswordKey(s.info.id);
      let password: string | null;
      try {
        password = this.ctx.secrets.get(key);
      } catch (e) {
        // Coffre reverrouillé entre l'évaluation et la lecture : ni échec ni tentative, la sauvegarde reste due.
        if (isVaultLockedError(e)) return vaultLockedError();
        // Coffre incapable de garder un secret ou clé refusée : le mot de passe est introuvable, échec lisible (jamais silencieux).
        if (!(PosError.is(e) && (e.code === 'UNSUPPORTED' || e.code === 'VALIDATION'))) throw e;
        password = null;
      }
      const fail = (failure: { kind: ScheduleFailureKind; message: string }): null => {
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
        return null;
      };
      if (password === null) {
        return fail({ kind: 'vault', message: 'Le mot de passe de la sauvegarde programmée est introuvable dans le coffre de ce poste : refaites le réglage en le saisissant de nouveau.' });
      }
      try {
        const folder = await this.folderAt(s, entry.destination, 'La sauvegarde programmée n’a pas été faite.', ctl.signal);
        if (folder === null) {
          return fail({ kind: 'destination', message: 'Le dossier des sauvegardes est introuvable (support retiré, lecteur réseau déconnecté ?). La sauvegarde sera retentée automatiquement.' });
        }
        const found = await this.settleLast(store, s, entry, folder);
        if (found !== null) {
          await outsideBatch(s);
          const counted = await this.count(s, entry, found, found.createdAt);
          if (!asked && counted !== null && uncoveredSlot(counted, this.now()) === null) return null;
        }
        const started = this.now();
        const target = join(entry.destination, scheduledFileName(s.info.name, s.info.id, started));
        const watch = watchBackup(s.db);
        const isClosed = () => s.isClosed;
        const copyOf = (path: string, info: BackupInfo): ScheduleWrittenFile => {
          const header = peekPosencHeader(path);
          if (!header) throw new PosError('INTERNAL', 'La sauvegarde écrite n’a pas l’en-tête chiffré attendu : elle n’est pas comptée.');
          const absent = watch.absent(info.projectFolders);
          return {
            directory: folder,
            name: basename(path),
            size: statSync(path).size,
            createdAt: info.createdAt,
            salt: header.kdf.salt,
            noncePrefix: header.cipher.noncePrefix,
            ...(absent ? { absent } : {}),
          };
        };
        const reserve = (path: string): void => {
          this.writeState(s, entry, (st) => ({ ...st, pendingReservation: { path, at: this.now().toISOString() } }));
        };
        let sent: ScheduleWrittenFile | null = null;
        const info = await this.places.toFile(target, { ctl, isClosed, action: 'préparer la sauvegarde programmée', numbered: true, inside: { open: INSIDE_WORKSPACE } }, ({ path, deliver, requireRoom }) =>
          createArchive(
            {
              db: s.db,
              directory: s.info.directory,
              destination: path,
              appVersion: s.appVersion,
              createdBy: s.actor,
              reason: 'manual',
              withoutLost: true,
              now: started,
              encryption: { password },
              // Clé de la base dans l'archive chiffrée (D-315) : restaurable sur un autre poste avec le seul mot de passe.
              workspaceKey: stationKeyOf(this.ctx.app.keys, s.info.directory),
              ...watch.hooks,
              isClosed,
              requireRoom,
              // Hors de la file des écrans : une de leurs opérations, si elle s'annulait, emporterait l'inscription au Journal, et la
              // rotation aurait jugé sur des effacements qui n'ont pas eu lieu.
              settled: () => outsideBatch(s),
              // Jamais de remplacement. Sur le poste, le nom est réservé, noté dans l'état, puis l'archive y est renommée ; vers un serveur,
              // le nom et la copie sont notés avant l'envoi, dont la fin peut ne jamais être entendue.
              ...(deliver === undefined
                ? { publish: (archive: string, destination: string) => publishOnReservedName(archive, destination, reserve) }
                : {
                    deliver: async (made: BackupInfo) => {
                      const copy = copyOf(path, made);
                      this.sent.set(s.info.id, copy);
                      reserve(target);
                      const at = await deliver();
                      this.sent.delete(s.info.id);
                      sent = { ...copy, name: basename(at) };
                      return at;
                    },
                  }),
            },
            ctl,
          ),
        );
        await this.count(s, entry, sent ?? copyOf(info.path, info), this.now().toISOString(), watch.damagedCount(), watch.leftOut(), watch.leftOutCount());
      } catch (e) {
        if (isVaultLockedError(e)) return vaultLockedError();
        // Espace fermé ou repris ailleurs pendant le passage, ou arrêt : rien n'est écrit, la sauvegarde reste due.
        if (this.ctx.app.currentSession !== s || s.isClosed || s.lockLost) return new PosError('CONFLICT', 'L’Espace de travail a été fermé pendant la sauvegarde : aucun fichier n’a été gardé.');
        if (PosError.is(e) && e.code === 'CANCELLED') {
          // Annulation demandée par la personne : tentative terminée sans erreur, rien avant l'échéance suivante.
          const end = this.now().toISOString();
          this.writeState(s, entry, ({ lateSlotAt: _late, ...st }) => ({ ...st, lastAttemptAt: end, lastError: null, pendingReservation: this.sent.has(s.info.id) ? st.pendingReservation : null }));
          return e;
        }
        // F2 (DATA-R01) : pièce conservée en cause nommée, avec la sortie (« Fichiers à vérifier »).
        fail(classifyFailure(explainBackupRefusal(s.db, e)));
      }
      return null;
    }, { scheduled: true, workspaceId: s.info.id });
  }

  /** Chemin réel du dossier des sauvegardes ; `null` : absent, ou pas un dossier. Un serveur muet est un refus dit comme tel. */
  private async folderAt(s: WorkspaceSession, path: string, failure: string, signal?: AbortSignal): Promise<string | null> {
    const seen = await this.places.look(path, failure, signal);
    if (seen !== null) {
      if (seen.inWorkspace) throw new PosError('VALIDATION', INSIDE_WORKSPACE, { path });
      return seen.kind === 'dir' ? seen.real : null;
    }
    refuseInsideDirectory(s.info.directory, path, SCHEDULED_FOLDER);
    try {
      return statSync(path).isDirectory() ? realPathOf(path) : null;
    } catch {
      return null;
    }
  }

  /** Compte une sauvegarde qui est à sa place, puis range les anciennes. `at` : heure de la réussite. */
  private async count(s: WorkspaceSession, entry: ScheduleEntry, written: ScheduleWrittenFile, at: string, damaged = 0, leftOut: readonly FileProblem[] = [], leftOutCount = 0): Promise<ScheduleEntry | null> {
    if (!s.isClosed) noteSavedFolders(this.reminders(), s, folderReport(s.db, written.absent, written.createdAt).folders);
    const saved = this.writeState(s, entry, (st) => ({
      lastSuccessAt: at,
      lastAttemptAt: at,
      lastError: null,
      failureStreak: 0,
      pendingReservation: null,
      files: [...st.files.map(withoutReasons), written],
    }));
    if (saved) this.unsaved.delete(unsavedKey(s, entry));
    if (!s.isClosed) noteLeftOut(s.db, leftOut);
    this.record(s, 'backup.scheduled_created', { fileName: written.name, size: written.size, ...(damaged > 0 ? { damagedOriginals: damaged } : {}), ...(leftOutCount > 0 ? { leftOut: leftOutCount } : {}) });
    if (saved && saved.keep !== null) await this.rotate(s, saved, written);
    return saved;
  }

  /**
   * Suites d'un passage interrompu. Nom réservé et resté vide : retiré si c'est encore un fichier vide, jamais autre chose. Copie envoyée
   * à un serveur sans réponse : rendue si elle y est arrivée entière.
   */
  private async settleLast(store: ScheduleStore, s: WorkspaceSession, entry: ScheduleEntry, folder: string): Promise<ScheduleWrittenFile | null> {
    const reserved = entry.pendingReservation?.path ?? null;
    const waiting = this.sent.get(s.info.id);
    const copy = waiting?.directory === folder ? waiting : null;
    if (reserved === null && copy === null) return null;
    let arrived: { name: string } | null = null;
    if (this.places.isAway(entry.destination)) {
      const ours = reserved !== null && relationOf(reserved, entry.destination) === 'inside' ? reserved : null;
      const failure = 'La sauvegarde programmée n’a pas été faite.';
      const seen = await this.places.ask(join(entry.destination, 'x'), 'settleCopy', { reserved: ours, copy }, failure);
      if (seen === 'unreadable' && copy !== null && (copy.doubts ?? 0) < SETTLE_DOUBTS) {
        // Tenue par un antivirus, par exemple : ni comptée ni refaite tant qu'on peut encore le savoir.
        copy.doubts = (copy.doubts ?? 0) + 1;
        throw new PosError('CONFLICT', `${failure} La précédente vient d’arriver dans le dossier, mais un autre programme la tient ouverte ou le dossier en refuse la lecture. Nouvel essai automatique.`, { path: join(copy.directory, copy.name) });
      }
      if (seen !== 'unreadable') arrived = seen;
    } else if (reserved !== null && !this.places.isAway(reserved)) {
      try {
        const st = lstatSync(reserved);
        if (st.isFile() && st.size === 0 && isWithinDirectory(entry.destination, reserved)) unlinkSync(reserved);
      } catch {
        /* déjà absente ou retenue : rien n'est effacé sans preuve */
      }
    }
    this.sent.delete(s.info.id);
    store.update(s.info.id, entry.configuredAt, (st) => ({ ...st, pendingReservation: null }));
    // La rotation ne suit qu'une liste dans l'ordre : une copie plus ancienne que la dernière suivie n'y entre pas.
    if (copy === null || arrived === null || copy.createdAt < (entry.files.at(-1)?.createdAt ?? '')) return null;
    const { doubts: _doubts, ...found } = copy;
    return { ...found, name: arrived.name };
  }

  /** Rotation « garder les N dernières » : seulement si N est choisi ; un échec n'invalide pas la sauvegarde qui vient d'être écrite. */
  private async rotate(s: WorkspaceSession, saved: ScheduleEntry, written: ScheduleWrittenFile): Promise<void> {
    try {
      const input = { files: saved.files, justWritten: written, keep: saved.keep, destination: saved.destination, workspaceDir: s.info.directory };
      let result: PruneResult;
      if (this.places.isAway(saved.destination)) {
        result = await this.places.ask(join(saved.destination, 'x'), 'rotateCopies', { ...input, now: this.now().getTime(), projects: trackedFiles(s.db) }, 'Les anciennes sauvegardes n’ont pas été rangées.');
        await outsideBatch(s);
      } else result = pruneScheduledFiles({ ...input, now: this.now(), projects: () => trackedFiles(s.db) });
      this.writeState(s, saved, (st) => ({ ...st, files: result.files }));
      if (result.deleted.length > 0) this.record(s, 'backup.pruned', { count: result.deleted.length, names: result.deleted.map((f) => f.name).slice(0, 20), keep: saved.keep });
    } catch (e) {
      console.error('[backup] rotation de la sauvegarde programmée', e instanceof Error ? e.message : e);
    }
  }
}

/** Passages qui attendent de pouvoir lire une copie arrivée sans réponse ; ensuite, une nouvelle est faite. */
const SETTLE_DOUBTS = 3;
const SCHEDULED_FOLDER = 'Le dossier des sauvegardes programmées';
const INSIDE_WORKSPACE = `${SCHEDULED_FOLDER} doit se trouver en dehors du dossier de l’Espace de travail ouvert.`;

/** Attend la fin d'une opération en plusieurs étapes menée par un écran. */
async function outsideBatch(s: WorkspaceSession): Promise<void> {
  while (!s.isClosed && s.inBatch) await new Promise((done) => setTimeout(done, 100));
}

/** Bandeau de sauvegarde en retard sur un poste évincé (V-09). Texte vérifié par les essais. */
export const TAKEN_OVER_MESSAGE =
  'Cet Espace de travail a été repris depuis un autre poste ou une autre fenêtre du logiciel : il n’est plus sauvegardé d’ici. Fermez-le, puis rouvrez-le quand l’autre poste l’aura fermé.';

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
