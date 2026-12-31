/**
 * Module backend « backup » — responsable : chantier SAV (UC-03, depuis le 2026-10-23 ; auparavant A, clos) ;
 * gestionnaires `backup.audit*` (Journal, UC-37) : chantier SEC, par passage.
 * Migrations : aucune (le module ne stocke rien en base ; les sauvegardes automatiques sont des fichiers
 * sous `files/backup/auto/`). Méthodes d'API : `backup.*` (contrat : src/core/contracts/api/backup.ts).
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import type { BackupApi } from '../../../core/contracts/api';
import type { AutomaticBackup, DirectoryCheck } from '../../../core/contracts/api/backup';
import { AUTO_BACKUP_DIR, BACKUP_EXTENSION } from '../../../core/backup/format';
import { deepFolderWarning } from '../../../core/domain/deep-folder';
import { PosError } from '../../../core/contracts/errors';
import { logTech } from '../../app/tech-log';
import type { SecretStore } from '../../app/secrets';
import { isVaultLockedError, vaultLockedError } from '../../app/secrets';
import { workspacePaths } from '../../workspace/layout';
import { keepWorkspaceKey, plainDatabase, readKeyFile, resolveWorkspaceKey, stationKeyOf, type WorkspaceKeyFile } from '../../workspace/keys';
import { readRecoveryKey, type RecoverySecret } from '../../workspace/recovery-key';
import { checkNewStationFolder, rangesDocumentsInSharedFolder, storeStationFolder } from '../../workspace/station-folder';
import { prepareExportTarget } from '../../util/export-target';
import { refuseInsideDirectory } from '../../util/paths';
import { refuseBroadFolder } from '../../util/system-folders';
import { LONG_WORKSPACE_PATH, systemFailure } from '../../workspace/fs-failure';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, BeforeMigrateInput, Handlers, ModuleContext } from '../types';
import { LEGACY_CREATE_TEMP_PREFIX, createArchive, inspectArchive, readMeta, restoreArchive, toInfo } from './archive';
import { peekPosencHeader, type PosencKeySource } from './crypto';
import { databaseKeyBySheet } from './sheet';
import { AwayPlaces, requireOpen } from './away';
import { OperationTracker, cleanStaleTemps, throwIfAborted, yieldToLoop } from './operation';
import { AuditService } from './audit';
import { OPEN_EXPORT_PHASE, openEncryptedExport } from './encrypted-export';
import { exportData, writePosencExport } from './export';
import { exportProjectDossier, INSIDE_ANY_WORKSPACE, INSIDE_OPEN_WORKSPACE, OVER_READ_DOSSIER, verifyProjectDossier, type DossierCheckRun } from './project-dossier';
import { DIAGNOSTIC_PHASE, replayDocumentsDiagnostic } from '../../workspace/shared-documents-diagnostic';
import { DOSSIER_CHECK_PHASES, DOSSIER_PHASES, hasEncryptedExtension } from '../../../core/backup/dossier';
import { folderReport, trackedFiles, watchBackup } from './last-copies';
import { ReminderStore, noteSavedFolders } from './reminder';
import { closeUpdateNotice, lastUpdateVersion, noteOpening, updateNotice, type FinishedUpdate } from './update-notice';
import { ScheduleRunner, attachSchedule, copiesPlacement } from './schedule';
import { beforeErasureCopies, beforeUpdateCopies, lastManualBefore, scheduledCopies } from './erased-copies';
import { declareFileLost, explainBackupRefusal, filesToCheck, noteLeftOut, replaceDamagedFile } from './damaged-files';
import { fileCheckProgress, verifyAllFiles } from '../../workspace/file-checks';
import { documentsFolderOf } from '../../workspace/integrity';
import { salvageWorkspace } from './salvage/salvage';
import { suggestLocalAlternative, type SyncedFolder } from './synced-folder';
import { removeUncitedFiles, uncitedFiles } from './uncited-files';
import { emptySetAside, emptySetAsideSummary, setAsideContent } from '../../workspace/set-aside-folder';
import { formatSize } from '../../../core/domain/text';
import { recordAfterCopy } from './copy-journal';
import { BEFORE_UPDATE_KEEP, databaseFingerprint, deleteBeforeUpdateCopy, pruneBeforeUpdateCopies, statesOfCopies } from './auto-copies';
import { backupPort } from './port';
import { BACKUP_PORT, safetyCopyDate, type BackupPort } from '../../../core/backup/port';

const insideWorkspace = (what: string) => `${what} doit se trouver en dehors du dossier de l’Espace de travail ouvert.`;
function refuseInsideWorkspace(ctx: ModuleContext, target: string, what: string): void {
  // Règle commune (chemin réel : un lien vers l'espace ou un dossier nommé « ..x » dans l'espace, écart EC-32).
  refuseInsideDirectory(ctx.app.currentSession?.info.directory, target, what);
}

/** Un retrait de fichiers demandé par la personne : jamais pendant une opération de sauvegarde, ni au milieu d'un autre geste. */
function requireAtRest(ops: OperationTracker, s: WorkspaceSession): void {
  if (ops.progress()) {
    throw new PosError('CONFLICT', 'Une sauvegarde, une vérification, une restauration ou un export est en cours : attendez sa fin pour supprimer ces fichiers. Rien n’a été supprimé.');
  }
  if (s.db.inTransaction) throw new PosError('CONFLICT', 'Ces fichiers ne se suppriment pas au milieu d’un autre geste : rien n’a été supprimé.');
  s.requireLockOwned();
}

/**
 * Clé d'un Espace de travail qui vient d'être restauré ou récupéré, tenue pour l'ouverture qui suit. Ouvert par la clé de secours : le mot de passe
 * de l'espace est oublié ; la clé n'est pas tenue ici, l'espace s'ouvre avec la même feuille, et un nouveau mot de passe y est demandé.
 */
function keepRestoredKey(ctx: ModuleContext, directory: string, key: Uint8Array, sheet: RecoverySecret | undefined): void {
  const file = readKeyFile(directory);
  if (!file || (sheet !== undefined && file.password !== null) || ctx.app.keys.get(file.keyId)) return;
  keepWorkspaceKey(ctx.app.keys, file, key, false);
  if (!ctx.app.keys.remembered(file.keyId)) ctx.app.holdRestoredKey(file.keyId);
}

const knownMigrations = (ctx: ModuleContext) => ctx.app.modules.flatMap((m) => m.migrations.map((x) => x.id));
/** Service du Journal de la session. */
const audit = (s: WorkspaceSession) => s.service('backup.audit', (x) => new AuditService(x));
const autoDir = (directory: string) => join(directory, ...AUTO_BACKUP_DIR.split('/'));

