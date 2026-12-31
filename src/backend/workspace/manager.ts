/**
 * Création et ouverture d'espaces de travail (UC-02). Un espace invalide, verrouillé ou trop
 * récent est refusé sans être modifié.
 */
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { userInfo } from 'node:os';
import { PosError } from '../../core/contracts/errors';
import type { Actor, WorkspaceInfo } from '../../core/contracts/entities';
import { newId } from '../../core/domain/ids';
import { migrate, pendingMigrations, type ModuleMigrations } from '../db/migrations';
import { DB_KEY_BYTES, encryptPlainDatabase, SqliteDb, type Db } from '../db/sqlite';
import { randomBytes } from 'node:crypto';
import type { SecretStore } from '../app/secrets';
import type { BackendModule, BeforeMigrateStep } from '../modules/types';
import { ACL_MARKER_FILE, aclJournalAction, aclStatusMessage, hardenDirectory } from '../util/acl';
import { renameWithRetrySync, TEMP_SUFFIX, writeFileAtomic } from '../util/files';
import { explainWorkspaceFsFailure } from './fs-failure';
import { settleAsideFiles } from './aside-events';
import { attachFileChecks, quickInspect, stopFileChecks, verifyInBackground, VerifiedFiles } from './file-checks';
import { keepKnownRules, KNOWN_SCHEMA_FILE } from './known-schema';
import { WorkspaceLock, type LockTakeOver } from './lock';
import { logTech, systemCodeOf } from '../app/tech-log';
import { DOCUMENTS_FILES_PREFIX, reinstateRecoveredFiles, requireLeftOutAgain, attachDocumentsFolder, documentsRangedOutside, fileProblemError, inspectFilesOnDisk, inspectSteps, requiredFiles, requireDataIntegrity, setDamagedFiles, type FileProblem } from './integrity';
import { isNetworkDirectory } from './network';
import { attachAcceptedFolders, type AcceptedFolders } from './project-folders';
import { attachKeptContents, keptContentsOf, type KeptContents } from './kept-contents';
import {
  DAMAGED_DATABASE_MESSAGE,
  MANIFEST_FILE,
  WORKSPACE_FORMAT,
  WORKSPACE_FORMAT_VERSION,
  readManifest,
  workspacePaths,
  type WorkspaceManifest,
} from './layout';
import { readManifestOrOffer, rebuildManifest } from './manifest-rebuild';
import { emptyPassage } from './passage';
import { pendingWritesOf } from './pending-writes';
import { WorkspaceSession, type Clock } from './session';
import { checkNewStationFolder, folderHoldsDocument } from './station-folder';
import { sha256 } from '../util/hash';
import { refuseBroadFolder } from '../util/system-folders';
import { isInProgramFolder } from '../util/program-folder';
import { setAsideOrphans, setAsideSummary } from './orphan-files';
import {
  KEY_COPY_FILE,
  KEY_FILE,
  PENDING_KEY_FILE,
  keyFilePresent,
  repairKeyFiles,
  sealKeyFile,
  keepWorkspaceKey,
  newWorkspaceKey,
  readKeyFile,
  plainDatabase,
  readPendingKeyFile,
  requireWorkspacePassword,
  resolveWorkspaceKey,
  writeKeyFile,
  openKeyFile,
  keyFileCopies,
  recoverySheetOf,
  workspacePasswordNeededError,
  type StationKeyStore,
  type WorkspaceKeyFile,
} from './keys';
import { openWithRecoverySecret, reconcileRecovery, storeRecoveryReference, type ReconciledRecovery, type RecoveredKey } from './recovery-file';
import { recoveryMark, type RecoverySecret } from './recovery-key';
import { forgetStationKey, keyOpensDatabase, readRenewKeyFile, removeRenewalCopy, removeRenewKeyFile, renewalAbandonedError, renewalInterruptedError, renewalKey } from './key-renewal';

/**
 * F2 (DATA-N15) : clé gardée sur ce poste qui ouvre la base `dbPath` de l'espace `workspaceId`. Chaque clé est essayée en
 * lecture seule (rien n'est écrit dans une base ouverte avec une clé douteuse) ; une mauvaise clé échoue à la première
 * lecture. Retenue seulement si la base lue porte l'identifiant de l'espace. `null` : aucune.
 */
function findStationKey(dbPath: string, workspaceId: string, keys: StationKeyStore): { keyId: string; key: Uint8Array } | null {
  for (const candidate of keys.candidates()) {
    let probe: SqliteDb | null = null;
    try {
      probe = new SqliteDb(dbPath, { readOnly: true, key: candidate.key });
      const row = probe.get<{ value: string }>("SELECT value FROM workspace_meta WHERE key = 'id'");
      if (row?.value === workspaceId) return candidate;
    } catch {
      /* clé d'un autre espace */
    } finally {
      try {
        probe?.close();
      } catch {
        /* déjà fermée */
      }
    }
  }
  return null;
}

/** Étape d'une ouverture qui met l'espace à jour (EC-25). */
export type OpeningStep = BeforeMigrateStep & { cancellable: boolean };

export interface OpenOptions {
  /** Reprise d'un verrou posé par un autre poste, confirmée par l'utilisateur (EC-24). */
  takeOverLock?: LockTakeOver;
  /** Progression, annoncée seulement si l'ouverture met l'espace à jour (migrations en attente). */
  onProgress?: (step: OpeningStep) => void;
  /** Annulation par l'utilisateur, possible jusqu'au début des migrations (l'espace n'est alors pas modifié). */
  signal?: AbortSignal;
  /** Dossier des documents proposé pour ce poste (P4D, accueil) : pris en compte seulement si les documents manquent dans l'espace. */
  documentsFolderPath?: string;
  /**
   * Mot de passe de l'espace saisi (D-315) : ouvre la clé de l'espace quand elle n'est pas gardée sur ce poste. Sans lui,
   * un tel espace est refusé `WORKSPACE_KEY_NEEDED`.
   */
  password?: string;
  /**
   * Case « Se souvenir sur ce poste » (D-315) : la clé ouverte par `password` est écrite sur ce poste pour les ouvertures
   * suivantes. Faux ou absent : elle n'est tenue qu'en mémoire jusqu'à la fermeture de l'espace.
   */
  rememberOnStation?: boolean;
  /**
   * D-372 : ouvrir l'espace même si aucun fichier de document n'est dans son dossier et qu'aucun dossier des documents n'est
   * réglé sur ce poste (choix « Ouvrir sans ces documents » de l'accueil) : les pièces absentes vont dans « Fichiers à vérifier ».
   */
  withoutMissingDocuments?: boolean;
  /**
   * D-619 : mettre à jour l'espace sans les fichiers conservés, absents ou modifiés, que le refus d'avant a nommés : l'empreinte de leur
   * liste (`listSha256`). Pour toute autre liste, l'ouverture est de nouveau refusée.
   */
  updateWithoutFiles?: string;
  /**
   * Accord de la personne pour protéger un espace antérieur au chiffrement (SEC-N02) : mot de passe choisi pour lui. Sans
   * lui, un tel espace est refusé `WORKSPACE_NOT_PROTECTED` et rien n'est modifié.
   */
  protectWithPassword?: string;
  /**
   * Feuille de secours recopiée (D-485) : elle ouvre la clé de l'espace à la place du mot de passe, même si ce poste garde la clé.
   * Vérifiée avant de toucher au verrou ; rien n'est gardé sur ce poste.
   */
  recovery?: RecoverySecret;
  /** D-1284 : la personne demande de refaire le fichier d'identité absent ou abîmé d'après la base ; sans effet s'il se lit. */
  rebuildManifest?: boolean;
}

/**
 * Base en clair dans un espace connu comme chiffré (fichier de clé présent, ou espace déjà ouvert chiffré sur ce poste) :
 * elle a pu être remplacée par quelqu'un qui peut écrire dans le dossier (SEC-N02). Refusée, rien n'est écrit.
 */
export const replacedDatabaseError = (directory: string) =>
  new PosError(
    'WORKSPACE_INVALID',
    'Cet Espace de travail est protégé par un mot de passe, mais sa base de données ne l’est pas : elle a pu être remplacée par quelqu’un qui a accès à son dossier. Par précaution, elle n’a pas été ouverte et rien n’a été modifié. Restaurez une sauvegarde de l’Espace de travail (« Restaurer une sauvegarde »).',
    { directory, replacedDatabase: true },
  );

