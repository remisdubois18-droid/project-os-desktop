/**
 * Création et ouverture d'espaces de travail (UC-02). Un espace invalide, verrouillé ou trop
 * récent est refusé sans être modifié.
 */
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readSync, rmSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { Actor, WorkspaceInfo } from '../../core/contracts/entities';
import { newId } from '../../core/domain/ids';
import { migrate, pendingMigrations, type ModuleMigrations } from '../db/migrations';
import { encryptPlainDatabase, isPlainDatabaseHeader, SqliteDb, type Db } from '../db/sqlite';
import type { SecretStore } from '../app/secrets';
import type { BackendModule, BeforeMigrateStep } from '../modules/types';
import { ACL_MARKER_FILE, aclJournalAction, aclStatusMessage, hardenDirectory } from '../util/acl';
import { TEMP_SUFFIX, writeFileAtomic } from '../util/files';
import { explainWorkspaceFsFailure } from './fs-failure';
import { WorkspaceLock, type LockTakeOver } from './lock';
import { DOCUMENTS_FILES_PREFIX, attachDocumentsFolder, documentsRangedOutside, fileProblemError, inspectFilesOnDisk, requireDataIntegrity, setDamagedFiles, type FileProblem } from './integrity';
import { isNetworkDirectory } from './network';
import {
  MANIFEST_FILE,
  WORKSPACE_FORMAT,
  WORKSPACE_FORMAT_VERSION,
  readManifest,
  workspacePaths,
  type WorkspaceManifest,
} from './layout';
import { WorkspaceSession, type Clock } from './session';
import { checkNewStationFolder, folderHoldsDocument } from './station-folder';
import { KEY_FILE, keepWorkspaceKey, newWorkspaceKey, readKeyFile, resolveWorkspaceKey, workspacePasswordNeededError, writeKeyFile, type StationKeyStore } from './keys';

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
}

export const openingCancelledError = () =>
  new PosError('CANCELLED', 'Ouverture annulée à votre demande : l’espace n’a pas été modifié.', { cancelled: true });

export interface ManagerOptions {
  appVersion: string;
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
  /** Dossier des documents réglé sur ce poste pour l'espace d'identifiant donné (P4B) ; `null` : documents dans l'espace. */
  documentsFolderOf?: (workspaceId: string) => string | null;
  /** Écrit le dossier des documents de ce poste pour l'espace (P4D) ; appelé seulement après une ouverture réussie. */
  storeDocumentsFolder?: (workspaceId: string, folder: string) => void;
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
  };
}

/** Vrai si la base `path` existe et est en clair (espace créé avant le chiffrement, ou conversion interrompue). */
function plainDatabase(path: string): boolean {
  // Pas un fichier ordinaire lisible (absent, dossier, accès refusé) : l'ouverture par SQLite dira pourquoi, expliqué (EC-60).
  let fd: number;
  try {
    if (!statSync(path).isFile()) return false;
    fd = openSync(path, 'r');
  } catch {
    return false;
  }
  try {
    const head = Buffer.alloc(16);
    return readSync(fd, head, 0, 16, 0) === 16 && isPlainDatabaseHeader(head);
  } finally {
    closeSync(fd);
  }
}

/** Même phrase que l'écran d'accueil (`FULL_PATH_NEEDED`) : un dossier relatif se lirait depuis le dossier de travail du processus. */
const FULL_PATH_NEEDED = 'Indiquez le chemin complet du dossier, depuis la racine du disque (ou utilisez « Parcourir… »).';
export function requireFullPath(directory: string): string {
  if (!isAbsolute(directory)) throw new PosError('VALIDATION', FULL_PATH_NEEDED);
  return directory;
}

export class WorkspaceManager {
  constructor(private readonly opts: ManagerOptions) {}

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

  private startSession(db: Db, directory: string, actor: Actor, lock: WorkspaceLock): WorkspaceSession {
    const session = new WorkspaceSession({
      db,
      info: workspaceInfo(db, directory),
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
      itemTransitionHooks: new Map(this.opts.modules.flatMap((m) => (m.afterItemTransition ? [[m.id, m.afterItemTransition.bind(m)] as const] : []))),
      projectCreateHooks: new Map(this.opts.modules.flatMap((m) => (m.afterProjectCreate ? [[m.id, m.afterProjectCreate.bind(m)] as const] : []))),
      ...(this.opts.clock ? { clock: this.opts.clock } : {}),
    });
    session.methods.installBuiltins();
    for (const m of this.opts.modules) m.onSessionOpen?.(session);
    return session;
  }