/** Causes liées à la longueur du chemin, pour lesquelles la longueur est citée (revue MC79-CO-9). */
const PATH_CAUSES = new Set(['ENOENT', 'SQLITE_CANTOPEN', 'SQLITE_IOERR']);

/** Étape affichée à l'ouverture pendant la sauvegarde automatique (EC-25). */
export const BEFORE_MIGRATE_PHASE = 'Sauvegarde de sécurité avant mise à jour';

/* ------------------------------------------------------------------ clé des sauvegardes automatiques */

/**
 * Sauvegardes automatiques avant migration (CH-85 / SEC-01) : chiffrées par une **clé d'espace**
 * tirée au sort, gardée dans le coffre du poste sous `backup/auto-<id d'espace>` — aucune saisie
 * possible à l'ouverture. La clé n'est jamais dans l'archive ni l'espace : `keyId` dans l'en-tête
 * POSENC la référence seulement.
 *
 * Jamais de sauvegarde automatique en clair (D-325, constat SEC-05 de l'audit du 2026-12-11 ; le mode
 * « sans coffre » de CH-87 est retiré) : coffre applicatif verrouillé → erreur dédiée (`details.vaultLocked`) ;
 * aucun coffre utilisable, que l'état du coffre soit fourni (`BeforeMigrateInput.vault`) ou non → échec
 * explicite (`details.vaultRequired`), l'ouverture est annulée et l'espace n'est pas modifié. Une archive
 * automatique lue sur un autre poste rend « clé absente ».
 */
const AUTO_KEY_ID_PREFIX = 'auto-';
const autoKeyId = (workspaceId: string) => `${AUTO_KEY_ID_PREFIX}${workspaceId}`;
const autoSecretKey = (keyId: string) => `backup/${keyId}`;

/** Lit (ou crée) la clé d'espace de la sauvegarde automatique ; `null` si le coffre ne peut pas la garder. */
function workspaceAutoKey(store: SecretStore, workspaceId: string): { password: string; keyId: string } | null {
  const key = autoSecretKey(autoKeyId(workspaceId));
  try {
    const found = store.get(key);
    if (found !== null) return { password: found, keyId: autoKeyId(workspaceId) };
    const secret = randomBytes(32).toString('base64');
    store.set(key, secret);
    return { password: secret, keyId: autoKeyId(workspaceId) };
  } catch (e) {
    // Coffre applicatif verrouillé : l'erreur dédiée remonte (déverrouillage paresseux), jamais le repli (CH-87).
    if (isVaultLockedError(e)) throw e;
    // Coffre illisible ou incapable malgré l'annonce : `null`, l'appelant tranche selon l'état du coffre.
    return null;
  }
}

/** Résout la clé d'espace `keyId` dans le coffre vu par ce module (`backup/…`). */
const resolveAutoKey = (ctx: ModuleContext) => (keyId: string): string | null => {
  try {
    return ctx.secrets.get(autoSecretKey(keyId));
  } catch (e) {
    // Coffre applicatif verrouillé : l'erreur dédiée remonte (déverrouillage paresseux), jamais « clé absente ».
    if (isVaultLockedError(e)) throw e;
    // Coffre incapable de garder un secret ou clé hostile : elle ne peut pas contenir la clé.
    if (PosError.is(e) && (e.code === 'UNSUPPORTED' || e.code === 'VALIDATION')) return null;
    throw e;
  }
};

/**
 * Sauvegarde automatique avant migration (crochet `beforeMigrate`), asynchrone depuis l'écart EC-25 : l'application
 * reste réactive et affiche la progression ; l'annulation (`input.signal`) ou un échec annule l'ouverture, sans
 * rien laisser (sauvegarde partielle et dossier créé supprimés).
 */
/**
 * Journal technique (SM-21 (5), acceptation (6) de SM-05) : une sauvegarde qui échoue est expliquée (`VALIDATION`, `CONFLICT`…),
 * donc jamais vue par le journal des `INTERNAL` du répartiteur ; elle y écrit une ligne, avec au plus le code système (liste fermée
 * du journal : ni chemin, ni nom, ni message). Une annulation voulue et un coffre verrouillé n'écrivent rien ; une erreur interne
 * est déjà écrite par le répartiteur.
 */
function logBackupFailure(e: unknown, method: string): void {
  if (!PosError.is(e) || e.code === 'CANCELLED' || e.code === 'INTERNAL' || isVaultLockedError(e)) return;
  const d = e.details as Record<string, unknown> | undefined;
  const systemCode = typeof d?.systemCode === 'string' ? d.systemCode : typeof d?.code === 'string' ? d.code : undefined;
  logTech({ code: 'BACKUP_FAILED', method, ...(systemCode !== undefined ? { systemCode } : {}) });
}