/** Espace antérieur au chiffrement (base en clair, aucun fichier de clé) : protection à accepter, avec un mot de passe (SEC-N02). */
export const notProtectedError = (directory: string) =>
  new PosError(
    'WORKSPACE_NOT_PROTECTED',
    'Cet Espace de travail n’est pas protégé par un mot de passe : ses données se lisent sans lui. Choisissez un mot de passe pour le protéger avant de l’ouvrir. Si vous l’aviez déjà protégé, ne l’ouvrez pas : sa base a pu être remplacée, restaurez plutôt une sauvegarde.',
    { directory },
  );

export const openingCancelledError = () =>
  new PosError('CANCELLED', 'Ouverture annulée à votre demande : l’Espace de travail n’a pas été modifié.', { cancelled: true });

export interface ManagerOptions {
  appVersion: string;
  /**
   * FDP-15 (audit du 21/12/2026, choix du propriétaire) : identifiant de ce poste, tiré au hasard et gardé sur le poste, écrit dans le
   * verrou de l'espace à la place du nom de l'ordinateur. Absent (essais) : le nom de l'ordinateur, comme avant.
   */
  stationId?: string;
  /** Clés des espaces gardées sur ce poste (D-315) : chaque espace est chiffré, sa clé y est rangée à la création. */
  keys: StationKeyStore;
  modules: BackendModule[];
  clock?: Clock;
  /**
   * Coffre à mots de passe du poste, vue limitée au module demandé (même vue que `ModuleContext.secrets`) —
   * passée au crochet `beforeMigrate` (`BeforeMigrateInput.secrets`, SEC-01 : clé des sauvegardes automatiques).
   */
  secretsForModule?: (moduleId: string) => SecretStore;
  /**
   * État du coffre chiffré du poste au moment de l'appel (CH-87) : `BeforeMigrateInput.vault` —
   * erreur dédiée quand le coffre applicatif est verrouillé. Absent : le module tranche par la seule
   * disponibilité du coffre ; jamais de sauvegarde automatique en clair (D-325).
   */
  vaultInfo?: () => { usable: boolean; locked: boolean };
  /** Mémoire des empreintes déjà vérifiées sur ce poste (D-379, DATA-N05). Absente : rien n'est retenu d'une ouverture à l'autre. */
  verifiedFiles?: VerifiedFiles;
  /** Dossier des documents réglé sur ce poste pour l'espace d'identifiant donné (P4B) ; `null` : documents dans l'espace. */
  documentsFolderOf?: (workspaceId: string) => string | null;
  /** Écrit le dossier des documents de ce poste pour l'espace (P4D) ; appelé seulement après une ouverture réussie. */
  storeDocumentsFolder?: (workspaceId: string, folder: string) => void;
  /** Dossiers de projet acceptés sur ce poste (D-485). Absent : aucun n'est contacté. */
  acceptedProjectFolders?: (workspaceId: string) => AcceptedFolders;
  /** Magasin des contenus gardés d'un Espace de travail (D-500), rattaché à sa base dès qu'elle est ouverte. Absent : aucun n'est lu. */
  contentsOf?: (directory: string, db: Db) => KeptContents;
}

/** Identifiant d'une base en clair, ouverte en lecture seule ; `null` s'il ne se lit pas (RCD-18). */
function plainDatabaseId(path: string): string | null {
  let plain: Db | null = null;
  try {
    plain = new SqliteDb(path, { readOnly: true });
    return metaIdIfReadable(plain);
  } catch {
    return null;
  } finally {
    plain?.close();
  }
}

/** Base de 0 octet (coupure, copie interrompue) : SQLite la prendrait pour une base neuve. Absente : dit par l'ouverture, comme avant. */
function emptyDatabase(path: string): boolean {
  const st = statSync(path, { throwIfNoEntry: false });
  return st !== undefined && st.isFile() && st.size === 0;
}

/** Identifiant de l'espace lu dans la base, sans rien écrire ; `null` si la table ou la ligne manque (RCD-18). */
function metaIdIfReadable(db: Db): string | null {
  try {
    return db.get<{ value: string }>("SELECT value FROM workspace_meta WHERE key = 'id'")?.value ?? null;
  } catch {
    return null;
  }
}

function readMeta(db: Db): Record<string, string> {
  return Object.fromEntries(db.all<{ key: string; value: string }>('SELECT key, value FROM workspace_meta').map((r) => [r.key, r.value]));
}

export function workspaceInfo(db: Db, directory: string): WorkspaceInfo {
  const meta = readMeta(db);
  const modules = db.all<{ module: string }>('SELECT DISTINCT module FROM _migrations ORDER BY module').map((r) => r.module);
  return {
    id: meta.id ?? '',
    name: meta.name ?? '',
    directory,
    formatVersion: Number(meta.format_version ?? WORKSPACE_FORMAT_VERSION),
    createdAt: meta.created_at ?? '',
    modules,
    networkShare: isNetworkDirectory(directory),
    ...(isInProgramFolder(directory) ? { inProgramFolder: true as const } : {}),
  };
}

/** Même phrase que l'écran d'accueil (`FULL_PATH_NEEDED`) : un dossier relatif se lirait depuis le dossier de travail du processus. */
const FULL_PATH_NEEDED = 'Indiquez le chemin complet du dossier, depuis la racine du disque (ou utilisez « Parcourir… »).';
export function requireFullPath(directory: string): string {
  if (!isAbsolute(directory)) throw new PosError('VALIDATION', FULL_PATH_NEEDED);
  return directory;
}

export class WorkspaceManager {
  private readonly verified: VerifiedFiles;
  /** Fichier d'identité refait (D-1284) d'un espace pas encore ouvert depuis, par dossier : l'ouverture d'après peut être refusée. */
  private readonly rebuiltManifests = new Map<string, string>();

  constructor(private readonly opts: ManagerOptions) {
    this.verified = opts.verifiedFiles ?? new VerifiedFiles(null);
  }

  private now(): string {
    return (this.opts.clock ?? (() => new Date()))().toISOString();
  }

  private migrations(): ModuleMigrations[] {
    return this.opts.modules.map((m) => ({ module: m.id, migrations: m.migrations }));
  }

  private upsertActor(db: Db, actor: Actor): void {
    const now = this.now();
    db.run(
      `INSERT INTO actors (id, name, first_seen_at, last_seen_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, last_seen_at = excluded.last_seen_at`,
      actor.id,
      actor.name,
      now,
      now,
    );
  }

  private attachContents(db: Db, directory: string): void {
    if (this.opts.contentsOf && keptContentsOf(db) === null) attachKeptContents(db, this.opts.contentsOf(directory, db));
  }