  /**
   * Crée un espace chiffré (D-315). `password` : mot de passe de l'espace, qui permet de le rouvrir sur un autre poste
   * (l'interface l'exige) ; `null` : clé gardée sur ce poste seulement, jusqu'au choix d'un mot de passe.
   */
  create(directoryInput: string, name: string, actor: Actor, password: string | null = null, rememberOnStation = false): WorkspaceSession {
    const directory = resolve(requireFullPath(directoryInput));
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
      if (existsSync(paths.manifest)) throw new PosError('WORKSPACE_EXISTS', 'Un espace de travail existe déjà dans ce dossier.', { directory });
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
      lock = WorkspaceLock.acquire(paths.lock, this.opts.appVersion, now, { user: actor.name });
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
      writeFileAtomic(paths.manifest, JSON.stringify(manifest, null, 2), { failure: 'Le manifeste de l’espace n’a pas pu être écrit : l’espace n’a pas été créé.' });
      chmodSync(paths.manifest, 0o600);
      manifestWritten = true;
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
        // Marqueur de durcissement posé par cette tentative (CH-102) : il ferait échouer l'essai suivant
        // (« dossier pas vide ») — retiré comme tout ce que la tentative a laissé.
        rmSync(join(directory, ACL_MARKER_FILE), { force: true });
      }
      throw e;
    }
  }

  /**
   * Ouvre un espace existant. Asynchrone (EC-25, réponse A-9) : si des migrations sont en attente, les crochets
   * `beforeMigrate` (sauvegarde de sécurité) sont attendus avec progression et annulation, avant toute modification.
   */
  async open(directoryInput: string, actor: Actor, opts: OpenOptions = {}): Promise<WorkspaceSession> {
    const directory = resolve(requireFullPath(directoryInput));
    const paths = workspacePaths(directory);
    let manifest: ReturnType<typeof readManifest>;
    let lock: WorkspaceLock;
    try {
      manifest = readManifest(directory);
      lock = WorkspaceLock.acquire(paths.lock, this.opts.appVersion, this.now(), {
        user: actor.name,
        ...(opts.takeOverLock ? { takeOver: opts.takeOverLock } : {}),
      });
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
    try {
      // Clé de l'espace (D-315) : gardée sur ce poste, sinon ouverte par le mot de passe saisi, sinon refus
      // `WORKSPACE_KEY_NEEDED` (rien n'est modifié). Un espace créé avant le chiffrement est chiffré ici, une fois.
      const keyFile = readKeyFile(directory);
      let key: Uint8Array;
      let keepKey = false;
      if (keyFile) {
        const resolved = resolveWorkspaceKey(keyFile, this.opts.keys, directory, opts.password);
        key = resolved.key;
        keepKey = resolved.keep;
      } else {
        if (!plainDatabase(paths.db)) {
          throw new PosError('WORKSPACE_INVALID', 'Le fichier de clé de l’espace (project-os-key.json) est absent : sa base chiffrée ne peut pas être ouverte. Restaurez une sauvegarde de l’espace.', { directory });
        }
        const sealed = newWorkspaceKey(this.opts.keys, this.now(), null);
        writeKeyFile(directory, sealed.file);
        key = sealed.key;
      }
      // Base encore en clair (espace antérieur, ou conversion interrompue après l'écriture du fichier de clé) : chiffrée en place.
      if (plainDatabase(paths.db)) {
        encryptPlainDatabase(paths.db, key);
        encryptedNow = true;
      }
      try {
        db = new SqliteDb(paths.db, { key });
        const check = db.get<{ quick_check: string }>('PRAGMA quick_check');
        if (check?.quick_check !== 'ok') throw new Error(check?.quick_check ?? 'contrôle impossible');
        // Clé ouverte par le mot de passe : gardée maintenant qu'elle ouvre la base, écrite sur ce poste seulement si la
        // case « Se souvenir sur ce poste » est cochée (sinon en mémoire jusqu'à la fermeture de l'espace).
        if (keepKey && keyFile) {
          keepWorkspaceKey(this.opts.keys, keyFile, key, opts.rememberOnStation === true);
          if (!this.opts.keys.remembered(keyFile.keyId)) heldKeyId = keyFile.keyId;
        }
      } catch (e) {
        if (PosError.is(e)) throw e;
        // Clé de ce `keyId` (gardée ou ouverte par le mot de passe) qui n'ouvre pas la base : les identifiants de clé sont
        // tirés au hasard et une clé n'est jamais remplacée sous le même identifiant ; la base est donc endommagée ou
        // remplacée par celle d'un autre espace (WORKSPACE_INVALID ci-dessous).
        // Base impossible à ouvrir par le système (chemin trop long, accès refusé) : expliqué (EC-60, revue MC66-CO-1) ;
        // une base lue mais endommagée reste `WORKSPACE_INVALID`.
        const explained = explainWorkspaceFsFailure(e, directory, 'ouvert');
        if (explained !== e) throw explained;
        throw new PosError('WORKSPACE_INVALID', DAMAGED_DATABASE_MESSAGE, {
          directory,
          message: e instanceof Error ? e.message : String(e),
        });
      }
      requireDataIntegrity(db);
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
      // D-372 (DATA-N01) : un fichier conservé absent ou modifié ne ferme plus l'espace ; il est signalé dans « Fichiers à
      // vérifier ». Seul cas encore refusé : un document absent d'un espace qui range ses documents dans un dossier partagé
      // (Journal) non réglé sur ce poste (P4D) ; l'accueil propose alors ce dossier, ou d'ouvrir sans ces documents.
      const inspected = inspectFilesOnDisk(db, directory, documentsFolder !== null, true);
      const missingDocument = inspected.problems.find((p) => p.problem === 'missing' && p.path.startsWith(DOCUMENTS_FILES_PREFIX));
      if (missingDocument && documentsFolder === null && !opts.withoutMissingDocuments && documentsRangedOutside(db)) throw fileProblemError(missingDocument);
      setDamagedFiles(db, inspected.problems);
      const pending = pendingMigrations(db, this.migrations());
      // Mise à jour de l'espace : elle exige une sauvegarde de sécurité complète, qui ne garde jamais une pièce abîmée comme
      // bonne. Refus net, avec les pièces nommées et quoi faire, avant toute sauvegarde ou modification (relecture D-372).
      const blocking = inspected.problems.filter((p) => p.table !== 'card_files' && p.table !== 'meeting_attachments');
      if (pending.length > 0 && blocking.length > 0) throw damagedBeforeUpdateError(blocking);
      if (pending.length > 0) {
        const report = (step: BeforeMigrateStep, cancellable = true) => opts.onProgress?.({ ...step, cancellable });
        report({ phase: 'Préparation de la mise à jour de l’espace', detail: null, doneBytes: 0, totalBytes: 0, currentEntry: null });
        for (const m of this.opts.modules) {
          if (!m.beforeMigrate) continue;
          if (opts.signal?.aborted) throw openingCancelledError();
          await m.beforeMigrate({
            directory,
            db,
            pending,
            appVersion: this.opts.appVersion,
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
            phase: 'Mise à jour de l’espace',
            detail: pending.length > 1 ? `${pending.length} évolutions de la structure des données` : '1 évolution de la structure des données',
            doneBytes: 0,
            totalBytes: 0,
            currentEntry: null,
          },
          false,
        );
      }
      migrate(db, this.migrations(), this.opts.appVersion, this.now());
      const meta = readMeta(db);
      if (meta.id !== manifest.id) {
        throw new PosError('WORKSPACE_INVALID', 'Le manifeste et la base de données ne correspondent pas au même espace.', { directory });
      }
      const database = db;
      database.transaction(() => this.upsertActor(database, actor));
      const session = this.startSession(db, directory, actor, lock);
      if (proposedFolder !== null) {
        try {
          this.opts.storeDocumentsFolder?.(manifest.id, proposedFolder);
        } catch (e) {
          session.close();
          throw e;
        }
      }
      if (encryptedNow) {
        session.tx(() =>
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'encrypted',
            data: { summary: 'Base de l’espace chiffrée sur ce poste (elle était en clair) ; mot de passe de l’espace à choisir dans les réglages (Coffre à mots de passe)' },
          }),
        );
      }
      const aclAction = aclJournalAction(acl);
      if (aclAction) {
        session.tx(() =>
          session.record({ projectId: null, entityKind: 'workspace', entityId: session.info.id, action: aclAction, data: { summary: aclStatusMessage(directory, acl) } }),
        );
      }
      const previous = lock.takenOver;
      if (previous) {
        // Reprise d'un espace ouvert sur un autre poste, confirmée par l'utilisateur (EC-24) : tracée.
        session.tx(() =>
          session.record({
            projectId: null,
            entityKind: 'workspace',
            entityId: session.info.id,
            action: 'lock_taken_over',
            data: {
              previousHost: previous.host,
              previousUser: previous.user ?? null,
              previousSince: previous.since,
              summary: `Espace repris sur ce poste après confirmation : il était ouvert sur le poste « ${previous.host} »${previous.user ? ` par « ${previous.user} »` : ''}`,
            },
          }),
        );
      }
      return session;
    } catch (e) {
      db?.close();
      lock.release();
      if (heldKeyId) this.opts.keys.release(heldKeyId);
      // Base lisible mais première écriture refusée par le système (journal SQLite au-delà de la borne d'un chemin
      // Windows, recette du 2026-10-05 sur eef4ffcf, W2 à 238 caractères) : expliqué, jamais une erreur interne.
      throw explainWorkspaceFsFailure(e, directory, 'ouvert');
    }
  }
}