export async function backupBeforeMigrate(input: BeforeMigrateInput, now: Date = new Date()): Promise<string> {
  const dir = autoDir(input.directory);
  let created: string | undefined;
  try {
    created = mkdirSync(dir, { recursive: true });
    cleanAutoTemps(input.directory);
    const stamp = now.toISOString().replace(/[:.]/g, '-');
    const destination = join(dir, `avant-migration-${stamp}.${BACKUP_EXTENSION}`);
    // Chiffrement par clé d'espace dans le coffre du poste (CH-85 / SEC-01), reçu dans
    // `BeforeMigrateInput.secrets` (vue limitée au module). Jamais de repli en clair (D-325) : coffre
    // verrouillé → l'erreur dédiée remonte (déverrouillage paresseux) ; sinon échec explicite.
    const store = input.secrets ?? null;
    const workspaceId = store !== null ? (readMeta(input.db).id ?? '') : '';
    const v = input.vault;
    const encryption = store !== null && store.available() && workspaceId !== '' ? workspaceAutoKey(store, workspaceId) : null;
    if (encryption === null) {
      if (v?.locked === true) {
        // En principe déjà jeté par workspaceAutoKey (un coffre déclaré rend available() vrai) ;
        // garde-fou si la vue limitée au module annonçait le coffre indisponible.
        throw vaultLockedError();
      }
      if (v?.usable === true) {
        throw new PosError('INTERNAL', 'Le coffre des secrets du poste a refusé de garder la clé de sauvegarde alors qu’il est déclaré utilisable : ouverture annulée, l’Espace de travail n’a pas été modifié.', { pending: input.pending });
      }
      throw new PosError(
        'VALIDATION',
        'La sauvegarde automatique de sécurité demande un coffre chiffré : aucun n’est utilisable sur ce poste. Ouvrez « Protection et mots de passe » pour créer un coffre protégé par mot de passe ou rouvrir un coffre existant.',
        // US-045 (D-340) : l'interface propose de créer le coffre, puis rejoue l'ouverture (rien n'a été modifié ici).
        { vaultRequired: true, vaultMissing: true, pending: input.pending },
      );
    }
    input.progress?.({ phase: BEFORE_MIGRATE_PHASE, detail: null, doneBytes: 0, totalBytes: 0, currentEntry: null });
    await createArchive(
      {
        db: input.db,
        directory: input.directory,
        destination,
        appVersion: input.appVersion,
        createdBy: null,
        reason: 'before-migration',
        pendingMigrations: input.pending,
        ...(input.leftOut ? { leftOut: input.leftOut } : {}),
        sourceDatabase: await databaseFingerprint(workspacePaths(input.directory).db, input.signal),
        now,
        ...(encryption !== null ? { encryption } : {}),
      },
      {
        signal: input.signal,
        onProgress: (p) =>
          input.progress?.({ phase: BEFORE_MIGRATE_PHASE, detail: p.phase, doneBytes: p.doneBytes, totalBytes: p.totalBytes, currentEntry: p.currentEntry }),
      },
    );
    return destination;
  } catch (e) {
    if (created) rmSync(created, { recursive: true, force: true });
    // Coffre verrouillé (CH-87) : l'erreur dédiée remonte telle quelle — l'interface la traduit en
    // invite de déverrouillage puis réessaie (déverrouillage paresseux), jamais de repli en clair.
    if (isVaultLockedError(e)) throw e;
    if (PosError.is(e) && e.code === 'CANCELLED') {
      throw new PosError(
        'CANCELLED',
        'Ouverture annulée à votre demande : la sauvegarde de sécurité a été interrompue et supprimée ; l’Espace de travail n’a pas été modifié.',
        { cancelled: true, pending: input.pending },
      );
    }
    // Refus du système (droits, chemin trop long, disque plein) : expliqué, jamais une erreur interne (revue MC78-CO-2) ;
    // le sous-dossier de la sauvegarde est nommé, la longueur du chemin citée seulement pour une cause liée au chemin
    // (revue MC79-CO-9). Verbe neutre : l'échec peut venir de la lecture de l'espace, pas seulement de l'écriture
    // (revue MC79-B-2). Pour une cause liée au chemin, la longueur constatée est dite d'abord : sinon le message
    // commencerait par « le support a peut-être été retiré » alors que la cause réelle est le chemin (revue
    // MC80-CO-5, information d'abord).
    const failure = systemFailure(e, input.directory, 'ouvert', false);
    const archived = PosError.is(e) && e.code === 'VALIDATION' ? e : null;
    if (failure || archived) {
      const details = (archived?.details ?? {}) as Record<string, unknown>;
      const code = failure?.code ?? details.code;
      const length = input.directory.length;
      const long =
        length > LONG_WORKSPACE_PATH && typeof code === 'string' && PATH_CAUSES.has(code)
          ? `Le chemin du dossier de l’Espace de travail est long (${length} caractères) et la sauvegarde écrit plus loin encore, dans « ${AUTO_BACKUP_DIR} » : déplacez l’Espace de travail plus près de la racine du disque. `
          : '';
      const refused = new PosError(
        'VALIDATION',
        `La sauvegarde automatique préalable à la mise à jour de l’Espace de travail (sous-dossier « ${AUTO_BACKUP_DIR} ») n’a pas pu être menée : ouverture annulée, l’Espace de travail n’a pas été modifié. ${long}${failure?.reason ?? archived?.message ?? ''}`,
        {
          ...details,
          ...(failure ? { code: failure.code, ...(failure.code !== failure.reported ? { systemCode: failure.reported } : {}), message: e instanceof Error ? e.message : String(e) } : {}),
          directory: input.directory,
          pending: input.pending,
        },
      );
      logBackupFailure(refused, 'workspace.open');
      throw refused;
    }
    throw new PosError(
      'INTERNAL',
      `La sauvegarde automatique préalable à la mise à jour de l’Espace de travail a échoué : ouverture annulée, l’Espace de travail n’a pas été modifié. ${e instanceof Error ? e.message : String(e)}`,
      { pending: input.pending },
    );
  }
}

/**
 * Dossiers temporaires laissés dans `files/backup/auto/` par une sauvegarde automatique interrompue
 * (arrêt brutal pendant l'ouverture). L'espace étant verrouillé par une seule instance, ceux d'un
 * processus disparu, ou sans marqueur (version antérieure), sont supprimés.
 */
function cleanAutoTemps(directory: string): string[] {
  return cleanStaleTemps(autoDir(directory), LEGACY_CREATE_TEMP_PREFIX, { legacyWithoutMarker: true });
}

/**
 * Copie écrite par `beforeMigrate`, par dossier d'espace, en attente de la preuve que la mise à jour a réussi : l'ouverture
 * menée à terme (`onSessionOpen`) avec les migrations de la copie inscrites dans la base. Alors seulement les plus anciennes
 * copies sont effacées (RCD-09, FSE-11). Tenue en mémoire : après un arrêt brutal, la conservation attend la mise à jour
 * suivante (rien n'est effacé sans preuve).
 */
const awaitingUpdate = new Map<string, { fileName: string; pending: string[]; since: string; from: string | null; states: ReadonlyMap<string, string> }>();
/** Mise à jour prouvée d'une session, à dire à la personne une fois l'espace rattaché (`update-notice.ts`). */
const finishedUpdates = new WeakMap<WorkspaceSession, FinishedUpdate>();

/** Marge de l'horloge entre l'écriture de la copie et l'inscription des migrations (mêmes secondes, autre source d'heure). */
const APPLIED_SLACK_MS = 60_000;

/** Conservation des copies d'avant mise à jour après une mise à jour réussie ; jamais bloquante pour l'ouverture. */
function keepRecentBeforeUpdateCopies(s: WorkspaceSession): void {
  const key = resolve(s.info.directory);
  const written = awaitingUpdate.get(key);
  awaitingUpdate.delete(key);
  if (!written) return;
  try {
    // Preuve de cette mise à jour : chaque migration de la copie inscrite, et inscrite après la copie (une entrée laissée par
    // une ouverture qui a échoué ne vaut pas pour une base mise à jour ailleurs entre-temps).
    const rows = s.db.all<{ id: string; applied_at: string }>('SELECT id, applied_at FROM _migrations');
    const appliedAt = new Map(rows.map((r) => [r.id, Date.parse(r.applied_at)]));
    const since = Date.parse(written.since) - APPLIED_SLACK_MS;
    if (!written.pending.every((id) => (appliedAt.get(id) ?? Number.NaN) >= since)) return;
    finishedUpdates.set(s, { from: written.from, copy: written.fileName });
    const deleted = pruneBeforeUpdateCopies(s.info.directory, written.fileName, BEFORE_UPDATE_KEEP, written.states);
    if (deleted.length === 0) return;
    const count = deleted.length;
    // Copies déjà effacées : une inscription au Journal qui échoue est seulement retracée (catch ci-dessous).
    s.tx(() =>
      s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: s.info.id,
        action: 'backup.auto_pruned',
        data: {
          count,
          names: deleted.slice(0, 20),
          keep: BEFORE_UPDATE_KEEP,
          summary: `${count === 1 ? '1 ancienne sauvegarde de sécurité d’avant mise à jour effacée' : `${count} anciennes sauvegardes de sécurité d’avant mise à jour effacées`} : celles des ${BEFORE_UPDATE_KEEP} états les plus récents sont gardées`,
        },
      }),
    );
  } catch (e) {
    // Copies laissées en place ; la conservation se refait après la mise à jour suivante.
    console.error('[backup] conservation des sauvegardes de sécurité', e instanceof Error ? e.message : e);
  }
}