  private startSession(db: Db, directory: string, actor: Actor, lock: WorkspaceLock): WorkspaceSession {
    const info = workspaceInfo(db, directory);
    // Dès la création aussi : « Vérifier les fichiers » relit ce qui a été ajouté depuis.
    attachFileChecks(db, directory, info.id, this.verified);
    const session = new WorkspaceSession({
      db,
      info,
      actor,
      appVersion: this.opts.appVersion,
      lock,
      methodBlockValidators: new Map(this.opts.modules.flatMap((m) => (m.validateMethodBlock ? [[m.id, m.validateMethodBlock.bind(m)] as const] : []))),
      projectDataProbes: new Map(this.opts.modules.flatMap((m) => (m.hasProjectData ? [[m.id, m.hasProjectData.bind(m)] as const] : []))),
      viewColumnProviders: new Map(this.opts.modules.flatMap((m) => (m.viewColumnValues ? [[m.id, m.viewColumnValues.bind(m)] as const] : []))),
      lentWriteGate: (() => {
        const provider = this.opts.modules.find((m) => m.lentWriteGate);
        return provider ? provider.lentWriteGate!.bind(provider) : null;
      })(),
      handedBackOf: (() => {
        const provider = this.opts.modules.find((m) => m.handedBackOf);
        return provider ? provider.handedBackOf!.bind(provider) : null;
      })(),
      teamRightsOf: (() => {
        const provider = this.opts.modules.find((m) => m.teamRightsOf);
        return provider ? provider.teamRightsOf!.bind(provider) : null;
      })(),
      teamIdOf: (() => {
        const provider = this.opts.modules.find((m) => m.teamIdOf);
        return provider ? provider.teamIdOf!.bind(provider) : null;
      })(),
      teamMemberIdOf: (() => {
        const provider = this.opts.modules.find((m) => m.teamMemberIdOf);
        return provider ? provider.teamMemberIdOf!.bind(provider) : null;
      })(),
      teamNamesOf: (() => {
        const provider = this.opts.modules.find((m) => m.teamNamesOf);
        return provider ? provider.teamNamesOf!.bind(provider) : null;
      })(),
      itemTransitionHooks: new Map(this.opts.modules.flatMap((m) => (m.afterItemTransition ? [[m.id, m.afterItemTransition.bind(m)] as const] : []))),
      itemTransitionFacts: this.opts.modules.flatMap((m) => (m.itemTransitionFacts ? [m.itemTransitionFacts.bind(m)] : [])),
      itemHooks: {
        created: this.opts.modules.flatMap((m) => (m.afterItemCreate ? [m.afterItemCreate.bind(m)] : [])),
        updated: this.opts.modules.flatMap((m) => (m.afterItemUpdate ? [m.afterItemUpdate.bind(m)] : [])),
        hours: this.opts.modules.flatMap((m) => (m.afterMeetingHours ? [m.afterMeetingHours.bind(m)] : [])),
        marked: this.opts.modules.flatMap((m) => (m.afterItemMarked ? [m.afterItemMarked.bind(m)] : [])),
        undoing: this.opts.modules.flatMap((m) => (m.beforeItemUndo ? [m.beforeItemUndo.bind(m)] : [])),
        gestures: new Map(this.opts.modules.flatMap((m) => Object.entries(m.itemGestures ?? {}))),
      },
      projectCreateHooks: new Map(this.opts.modules.flatMap((m) => (m.afterProjectCreate ? [[m.id, m.afterProjectCreate.bind(m)] as const] : []))),
      projectMigrationHooks: new Map(this.opts.modules.flatMap((m) => (m.afterProjectMigrate ? [[m.id, m] as const] : []))),
      ...(this.opts.clock ? { clock: this.opts.clock } : {}),
    });
    session.methods.installBuiltins();
    emptyPassage(directory);
    const accepted = this.opts.acceptedProjectFolders?.(session.info.id);
    if (accepted) attachAcceptedFolders(db, accepted);
    this.attachContents(db, directory);
    const writes = pendingWritesOf(session);
    for (const m of this.opts.modules) m.onSessionStart?.(session, this.opts.modules);
    for (const m of this.opts.modules) m.onSessionOpen?.(session);
    writes.start();
    return session;
  }

  /**
   * Crée un espace chiffré (D-315). `password` : mot de passe de l'espace, qui permet de le rouvrir sur un autre poste
   * (l'interface l'exige) ; `null` : clé gardée sur ce poste seulement, jusqu'au choix d'un mot de passe.
   */
  create(directoryInput: string, name: string, actor: Actor, password: string | null = null, rememberOnStation = false): WorkspaceSession {
    const directory = resolve(requireFullPath(directoryInput));
    // D-461 : jamais dans un dossier du système, la racine d'un disque ou un dossier qui contient le dossier personnel (règle de
    // la confirmation d'un chemin tapé, `util/system-folders.ts`).
    refuseBroadFolder(directory, 'un Espace de travail', 'Rien n’a été créé.');
    try {
      return this.createIn(directory, name, actor, password, rememberOnStation);
    } catch (e) {
      throw explainWorkspaceFsFailure(e, directory, 'créé');
    }
  }