/**
 * Base réellement endommagée (D-372, point 5) : refus maintenu, avec la marche à suivre. Texte vérifié par les essais.
 */
export const DAMAGED_DATABASE_MESSAGE =
  'La base de données de l’espace est endommagée ou illisible. Ne modifiez pas le dossier de l’espace : faites-en d’abord une copie complète, puis restaurez votre dernière sauvegarde (« Restaurer une sauvegarde » sur l’accueil). La copie garde les données d’origine si une récupération est tentée plus tard.';

/**
 * Espace à mettre à jour alors que des pièces conservées sont absentes ou abîmées : la sauvegarde de sécurité qui précède la
 * mise à jour est impossible sans les enregistrer comme bonnes. Rien n'est modifié ; les pièces sont nommées.
 */
function damagedBeforeUpdateError(problems: readonly FileProblem[]): PosError {
  const names = [...new Set(problems.map((p) => expectedFileName(p.path.startsWith(DOCUMENTS_FILES_PREFIX) ? p.path.slice(DOCUMENTS_FILES_PREFIX.length) : p.path)))];
  const shown = names.slice(0, 3).map((n) => `« ${n} »`).join(', ') + (names.length > 3 ? ` et ${names.length - 3} autre${names.length - 3 > 1 ? 's' : ''}` : '');
  return new PosError(
    'WORKSPACE_INVALID',
    `Cette version du logiciel doit mettre à jour l’espace, après une sauvegarde de sécurité complète. Or ${names.length > 1 ? 'des fichiers conservés sont absents ou modifiés' : 'un fichier conservé est absent ou modifié'} : ${shown}. L’espace n’a pas été modifié. Remettez le fichier d’origine à sa place dans le dossier de l’espace (par exemple depuis la quarantaine de l’antivirus), ou rouvrez l’espace avec la version précédente du logiciel pour le remplacer par « Fichiers à vérifier », ou restaurez une sauvegarde.`,
    { integrity: 'damaged_before_update', files: problems.slice(0, 20).map((p) => ({ path: p.path, problem: p.problem })), count: problems.length },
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
  if (!folderHoldsDocument(folder, missing)) {
    throw new PosError('VALIDATION', `Ce dossier ne contient pas les documents de cet espace (fichier attendu : ${expectedFileName(missing.slice(DOCUMENTS_FILES_PREFIX.length))}). Choisissez le dossier partagé où ils sont rangés. Rien n’a été réglé.`, { folder });
  }
  return folder;
}

export { MANIFEST_FILE };