/** Dossier proposé pour un espace (SAV-6b) : service de nuage reconnu et dossier du PC proposé, jamais d'exception. */
function checkDirectory(path: string, name: string | undefined, synced: SyncedFolder | null): DirectoryCheck {
  return { synced, alternative: synced ? suggestLocalAlternative(path, name !== undefined ? { name } : {}) : null, deepFolder: deepFolderWarning(path, process.platform) };
}

const reasonOf = (fileName: string): AutomaticBackup['reason'] => (safetyCopyDate(fileName) === null ? 'update' : 'erasure');

async function listAutomatic(s: WorkspaceSession, ctx: ModuleContext): Promise<AutomaticBackup[]> {
  const dir = autoDir(s.info.directory);
  if (!existsSync(dir)) return [];
  const resolveKey = resolveAutoKey(ctx);
  const out: AutomaticBackup[] = [];
  for (const fileName of readdirSync(dir).filter((f) => f.endsWith(`.${BACKUP_EXTENSION}`))) {
    const path = join(dir, fileName);
    const st = statSync(path);
    try {
      // Archives automatiques chiffrées (clé d'espace du coffre) comme héritées en clair.
      // « valide » porte sur l'archive entière : lire son seul manifeste ne prouve
      // ni les fichiers, ni les relations SQL (audit ARCH-001).
      const checked = await inspectArchive(path, knownMigrations(ctx), ctx.app.modules, undefined, { resolveKey }, (file, archived) => resolveWorkspaceKey(file, ctx.app.keys, path, undefined, archived).key);
      const m = checked.manifest;
      out.push({
        reason: reasonOf(fileName),
        path,
        fileName,
        size: st.size,
        createdAt: m.createdAt,
        appVersion: m.appVersion,
        pendingMigrations: m.pendingMigrations,
        valid: true,
        error: null,
        encrypted: checked.encrypted,
      });
    } catch (e) {
      // Coffre verrouillé : l'erreur dédiée remonte (invite de déverrouillage), les copies ne sont pas « illisibles ».
      if (isVaultLockedError(e)) throw e;
      let encrypted: boolean | undefined;
      try {
        encrypted = peekPosencHeader(path) !== null;
      } catch {
        encrypted = undefined;
      }
      out.push({
        reason: reasonOf(fileName),
        path,
        fileName,
        size: st.size,
        createdAt: st.mtime.toISOString(),
        appVersion: '',
        pendingMigrations: [],
        valid: false,
        error: e instanceof Error ? e.message : String(e),
        ...(encrypted !== undefined ? { encrypted } : {}),
      });
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const backupModule: BackendModule = {
  id: 'backup',
  migrations: [],
  beforeMigrate: async (input) => {
    const key = resolve(input.directory);
    awaitingUpdate.delete(key);
    const since = new Date().toISOString();
    const from = lastUpdateVersion(input.db);
    const written = await backupBeforeMigrate(input);
    const states = await statesOfCopies(input.directory, (keyId) => input.secrets?.get(autoSecretKey(keyId)) ?? null);
    awaitingUpdate.set(key, { fileName: basename(written), pending: [...input.pending], since, from, states });
  },
  onSessionOpen: (session) => {
    cleanAutoTemps(session.info.directory);
    keepRecentBeforeUpdateCopies(session);
  },
  onWorkspaceReady: (session, ctx) => noteOpening(new ReminderStore(ctx.app.opts.settingsDir), session, finishedUpdates.get(session)),
  createHandlers: (ctx): Handlers<keyof BackupApi & string> => {
    const ops = new OperationTracker();
    // Sauvegarde programmée (P8b) : minuteur dans l'application de bureau seulement.
    const places = new AwayPlaces(ctx);
    const schedule = new ScheduleRunner(ctx, ops, places);
    attachSchedule(ctx.app, schedule, { timer: ctx.app.opts.desktop });
    // Port interne (D-469) : copie de sécurité avant effacement à l'échéance, export chiffré d'un document lisible.
    ctx.app.onWorkspaceChanged(() => {
      ctx.app.currentSession?.service<BackupPort>(BACKUP_PORT, (s) => backupPort(ctx, s, ops, (id) => workspaceAutoKey(ctx.secrets, id)));
    });
    const decrypt = (password: string | undefined, sheet: RecoverySecret | undefined): PosencKeySource => ({
      ...(password !== undefined ? { password } : {}),
      ...(sheet ? { recovery: sheet } : {}),
      resolveKey: resolveAutoKey(ctx),
    });
    // Clé de la base d'une sauvegarde d'espace chiffré (D-315) : gardée sur ce poste, sinon ouverte par le mot de passe de l'espace saisi.
    const dbKey = (workspacePassword: string | undefined, sheet: RecoverySecret | undefined) => (file: WorkspaceKeyFile, archived: Uint8Array | undefined) =>
      sheet && !archived ? databaseKeyBySheet(sheet, file) : resolveWorkspaceKey(file, ctx.app.keys, 'sauvegarde', workspacePassword, archived).key;
    return {
      'backup.create': (p) => {
        // Session qui lance la sauvegarde : le refus n'est expliqué que si c'est encore elle (espace changé entre-temps).
        const started = ctx.app.currentSession;
        // Incomplète, elle ne prend jamais la place d'un fichier : il est peut-être la dernière sauvegarde entière (D-1032).
        let replacing = false;
        return ops.run('create', 'Préparation de la sauvegarde', async (ctl) => {
          const s = ctx.requireSession();
          const destination = resolve(p.destination);
          // Toujours chiffrée dans l'application de bureau (SAV-1b-2, UC-03, REV-DE-2) : un appel de premier niveau (l'écran,
          // le pont) sans mot de passe est refusé, quel que soit le nom, avant toute écriture. Restent permis : l'appel
          // imbriqué d'un module (archive d'état initial d'un point, `hosting`) et le processus du serveur commun (hors bureau).
          if (p.password === undefined && ctx.app.opts.desktop && s.callInfo().depth === 0) {
            throw new PosError('VALIDATION', 'Une sauvegarde est toujours chiffrée : choisissez un mot de passe (sans lui ni clé de secours imprimée, le fichier sera illisible).', { destination });
          }
          if (!places.isAway(destination)) refuseInsideWorkspace(ctx, destination, 'La sauvegarde');
          // V-09 : espace repris ailleurs : c'est à l'autre poste de le sauvegarder ; refus avant toute écriture.
          s.requireLockOwned();
          // « .posbackup » est réservé aux archives chiffrées (SEC-01) : sans mot de passe, seuls les
          // instantanés internes (état servi par un point, archive initiale d'un point) sont produits,
          // et jamais sous ce nom — transport interne hors périmètre SEC-01, convention « .zip ».
          if (p.password === undefined && basename(destination).toLowerCase().endsWith(`.${BACKUP_EXTENSION}`)) {
            throw new PosError('VALIDATION', 'Une sauvegarde « .posbackup » est toujours chiffrée : choisissez un mot de passe (sans lui ni clé de secours imprimée, le fichier sera illisible).', { destination });
          }
          // Mot de passe fourni (sauvegarde manuelle, toujours par l'interface) : POSENC ; absent :
          // archive héritée en clair pour les instantanés internes (point de synchronisation, archive
          // initiale d'un point) — transport interne hors périmètre SEC-01.
          const watch = watchBackup(s.db);
          const isClosed = () => s.isClosed;
          const info = await places.toFile(destination, { ctl, isClosed, action: 'préparer la sauvegarde', inside: { open: insideWorkspace('La sauvegarde') } }, (to) => {
            // Clé USB ou disque branché au poste : le chemin choisi, jugé ici.
            refuseInsideWorkspace(ctx, to.path, 'La sauvegarde');
            replacing = p.password !== undefined && existsSync(to.path);
            return createArchive(
              {
                ...watch.hooks,
                isClosed,
                db: s.db,
                directory: s.info.directory,
                destination: to.path,
                deliver: to.deliver,
                requireRoom: to.requireRoom,
                appVersion: s.appVersion,
                createdBy: s.actor,
                reason: 'manual',
                now: new Date(s.now()),
                // Un instantané interne, sans mot de passe, reste entier ou refusé : personne n'en lirait le compte rendu.
                ...(p.password !== undefined ? { encryption: { password: p.password }, withoutLost: !replacing } : {}),
                workspaceKey: stationKeyOf(ctx.app.keys, s.info.directory),
              },
              ctl,
            );
          });
          // L'espace a pu être fermé ou repris ailleurs pendant la copie : la sauvegarde reste valable, sans inscription au journal.
          recordAfterCopy(ctx, s, 'backup.created', { path: info.path, fileName: basename(info.path), size: info.size, summary: info.summary, encrypted: info.encrypted, ...(watch.damagedCount() > 0 ? { damagedOriginals: watch.damagedCount() } : {}), ...(watch.leftOutCount() > 0 ? { leftOut: watch.leftOutCount() } : {}) });
          if (s.isClosed) return info;
          noteLeftOut(s.db, watch.leftOut());
          const { folders, others } = folderReport(s.db, watch.absent(info.projectFolders), info.createdAt);
          if (info.encrypted) noteSavedFolders(new ReminderStore(ctx.app.opts.settingsDir), s, folders);
          const damaged = watch.damagedNames();
          return { ...info, ...(folders.length === 0 ? {} : { projectFolders: folders, otherProjects: others }), ...(damaged.length === 0 ? {} : { damagedOriginals: damaged }) };
        }).catch((e: unknown) => {
          logBackupFailure(e, 'backup.create');
          // F2 (DATA-R01) : pièce absente, modifiée ou illisible nommée, avec la sortie (« Fichiers à vérifier »).
          const session = ctx.app.currentSession;
          throw session && session === started && !session.isClosed ? explainBackupRefusal(session.db, e, replacing) : e;
        });
      },
      'backup.inspect': (p) =>
        ops.run('inspect', 'Vérification de la sauvegarde', async (ctl) => {
          const sheet = p.passphrase === undefined ? undefined : readRecoveryKey(p.passphrase);
          return places.fromFile(resolve(p.path), { ctl }, async (path) => {
            const v = await inspectArchive(path, knownMigrations(ctx), ctx.app.modules, ctl, decrypt(p.password, sheet), dbKey(p.workspacePassword, sheet));
            return { ...toInfo(path, v.manifest, v.encrypted), valid: true as const, migrationsToApply: v.migrationsToApply, checks: v.checks, ...(v.sharedDocuments > 0 ? { sharedDocuments: v.sharedDocuments } : {}) };
          });
        }),
      'backup.restore': (p) =>
        ops.run('restore', 'Restauration', async (ctl) => {
          const directory = resolve(p.directory);
          const sheet = p.passphrase === undefined ? undefined : readRecoveryKey(p.passphrase);
          // D-461 : jamais dans un dossier du système, la racine d'un disque ou un dossier qui contient le dossier personnel.
          refuseBroadFolder(directory, 'l’Espace de travail restauré', 'Rien n’a été restauré.');
          refuseInsideWorkspace(ctx, directory, 'Le dossier de restauration');
          // Comme copie (R-14, écart EC-35) : nouvel identifiant et nom distinct ; auteur = profil local du poste.
          const copy = p.copy ? { name: p.copy.name, actor: ctx.app.profile(), at: ctx.app.opts.clock?.() ?? new Date() } : undefined;
          // Documents du dossier partagé (P4B) : la restauration exige que ce poste ait réglé le « Dossier des documents » de l'espace.
          // Poste neuf (P4C, D-33) : le dossier peut être donné ici ; contrôlé avant toute restauration, réglé après sa réussite
          // (et seulement si la sauvegarde range bien ses documents dans un dossier partagé).
          const offered = p.documentsFolderPath === undefined ? null : await checkNewStationFolder(p.documentsFolderPath, directory);
          const r = await places.fromFile(resolve(p.path), { ctl }, (path) =>
            restoreArchive(path, directory, knownMigrations(ctx), ctx.app.modules, ctl, copy, decrypt(p.password, sheet), (id) => offered ?? ctx.app.settings.get().documentsFolders[id] ?? null, dbKey(p.workspacePassword, sheet)),
          );
          // Clé de la base restaurée (jointe à la sauvegarde ou ouverte par le mot de passe de l'espace) : gardée seulement
          // maintenant que la base restaurée a été ouverte et contrôlée avec elle (D-315, revue I2) ; écrite sur ce poste si
          // l'espace n'a pas de mot de passe, sinon tenue en mémoire pour l'ouverture qui suit (case « Se souvenir sur ce
          // poste » décochée par défaut : cochable ensuite dans « Protection et mots de passe »).
          const restoredKey = readKeyFile(r.directory);
          // Sauvegarde antérieure au chiffrement (base en clair, sans fichier de clé), restaurée à la demande de la personne :
          // ce poste ne la prend pas pour une base remplacée (SEC-N02) ; l'ouverture qui suit demande un mot de passe pour la
          // protéger (`WORKSPACE_NOT_PROTECTED`).
          if (!restoredKey && plainDatabase(workspacePaths(r.directory).db)) ctx.app.keys.forgetProtected(r.workspace.id, r.directory);
          if (r.dbKey) keepRestoredKey(ctx, r.directory, r.dbKey, sheet);
          for (const m of ctx.app.modules) {
            try {
              m.onRestored?.(ctx.app.opts.settingsDir, { id: r.workspace.id, directory: r.directory });
            } catch (e) {
              // Réglages du poste en lecture seule : l'ouverture, qui doit y écrire avant tout effacement, n'effacera rien non plus.
              console.error('[backup] annonces d’avant la restauration', e instanceof Error ? e.message : e);
            }
          }
          if (offered !== null && rangesDocumentsInSharedFolder(r.directory, r.dbKey)) storeStationFolder(ctx.app.settings, r.workspace.id, offered);
          // Même PC (x-b4) : sauvegarde qui contient ses documents, restaurée à l'identique sur un poste qui a réglé un dossier
          // partagé pour cet espace ; l'ouverture y lira les pièces (`workspace/manager.ts`) : l'écran le dit.
          const d = r.documents;
          const stationFolder = !r.copiedFrom && d.present + d.problems === 0 && d.restored > 0 && (ctx.app.settings.get().documentsFolders[r.workspace.id] ?? null) !== null;
          return { directory: r.directory, workspace: r.workspace, summary: r.manifest.summary, copiedFrom: r.copiedFrom, ...(r.leftovers ? { leftovers: r.leftovers } : {}), documents: stationFolder ? { ...d, stationFolder: true as const } : d };
        }),
      'backup.salvage': (p) =>
        ops.run('restore', 'Récupération', async (ctl) => {
          const directory = resolve(p.directory);
          const sheet = p.passphrase === undefined ? undefined : readRecoveryKey(p.passphrase);
          refuseBroadFolder(directory, 'l’Espace de travail récupéré', 'Rien n’a été récupéré.');
          refuseInsideWorkspace(ctx, directory, 'Le dossier de récupération');
          const source = resolve(p.path);
          if (ctx.app.currentSession?.info.directory === source) throw new PosError('CONFLICT', 'Cet Espace de travail est ouvert ici : il se lit donc encore. Fermez-le d’abord.', { directory: source });
          const { key, ...result } = await salvageWorkspace(
            {
              source, target: directory, keys: ctx.app.keys, password: p.password, recovery: sheet, appVersion: ctx.app.opts.appVersion, actor: ctx.app.profile(),
              modules: ctx.app.modules.map((m) => ({ module: m.id, migrations: m.migrations })),
              now: (ctx.app.opts.clock?.() ?? new Date()).toISOString(),
              name: ctx.app.settings.get().recent.find((r) => r.directory === source)?.name ?? basename(source),
            },
            ctl,
          );
          keepRestoredKey(ctx, result.directory, key, sheet);
          return result;
        }),
      'backup.exportData': (p) =>
        ops.run('export', 'Export des données', async (ctl) => {
          const s = ctx.requireSession();
          // Destination contrôlée par l'aide commune des exports (R-41) : jamais dans l'espace ; remplacement atomique
          // seulement s'il a été confirmé (`overwrite`, venu de `shell.chooseSaveTarget`) ; `CONFLICT` sinon.
          const target = prepareExportTarget(p.destination, {
            workspaceDir: s.info.directory,
            overwrite: p.overwrite,
            what: 'L’export',
            example: 'C:\\Users\\vous\\Documents\\export.json',
          });
          // Export au choix (REV-DE-2) : chiffré par mot de passe, ou en clair seulement sur demande explicite
          // (`plain: true`, après l'avertissement de l'écran). Le contrat exige l'un des deux ; vérifié encore ici :
          // aucun chemin ne produit de clair faute de mot de passe.
          if ((p.password !== undefined) === (p.plain === true)) {
            throw new PosError('VALIDATION', 'Choisissez un export chiffré (mot de passe) ou en clair, l’un des deux seulement.');
          }
          // Un export en clair ne porte jamais un nom réservé aux fichiers chiffrés : il paraîtrait protégé.
          const lower = basename(target.path).toLowerCase();
          if (p.plain === true && (lower.endsWith('.posexport') || lower.endsWith(`.${BACKUP_EXTENSION}`))) {
            throw new PosError('VALIDATION', 'Un export en clair ne peut pas porter l’extension d’un fichier chiffré (.posexport, .posbackup) : choisissez par exemple un nom en « .json ».', { path: target.path });
          }
          const r = await exportData(s, target, ctl, p.privacy, p.password !== undefined ? { password: p.password } : null);
          recordAfterCopy(ctx, s, 'data.exported', {
            // Nom seul : en clair, le Journal ne dit pas où trouver le fichier lisible (relecture SAV-1, demande D-8 à SEC) ; vers un
            // serveur, l'export est d'abord fini dans un dossier provisoire du poste, dont le chemin ne veut rien dire (D-490).
            fileName: basename(r.path),
            counts: r.counts,
            // REV-DE-2 : forme de l'export tracée dans les deux cas.
            encrypted: r.encrypted,
            ...(r.replaced ? { replaced: true } : {}),
            // EC-61 bis : l'export anonymisé est tracé comme tel (les pseudonymes ne livrent rien).
            ...(r.anonymized ? { anonymized: true } : {}),
          });
          return r;
        }),
      // Mandat D-288, s36a1 (S36-a ; D-302, D-303) : dossier complet d'un projet, chiffré par défaut ou en clair au choix.
      'backup.exportProjectDossier': (p) =>
        ops.run('export', DOSSIER_PHASES.data, async (ctl) => {
          const s = ctx.requireSession();
          // Même règle que l'export des données : l'un des deux exactement, vérifié encore ici (aucun clair faute de mot de passe).
          if ((p.password !== undefined) === (p.plain === true)) {
            throw new PosError('VALIDATION', 'Choisissez une archive chiffrée (mot de passe) ou en clair, l’une des deux seulement.');
          }
          const what = 'L’archive du projet';
          const r = await places.toFile(p.destination, { ctl, isClosed: () => s.isClosed, action: 'préparer l’archive du projet', inside: { open: insideWorkspace(what) } }, async (to) => {
            const target = prepareExportTarget(to.path, {
              workspaceDir: s.info.directory,
              overwrite: p.overwrite,
              what,
              example: 'C:\\Users\\vous\\Documents\\dossier.zip',
            });
            // Un dossier en clair ne porte jamais un nom réservé aux fichiers chiffrés : il paraîtrait protégé.
            if (p.plain === true && hasEncryptedExtension(basename(target.path))) {
              throw new PosError('VALIDATION', 'Une archive en clair ne peut pas porter l’extension d’un fichier chiffré (.posdossier, .posexport, .posbackup) : choisissez par exemple un nom en « .zip ».', { path: target.path });
            }
            // Un dossier chiffré n'est pas une archive ZIP : un nom « .zip » ferait échouer « Extraire tout » chez le tiers.
            if (p.password !== undefined && basename(target.path).toLowerCase().endsWith('.zip')) {
              throw new PosError('VALIDATION', 'Une archive chiffrée ne peut pas porter l’extension « .zip » : elle ne s’ouvre pas comme un fichier zip. Choisissez par exemple un nom en « .posdossier ».', { path: target.path });
            }
            const written = await exportProjectDossier({ ctx, s, projectId: p.projectId, target, password: p.password ?? null, ctl, requireRoom: to.requireRoom });
            await to.deliver?.();
            return written;
          });
          // Événement d'espace : rien n'est écrit dans l'historique du projet (un projet prêté ne change pas).
          recordAfterCopy(ctx, s, 'dossier.exported', {
            projectId: r.project.id,
            projectName: r.project.name,
            // Comme `data.exported` : en clair, le Journal ne dit pas où trouver le fichier lisible (nom seul).
            ...(r.encrypted ? { path: r.path } : {}),
            fileName: basename(r.path),
            encrypted: r.encrypted,
            counts: r.counts,
            ...(r.replaced ? { replaced: true } : {}),
          });
          return r;
        }),
      // Mandat D-288, s36a2 (S36-a, suite) : ouvrir et vérifier un dossier exporté, sans espace ouvert comme avec ; aucune trace.
      'backup.verifyProjectDossier': (p) =>
        ops.run('inspect', DOSSIER_CHECK_PHASES.open, async (ctl) => {
          const { destination } = p;
          const inside = { open: INSIDE_OPEN_WORKSPACE, any: INSIDE_ANY_WORKSPACE };
          const isClosed = () => false;
          if (p.output === 'zip' && (await places.sameFile(p.path, destination!, 'Rien n’a été écrit.', ctl.signal))) throw new PosError('VALIDATION', OVER_READ_DOSSIER, { path: destination });
          return places.fromFile(p.path, { ctl }, (path) => {
            const check = (output: DossierCheckRun['output']) => verifyProjectDossier({ path, password: p.password, output, workspaceDir: ctx.app.currentSession?.info.directory ?? null, ctl });
            if (p.output === 'zip') {
              return places.toFile(destination!, { ctl, isClosed, action: 'préparer la copie de l’archive', inside }, async (to) => {
                const checked = await check({ kind: 'zip', destination: to.path, overwrite: p.overwrite });
                await to.deliver?.();
                return checked;
              });
            }
            if (p.output !== 'directory') return check(undefined);
            return places.toTree(destination!, { ctl, isClosed, inside }, async (to) => {
              const checked = await check({ kind: 'directory', destination: to.path });
              await to.deliver?.();
              return checked;
            });
          });
        }),
      // Relire un export écrit chiffré, avec ou sans Espace de travail ouvert ; aucune trace (rien n'y est lu ni écrit).
      'backup.openEncryptedExport': (p) => ops.run('inspect', OPEN_EXPORT_PHASE, (ctl) => openEncryptedExport(p, places, ctx.app.currentSession?.info.directory ?? null, ctl)),
      // Mandat D-288, x-b4 (EXT-B4 sans Q9) : rejouer le diagnostic des pièces sur l'espace ouvert, en lecture seule.
      'backup.diagnoseDocuments': async () => {
        const s = ctx.requireSession();
        return ops.run('inspect', DIAGNOSTIC_PHASE, async (ctl) => {
          // Espace fermé ou autre espace ouvert pendant le rejeu : le diagnostic ne vaudrait plus pour l'espace ouvert.
          const stillOpen = () => {
            if (ctx.app.currentSession !== s || s.isClosed) {
              throw new PosError('CONFLICT', 'L’Espace de travail a été fermé pendant le contrôle des pièces : ouvrez-le et rejouez le diagnostic.');
            }
          };
          const r = await replayDocumentsDiagnostic(s.db, s.info.directory, {
            onProgress: (doneBytes, totalBytes) => ctl.onProgress?.({ phase: DIAGNOSTIC_PHASE, doneBytes, totalBytes, currentEntry: null }),
            checkAborted: () => {
              throwIfAborted(ctl);
              stillOpen();
            },
            pause: yieldToLoop,
            signal: ctl.signal,
          });
          stillOpen();
          return { folder: r.folder, checkedAt: s.now(), documents: r.documents };
        });
      },
      'backup.listAutomatic': () => listAutomatic(ctx.requireSession(), ctx),
      // RCD-09 : supprimer une sauvegarde de sécurité d'avant mise à jour, à la demande de la personne (confirmée à l'écran).
      'backup.deleteAutomatic': (p) => {
        const s = ctx.requireSession();
        // Jamais pendant une opération de sauvegarde (la copie pourrait être en cours de vérification ou de restauration).
        if (ops.progress()) {
          throw new PosError('CONFLICT', 'Une sauvegarde, une vérification, une restauration ou un export est en cours : attendez sa fin pour supprimer cette sauvegarde de sécurité. Rien n’a été supprimé.');
        }
        if (s.db.inTransaction) throw new PosError('CONFLICT', 'Une sauvegarde de sécurité ne se supprime pas au milieu d’un autre geste : rien n’a été supprimé.');
        s.requireLockOwned();
        const r = deleteBeforeUpdateCopy(s.info.directory, p.copyName);
        // La copie est effacée : un Journal qui refuse l'écriture ne transforme pas la réussite en échec (retracé seulement).
        try {
          s.tx(() =>
            s.record({
              projectId: null,
              entityKind: 'workspace',
              entityId: s.info.id,
              action: 'backup.auto_deleted',
              data: { fileName: r.fileName, size: r.size, summary: `Sauvegarde de sécurité d’avant ${reasonOf(r.fileName) === 'update' ? 'mise à jour' : 'effacement à l’échéance'} supprimée (${formatSize(r.size)})` },
            }),
          );
        } catch (e) {
          console.error('[backup] suppression d’une sauvegarde de sécurité non inscrite au Journal', e instanceof Error ? e.message : e);
        }
        return r;
      },
      // SAV-6b : dossier d'un espace sous un service de nuage ? Dit seulement (jamais un refus), sans espace ouvert comme avec.
      'backup.checkDirectory': (p) => checkDirectory(p.path, p.name, places.synced(p.path)),
      'backup.progress': () => ops.progress(),
      'backup.cancel': () => {
        // Passage d'un espace resté en cours après l'ouverture d'un autre (D-253) : il s'annule depuis son espace.
        if (ops.scheduledRunning() && ctx.app.currentSession?.info.id !== ops.scheduledWorkspaceId()) {
          throw new PosError('FORBIDDEN', 'La sauvegarde programmée en cours concerne un autre Espace de travail : ouvrez cet Espace de travail pour l’annuler, ou attendez sa fin.');
        }
        return { cancelled: ops.cancel() };
      },

      // Sauvegarde programmée (P8b) : logique dans `schedule.ts` (`ScheduleRunner`) ; le mot de passe va au coffre seulement.
      'backup.scheduleGet': () => schedule.view(),
      'backup.scheduleSet': (p) => schedule.set(p),
      'backup.scheduleClear': () => schedule.clear(),
      'backup.scheduleRunNow': () => schedule.runNow(),
      'backup.freshness': () => schedule.freshnessView(),
      // D-421 (SEC-N15) : sauvegardes qui gardent un élément effacé ; dates seules, aucune sauvegarde ouverte ni modifiée.
      'backup.copiesBefore': async (p) => {
        const { entry, running, now, session } = await schedule.scheduleForCopies();
        const at = p.at ?? now.toISOString();
        const sight = await places.sightOf(entry?.files ?? [], entry?.destination ?? '');
        requireOpen(session);
        return {
          at,
          scheduled: entry ? scheduledCopies(entry, at, now, running, session.info.directory, copiesPlacement(entry.files, entry.destination, session.info.directory, now, () => trackedFiles(session.db), sight)) : null,
          beforeUpdate: beforeUpdateCopies(session.info.directory, at),
          ...beforeErasureCopies(session.info.directory, at),
          lastManual: lastManualBefore(session, at),
        };
      },
      'backup.filesToCheck': () => filesToCheck(ctx.requireSession().db),
      'backup.filesCheckProgress': () => fileCheckProgress(ctx.requireSession().db),
      'backup.verifyFiles': () => {
        const db = ctx.requireSession().db;
        return verifyAllFiles(db, documentsFolderOf(db) !== null);
      },
      'backup.replaceDamagedFile': (p) => {
        const s = ctx.requireSession();
        const replace = (source: string) => replaceDamagedFile(s, { path: p.path, from: p.from, source, ...(p.password !== undefined ? { password: p.password } : {}), resolveKey: resolveAutoKey(ctx) });
        const from = resolve(p.source);
        // Du poste, c'est immédiat ; d'un serveur, la lecture se suit et s'arrête comme les autres.
        if (!places.isAway(from)) return replace(from);
        return ops.run('inspect', 'Lecture depuis le dossier partagé', (ctl) => places.fromFile(from, { ctl, isClosed: () => s.isClosed }, replace));
      },
      'backup.declareFileLost': (p) => declareFileLost(ctx.requireSession(), p.path),
      // D-461 : dossier des fichiers mis de côté (D-420), vidé seulement à la demande de la personne.
      'backup.setAsideFiles': () => setAsideContent(ctx.requireSession().info.directory),
      'backup.emptySetAside': () => {
        const s = ctx.requireSession();
        requireAtRest(ops, s);
        const r = emptySetAside(s.info.directory);
        if (r.removed > 0) {
          s.tx(() =>
            s.record({
              projectId: null,
              entityKind: 'workspace',
              entityId: s.info.id,
              action: 'set_aside_emptied',
              data: { count: r.removed, bytes: r.bytes, left: r.left, summary: emptySetAsideSummary(r, formatSize(r.bytes)) },
            }),
          );
        }
        return r;
      },
      'backup.uncitedFiles': () => uncitedFiles(ctx.requireSession()),
      'backup.removeUncitedFiles': () => {
        const s = ctx.requireSession();
        requireAtRest(ops, s);
        return removeUncitedFiles(s);
      },
      'backup.reminderAnswer': (p) => schedule.answerReminder(p.answer),
      'backup.updateNotice': () => updateNotice(new ReminderStore(ctx.app.opts.settingsDir), ctx.requireSession()),
      'backup.updateNoticeClose': () => closeUpdateNotice(new ReminderStore(ctx.app.opts.settingsDir), ctx.requireSession()),

      'backup.auditQuery': (p) => audit(ctx.requireSession()).query(p),
      'backup.auditFacets': () => audit(ctx.requireSession()).facets(),
      'backup.auditExportCsv': (p) =>
        // Opération longue comme les autres exports (CH-100) : progression consultable, annulation
        // coopérative — le temporaire interrompu est supprimé, jamais de CSV partiel à destination.
        ops.run('export', 'Export du journal', async (ctl) => {
          const s = ctx.requireSession();
          // Destination contrôlée par l'aide commune des exports (R-41) : jamais dans l'espace ; remplacement atomique
          // seulement s'il a été confirmé (`overwrite`, venu de `shell.chooseSaveTarget`) ; `CONFLICT` sinon.
          const target = prepareExportTarget(p.destination, {
            workspaceDir: s.info.directory,
            overwrite: p.overwrite,
            what: 'L’export du journal',
            example: 'C:\\Users\\vous\\Documents\\journal.csv',
          });
          const { destination: _d, overwrite: _o, password: _pw, ...filters } = p;
          // Enveloppe POSENC `kind: 'audit-csv'` (SEC-01) écrite au fil de l'eau : jamais de CSV en
          // clair sur disque, jamais le document entier en mémoire — un lot de lignes à la fois.
          let rows = 0;
          const written = await writePosencExport(target, 'audit-csv', p.password, 'Impossible d’écrire le fichier à l’emplacement choisi.', async (emit) => {
            rows = await audit(s).streamCsv(filters, emit, ctl, () => s.isClosed);
          });
          return { path: written.path, rows, replaced: written.replaced, encrypted: true };
        }),
      'backup.auditIntegrity': (p) => audit(ctx.requireSession()).integrity(ctx.app.modules, p?.compareAt),
    };
  },
};