  private createIn(directory: string, name: string, actor: Actor, password: string | null, rememberOnStation: boolean): WorkspaceSession {
    const paths = workspacePaths(directory);
    // Premier dossier créé par cette tentative (mkdir récursif le rend) : en cas d'échec, toute la chaîne créée ici
    // est retirée, jamais un dossier préexistant (revue MC66-CO-4) — même règle que la restauration
    // (`backup/archive.ts`).
    let createdRoot: string | undefined;
    if (existsSync(directory)) {
      if (!statSync(directory).isDirectory()) throw new PosError('WORKSPACE_EXISTS', 'Un fichier porte déjà ce nom.', { directory });
      if (existsSync(paths.manifest)) throw new PosError('WORKSPACE_EXISTS', 'Un Espace de travail existe déjà dans ce dossier.', { directory });
      // Le marqueur de durcissement (CH-102) n'est pas un contenu de l'utilisateur : un dossier qui n'en
      // contiendrait qu'un exemplaire restant d'une tentative antérieure reste utilisable.
      if (readdirSync(directory).filter((e) => e !== ACL_MARKER_FILE).length > 0) {
        throw new PosError('WORKSPACE_EXISTS', 'Le dossier choisi n’est pas vide. Choisissez un dossier vide ou un nouveau dossier.', { directory });
      }
      // Marqueur restant seul d'une tentative antérieure : retiré, le durcissement re-vérifiera.
      rmSync(join(directory, ACL_MARKER_FILE), { force: true });
    } else {
      // Restrictif sous POSIX (SEC-D-5 : l'espace appartient à l'utilisateur seul) ; `mode` ignoré sous Windows.
      createdRoot = mkdirSync(directory, { recursive: true, mode: 0o700 });
    }

    let db: Db | null = null;
    let lock: WorkspaceLock | null = null;
    // Dans un dossier préexistant (vide, vérifié ci-dessus), ce que la tentative y a laissé : dossier `files/`
    // créé ici (mkdir rend le nom seulement s'il l'a créé), manifeste posé ici.
    let filesCreated: string | undefined;
    let manifestWritten = false;
    let keyId: string | null = null;
    try {
      const now = this.now();
      lock = WorkspaceLock.acquire(paths.lock, this.opts.appVersion, now, this.lockIdentity(actor));
      filesCreated = mkdirSync(paths.files, { recursive: true, mode: 0o700 });
      // Chiffrement au repos (D-315) : clé tirée au hasard, gardée sur ce poste et, chiffrée par le mot de passe de
      // l'espace, dans son dossier ; la base est chiffrée dès sa première page.
      const sealed = newWorkspaceKey(this.opts.keys, now, password, rememberOnStation);
      keyId = sealed.file.keyId;
      writeKeyFile(directory, sealed.file);
      db = new SqliteDb(paths.db, { key: sealed.key });
      migrate(db, this.migrations(), this.opts.appVersion, now);
      const manifest: WorkspaceManifest = { format: WORKSPACE_FORMAT, formatVersion: WORKSPACE_FORMAT_VERSION, id: newId(), createdAt: now };
      const database = db;
      database.transaction(() => {
        const meta: Record<string, string> = {
          id: manifest.id,
          name: name.trim(),
          created_at: now,
          format_version: String(WORKSPACE_FORMAT_VERSION),
          created_with: this.opts.appVersion,
        };
        for (const [k, v] of Object.entries(meta)) database.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?)', k, v);
        this.upsertActor(database, actor);
      });
      // Manifeste écrit en dernier (synchronisé sur le disque avant publication, privé sous POSIX — SEC-D-5/D-9) :
      // un dossier sans manifeste n'est jamais pris pour un espace.
      writeFileAtomic(paths.manifest, JSON.stringify(manifest, null, 2), { failure: 'Le manifeste de l’Espace de travail n’a pas pu être écrit : rien n’a été créé.' });
      chmodSync(paths.manifest, 0o600);
      manifestWritten = true;
      this.markProtected(manifest.id, directory, now);
      // SEC-D-5 (CH-102) : sous Windows, durcissement NTFS de l'espace à la création — accès limité au compte
      // courant et à SYSTEM ; la descendance (dont `files/backup/`) hérite les deux attributions. Jamais
      // bloquant, mais le résultat est tracé dans le journal (`security.acl.*`), jamais ignoré en silence.
      const acl = hardenDirectory(directory);
      const session = this.startSession(db, directory, actor, lock);
      session.tx(() => {
        session.record({ projectId: null, entityKind: 'workspace', entityId: manifest.id, action: 'created', data: { name: name.trim() } });
        const aclAction = aclJournalAction(acl);
        if (aclAction) session.record({ projectId: null, entityKind: 'workspace', entityId: manifest.id, action: aclAction, data: { summary: aclStatusMessage(directory, acl) } });
      });
      return session;
    } catch (e) {
      db?.close();
      lock?.release();
      if (keyId) {
        this.opts.keys.release(keyId);
        try {
          this.opts.keys.delete(keyId);
        } catch {
          /* fichier des clés du poste illisible : l'erreur d'origine de la création prime */
        }
      }
      // Nettoyage borné à la tentative (revue MC66-CO-4) : la chaîne de dossiers qu'elle a créée, ou, dans un
      // dossier préexistant, seulement les éléments qu'elle y a laissés — un nouvel essai au même endroit n'est
      // alors pas refusé « dossier pas vide ». Jamais un dossier ni un fichier préexistant.
      if (createdRoot) {
        rmSync(createdRoot, { recursive: true, force: true });
      } else {
        if (filesCreated) rmSync(filesCreated, { recursive: true, force: true });
        // Dossier vérifié vide avant la tentative : la base et le manifeste provisoire ne peuvent venir que
        // d'elle (ouverture de la base refusée en cours de route possible).
        rmSync(paths.db, { force: true });
        rmSync(`${paths.db}-journal`, { force: true });
        rmSync(`${paths.db}-wal`, { force: true });
        rmSync(`${paths.db}-shm`, { force: true });
        rmSync(`${paths.manifest}${TEMP_SUFFIX}`, { force: true });
        if (manifestWritten) rmSync(paths.manifest, { force: true });
        rmSync(join(directory, KEY_FILE), { force: true });
        rmSync(join(directory, `${KEY_FILE}${TEMP_SUFFIX}`), { force: true });
        rmSync(join(directory, KEY_COPY_FILE), { force: true });
        rmSync(join(directory, `${KEY_COPY_FILE}${TEMP_SUFFIX}`), { force: true });
        // Marqueur de durcissement posé par cette tentative (CH-102) : il ferait échouer l'essai suivant
        // (« dossier pas vide ») — retiré comme tout ce que la tentative a laissé.
        rmSync(join(directory, ACL_MARKER_FILE), { force: true });
      }
      throw e;
    }
  }

  /**
   * Qui tient le verrou (FDP-15, choix du propriétaire du 21/12/2026) : le nom du compte du système (session Windows) et
   * l'identifiant de ce poste ; jamais le nom de l'ordinateur. Compte illisible : le nom du profil, comme avant.
   */
  private lockIdentity(actor: Actor): { user: string; account: boolean; station?: string } {
    let account = '';
    try {
      account = userInfo().username.trim();
    } catch {
      /* compte du système illisible (rare) : nom du profil */
    }
    return { user: account || actor.name, account: account !== '', ...(this.opts.stationId ? { station: this.opts.stationId } : {}) };
  }

  /** Relecture de tous les fichiers conservés avant une mise à jour : annoncée, l'application répond, et la personne peut annuler (D-619). */
  private async inspectBeforeUpdate(db: Db, directory: string, elsewhere: boolean, opts: OpenOptions): Promise<ReturnType<typeof inspectFilesOnDisk>> {
    const steps = inspectSteps(db, directory, elsewhere, true);
    const report = (doneBytes: number, totalBytes: number) => opts.onProgress?.({ phase: 'Contrôle des fichiers de l’Espace de travail', detail: null, doneBytes, totalBytes, currentEntry: null, cancellable: true });
    report(0, 0);
    let last = Date.now();
    // La première étape est affichée avant la première lecture.
    await new Promise((done) => setImmediate(done));
    for (;;) {
      if (opts.signal?.aborted) throw openingCancelledError();
      const step = steps.next();
      if (step.done) return step.value;
      if (Date.now() - last < INSPECT_SLICE_MS) continue;
      report(step.value.done, step.value.total);
      await new Promise((done) => setImmediate(done));
      last = Date.now();
    }
  }

  /**
   * Inscrit l'espace comme chiffré sur ce poste (SEC-N02). Jamais bloquant : une liste illisible ou impossible à écrire
   * n'empêche ni d'ouvrir ni de créer un espace ; elle fait refuser par prudence toute base en clair (`knownProtected`).
   */
  private markProtected(workspaceId: string, directory: string, now: string): void {
    try {
      this.opts.keys.markProtected(workspaceId, directory, now);
    } catch {
      /* liste des espaces protégés illisible ou réglages du poste en lecture seule : voir ci-dessus */
    }
  }

  /**
   * D-1311 : ce qui empêcherait d'ouvrir cet espace faute de mot de passe se sait avant de fermer l'espace en cours, que l'écran quitte
   * pour lui (« Ouvrir l'Espace de travail restauré »). Lecture seule. Mêmes refus que `open` : clé à demander ou mot de passe faux
   * (`WORKSPACE_KEY_NEEDED`), base en clair (`WORKSPACE_NOT_PROTECTED`). `leaving` : clés oubliées à la fermeture de l'espace en cours, donc
   * inutilisables pour celui-ci. Tout autre défaut du dossier est laissé à `open`, qui sait l'expliquer.
   */
  requireKeyBeforeLeaving(directoryInput: string, opts: Pick<OpenOptions, 'password' | 'recovery' | 'protectWithPassword'>, leaving: readonly (string | null)[]): void {
    const directory = resolve(requireFullPath(directoryInput));
    const paths = workspacePaths(directory);
    let id: string;
    try {
      id = readManifest(directory).id;
      if (plainDatabase(paths.db)) {
        if (opts.protectWithPassword === undefined && !keyFilePresent(directory) && !this.opts.keys.knownProtected(id, directory)) throw notProtectedError(directory);
        return;
      }
    } catch (e) {
      if (PosError.is(e) && e.code === 'WORKSPACE_NOT_PROTECTED') throw e;
      return;
    }
    if (opts.recovery) openWithRecoverySecret(directory, paths.db, id, opts.recovery);
    else precheckWorkspaceKey(directory, paths.db, this.opts.keys, opts.password, leaving);
  }

  /**
   * Ouvre un espace existant. Asynchrone (EC-25, réponse A-9) : si des migrations sont en attente, les crochets
   * `beforeMigrate` (sauvegarde de sécurité) sont attendus avec progression et annulation, avant toute modification.
   */
  async open(directoryInput: string, actor: Actor, opts: OpenOptions = {}): Promise<WorkspaceSession> {
    const directory = resolve(requireFullPath(directoryInput));
    const paths = workspacePaths(directory);
    let manifest: WorkspaceManifest;
    let lock: WorkspaceLock;
    const takeLock = () =>
      WorkspaceLock.acquire(paths.lock, this.opts.appVersion, this.now(), {
        ...this.lockIdentity(actor),
        ...(opts.takeOverLock ? { takeOver: opts.takeOverLock } : {}),
      });
    try {
      const rebuilt = opts.rebuildManifest === true && rebuildManifest(directory, this.opts.keys, opts, takeLock);
      manifest = readManifestOrOffer(directory);
      if (rebuilt) this.rebuiltManifests.set(directory, manifest.id);
      if (emptyDatabase(paths.db)) throw new PosError('WORKSPACE_INVALID', DAMAGED_DATABASE_MESSAGE, { directory }); // DON-16
      // SEC-N02 : une base en clair n'est jamais prise pour celle d'un espace chiffré. Tri fait avant le verrou et le
      // durcissement du dossier : un refus n'écrit rien dans l'espace.
      if (plainDatabase(paths.db)) {
        if (keyFilePresent(directory) || this.opts.keys.knownProtected(manifest.id, directory)) throw replacedDatabaseError(directory);
        if (opts.protectWithPassword === undefined) throw notProtectedError(directory);
        requireWorkspacePassword(opts.protectWithPassword);
      }
      // FSE-01 (audit du 21/12/2026) : reprise du verrou d'un autre poste. La clé est vérifiée AVANT de toucher à ce verrou :
      // un mot de passe manquant ou faux est demandé sans que l'autre poste perde son verrou (lecture seule, rien n'est écrit).
      if (opts.recovery) openWithRecoverySecret(directory, paths.db, manifest.id, opts.recovery);
      else if (opts.takeOverLock) precheckWorkspaceKey(directory, paths.db, this.opts.keys, opts.password);
      lock = takeLock();
    } catch (e) {
      throw explainWorkspaceFsFailure(e, directory, 'ouvert');
    }
    // SEC-D-5 (CH-102) : rattrapage au premier accès — un espace créé avant ce durcissement, restauré ou
    // recopié est protégé à l'ouverture (le marqueur `.project-os-acl` saute ce qui l'est déjà). Jamais
    // bloquant — un partage réseau où la DACL ne peut être réécrite ne casse pas l'ouverture —, mais le
    // résultat est tracé dans le journal (`security.acl.*`), jamais ignoré en silence.
    const acl = hardenDirectory(directory);
    let db: Db | null = null;
    let encryptedNow = false;
    // Clé tenue en mémoire par cette ouverture (case « Se souvenir sur ce poste » décochée) : oubliée si l'ouverture
    // échoue plus loin (intégrité, documents absents, mise à jour annulée), sinon l'espace se rouvrirait sans mot de passe.
    let heldKeyId: string | null = null;
    // Relecture FSE-01 (point 1) : vrai dès que la base de l'espace a pu être modifiée (chiffrement d'un espace ancien, mise à jour,
    // écritures). Après cela, une ouverture qui échoue ne remet plus le verrou de l'autre poste : il écrirait dans une base qui a
    // changé sous lui (schéma plus récent, fichier remplacé).
    let databaseTouched = false;
    try {
      // Clé de l'espace (D-315) : gardée sur ce poste, sinon ouverte par le mot de passe saisi, sinon refus
      // `WORKSPACE_KEY_NEEDED` (rien n'est modifié). Base en clair : déjà triée avant le verrou (SEC-N02, refus ou accord
      // demandé) ; ici seulement un espace antérieur dont la protection est acceptée.
      // Fichier de clé, sinon sa copie de secours (F2, DATA-N15) ; les deux abîmés : l'erreur est gardée pour le cas où ce poste
      // ne retrouve pas la clé non plus.
      let keyFile: WorkspaceKeyFile | null;
      let unreadableKeyFile: unknown = null;
      // Relu une fois le verrou pris : un autre poste a pu renouveler la clé depuis la première vérification.
      const recovered: RecoveredKey | null = opts.recovery ? openWithRecoverySecret(directory, paths.db, manifest.id, opts.recovery) : null;
      try {
        keyFile = recovered ? recovered.file : readKeyFile(directory);
      } catch (e) {
        // Exemplaire illisible pour l'instant (antivirus, accès) : jamais recréé par-dessus, l'ouverture est à refaire.
        if (!PosError.is(e) || e.code !== 'WORKSPACE_INVALID' || (e.details as { keyFileUnreadable?: unknown } | undefined)?.keyFileUnreadable) throw e;
        keyFile = null;
        unreadableKeyFile = e;
      }
      let pendingKey = false;
      let recreatedKeyFile = false;
      /** Fichier de clé d'un renouvellement en cours ou interrompu (D-396), et identifiant de la clé qu'il a remplacée. */
      let renewal: WorkspaceKeyFile | null = null;
      let replacedKeyId: string | null = null;
      let key: Uint8Array;
      let keepKey = false;
      if (!keyFile && !plainDatabase(paths.db)) {
        // Conversion interrompue entre le chiffrement de la base et le renommage de son fichier de clé : la clé est dans
        // le fichier de conversion ; il ne devient définitif qu'une fois la base ouverte avec elle.
        keyFile = unreadableKeyFile ? null : readPendingKeyFile(directory);
        pendingKey = keyFile !== null;
        if (!keyFile) {
          // F2 (DATA-N15) : fichier de clé et copie perdus, mais ce poste garde peut-être la clé (« Se souvenir sur ce poste »,
          // espace sans mot de passe). Chaque clé du poste est essayée en lecture seule sur la base ; seule celle qui l'ouvre
          // ET y lit l'identifiant de cet espace est retenue. Le fichier de clé est recréé sans mot de passe une fois l'espace
          // ouvert : la personne en choisit un de nouveau (Protection et mots de passe), l'ancien n'étant plus vérifiable.
          const found = findStationKey(paths.db, manifest.id, this.opts.keys);
          if (!found) {
            throw unreadableKeyFile ??
              new PosError(
                'WORKSPACE_INVALID',
                'Le fichier de clé de l’Espace de travail (project-os-key.json) et sa copie de secours sont absents, et ce poste ne garde pas la clé. La base chiffrée ne peut pas être ouverte ici. Remettez le fichier d’origine dans le dossier de l’Espace de travail, ouvrez celui-ci sur le poste qui garde sa clé, ou restaurez une sauvegarde.',
                { directory },
              );
          }
          keyFile = sealKeyFile(found.key, null, this.now(), found.keyId);
          recreatedKeyFile = true;
        }
      }
      if (recovered) {
        key = recovered.key;
        keepKey = true;
        renewal = readRenewKeyFile(directory);
        replacedKeyId = recovered.replacedKeyId;
      } else if (recreatedKeyFile && keyFile) {
        // Clé déjà écrite sur ce poste (seules celles-là sont essayées) : rien à garder de plus.
        key = this.opts.keys.get(keyFile.keyId)!.key;
      } else if (keyFile) {
        // D-396 (SEC-N09) : renouvellement de clé interrompu après la bascule de la base : l'ancien fichier de clé ne l'ouvre
        // plus, le fichier à part (clé gardée sur ce poste, ou nouveau mot de passe) l'ouvre ; il devient le fichier de clé.
        renewal = readRenewKeyFile(directory);
        const adopted = renewal && renewal.keyId !== keyFile.keyId ? renewalKey(renewal, this.opts.keys, paths.db, opts.password) : null;
        // Le mot de passe saisi ouvre le fichier à part mais sa clé n'ouvre pas la base : la bascule n'a pas eu lieu (arrêt
        // avant elle). Le fichier à part ne sert plus : retiré avec sa clé ; l'ancien mot de passe reste celui de l'espace.
        let abandoned = false;
        const renewalOpened = renewal && !adopted && renewal.keyId !== keyFile.keyId && opts.password !== undefined ? openKeyFile(renewal, opts.password) : null;
        if (renewal && renewalOpened && keyOpensDatabase(paths.db, renewalOpened) === 'no') {
          forgetStationKey(this.opts.keys, renewal.keyId);
          removeRenewKeyFile(directory);
          renewal = null;
          abandoned = true;
        }
        if (renewal && adopted) {
          replacedKeyId = keyFile.keyId;
          keyFile = renewal;
          key = adopted.key;
          keepKey = adopted.keep;
        } else {
          try {
            const resolved = resolveWorkspaceKey(keyFile, this.opts.keys, directory, opts.password);
            key = resolved.key;
            keepKey = resolved.keep;
          } catch (e) {
            if (PosError.is(e) && e.code === 'WORKSPACE_KEY_NEEDED') {
              if (abandoned) throw renewalAbandonedError(directory);
              // Ni l'ancien fichier ni le nouveau ne s'ouvrent : on ne sait pas si la base a basculé ; les deux mots de passe sont cités.
              if (renewal && renewal.keyId !== keyFile.keyId) throw renewalInterruptedError(directory, opts.password !== undefined, false);
            }
            throw e;
          }
        }
      } else {
        // Espace antérieur au chiffrement, protection acceptée par la personne avec un mot de passe (contrôlée avant le verrou).
        // Base remise en clair entre ce contrôle et le verrou sans accord : même refus qu'avant le verrou.
        if (opts.protectWithPassword === undefined) throw notProtectedError(directory);
        const now = this.now();
        key = randomBytes(DB_KEY_BYTES);
        // Clé gardée (poste ou mémoire) seulement une fois la base ouverte avec elle, comme une clé ouverte par mot de passe.
        keyFile = sealKeyFile(key, opts.protectWithPassword, now);
        keepKey = true;
        // Ordre sûr (SEC-N02) : fichier de clé provisoire, base chiffrée (copie puis renommage), puis fichier de clé définitif.
        // Un arrêt avant le renommage de la base laisse un espace antérieur intact (accord redemandé) ; après, la clé est
        // retrouvée dans le fichier provisoire. Jamais de fichier de clé définitif à côté d'une base en clair.
        // RCD-18 : base en clair d'un autre espace refusée avant d'être chiffrée (lecture seule).
        const plainId = plainDatabaseId(paths.db);
        if (plainId !== null && plainId !== manifest.id) {
          throw new PosError('WORKSPACE_INVALID', 'Le manifeste et la base de données ne correspondent pas au même Espace de travail.', { directory });
        }
        databaseTouched = true;
        writeKeyFile(directory, keyFile, PENDING_KEY_FILE);
        try {
          encryptPlainDatabase(paths.db, key);
        } catch (e) {
          // Base restée en clair (échec avant le renommage) : le fichier provisoire ne sert à rien, il est retiré.
          if (plainDatabase(paths.db)) rmSync(join(directory, PENDING_KEY_FILE), { force: true });
          throw e;
        }
        renameWithRetrySync(join(directory, PENDING_KEY_FILE), join(directory, KEY_FILE)); // RCD-07 : antivirus sous Windows
        encryptedNow = true;
      }
      try {
        db = new SqliteDb(paths.db, { key });
        const check = db.get<{ quick_check: string }>('PRAGMA quick_check');
        if (check?.quick_check !== 'ok') throw new Error(check?.quick_check ?? 'contrôle impossible');
        // RCD-18 (audit du 21/12/2026) : la base appartient-elle à cet espace ? Contrôlé juste après l'ouverture, avant toute écriture
        // (clé gardée, fichiers de clé, état des pièces, sauvegarde de sécurité, mise à jour). Base sans identifiant lisible (schéma
        // ancien ou incomplet) : laissée au contrôle d'après la mise à jour, gardé en second filet.
        const earlyId = metaIdIfReadable(db);
        if (earlyId !== null && earlyId !== manifest.id) {
          throw new PosError('WORKSPACE_INVALID', 'Le manifeste et la base de données ne correspondent pas au même Espace de travail.', { directory });
        }
        // Clé ouverte par le mot de passe : gardée maintenant qu'elle ouvre la base, écrite sur ce poste seulement si la
        // case « Se souvenir sur ce poste » est cochée (sinon en mémoire jusqu'à la fermeture de l'espace).
        if (keepKey && keyFile) {
          // Feuille de secours : jamais écrite sur ce poste, même sans mot de passe ; un nouveau mot de passe est demandé aussitôt.
          if (recovered) this.opts.keys.hold(keyFile.keyId, key);
          else keepWorkspaceKey(this.opts.keys, keyFile, key, opts.rememberOnStation === true);
          if (!this.opts.keys.remembered(keyFile.keyId)) heldKeyId = keyFile.keyId;
        }
        // Fichier de clé de la conversion interrompue : il ouvre la base, il devient définitif.
        if (pendingKey) renameWithRetrySync(join(directory, PENDING_KEY_FILE), join(directory, KEY_FILE));
        // Base chiffrée ouverte : ce poste refusera désormais pour cet espace et ce dossier une base en clair (SEC-N02),
        // même si l'ouverture échoue plus loin (document absent, mise à jour annulée).
        this.markProtected(manifest.id, directory, this.now());
      } catch (e) {
        if (PosError.is(e)) throw e;
        // Clé de ce `keyId` (gardée ou ouverte par le mot de passe) qui n'ouvre pas la base : les identifiants de clé sont
        // tirés au hasard et une clé n'est jamais remplacée sous le même identifiant ; la base est donc endommagée ou
        // remplacée par celle d'un autre espace (WORKSPACE_INVALID ci-dessous).
        // Base impossible à ouvrir par le système (chemin trop long, accès refusé) : expliqué (EC-60, revue MC66-CO-1) ;
        // une base lue mais endommagée reste `WORKSPACE_INVALID`.
        const explained = explainWorkspaceFsFailure(e, directory, 'ouvert');
        if (explained !== e) throw explained;
        // D-396 : renouvellement interrompu après la bascule, et ni la clé du poste ni le mot de passe saisi n'ouvrent le
        // fichier neuf : le nouveau mot de passe est demandé, plutôt qu'une base dite endommagée.
        // Le mot de passe saisi ouvre le fichier à part et sa clé n'ouvre pas non plus la base : elle est bien endommagée.
        if (renewal && replacedKeyId === null && renewal.keyId !== keyFile?.keyId && (opts.password === undefined || openKeyFile(renewal, opts.password) === null)) {
          throw renewalInterruptedError(directory, opts.password !== undefined, true);
        }
        throw new PosError('WORKSPACE_INVALID', DAMAGED_DATABASE_MESSAGE, {
          directory,
          salvage: true, // D-1403
          restore: true,
          message: e instanceof Error ? e.message : String(e),
        });
      }
      requireDataIntegrity(db);
      const pending = pendingMigrations(db, this.migrations());
      // D-843 : avant la copie de sécurité d'une mise à jour, qui sinon porterait ces règles et serait refusée à sa restauration.
      const strangeRules = keepKnownRules(db, this.migrations(), join(dirname(this.opts.keys.file), KNOWN_SCHEMA_FILE));
      if (strangeRules > 0) databaseTouched = true;
      // Avant tout contrôle de fichier, et avant la mise à jour de la base : la copie de sécurité faite juste avant lit aussi ces contenus.
      this.attachContents(db, directory);
      // Documents rangés hors de l'espace (P4B) : leur contrôle relève du dossier réglé, leur absence ne bloque pas l'ouverture.
      // Accueil (P4D) : sans dossier réglé, un dossier proposé n'est retenu qu'après contrôle ; il n'est écrit dans les réglages
      // qu'une fois l'espace ouvert (voie la plus sûre : un échec d'ouverture ne laisse aucun réglage à retirer).
      let documentsFolder = this.opts.documentsFolderOf?.(manifest.id) ?? null;
      let proposedFolder: string | null = null;
      if (documentsFolder === null && opts.documentsFolderPath) {
        proposedFolder = await acceptProposedDocumentsFolder(db, directory, opts.documentsFolderPath);
        documentsFolder = proposedFolder;
      }
      attachDocumentsFolder(db, documentsFolder);
      settleAsideFiles(db, directory);
      // D-372 (DATA-N01) : un fichier conservé absent ou modifié ne ferme plus l'espace ; il est signalé dans « Fichiers à
      // vérifier ». Seul cas encore refusé : un document absent d'un espace qui range ses documents dans un dossier partagé
      // (Journal) non réglé sur ce poste (P4D) ; l'accueil propose alors ce dossier, ou d'ouvrir sans ces documents.
      // D-379 (DATA-N05) : sans mise à jour en attente, l'ouverture ne relit plus le contenu des fichiers conservés (présence,
      // nature et taille seulement) ; leurs empreintes sont relues ensuite en arrière-plan, sauf celles que ce poste a déjà
      // vérifiées sans changement depuis. Avec une mise à jour en attente, tout est relu avant (sauvegarde de sécurité).
      this.verified.load();
      // Avec une mise à jour en attente, elles l'arrêteraient : reprises à l'ouverture suivante.
      const opened = db;
      if (pending.length === 0 && opened.transaction(() => requireLeftOutAgain(opened))) databaseTouched = true;
      const inspected = pending.length > 0
        ? { ...(await this.inspectBeforeUpdate(db, directory, documentsFolder !== null, opts)), toHash: [] }
        : quickInspect(db, directory, manifest.id, this.verified, { skipDocuments: documentsFolder !== null, withAttachments: true });
      const missingDocument = inspected.problems.find((p) => p.problem === 'missing' && p.path.startsWith(DOCUMENTS_FILES_PREFIX));
      if (missingDocument && documentsFolder === null && !opts.withoutMissingDocuments && documentsRangedOutside(db)) throw fileProblemError(missingDocument);
      setDamagedFiles(db, inspected.problems);
      let astray = 0;
      requiredFiles(db, undefined, () => astray++);
      if (astray > 0) logTech({ code: 'FILE_PATH_INVALID', count: astray });
      // Mise à jour de l'espace : elle exige une sauvegarde de sécurité complète, qui ne garde jamais une pièce abîmée comme
      // bonne. Refus net, avec les pièces nommées et quoi faire, avant toute sauvegarde ou modification (relecture D-372).
      const blocking = inspected.problems.filter((p) => p.table !== 'card_files' && p.table !== 'meeting_attachments');
      if (pending.length > 0 && blocking.length > 0 && (!canLeaveOut(blocking) || listSha256(blocking) !== opts.updateWithoutFiles)) throw damagedBeforeUpdateError(blocking);
      // F2 (DATA-N15) : fichier de clé recréé, ou remis d'après sa copie de secours, et copie de secours tenue à jour, avant la
      // sauvegarde de sécurité d'une mise à jour (qui doit emporter la clé). Base déjà ouverte avec cette clé et contrôlée.
      // Jamais bloquant pour une simple remise en état (dossier en lecture seule : retentée à la prochaine ouverture) ; une
      // recréation impossible laisse l'espace sans fichier de clé : refus, la sauvegarde ne pourrait pas emporter la clé.
      let keyRewritten: 'main' | 'copy' | null = null;
      // D-485 : la clé de secours du fichier est celle de la base, ou y est remise ; `differed` : modifiée hors de l'application.
      let recovery: ReconciledRecovery | null = null;
      if (keyFile) {
        try {
          recovery = reconcileRecovery(db, keyFile, key, manifest.id);
          keyRewritten = repairKeyFiles(directory, recovery.file, this.now());
        } catch (e) {
          if (recreatedKeyFile) throw e;
          keyRewritten = null;
        }
        // Rien n'est noté dans la base tant que le fichier de clé (retenu, non réécrit) ne porte pas cette clé de secours ; une copie de
        // secours seule en échec ne gêne pas.
        if (recovery?.changed) {
          const main = keyFileCopies(directory).main;
          if (main.state !== 'ok' || JSON.stringify(main.file) !== JSON.stringify(recovery.file)) recovery = null;
        }
      }
      // D-396 : fichier de clé d'un renouvellement. Adopté : retiré une fois le fichier de clé réécrit, avec l'ancienne clé
      // gardée sur ce poste ; abandonné avant sa bascule (la base s'ouvre avec le fichier de clé) : retiré, avec sa clé.
      // Jamais bloquant : refait à la prochaine ouverture.
      // Jamais retiré tant que le fichier de clé lui-même ne porte pas la clé qui ouvre la base : ce serait en perdre le seul exemplaire.
      if (renewal && keyFile) {
        try {
          const main = keyFileCopies(directory).main;
          const settled = main.state === 'ok' && main.file.keyId === keyFile.keyId;
          if (settled && replacedKeyId !== null) {
            removeRenewKeyFile(directory);
            forgetStationKey(this.opts.keys, replacedKeyId);
          } else if (settled) {
            if (renewal.keyId !== keyFile.keyId) forgetStationKey(this.opts.keys, renewal.keyId);
            removeRenewKeyFile(directory);
          }
        } catch {
          /* refait à la prochaine ouverture */
        }
      }
      try {
        removeRenewalCopy(paths.db);
      } catch {
        /* copie abandonnée retirée à la prochaine ouverture */
      }
      if (pending.length > 0) {
        const report = (step: BeforeMigrateStep, cancellable = true) => opts.onProgress?.({ ...step, cancellable });
        report({ phase: 'Préparation de la mise à jour de l’Espace de travail', detail: null, doneBytes: 0, totalBytes: 0, currentEntry: null });
        for (const m of this.opts.modules) {
          if (!m.beforeMigrate) continue;
          if (opts.signal?.aborted) throw openingCancelledError();
          await m.beforeMigrate({
            directory,
            db,
            pending,
            appVersion: this.opts.appVersion,
            ...(blocking.length > 0 ? { leftOut: blocking } : {}),
            progress: (step) => report(step),
            ...(this.opts.secretsForModule ? { secrets: this.opts.secretsForModule(m.id) } : {}),
            ...(this.opts.vaultInfo ? { vault: this.opts.vaultInfo() } : {}),
            ...(opts.signal ? { signal: opts.signal } : {}),
          });
        }
        // Dernier moment où l'annulation est possible : ensuite l'espace est modifié.
        if (opts.signal?.aborted) throw openingCancelledError();
        report(
          {
            phase: 'Mise à jour de l’Espace de travail',
            detail: pending.length > 1 ? `${pending.length} évolutions de la structure des données` : '1 évolution de la structure des données',
            doneBytes: 0,
            totalBytes: 0,
            currentEntry: null,
          },
          false,
        );
      }
      databaseTouched = true;
      migrate(db, this.migrations(), this.opts.appVersion, this.now());
      const meta = readMeta(db);
      if (meta.id !== manifest.id) {
        throw new PosError('WORKSPACE_INVALID', 'Le manifeste et la base de données ne correspondent pas au même Espace de travail.', { directory });
      }
      const database = db;
      database.transaction(() => this.upsertActor(database, actor));
      const session = this.startSession(db, directory, actor, lock);
      if (inspected.toHash.length > 0) {
        verifyInBackground(database, directory, manifest.id, this.verified, inspected.required, inspected.toHash).catch(() => stopFileChecks(database));
      }
      if (proposedFolder !== null) {
        try {
          this.opts.storeDocumentsFolder?.(manifest.id, proposedFolder);
        } catch (e) {
          session.close();
          throw e;
        }
      }
      // F2 (DATA-R01) : pièce déclarée perdue revenue à sa place, conforme : de nouveau exigée et surveillée.
      session.tx(() => {
        const back = reinstateRecoveredFiles(database, directory);
        for (const f of back) {
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'file_recovered',
            data: { path: f.path, summary: 'Pièce déclarée perdue retrouvée à sa place, empreinte conforme : de nouveau sauvegardée et surveillée' },
          });
        }
      });
      if (strangeRules > 0) {
        session.tx(() =>
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'schema_rules_removed',
            data: { count: strangeRules, summary: `Règles de la base inconnues de l’application, retirées ou remises d’origine à l’ouverture : ${strangeRules}` },
          }),
        );
      }
      const rewritten = recovery?.changed ? recovery : null;
      const recoveryDiffered = recovery?.differed === true && !recreatedKeyFile;
      if (rewritten) {
        session.tx(() => {
          storeRecoveryReference(database, rewritten.sheet, rewritten.file);
          if (!recoveryDiffered) return;
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'recovery_key_restored',
            data: { summary: 'Clé de secours du fichier de clé différente de celle de l’Espace de travail (fichier modifié hors de l’application, ou enregistrement interrompu) : refusée, et remise d’après l’Espace de travail' },
          });
        });
        session.recoveryRestored = recoveryDiffered;
      }
      if (opts.recovery) {
        const used = recoveryMark(opts.recovery.publicKey);
        session.openedWithRecovery = used;
        session.tx(() =>
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'recovery_key_used',
            data: { summary: `Espace de travail ouvert avec sa clé de secours (feuille ${used})` },
          }),
        );
      }
      if (replacedKeyId !== null) {
        session.tx(() =>
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'key_renewal_completed',
            data: { summary: 'Renouvellement de la clé de l’Espace de travail interrompu, terminé à l’ouverture : le fichier de clé neuf ouvre la base' },
          }),
        );
      } else if (recreatedKeyFile || (keyRewritten === 'main' && !rewritten)) {
        session.tx(() =>
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: recreatedKeyFile ? 'key_file_recreated' : 'key_file_repaired',
            data: {
              summary: recreatedKeyFile
                ? 'Fichier de clé de l’Espace de travail et sa copie de secours perdus : Espace de travail ouvert par la clé gardée sur ce poste, fichier de clé recréé sans mot de passe (à choisir de nouveau)'
                : 'Fichier de clé de l’Espace de travail absent ou abîmé : remis d’après sa copie de secours',
            },
          }),
        );
      }
      if (this.rebuiltManifests.get(directory) === session.info.id) {
        session.tx(() =>
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'manifest_rebuilt',
            data: { summary: `Fichier « ${MANIFEST_FILE} » de l’Espace de travail absent ou abîmé : refait d’après les données, à la demande de la personne` },
          }),
        );
        this.rebuiltManifests.delete(directory);
      }
      if (encryptedNow) {
        session.tx(() =>
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'encrypted',
            data: { summary: 'Espace de travail protégé par un mot de passe à la demande de la personne : sa base, jusque-là en clair, est maintenant chiffrée' },
          }),
        );
      }
      // D-420 (DATA-N04) : fichiers que plus rien ne cite depuis plus de 24 h (copie interrompue par un arrêt brutal) mis de côté
      // hors de `files/`, jamais effacés ; le Journal dit combien et où. Jamais bloquant : un échec laisse tout en place. Une ligne
      // seulement quand un fichier a effectivement bougé (un reste inchangé n'en ajoute pas une à chaque ouverture).
      try {
        const aside = setAsideOrphans(database, directory, new Date(this.now()));
        if (aside.moved > 0) {
          session.tx(() =>
            session.record({
              projectId: null,
              entityKind: 'workspace',
              entityId: session.info.id,
              action: 'orphan_files_set_aside',
              data: { count: aside.moved, left: aside.left, folder: aside.folder, summary: setAsideSummary(aside) },
            }),
          );
        }
      } catch {
        /* relevé impossible (dossier illisible) : rien n'est déplacé, l'ouverture continue */
      }
      const aclAction = aclJournalAction(acl);
      if (aclAction) {
        session.tx(() =>
          session.record({ projectId: null, entityKind: 'workspace', entityId: session.info.id, action: aclAction, data: { summary: aclStatusMessage(directory, acl) } }),
        );
      }
      const previous = lock.takenOver;
      if (previous) {
        // FDP-15 : « le compte » seulement quand le verrou porte bien le compte du système (verrou d'une version antérieure : le profil).
        const heldBy = previous.user ? (previous.account ? ` par le compte « ${previous.user} »` : ` par « ${previous.user} »`) : '';
        // Reprise d'un espace ouvert sur un autre poste (EC-24), ou resté « déjà ouvert » sur ce poste après un arrêt
        // brutal (DATA-N02), confirmée par l'utilisateur : tracée.
        session.tx(() =>
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'lock_taken_over',
            // FDP-15 : le poste n'est plus nommé (identifiant interne, ni écrit ni montré) ; le compte qui tenait l'espace l'est.
            data: {
              previousUser: previous.user ?? null,
              previousSince: previous.damagedContent ? null : previous.since,
              summary: previous.damagedContent
                ? 'Espace de travail repris après confirmation : la marque qui dit qui l’utilise était illisible (sans doute une coupure de courant)'
                : lock.takenOverSameStation
                ? `Espace de travail repris après confirmation : il semblait encore ouvert sur ce poste${heldBy} (verrou resté après un arrêt brutal ou autre fenêtre du logiciel)`
                : `Espace de travail repris sur ce poste après confirmation : il était ouvert sur un autre poste${heldBy}`,
            },
          }),
        );
      }
      return session;
    } catch (e) {
      db?.close();
      // FSE-01 : ouverture échouée après la reprise du verrou d'un autre poste : son verrou est remis tel qu'il était (jamais
      // laissé sans verrou), et la tentative est tracée au journal technique du poste (l'espace n'est pas ouvert : son propre
      // journal ne peut pas l'être).
      if (lock.takenOver && !databaseTouched) {
        const restored = lock.restoreTakenOver();
        logTech({ code: restored ? 'LOCK_TAKEOVER_FAILED_RESTORED' : 'LOCK_TAKEOVER_FAILED', systemCode: PosError.is(e) ? e.code : systemCodeOf(e) });
      } else {
        if (lock.takenOver) logTech({ code: 'LOCK_TAKEOVER_FAILED', systemCode: PosError.is(e) ? e.code : systemCodeOf(e) });
        lock.release();
      }
      if (heldKeyId) this.opts.keys.release(heldKeyId);
      // Base lisible mais première écriture refusée par le système (journal SQLite au-delà de la borne d'un chemin
      // Windows, recette du 2026-10-05 sur 57bbe490, W2 à 238 caractères) : expliqué, jamais une erreur interne.
      throw explainWorkspaceFsFailure(e, directory, 'ouvert');
    }
  }
}

/**
 * FSE-01 : avant la reprise du verrou d'un autre poste, la clé de l'espace doit pouvoir être obtenue (gardée sur ce poste,
 * ou mot de passe saisi et juste). Lecture seule : rien n'est écrit, ni sur ce poste ni dans l'espace. Lève
 * `WORKSPACE_KEY_NEEDED` (mot de passe à demander, ou faux). Cas laissés à la suite de l'ouverture (qui remet le verrou
 * d'origine en cas d'échec) : base en clair, fichier de clé illisible ou absent, renouvellement de clé en cours.
 */
function precheckWorkspaceKey(directory: string, dbPath: string, keys: StationKeyStore, password: string | undefined, leaving: readonly (string | null)[] = []): void {
  if (plainDatabase(dbPath)) return;
  let file: WorkspaceKeyFile | null;
  let renewal: WorkspaceKeyFile | null;
  try {
    file = readKeyFile(directory);
    renewal = readRenewKeyFile(directory);
  } catch {
    return;
  }
  if (!file || (renewal && renewal.keyId !== file.keyId)) return;
  // D-1311 : clé tenue en mémoire par l'espace que l'on quitte ; elle part avec lui, seul le mot de passe compte.
  const goes = leaving.includes(file.keyId) && !keys.remembered(file.keyId);
  if (goes && file.password) {
    if (password === undefined) throw workspacePasswordNeededError(directory, 'needed', recoverySheetOf(file));
    if (!openKeyFile(file, password)) throw workspacePasswordNeededError(directory, 'wrong', recoverySheetOf(file));
    return;
  }
  resolveWorkspaceKey(file, keys, directory, password);
}

export { DAMAGED_DATABASE_MESSAGE };

/** Avant une mise à jour, le contrôle des fichiers rend la main au moins à ce rythme, entre deux fichiers. */
const INSPECT_SLICE_MS = 40;

/** Absent, ou présent avec un autre contenu : la mise à jour peut se faire sans lui. Un lien ou un accès refusé se règle d'abord. */
const canLeaveOut = (problems: readonly FileProblem[]): boolean => problems.every((p) => p.problem === 'missing' || p.problem === 'altered');

/**
 * Espace à mettre à jour alors que des pièces conservées sont absentes ou abîmées : la sauvegarde de sécurité qui précède la
 * mise à jour est impossible sans les enregistrer comme bonnes. Rien n'est modifié ; les pièces sont nommées.
 */
/** Empreinte de la liste des fichiers en défaut, quel que soit leur ordre : l'accord de la personne ne vaut que pour cette liste. */
const listSha256 = (problems: readonly FileProblem[]): string => sha256(JSON.stringify(problems.map((p) => [p.table, p.path, p.sha256, p.problem].join('\n')).sort()));

function damagedBeforeUpdateError(problems: readonly FileProblem[]): PosError {
  const names = [...new Set(problems.map((p) => expectedFileName(p.path.startsWith(DOCUMENTS_FILES_PREFIX) ? p.path.slice(DOCUMENTS_FILES_PREFIX.length) : p.path)))];
  const shown = names.slice(0, 3).map((n) => `« ${n} »`).join(', ') + (names.length > 3 ? ` et ${names.length - 3} autre${names.length - 3 > 1 ? 's' : ''}` : '');
  return new PosError(
    'WORKSPACE_INVALID',
    `Cette version du logiciel doit mettre à jour l’Espace de travail, après une sauvegarde de sécurité complète. Or ${names.length > 1 ? 'des fichiers conservés sont absents ou modifiés' : 'un fichier conservé est absent ou modifié'} : ${shown}. L’Espace de travail n’a pas été modifié. Remettez le fichier d’origine à sa place dans le dossier de l’Espace de travail (par exemple depuis la quarantaine de l’antivirus)${canLeaveOut(problems) ? ', ou faites la mise à jour sans lui' : ', ou rendez-le lisible'}, ou restaurez une sauvegarde.`,
    { integrity: 'damaged_before_update', canLeave: canLeaveOut(problems), files: problems.slice(0, 20).map((p) => ({ path: p.path, problem: p.problem })), count: new Set(problems.map((p) => p.path)).size, list: listSha256(problems) },
  );
}

/** Nom lisible d'un fichier de document manquant : sans identifiant de document ni préfixe de version interne (`v<N>-`). */
export function expectedFileName(relative: string): string {
  const parts = relative.split('/');
  const name = parts[parts.length - 1] ?? relative;
  return parts[parts.length - 2] === 'versions' ? name.replace(/^v\d+-/, '') : name;
}

/**
 * Dossier des documents proposé à l'ouverture (P4D) : rend le dossier retenu, ou `null` si l'espace contient déjà ses fichiers
 * (proposition ignorée, rien à régler). Garde-fou : « fichier de document absent » ne distingue pas « dossier partagé non
 * réglé » de « fichiers perdus » ; le dossier doit donc contenir réellement le fichier manquant relevé, sinon refus.
 */
async function acceptProposedDocumentsFolder(db: Db, directory: string, proposed: string): Promise<string | null> {
  // Premier fichier de document absent relevé : le dossier proposé doit le contenir (les autres écarts vont dans « Fichiers à vérifier »).
  const first = inspectFilesOnDisk(db, directory).problems.find((p) => p.problem === 'missing' && p.path.startsWith(DOCUMENTS_FILES_PREFIX));
  if (!first) return null;
  const missing = first.path;
  const folder = await checkNewStationFolder(proposed, directory);
  if (!(await folderHoldsDocument(folder, missing))) {
    throw new PosError('VALIDATION', `Ce dossier ne contient pas les documents de cet Espace de travail (fichier attendu : ${expectedFileName(missing.slice(DOCUMENTS_FILES_PREFIX.length))}). Choisissez le dossier partagé où ils sont rangés. Rien n’a été réglé.`, { folder });
  }
  return folder;
}

export { MANIFEST_FILE };
