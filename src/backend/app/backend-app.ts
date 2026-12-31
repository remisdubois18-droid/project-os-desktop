/**
 * Application backend : réglages du poste, espace courant, dispatcher d'API et notifications.
 * Indépendante d'Electron : le processus principal l'instancie, les tests aussi.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ApiMethod, ApiParams, ApiResponse, ApiResult } from '../../core/contracts/api';
import type { InvokeOptions } from '../../core/contracts/bridge';
import { PosError, type PosErrorData } from '../../core/contracts/errors';
import { BatchGate } from './batch-gate';
import type { Actor, AppBuild, AppInfo, ChangeNotice, RecentWorkspace, WorkspaceInfo, WorkspaceOpening } from '../../core/contracts/entities';
import { newId } from '../../core/domain/ids';
import { ApiDispatcher, toErrorData } from '../api/dispatcher';
import { BACKEND_MODULES } from '../modules/registry';
import { WorkspaceContentStore } from '../content-store/store';
import type { BackendModule, FilesPort, HandlerTable, ModuleContext } from '../modules/types';
import { DB_FILE, MANIFEST_FILE } from '../workspace/layout';
import { requireFullPath, WorkspaceManager, workspaceInfo, type OpeningStep } from '../workspace/manager';
import { stationIdIn } from '../workspace/lock';
import type { Clock, WorkspaceSession } from '../workspace/session';
import type { LockTakeOver } from '../workspace/lock';
import { ExistingFilesSeal } from '../workspace/seal-existing';
import { VERIFIED_FILES_FILE, VerifiedFiles } from '../workspace/file-checks';
import { AppSettingsStore, MAX_RECENT } from './settings';
import { MemorySecretStore, scopedSecrets, type SecretStore } from './secrets';

/**
 * Exceptions nominatives à l'isolement des secrets par module (revue NOUVEAU-KLMN-10). SM-35 (ADR-0030, Demande D1 de la fiche, à ratifier
 * par ORCH) : le module du Studio signe un fichier de méthode avec **la même clé du poste** que le fichier de projet, qui vit sous
 * `projectfile/…` : cette seule clé lui est ouverte, par les fonctions de F1B (`ensureOwnSigner`), sans second mécanisme. De même pour la
 * copie d'un projet déposée dans son dossier (`projectcopy`, D-485).
 */
export const SHARED_SECRET_KEYS: Readonly<Record<string, readonly string[]>> = { studio: ['projectfile/signing-key'], projectcopy: ['projectfile/signing-key'] };
import { createVaultHandlers, type VaultManager } from './vault';
import { MicrophoneGate, scopedMediaGate } from './media-gate';
import { LOCK_CALM_WAIT_MS, lockedError, type LockOutcome, type LockReadiness, type LockReason } from './workspace-lock';
import { markAiPrint } from '../workspace/ai-mark';
import { scopedPrintPort, type HtmlPrinter } from './print-gate';
import { stationProjectFolders, storeStationFolder } from '../workspace/station-folder';
import { openKeyFile, readKeyFile, rewrapKeyFile, StationKeyStore, writeKeyFile, type KeyCipher, type WorkspaceKeyFile } from '../workspace/keys';
import { recoveryReference, requireSameRecovery, sealRecoveryFor, storeRecoveryReference } from '../workspace/recovery-file';
import { readRecoveryKey, type RecoverySecret } from '../workspace/recovery-key';
import { WorkspaceRecovery } from './recovery';
import { passwordKeptError, readRenewKeyFile, renewWorkspaceKey } from '../workspace/key-renewal';
import { projectKeysOf } from '../workspace/project-keys';
import { attemptsDelayedMessage, attemptsKey, PasswordAttempts } from '../workspace/password-attempts';
import { readManifest } from '../workspace/layout';
import { SqliteDb, type Db } from '../db/sqlite';
import type { NameStatus, StationMounts } from '../../core/contracts/api/core';
import { attachMountPort, type MountPlace } from '../workspace/mount-port';
import { contentsKeyOf } from '../workspace/contents-key';
import { MountPermits } from './mount-permits';
import { memberNameKey } from '../../core/team/names';
import { NO_TEAM_WHO, TEAM_WHO_SERVICE, type TeamWho } from '../../core/team/who';
import { MIXED_SCRIPTS_PHRASE, mixesConfusableScripts } from '../../core/domain/workcal-resolve';
import { NAME_MAX, NAME_PHRASES, NO_NAME, appendNameHistory, confirmLock, decideNameChange, nameStatusOf } from '../../core/domain/session-name';

export interface BackendAppOptions {
  settingsDir: string;
  appName: string;
  appVersion: string;
  /** Construction d'où vient l'application (OPS-N01) ; absente : `null` (essais). */
  appBuild?: AppBuild | null;
  platform: string;
  desktop: boolean;
  /** Dossier proposé par défaut pour les nouveaux espaces (ex. Documents/Project OS). */
  defaultWorkspacesDir: string;
  /** Nom proposé pour le profil local lors du premier lancement. */
  defaultUserName: string;
  modules?: BackendModule[];
  clock?: Clock;
  /**
   * Coffre à mots de passe du poste (`secrets.ts`) : le processus principal fournit un coffre chiffré ; sans lui (tests,
   * environnement sans poste), un coffre en mémoire, non persistant. Jamais conservé sur l'application : chaque module
   * n'en reçoit que sa vue (`ModuleContext.secrets`). Ignoré quand `vault` est fourni (le gestionnaire délègue déjà
   * au coffre actif : trousseau OS, applicatif ou clair accepté).
   */
  secrets?: SecretStore;
  /**
   * Gestionnaire du coffre du poste (CH-87, `app/vault.ts`) : quand il est fourni, c'est son coffre
   * **délégué** qui sert les vues des modules — le changement de coffre en session les suit — et son
   * état alimente `BeforeMigrateInput.vault` (repli en clair des sauvegardes seulement sous acceptation
   * tracée). Ses opérations sont exposées par `vault.*` (le processus principal l'instancie avec le
   * coffre `safeStorage` comme trousseau OS ; les tests peuvent l'instancier avec un coffre en mémoire).
   */
  vault?: VaultManager;
  /**
   * Imprimeur en PDF du processus principal (`src/main/print-host.ts`, demande L-17) ; sans lui (essais, assistant hors
   * ligne), `ctx.print` répond `UNSUPPORTED`. Jamais conservé sur l'application : seuls les modules admis par
   * `PRINT_MODULES` (`documents`, `finance` depuis BAO-8 D1, D-267, `analyses` et `reports` depuis D-274) l'atteignent, par `ModuleContext.print`.
   */
  printer?: HtmlPrinter;
  /**
   * Chiffrement du système pour les clés des espaces gardées sur ce poste (D-315) : le processus principal passe
   * `safeStorage` (protection des données de Windows, trousseau macOS, libsecret). Absent (essais) ou indisponible
   * (Linux sans trousseau) : clés gardées sans protection supplémentaire, ce que `workspace.keyStatus` dit.
   */
  keyCipher?: KeyCipher | null;
  /**
   * Harnais d'essai seulement (D-396, constat SEC-N10) : permet « Se souvenir sur ce poste » sur un poste qui ne sait pas
   * protéger la clé (Linux sans trousseau des essais). Le produit ne le passe jamais (aiguillage de développement ignoré en
   * empaqueté) : sans protection du système, la clé d'un espace à mot de passe n'est pas gardée sur le poste.
   */
  rememberWithoutProtection?: boolean;
}

const INVALID_FILENAME = /[<>:"/\\|?*\u0000-\u001f]/g;

/** Intervalle minimal entre deux annonces de progression d'une ouverture (hors changement d'étape). */
const OPENING_EMIT_INTERVAL_MS = 100;

/** Ouverture d'espace en cours (EC-25) : une seule à la fois ; `step` n'est connu que si l'espace est mis à jour. */
interface Opening {
  directory: string;
  startedAt: string;
  controller: AbortController;
  step: OpeningStep | null;
  lastEmit: number;
  /** Résolue quand l'ouverture est finie (réussie, échouée ou annulée) et l'espace rattaché le cas échéant. */
  settled: Promise<void>;
}

export function sanitizeFileName(name: string): string {
  return name.replace(INVALID_FILENAME, ' ').replace(/\s+/g, ' ').trim().replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80);
}

/** V-02 : espace repris ailleurs entre la bascule du renouvellement de la clé et son inscription au Journal. */
const RENEWED_THEN_LOST_MESSAGE =
  'Le mot de passe de l’Espace de travail a bien été changé : seul le nouveau l’ouvre désormais. Mais un autre poste, ou une autre fenêtre du logiciel, vient de le reprendre. Plus rien n’est enregistré ici, et ce changement n’est pas inscrit au Journal. Choisissez « Changer d’Espace de travail », et donnez le nouveau mot de passe à la personne qui l’a repris.';

/** D-1283 : mot de passe changé pour de bon, sans que la base ait pu l'inscrire (disque plein) : dire l'inverse enfermerait la personne dehors. */
const PASSWORD_CHANGED_UNRECORDED =
  'Le mot de passe de l’Espace de travail a bien été changé : seul le nouveau l’ouvre désormais. Mais ce changement n’a pas pu être inscrit au Journal. Vérifiez la place libre sur le disque avant de continuer.';

export class BackendApp {
  readonly settings: AppSettingsStore;
  /** Disques montés sans lettre autorisés sur ce poste et mémoire des refus récents (D233-DISQUE-SANS-LETTRE). */
  private readonly mountPermits: MountPermits;
  /**
   * Répartiteur d'API, **privé** (SEC-D1, D-46) : le reste du produit passe par `invoke`, `call`, `registerHandlers`.
   * `private` TypeScript (pas `#`) : l'essai
   * d'enregistrements (zone M) lit encore le champ par conversion de type.
   */
  private readonly dispatcher = new ApiDispatcher();
  /** Lot atomique de l'écran (audit du 2026-12-11, DATA-01, D-314) : porte des appels de `invoke`. */
  private readonly batches = new BatchGate(() => this.requireSession());
  /** Options de lancement, **sans** le coffre des secrets ni le gestionnaire du coffre (jamais conservés, voir le constructeur). */
  readonly opts: Omit<BackendAppOptions, 'secrets' | 'printer' | 'vault'>;
  /**
   * Accès de l'interface au micro (P3-3) : armé seulement par le module `recordings` pendant une capture ; consulté par
   * les gestionnaires de permissions du processus principal (`allows`).
   */
  readonly microphone = new MicrophoneGate();
  readonly modules: BackendModule[];
  private readonly manager: WorkspaceManager;
  private readonly contexts: ReadonlyMap<BackendModule, ModuleContext>;
  private session: WorkspaceSession | null = null;
  private unsubscribeSession: (() => void) | null = null;
  private readonly changeListeners = new Set<(n: ChangeNotice[]) => void>();
  private readonly workspaceListeners = new Set<(w: WorkspaceInfo | null) => void>();
  private readonly openingListeners = new Set<(o: WorkspaceOpening | null) => void>();
  private startup: { lastWorkspace: string | null; reopenError: PosErrorData | null } = { lastWorkspace: null, reopenError: null };
  private opening: Opening | null = null;
  /** Réouverture du démarrage annoncée (`prepareReopen`) et pas encore terminée (revue NOUVEAU-C-5). */
  private reopening = false;
  /** Magasin des contenus de chaque session rattachée (C5, K-21) : une instance par session, construite au rattachement. */
  private readonly contentStores = new WeakMap<Db, WorkspaceContentStore>();
  /**
   * Événements du coffre survenus sans espace ouvert (acceptation du risque sur l'accueil, CH-87) :
   * inscrits au journal du premier espace ouvert ensuite — la trace du risque existe là où il s'applique.
   */
  private pendingVaultEvents: { action: string; data?: Record<string, unknown> }[] = [];
  /** Gestionnaire du coffre du poste (CH-87) : gardé pour verrouiller le coffre applicatif à l'arrêt. */
  private readonly vault: VaultManager | null;
  /**
   * `ModuleContext.files` (C5, K-21) : port délégué, le même pour tous les modules ; chaque appel agit sur le magasin de
   * l'espace ouvert **au moment de l'appel** (`WORKSPACE_NOT_OPEN` sans espace ouvert, y compris dans `onSessionOpen`,
   * appelé avant le rattachement). Un dépôt ou une écriture en cours garde le magasin de son début.
   */
  private readonly filesPort: FilesPort = {
    stage: async (absolutePath, opts) => this.contentStore().stage(absolutePath, opts),
    has: (ref) => this.contentStore().has(ref),
    materialize: async (ref, relativePath, opts) => this.contentStore().materialize(ref, relativePath, opts),
    lend: async (ref, use) => this.contentStore().lend(ref, use),
  };

  constructor(options: BackendAppOptions) {
    const { secrets, printer, vault, keyCipher, ...opts } = options;
    this.opts = opts;
    this.keys = new StationKeyStore(opts.settingsDir, keyCipher ?? null);
    this.vault = vault ?? null;
    this.settings = new AppSettingsStore(opts.settingsDir);
    this.mountPermits = new MountPermits(this.settings, () => ((opts.clock ? opts.clock() : new Date()).toISOString()));
    this.modules = opts.modules ?? BACKEND_MODULES;
    // Coffre complet gardé dans cette seule fermeture : aucun champ ni aucune API ne l'expose ; chaque module reçoit son
    // propre contexte avec une vue limitée à ses clés `<id>/…` (revue du moment A du 2026-09-28, NOUVEAU-KLMN-10).
    // CH-87 : le gestionnaire du coffre délègue au coffre actif (OS ou applicatif, jamais de clair, D-325) — les
    // vues des modules suivent un changement de coffre en session sans recâblage.
    const store = vault ? vault.store : (secrets ?? new MemorySecretStore());
    this.manager = new WorkspaceManager({
      appVersion: opts.appVersion,
      // FDP-15 : identifiant de ce poste dans les verrous d'espace, à la place du nom de l'ordinateur.
      stationId: stationIdIn(opts.settingsDir),
      keys: this.keys,
      modules: this.modules,
      // SEC-01 : le crochet `beforeMigrate` reçoit la même vue scopée que le contexte du module
      // (clé des sauvegardes automatiques dans le coffre du poste).
      secretsForModule: (moduleId) => scopedSecrets(store, moduleId),
      // CH-87 : et l'état du coffre au moment de l'appel (jamais de repli en clair, D-325 ; coffre
      // verrouillé → erreur dédiée, déverrouillage paresseux).
      ...(vault ? { vaultInfo: () => vault.state() } : {}),
      documentsFolderOf: (workspaceId) => this.settings.get().documentsFolders[workspaceId] ?? null,
      storeDocumentsFolder: (workspaceId, folder) => storeStationFolder(this.settings, workspaceId, folder),
      acceptedProjectFolders: (workspaceId) => stationProjectFolders(this.settings, workspaceId),
      contentsOf: (directory, db) => {
        const store = new WorkspaceContentStore(directory, () => contentsKeyOf(db), this.modules);
        this.contentStores.set(db, store);
        return store;
      },
      verifiedFiles: new VerifiedFiles(join(opts.settingsDir, VERIFIED_FILES_FILE)),
      ...(opts.clock ? { clock: opts.clock } : {}),
    });
    const contexts = (this.contexts = new Map<BackendModule, ModuleContext>(
      this.modules.map((m) => [
        m,
        {
          app: this,
          requireSession: () => this.requireSession(),
          secrets: scopedSecrets(store, m.id, SHARED_SECRET_KEYS[m.id] ?? []),
          media: scopedMediaGate(this.microphone, m.id),
          files: this.filesPort,
          print: scopedPrintPort(printer ?? null, m.id, (html, pdf) => (this.session ? markAiPrint(this.session, html, pdf) : pdf)),
        },
      ]),
    ));
    // Coffre du poste (CH-87) : ses opérations appartiennent à l'application, pas à un module ; elles
    // ne rendent que l'état du coffre (aucune valeur de secret ne traverse l'API).
    this.dispatcher.register({
      'batch.begin': () => this.batches.begin(),
      'batch.commit': (p: { id: string }) => this.batches.commit(p.id),
      'batch.abort': (p: { id: string }) => this.batches.abort(p.id),
    } as HandlerTable);
    if (vault) this.dispatcher.register(createVaultHandlers(vault, (action, data) => this.recordVaultEvent(action, data)));
    for (const m of this.modules) if (m.createHandlers) this.dispatcher.register(m.createHandlers(contexts.get(m)!), { module: m.id });
    this.dispatcher.setGuards(this.modules.flatMap((m) => (m.guardApi ? [m.guardApi(contexts.get(m)!)] : [])));
  }

  /* ------------------------------------------------------------ API */

  /** Ajoute ou remplace des gestionnaires (ex. capacités du shell desktop). */
  registerHandlers(table: HandlerTable, opts: { override?: boolean } = {}): void {
    this.dispatcher.register(table, opts);
  }

  /**
   * Appel de l'écran (pont IPC). Passe par la porte du lot atomique (D-314) : marqué d'un lot, il y écrit ; sinon il
   * attend la fin d'un lot ouvert. Les appels internes (`call`, gestionnaires, minuteries) ne passent pas par la porte.
   */
  invoke(method: string, params?: unknown, options?: InvokeOptions): Promise<ApiResponse> {
    return this.batches.run(method, options?.batch, () => this.dispatcher.invoke(method, params));
  }

  /** Écran rechargé ou disparu (processus principal) : annule le lot atomique ouvert, s'il y en a un (D-314). */
  abortOpenBatch(): void {
    this.batches.reset();
  }

  /** Appel typé : retourne le résultat ou lève une `PosError` (tests, intégrations). */
  async call<M extends ApiMethod>(method: M, ...args: undefined extends ApiParams<M> ? [params?: ApiParams<M>] : [params: ApiParams<M>]): Promise<ApiResult<M>> {
    const r = await this.dispatcher.invoke(method, args[0]);
    if (!r.ok) throw new PosError(r.error.code, r.error.message, r.error.details);
    return r.data as ApiResult<M>;
  }

  onChange(listener: (n: ChangeNotice[]) => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  /** Changement d'un réglage du poste, hors de l'espace : les écrans qui le montrent le relisent. */
  announce(notices: ChangeNotice[]): void {
    for (const l of this.changeListeners) l(notices);
  }

  onWorkspaceChanged(listener: (w: WorkspaceInfo | null) => void): () => void {
    this.workspaceListeners.add(listener);
    return () => this.workspaceListeners.delete(listener);
  }

  /** Progression d'une ouverture qui met l'espace à jour (EC-25) ; `null` à la fin, réussie ou non. */
  onWorkspaceOpening(listener: (o: WorkspaceOpening | null) => void): () => void {
    this.openingListeners.add(listener);
    return () => this.openingListeners.delete(listener);
  }

  /* ------------------------------------------------------------ Profil */

  info(): AppInfo {
    return { name: this.opts.appName, version: this.opts.appVersion, platform: this.opts.platform, desktop: this.opts.desktop, build: this.opts.appBuild ?? null };
  }

  profile(): Actor {
    const current = this.settings.get().profile;
    if (current) return current;
    const profile = { id: newId(), name: this.opts.defaultUserName || NO_NAME };
    this.settings.update((s) => {
      s.profile = profile;
    });
    return profile;
  }

  /**
   * Change le nom du profil du poste. Avant la confirmation du nom (au premier geste de partage), le nom se change librement, comme
   * toujours ; ensuite un autre nom n'est accepté qu'une seule fois, et seulement si l'appel dit que l'avertissement « ce sera la seule
   * fois » a été montré (`acknowledged`) ; le même nom ne fait rien et ne consomme rien (règle pure : `core/domain/session-name.ts`).
   * Le verrou protège la traçabilité, pas la sécurité : le fichier de réglages de ce poste reste modifiable à la main.
   */
  updateProfile(name: string, { acknowledged, sharedName }: { acknowledged?: boolean | undefined; sharedName?: boolean | undefined } = {}): Actor {
    const current = this.profile();
    const lock = this.settings.get().profileNameLock;
    const decision = decideNameChange({ lock, current: current.name, requested: name, acknowledged });
    if (decision.kind === 'invalid') throw new PosError('VALIDATION', `Indiquez un nom de 1 à ${NAME_MAX} signes.`);
    if (decision.kind === 'refuse') throw new PosError('IMMUTABLE', NAME_PHRASES[decision.reason], { reason: decision.reason });
    if (decision.kind === 'same') return current;
    if (decision.name !== current.name) {
      if (mixesConfusableScripts(decision.name)) throw new PosError('VALIDATION', MIXED_SCRIPTS_PHRASE);
      if (!sharedName) this.warnSharedName(decision.name);
    }
    const profile = { ...current, name: decision.name };
    const at = new Date().toISOString();
    this.settings.update((s) => {
      s.profile = profile;
      if (decision.kind === 'consume') {
        s.profileNameLock = { confirmedAt: lock!.confirmedAt, changesUsed: 1 };
        s.nameHistory = appendNameHistory(s.nameHistory, { name: decision.name, at });
      }
    });
    if (this.session) this.session.actor = profile;
    if (decision.kind === 'consume') this.traceName('profile.name_changed', 'Nom de session changé', current.name, decision.name, profile.id);
    return profile;
  }

  /** Deux membres peuvent porter le même nom (D-857), mais pas sans le savoir : leurs commentaires et leurs réservations se liront pareil. */
  private warnSharedName(name: string): void {
    const members = this.session?.service<TeamWho>(TEAM_WHO_SERVICE, () => NO_TEAM_WHO).members() ?? [];
    const other = members.find((m) => !m.me && memberNameKey(m.name) === memberNameKey(name));
    if (other) throw new PosError('CONFLICT', `« ${other.name} » est déjà le nom d’un autre membre de votre équipe : vos commentaires et vos réservations se liront comme les siens. Ajoutez une initiale ou votre service, ou gardez ce nom s’il est bien le vôtre.`, { reason: 'shared_name' });
  }

  /** État du nom de session de ce poste : confirmé, verrouillé, noms adoptés depuis la confirmation. */
  nameStatus(): NameStatus {
    const s = this.settings.get();
    return nameStatusOf(this.profile().name, s.profileNameLock, s.nameHistory);
  }

  /** Confirme le nom du profil tel qu'il est (sans saisie) : le verrou « une seule modification » commence ici. Sans effet si déjà confirmé. */
  confirmName(): NameStatus {
    const profile = this.profile();
    if (this.settings.get().profileNameLock === null) {
      const at = new Date().toISOString();
      this.settings.update((s) => {
        s.profileNameLock = confirmLock(s.profileNameLock, at);
        s.nameHistory = appendNameHistory(s.nameHistory, { name: profile.name, at });
      });
      this.traceName('profile.name_confirmed', 'Nom de session confirmé', profile.name, profile.name, profile.id);
    }
    return this.nameStatus();
  }

  /**
   * Trace du nom dans l'historique de l'espace ouvert : texte fixe dans le résumé, les noms dans `changes`. Événement propre au poste
   * (action en `profile.`).
   * Jamais fatale : si l'écriture est refusée ou impossible, `nameHistory` reste la seule trace.
   */
  private traceName(action: string, summary: string, before: string, after: string, profileId: string): void {
    const session = this.session;
    if (!session) return;
    try {
      session.tx(() => session.record({ projectId: null, entityKind: 'profile', entityId: profileId, action, changes: [{ field: 'name', before, after }], data: { summary } }));
    } catch {
      /* la trace est facultative : le changement du poste est déjà fait */
    }
  }

  /* ------------------------------------------------------------ Disques montés sans lettre (D233) */

  /** Refusés récemment (mémoire de session) et autorisés sur ce poste, pour l'espace ouvert. */
  mounts(): StationMounts {
    return this.mountPermits.view(this.requireSession().info.id);
  }

  /** Autorise sur ce poste un dossier refusé de l'espace ouvert (voir `MountPermits.allow`). */
  async allowMount(input: { place: MountPlace; path: string; acknowledged?: boolean | undefined }): Promise<void> {
    await this.mountPermits.allow(this.requireSession(), input);
  }

  /** Retire l'autorisation d'un dossier de l'espace ouvert. */
  forgetMount(input: { place: MountPlace; path: string }): void {
    this.mountPermits.forget(this.requireSession(), input);
  }

  /* ------------------------------------------------------------ Espaces */

  get currentSession(): WorkspaceSession | null {
    return this.session;
  }

  requireSession(): WorkspaceSession {
    if (!this.session) throw new PosError('WORKSPACE_NOT_OPEN', 'Aucun Espace de travail n’est ouvert.');
    return this.session;
  }

  /** Magasin des contenus de l'espace ouvert (`ModuleContext.files`) ; `WORKSPACE_NOT_OPEN` sans espace ouvert. */
  private contentStore(): WorkspaceContentStore {
    const store = this.contentStores.get(this.requireSession().db);
    if (!store) throw new PosError('WORKSPACE_NOT_OPEN', 'Aucun Espace de travail n’est ouvert.');
    return store;
  }

  currentInfo(): WorkspaceInfo | null {
    return this.session ? { ...this.session.info } : null;
  }

  /**
   * Liste des espaces récents du poste. Une écriture des réglages refusée (disque du profil plein, fichier retenu) ne fait
   * pas échouer l'ouverture d'un espace déjà attaché : la liste n'est qu'une commodité, l'échec est journalisé.
   */
  private rememberRecent(info: WorkspaceInfo): void {
    try {
      this.settings.update((s) => {
        s.lastWorkspace = info.directory;
        s.recent = [
          { directory: info.directory, name: info.name, lastOpenedAt: new Date().toISOString() },
          ...s.recent.filter((r) => resolve(r.directory) !== resolve(info.directory)),
        ].slice(0, MAX_RECENT);
      });
    } catch (e) {
      console.error('[app] liste des Espaces de travail récents non enregistrée', e instanceof Error ? e.message : e);
    }
  }

  /**
   * Inscrit un événement du coffre au journal de l'espace ouvert (`security.vault.*`, CH-87) ; sans
   * session, mis en file et inscrit au premier espace ouvert ensuite (`attach`).
   */
  private recordVaultEvent(action: string, data?: Record<string, unknown>): void {
    const s = this.session;
    if (!s || s.isClosed) {
      this.pendingVaultEvents.push({ action, ...(data ? { data } : {}) });
      return;
    }
    s.tx(() => s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action, ...(data ? { data } : {}) }));
  }

  private attach(session: WorkspaceSession): WorkspaceInfo {
    // Magasin des contenus (C5, K-21) : temporaires d'un arrêt brutal retirés à l'ouverture, jamais par le constructeur
    // (revue MC48-K-7). Un magasin refusé (lien, fichier, dossier non sûr) n'empêche pas l'ouverture : ses temporaires
    // restent, ses opérations le refusent (`has` et `lend` compris pour un lien ou un fichier, revues MC50-BR-1 et
    // MC51-BR-3). Un appel en cours garde le magasin de son début, même si l'espace est fermé entre-temps (MC50-BR-3).
    // Clé de l'espace ouvert (D-315) : sa copie en mémoire est oubliée à la fermeture (`detach`).
    try {
      this.sessionKeyId = readKeyFile(session.info.directory)?.keyId ?? null;
    } catch {
      this.sessionKeyId = null;
    }
    // Renouvellement de clé terminé à l'ouverture mais fichier de clé pas encore réécrit (D-396) : la clé tenue en mémoire
    // est celle du fichier à part ; elle est oubliée aussi à la fermeture.
    try {
      const renewal = readRenewKeyFile(session.info.directory);
      this.sessionRenewalKeyId = renewal && renewal.keyId !== this.sessionKeyId ? renewal.keyId : null;
    } catch {
      this.sessionRenewalKeyId = null;
    }
    try {
      this.contentStores.get(session.db)?.cleanTemporaries();
    } catch {
      /* refus déjà rendu par chaque opération du magasin, avec son message */
    }
    // Autorisations du poste pour les disques montés sans lettre (D233) : le port lit les réglages à chaque appel ; création et ouverture passent par ici.
    attachMountPort(session.db, this.mountPermits.portFor(session.info.id));
    this.session = session;
    this.unsubscribeSession = session.onChange((n) => {
      for (const l of this.changeListeners) {
        try { l(n); } catch { /* Une notification ne remet pas en cause une transaction durable. */ }
      }
    });
    const info = { ...session.info };
    this.rememberRecent(info);
    // Événements du coffre survenus sans espace ouvert (CH-87) : le journal du premier espace ouvert
    // les reçoit — une seule fois, là où le risque accepté s'appliquera (sauvegardes en clair).
    for (const e of this.pendingVaultEvents.splice(0)) {
      session.tx(() =>
        session.record({ projectId: null, entityKind: 'workspace', entityId: session.info.id, action: e.action, ...(e.data ? { data: e.data } : {}) }),
      );
    }
    for (const m of this.modules) m.onWorkspaceReady?.(session, this.contexts.get(m)!);
    this.sealing = new ExistingFilesSeal(session, async () => !(await this.backupRunning()) && !this.lockBusy());
    for (const l of this.workspaceListeners) l(info);
    return info;
  }

  /** Avant une fermeture voulue : laisse les modules finir ce qui a besoin de l'espace ouvert (`beforeClose`), quelques secondes au plus. */
  async settleModules(hurry = false): Promise<void> {
    const session = this.session;
    if (!session || session.isClosed) return;
    await Promise.all(this.modules.map((m) => m.beforeClose?.(session, hurry).catch(() => undefined)));
  }

  private detach(): void {
    this.sealing?.stop();
    this.sealing = null;
    this.recovery.forget();
    this.batches.reset();
    this.unsubscribeSession?.();
    this.unsubscribeSession = null;
    const session = this.session;
    // Les copies prêtées partent, mais les appels en cours finissent sur le magasin de leur début.
    if (session) this.contentStores.get(session.db)?.close();
    if (session) this.contentStores.delete(session.db);
    if (session) attachMountPort(session.db, null);
    // Une fermeture qui échoue (base ou verrou) ne laisse pas une session fermée mais encore attachée.
    this.session = null;
    try {
      session?.close();
    } finally {
      // Case « Se souvenir sur ce poste » décochée (D-315) : la clé tenue en mémoire est oubliée avec l'espace ; rouvrir
      // l'espace redemande son mot de passe. Une clé écrite sur le poste reste.
      if (this.sessionKeyId) this.keys.release(this.sessionKeyId);
      this.sessionKeyId = null;
      if (this.sessionRenewalKeyId) this.keys.release(this.sessionRenewalKeyId);
      this.sessionRenewalKeyId = null;
    }
  }

  /** Passage au chiffré des fichiers d'avant D-500, pour l'espace ouvert. */
  private sealing: ExistingFilesSeal | null = null;
  /** Fin de ce passage (essais). */
  get filesSealed(): Promise<void> {
    return this.sealing?.finished ?? Promise.resolve();
  }

  private sessionKeyId: string | null = null;
  private sessionRenewalKeyId: string | null = null;
  /**
   * Clé d'un espace restauré tenue en mémoire pour l'ouverture qui suit la restauration (D-315) : oubliée après la
   * prochaine ouverture ou création si elle n'a pas servi (revue indépendante : un espace restauré jamais ouvert ne doit
   * pas rester ouvrable sans mot de passe).
   */
  private pendingKeyId: string | null = null;

  /** Note la clé d'un espace restauré, tenue en mémoire jusqu'à l'ouverture qui suit (réservé au module de sauvegarde). */
  holdRestoredKey(keyId: string): void {
    if (this.pendingKeyId && this.pendingKeyId !== keyId && this.pendingKeyId !== this.sessionKeyId) this.keys.release(this.pendingKeyId);
    this.pendingKeyId = keyId;
  }

  private settlePendingKey(): void {
    const pending = this.pendingKeyId;
    this.pendingKeyId = null;
    if (pending && pending !== this.sessionKeyId && !this.keys.remembered(pending)) this.keys.release(pending);
  }

  private refuseWhileOpening(): void {
    if (this.opening) {
      throw new PosError('CONFLICT', 'Un Espace de travail est en cours d’ouverture. Attendez la fin de l’ouverture ou annulez-la.', { directory: this.opening.directory });
    }
  }

  /** Essais manqués du mot de passe de l'espace, par dossier (D-396, constat SEC-N08) : délai croissant, en mémoire seulement. */
  private readonly passwordAttempts = new PasswordAttempts();

  /**
   * Comment ce poste garderait la clé d'un espace (D-396, constat SEC-N10) : protection du système (`os`) ou aucune
   * (`none`, Linux sans trousseau). `canRemember` faux : « Se souvenir sur ce poste » est refusé, la clé n'y est pas gardée.
   */
  stationProtection(): { protection: 'os' | 'none'; canRemember: boolean } {
    const protection = this.keys.protection();
    return { protection, canRemember: protection === 'os' || this.opts.rememberWithoutProtection === true };
  }

  /** Refus de « Se souvenir sur ce poste » sur un poste qui ne sait pas protéger la clé (D-396, SEC-N10) : rien n'est écrit. */
  private requireRememberAllowed(): void {
    if (this.stationProtection().canRemember) return;
    throw new PosError(
      'VALIDATION',
      'Ce poste ne sait pas protéger la clé de l’Espace de travail (aucun trousseau du système) : elle n’y est pas gardée. Décochez « Se souvenir sur ce poste » : le mot de passe sera demandé à chaque ouverture.',
      { rememberRefused: true },
    );
  }

  /** Clé du compteur d'essais de l'espace du dossier `directory` : son identifiant si le manifeste se lit, sinon le dossier. */
  private attemptsKeyOf(directory: string): string {
    let id: string | null = null;
    try {
      id = readManifest(directory).id;
    } catch {
      id = null;
    }
    return attemptsKey(directory, id);
  }

  /** Refus pendant le délai qui suit plusieurs essais manqués du mot de passe de l'espace `key` (`attemptsKeyOf`). */
  private requirePasswordAttemptAllowed(key: string, directory: string, code: 'VALIDATION' | 'WORKSPACE_KEY_NEEDED'): void {
    const wait = this.passwordAttempts.waitFor(key);
    if (wait <= 0) return;
    throw new PosError(code, attemptsDelayedMessage(wait), { directory, retryAfterMs: wait, ...(code === 'WORKSPACE_KEY_NEEDED' ? { wrongPassword: false, passwordSet: true } : {}) });
  }

  /**
   * État du chiffrement de l'espace ouvert (D-315) : `passwordSet` dit si un mot de passe permet de le rouvrir ;
   * `remembered` si sa clé est écrite sur ce poste (case « Se souvenir sur ce poste ») ou seulement tenue en mémoire ;
   * `protection` si une clé écrite sur ce poste y est (ou y serait) protégée par le chiffrement du système (`os`) ou non.
   */
  keyStatus(): { passwordSet: boolean; remembered: boolean; protection: 'os' | 'none' } {
    const session = this.requireSession();
    const file = readKeyFile(session.info.directory);
    const kept = file ? this.keys.get(file.keyId) : null;
    if (!file || !kept) throw new PosError('NOT_FOUND', 'La clé de cet Espace de travail n’est pas gardée sur ce poste.');
    return { passwordSet: file.password !== null, remembered: kept.remembered, protection: kept.protection };
  }

  /**
   * Case « Se souvenir sur ce poste » de l'espace ouvert (D-315). Cocher écrit sa clé sur ce poste : le mot de passe de
   * l'espace est exigé, pour que quelqu'un qui passe devant un poste resté ouvert ne puisse pas s'y faire garder l'espace.
   * Décocher (« Oublier ce poste ») efface la clé écrite sur ce poste : le mot de passe sera demandé à la prochaine
   * ouverture ; il est donc exigé ici aussi, et le retrait est refusé tant qu'aucun mot de passe n'est choisi (l'espace ne
   * se rouvrirait plus). Inscrit au journal.
   */
  setRememberOnStation(remember: boolean, password: string | undefined): { passwordSet: boolean; remembered: boolean; protection: 'os' | 'none' } {
    const session = this.requireSession();
    const file = readKeyFile(session.info.directory);
    const kept = file ? this.keys.get(file.keyId) : null;
    if (!file || !kept) throw new PosError('NOT_FOUND', 'La clé de cet Espace de travail n’est pas gardée sur ce poste.');
    if (remember === kept.remembered) return this.keyStatus();
    // V-02 : la clé du poste s'écrit avant la ligne du Journal ; repris ailleurs, rien ne change, comme le dit le refus.
    session.requireLockOwned();
    if (remember) this.requireRememberAllowed();
    const attempts = attemptsKey(session.info.directory, session.info.id);
    if (file.password && password !== undefined) this.requirePasswordAttemptAllowed(attempts, session.info.directory, 'VALIDATION');
    if (!remember && !file.password) {
      throw new PosError('VALIDATION', 'Choisissez d’abord un mot de passe pour cet Espace de travail : sans lui, il ne pourrait plus être rouvert une fois ce poste oublié.');
    }
    // Mot de passe exigé dans les deux sens : pour se souvenir (quelqu'un devant un poste resté ouvert), et pour oublier
    // (revue indépendante : oublier un poste sans connaître le mot de passe rendrait l'espace impossible à rouvrir).
    const opened = password === undefined || !file.password ? null : openKeyFile(file, password);
    if (file.password && (!opened || !Buffer.from(opened).equals(Buffer.from(kept.key)))) {
      if (password !== undefined) this.passwordAttempts.failed(attempts);
      throw new PosError(
        'VALIDATION',
        password === undefined
          ? remember
            ? 'Saisissez le mot de passe de l’Espace de travail pour qu’il soit gardé sur ce poste.'
            : 'Saisissez le mot de passe de l’Espace de travail pour que ce poste l’oublie. Vérifiez que vous le connaissez : il sera demandé à la prochaine ouverture.'
          : 'Ce mot de passe n’ouvre pas cet Espace de travail : rien n’a été changé.',
        { wrongPassword: password !== undefined },
      );
    }
    if (file.password) this.passwordAttempts.succeeded(attempts);
    // Relu ici : le calcul du mot de passe dure, l'espace a pu être repris entre-temps.
    session.requireLockOwned();
    if (remember) {
      this.keys.set(file.keyId, kept.key);
    } else {
      // L'espace reste ouvert : sa clé reste en mémoire jusqu'à sa fermeture.
      this.keys.hold(file.keyId, kept.key);
      this.keys.delete(file.keyId);
    }
    session.tx(() =>
      session.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: session.info.id,
        action: remember ? 'key_remembered' : 'key_forgotten',
        data: { summary: remember ? 'Clé de l’Espace de travail gardée sur ce poste' : 'Clé de l’Espace de travail oubliée par ce poste : mot de passe demandé à chaque ouverture' },
      }),
    );
    return this.keyStatus();
  }

  /**
   * Choisit ou change le mot de passe de l'espace ouvert (D-315). Un mot de passe déjà choisi doit être donné
   * (`current`) : quelqu'un qui passe devant un poste resté ouvert ne peut pas le remplacer. Sans `renewKey`, la clé de
   * données ne change pas ; seul le fichier de clé de l'espace est réécrit. Avec `renewKey` (D-396, constat SEC-N09), la
   * clé de données est renouvelée : la base est réécrite avec une clé neuve (`workspace/key-renewal.ts`), et une ancienne
   * copie du fichier de clé ne l'ouvre plus. Inscrit au journal, sans le mot de passe.
   *
   * V-02 (vérification du 22/12/2026) : le fichier de clé n'est pas dans la base. Le verrou est donc relu d'abord (refus clair, sans
   * attendre), puis juste avant la première écriture, une fois faits les calculs du mot de passe, qui durent.
   */
  setWorkspacePassword(current: string | undefined, next: string, renewKey = false): { passwordSet: true; remembered: boolean; protection: 'os' | 'none' } {
    return this.changePassword(current, next, renewKey, false);
  }

  /** `bySheet` : espace ouvert avec sa feuille de secours (`setPasswordAfterRecovery`), l'ancien mot de passe n'est pas demandé. */
  private changePassword(current: string | undefined, next: string, renewKey: boolean, bySheet: boolean): { passwordSet: true; remembered: boolean; protection: 'os' | 'none' } {
    const session = this.requireSession();
    session.requireLockOwned();
    const directory = session.info.directory;
    const file = readKeyFile(directory);
    const kept = file ? this.keys.get(file.keyId) : null;
    if (!file || !kept) throw new PosError('NOT_FOUND', 'La clé de cet Espace de travail n’est pas gardée sur ce poste.');
    // D-485 : jamais une enveloppe fermée d'après un fichier de clé dont la clé de secours n'est pas celle de la base.
    requireSameRecovery(session.db, file, session.info.id);
    const attempts = attemptsKey(directory, session.info.id);
    if (file.password && !bySheet) {
      if (current !== undefined) this.requirePasswordAttemptAllowed(attempts, directory, 'VALIDATION');
      const opened = current === undefined ? null : openKeyFile(file, current);
      if (!opened || !Buffer.from(opened).equals(Buffer.from(kept.key))) {
        if (current !== undefined) this.passwordAttempts.failed(attempts);
        throw new PosError('VALIDATION', current === undefined ? 'Saisissez le mot de passe actuel de l’Espace de travail pour le changer.' : 'Le mot de passe actuel de l’Espace de travail est inexact : rien n’a été changé.', { wrongPassword: current !== undefined });
      }
      this.passwordAttempts.succeeded(attempts);
    }
    let remembered = kept.remembered;
    let renewedFile: WorkspaceKeyFile | null = null;
    if (renewKey) {
      if (!(session.db instanceof SqliteDb)) throw new PosError('UNSUPPORTED', 'Le renouvellement de la clé n’est pas possible pour cet Espace de travail.');
      let renewed: ReturnType<typeof renewWorkspaceKey>;
      const sheet = recoveryReference(session.db);
      try {
        // Clé neuve écrite sur ce poste seulement s'il sait la protéger (D-396, SEC-N10), même si l'ancienne y était gardée.
        renewed = renewWorkspaceKey({ db: session.db, directory, oldFile: file, oldKey: kept.key, remembered: kept.remembered && this.stationProtection().canRemember, password: next, keys: this.keys, now: new Date().toISOString(), sealRecovery: sheet && ((key, keyId) => sealRecoveryFor(sheet, key, keyId, session.info.id)), requireOwned: () => session.requireLockOwned(), passwordKnown: file.password !== null && !bySheet });
      } catch (e) {
        // Échec après la bascule (fichier de clé non réécrit, base non rouverte) : l'espace est fermé, pour qu'aucune
        // sauvegarde ne joigne l'ancien fichier de clé à la base rechiffrée ; la prochaine ouverture termine le renouvellement.
        const details = PosError.is(e) ? (e.details as { keyRenewed?: unknown; renewedKeyId?: unknown } | undefined) : undefined;
        if (details?.keyRenewed === true) {
          try {
            this.closeWorkspace();
          } catch {
            /* fermeture refusée : l'erreur d'origine est rendue */
          }
          if (typeof details.renewedKeyId === 'string' && !this.keys.remembered(details.renewedKeyId)) this.keys.release(details.renewedKeyId);
        }
        throw e;
      }
      if (this.sessionKeyId === file.keyId) this.sessionKeyId = renewed.keyId;
      projectKeysOf(session.db)?.afterRenewal();
      remembered = this.keys.remembered(renewed.keyId);
      renewedFile = renewed;
    }
    const record = () => {
      if (renewedFile) storeRecoveryReference(session.db, recoveryReference(session.db), renewedFile);
      session.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: session.info.id,
        action: renewKey ? 'key_renewed' : file.password || bySheet ? 'password_changed' : 'password_set',
        data: {
          summary: renewKey
            ? 'Mot de passe de l’Espace de travail changé et clé des données renouvelée : une ancienne copie du fichier de clé n’ouvre plus la base'
            : bySheet
              ? 'Nouveau mot de passe de l’Espace de travail choisi après son ouverture avec la clé de secours'
              : file.password
                ? 'Mot de passe de l’Espace de travail changé'
                : 'Mot de passe de l’Espace de travail choisi',
        },
      });
    };
    if (renewKey) {
      try {
        session.tx(record);
      } catch {
        // Repris ailleurs juste après la bascule : le changement a eu lieu, le refus ordinaire (« n'a pas été enregistré ») serait faux.
        if (!session.lockLost) throw new PosError('STORAGE', PASSWORD_CHANGED_UNRECORDED, { passwordChanged: true });
        throw new PosError('WORKSPACE_LOCKED', RENEWED_THEN_LOST_MESSAGE, { lockLost: true });
      }
    } else {
      const rewrapped = rewrapKeyFile(file, kept.key, next);
      let written = false;
      try {
        session.tx(() => {
          record();
          session.requireLockOwned();
          writeKeyFile(directory, rewrapped);
          written = true;
        });
      } catch (e) {
        // Journal non validé après l'écriture : l'ancien fichier de clé est remis, le changement n'a pas eu lieu.
        if (written && !session.lockLost) {
          try {
            writeKeyFile(directory, file);
          } catch {
            // L'ancien fichier n'a pas pu être remis : c'est le nouveau mot de passe qui ouvre désormais, et cela seul compte pour la personne.
            throw new PosError('STORAGE', PASSWORD_CHANGED_UNRECORDED, { passwordChanged: true });
          }
        }
        // Verrou perdu après l'écriture : le nouveau fichier de clé est resté, « rien n'a changé » serait faux.
        if (written && session.lockLost) throw e;
        throw passwordKeptError(e, file.password !== null && !bySheet) ?? e;
      }
    }
    return { passwordSet: true, remembered, protection: this.keys.protection() };
  }

  /** Mot de passe exigé par la création, la réfection et le retrait de la clé de secours ; même délai après des essais manqués. */
  private provePassword(session: WorkspaceSession, file: WorkspaceKeyFile, password: string): void {
    const { directory, id } = session.info;
    const attempts = attemptsKey(directory, id);
    this.requirePasswordAttemptAllowed(attempts, directory, 'VALIDATION');
    const opened = openKeyFile(file, password);
    const kept = this.keys.get(file.keyId);
    if (!opened || !kept || !Buffer.from(opened).equals(Buffer.from(kept.key))) {
      this.passwordAttempts.failed(attempts);
      throw new PosError('VALIDATION', 'Ce mot de passe n’ouvre pas cet Espace de travail : rien n’a été changé.', { wrongPassword: true });
    }
    this.passwordAttempts.succeeded(attempts);
  }

  /** Clé de secours de l'espace ouvert (D-485) : état, création, réfection, retrait. */
  readonly recovery = new WorkspaceRecovery({
    session: () => this.requireSession(),
    keys: { get: (keyId) => this.keys.get(keyId) },
    provePassword: (session, file, password) => this.provePassword(session, file, password),
  });

  /**
   * Ouvre un espace avec sa feuille de secours (« J'ai ma clé de secours »). La saisie est contrôlée avant tout : une faute de recopie ne
   * ferme pas l'espace courant et ne compte pas comme un essai. L'espace s'ouvre pour choisir un nouveau mot de passe
   * (`setPasswordAfterRecovery`) ; refermé sans cela, il garde l'ancien.
   */
  async openWorkspaceWithRecovery(directory: string, words: string, opts: { takeOverLock?: LockTakeOver; documentsFolderPath?: string; withoutMissingDocuments?: boolean; updateWithoutFiles?: string; rebuildManifest?: boolean } = {}): Promise<WorkspaceInfo> {
    const recovery = readRecoveryKey(words);
    if (this.session && resolve(this.session.info.directory) === resolve(requireFullPath(directory))) {
      throw new PosError('CONFLICT', 'Cet Espace de travail est déjà ouvert : la clé de secours ne sert qu’à le rouvrir.');
    }
    return this.openWorkspace(directory, { ...opts, recovery });
  }

  /** Nouveau mot de passe d'un espace que la feuille de secours vient d'ouvrir : l'ancien n'est pas demandé, une seule fois. */
  setPasswordAfterRecovery(password: string): { passwordSet: true; remembered: boolean; protection: 'os' | 'none' } {
    const session = this.requireSession();
    if (!session.openedWithRecovery) throw new PosError('FORBIDDEN', 'Cet Espace de travail n’a pas été ouvert avec sa clé de secours : changez son mot de passe dans « Protection et mots de passe ».');
    const changed = this.changePassword(undefined, password, false, true);
    session.openedWithRecovery = null;
    return changed;
  }

  /** Clés des espaces gardées sur ce poste (D-315) : réservé aux modules du socle (sauvegarde, restauration). */
  readonly keys: StationKeyStore;

  createWorkspace(directory: string, name: string, password?: string, rememberOnStation = false): WorkspaceInfo {
    this.refuseWhileOpening();
    if (rememberOnStation && password !== undefined) this.requireRememberAllowed();
    this.closeWorkspace();
    this.forgetReopenError();
    this.settlePendingKey();
    return this.attach(this.manager.create(directory, name, this.profile(), password ?? null, rememberOnStation));
  }

  /**
   * Une autre ouverture est demandée : l'échec de la réouverture du démarrage n'est plus d'actualité et ne doit pas
   * réapparaître après l'échec ou l'annulation d'une ouverture ultérieure (revue NOUVEAU-C-4).
   */
  private forgetReopenError(): void {
    this.startup = { ...this.startup, reopenError: null };
  }

  /**
   * Ouvre un espace (UC-02). Asynchrone (EC-25) : une ouverture qui met l'espace à jour annonce sa progression
   * (`onWorkspaceOpening`, `app.startup`) et s'annule pendant la sauvegarde de sécurité (`cancelOpening`).
   */
  async openWorkspace(directory: string, opts: { takeOverLock?: LockTakeOver; documentsFolderPath?: string; password?: string; rememberOnStation?: boolean; withoutMissingDocuments?: boolean; updateWithoutFiles?: string; rebuildManifest?: boolean; protectWithPassword?: string; recovery?: RecoverySecret } = {}): Promise<WorkspaceInfo> {
    // Refus avant tout : l'espace courant n'est pas fermé pour un dossier sans chemin complet.
    const target = resolve(requireFullPath(directory));
    if (this.session && resolve(this.session.info.directory) === target) return this.currentInfo()!;
    this.refuseWhileOpening();
    if (opts.rememberOnStation) this.requireRememberAllowed();
    const attempts = this.attemptsKeyOf(target);
    const proves = opts.password !== undefined || opts.recovery !== undefined;
    if (proves) this.requirePasswordAttemptAllowed(attempts, target, 'WORKSPACE_KEY_NEEDED');
    /** Mot de passe saisi qui n'ouvre pas l'espace : compté pour le délai croissant (D-396, SEC-N08). */
    const countRefusal = (e: unknown): void => {
      if (!proves || !PosError.is(e) || e.code !== 'WORKSPACE_KEY_NEEDED') return;
      const d = e.details as { wrongPassword?: unknown; wrongRecovery?: unknown } | undefined;
      if (d?.wrongPassword === true || d?.wrongRecovery === true) this.passwordAttempts.failed(attempts);
    };
    if (this.session) {
      // D-1311 : mot de passe à demander ou faux, dit avant de quitter l'espace en cours : l'écran qui le demande reste ouvert.
      try {
        this.manager.requireKeyBeforeLeaving(target, opts, [this.sessionKeyId, this.sessionRenewalKeyId]);
      } catch (e) {
        countRefusal(e);
        throw e;
      }
      await this.settleModules();
    }
    this.closeWorkspace();
    this.forgetReopenError();
    let settle!: () => void;
    const settled = new Promise<void>((done) => (settle = done));
    const opening: Opening = { directory: target, startedAt: new Date().toISOString(), controller: new AbortController(), step: null, lastEmit: 0, settled };
    this.opening = opening;
    try {
      const session = await this.manager.open(target, this.profile(), {
        ...(opts.takeOverLock ? { takeOverLock: opts.takeOverLock } : {}),
        ...(opts.documentsFolderPath ? { documentsFolderPath: opts.documentsFolderPath } : {}),
        ...(opts.password !== undefined ? { password: opts.password } : {}),
        ...(opts.rememberOnStation ? { rememberOnStation: true } : {}),
        ...(opts.withoutMissingDocuments ? { withoutMissingDocuments: true } : {}),
        ...(opts.updateWithoutFiles ? { updateWithoutFiles: opts.updateWithoutFiles } : {}),
        ...(opts.rebuildManifest ? { rebuildManifest: true } : {}),
        ...(opts.protectWithPassword !== undefined ? { protectWithPassword: opts.protectWithPassword } : {}),
        ...(opts.recovery ? { recovery: opts.recovery } : {}),
        signal: opening.controller.signal,
        onProgress: (step) => this.reportOpening(opening, step),
      });
      if (proves) this.passwordAttempts.succeeded(attempts);
      return this.attach(session);
    } catch (e) {
      countRefusal(e);
      throw e;
    } finally {
      this.opening = null;
      this.settlePendingKey();
      if (opening.step) this.emitOpening(null);
      settle();
    }
  }

  /** Vrai pendant une ouverture d'espace (mise à jour comprise), pour attendre sa fin avant de quitter (NOUVEAU-C-6). */
  get isOpening(): boolean {
    return this.opening !== null;
  }

  /** Ouverture en cours qui met l'espace à jour (EC-25), sinon `null`. */
  openingStatus(): WorkspaceOpening | null {
    const o = this.opening;
    if (!o?.step) return null;
    return { directory: o.directory, startedAt: o.startedAt, ...o.step, cancelling: o.controller.signal.aborted };
  }

  /** Annule l'ouverture en cours tant que l'espace n'est pas modifié (sauvegarde de sécurité) ; faux sinon. */
  cancelOpening(): { cancelled: boolean } {
    const o = this.opening;
    if (!o?.step?.cancellable || o.controller.signal.aborted) return { cancelled: false };
    o.controller.abort();
    this.emitOpening(this.openingStatus());
    return { cancelled: true };
  }

  private reportOpening(o: Opening, step: OpeningStep): void {
    const prev = o.step;
    o.step = step;
    const now = Date.now();
    const changed = !prev || prev.phase !== step.phase || prev.detail !== step.detail || prev.cancellable !== step.cancellable;
    if (changed || now - o.lastEmit >= OPENING_EMIT_INTERVAL_MS) {
      o.lastEmit = now;
      this.emitOpening(this.openingStatus());
    }
  }

  private emitOpening(status: WorkspaceOpening | null): void {
    for (const l of this.openingListeners) l(status);
  }

  /**
   * Ferme l'espace ouvert. Refusé pendant une ouverture (revue NOUVEAU-C-8) : la demande serait sans effet, l'espace
   * en cours d'ouverture s'ouvrant ensuite ; l'ouverture s'annule par `cancelOpening`.
   */
  closeWorkspace(): null {
    this.refuseWhileOpening();
    if (!this.session) return null;
    this.detach();
    this.settings.update((s) => {
      s.lastWorkspace = null;
    });
    for (const l of this.workspaceListeners) l(null);
    return null;
  }

  /* ------------------------------------------------------------ Verrouillage (FDP-04, D-465) */

  /** Réglage du poste « Verrouiller après … minutes » ; `null` : jamais après inactivité. */
  lockSettings(): { afterMinutes: number | null } {
    return { afterMinutes: this.settings.get().lockAfterMinutes };
  }

  setLockAfter(minutes: number | null): { afterMinutes: number | null } {
    this.settings.update((s) => {
      s.lockAfterMinutes = minutes;
    });
    return this.lockSettings();
  }

  /** L'espace ouvert demande-t-il son mot de passe à chaque ouverture sur ce poste ? Sinon le verrouiller n'apporterait rien. */
  private asksPassword(): boolean {
    if (!this.session) return false;
    try {
      const k = this.keyStatus();
      return k.passwordSet && !k.remembered;
    } catch {
      // Clé ou fichier de clé illisible : fermer pourrait rendre l'espace impossible à rouvrir.
      return false;
    }
  }

  /** Ce qui interdit de fermer l'espace maintenant et se lit sans attendre. */
  private lockBusy(): boolean {
    const session = this.session;
    return this.opening !== null || this.batches.busy || this.microphone.isMicrophoneArmed() || (session !== null && this.modules.some((m) => m.keepsWorkspaceOpen?.(session) === true));
  }

  /** `work` prépare ou finit un appel de l'écran : l'espace ne se verrouille pas pendant ce temps. */
  busyWith<T>(work: () => Promise<T>): Promise<T> {
    return this.batches.busyWith(work);
  }

  /** Sauvegarde, vérification ou export en cours (programmé ou non) ; module absent (essais) : rien en cours. */
  private async backupRunning(): Promise<boolean> {
    if (!this.modules.some((m) => m.id === 'backup')) return false;
    return (await this.call('backup.progress')) !== null;
  }

  /** L'espace ouvert peut-il se verrouiller maintenant ? */
  async lockReadiness(): Promise<LockReadiness> {
    if (!this.asksPassword()) return 'none';
    if (this.lockBusy() || (await this.backupRunning())) return 'busy';
    return this.session ? 'ready' : 'none';
  }

  /**
   * Verrouille l'espace ouvert : même fermeture que « Changer d'espace » (base et verrou libérés, clé oubliée), mais le dernier
   * espace du poste reste noté, pour l'invitation de 9 h (D-316) et la prochaine ouverture, et l'accueil demande aussitôt son mot
   * de passe. L'écran a déjà mis à l'abri les saisies en cours ; un appel encore en route est attendu, jamais coupé.
   */
  async lockWorkspace(reason: LockReason, waitMs = LOCK_CALM_WAIT_MS): Promise<LockOutcome> {
    const session = this.session;
    if (!session || !this.asksPassword()) return 'none';
    // Avant les contrôles : une fois faits, plus rien ne doit attendre jusqu'à la fermeture.
    if (!this.lockBusy()) await this.settleModules(true);
    for (const end = Date.now() + waitMs; ; await new Promise((resolve) => setTimeout(resolve, 50))) {
      const backup = await this.backupRunning();
      if (this.session !== session) return 'none';
      if (!backup && !this.lockBusy()) break;
      if (Date.now() >= end) return 'busy';
    }
    const info = { ...session.info };
    const { sheet } = this.recovery.status();
    try {
      this.detach();
    } catch (e) {
      // Session détachée et clé oubliée quoi qu'il arrive : l'espace n'est plus accessible, l'échec est dit au journal du poste.
      console.error('[app] fermeture incomplète au verrouillage', e instanceof Error ? e.message : e);
    }
    this.startup = { lastWorkspace: info.directory, reopenError: lockedError(info, reason, sheet) };
    for (const l of this.workspaceListeners) l(null);
    // L'écran relit `app.startup` à cet avis, comme à la fin de la réouverture du démarrage : il montre l'écran de reprise.
    this.emitOpening(null);
    return 'locked';
  }

  renameWorkspace(name: string): WorkspaceInfo {
    const s = this.requireSession();
    s.tx(() => {
      const before = s.info.name;
      s.db.run(`UPDATE workspace_meta SET value = ? WHERE key = 'name'`, name.trim());
      s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action: 'renamed', changes: [{ field: 'name', before, after: name.trim() }] });
    });
    s.info = workspaceInfo(s.db, s.info.directory);
    const info = { ...s.info };
    this.rememberRecent(info);
    for (const l of this.workspaceListeners) l(info);
    return info;
  }

  /**
   * Annonce la réouverture du démarrage (lecture des réglages seulement, avant la création de la fenêtre) : l'écran
   * chargé avant qu'elle ne commence sait qu'elle aura lieu (`app.startup.reopening`) et attend sa fin au lieu
   * d'afficher l'accueil (revue NOUVEAU-C-5). Rend le dossier à rouvrir, `null` s'il n'y en a pas.
   */
  prepareReopen(): string | null {
    const last = this.settings.get().lastWorkspace;
    this.startup = { lastWorkspace: last, reopenError: null };
    this.reopening = !!last;
    return last;
  }

  /**
   * Réouvre le dernier espace utilisé au démarrage (UC-02), une fois la fenêtre affichée (NOUVEAU-C-5). En cas
   * d'échec, l'erreur est retournée pour être affichée ; les réglages ne sont pas effacés. La fin de la réouverture
   * est toujours signalée (`workspace.opening` à `null`), réussie ou non, pour l'écran qui l'attend.
   */
  async reopenLast(): Promise<{ info: WorkspaceInfo | null; error: PosErrorData | null }> {
    const last = this.reopening ? this.startup.lastWorkspace : this.prepareReopen();
    if (!last) return { info: null, error: null };
    try {
      return { info: await this.openWorkspace(last), error: null };
    } catch (e) {
      const error = toErrorData(e);
      this.startup = { ...this.startup, reopenError: error };
      return { info: null, error };
    } finally {
      this.reopening = false;
      this.emitOpening(null);
    }
  }

  /**
   * `opening` : ouverture en cours qui met l'espace à jour, pour l'écran chargé pendant la réouverture (EC-25) ;
   * `reopening` : réouverture du démarrage annoncée et pas encore terminée.
   */
  startupStatus(): { lastWorkspace: string | null; reopenError: PosErrorData | null; opening: WorkspaceOpening | null; reopening: boolean; settingsRepaired: 'copy' | 'reset' | null } {
    return { ...this.startup, opening: this.openingStatus(), reopening: this.reopening, settingsRepaired: this.settings.repaired };
  }

  /** `available` : dossier où l'un des fichiers de l'espace est là ; s'il en manque un, l'ouverture dit lequel (FSE-14). */
  recent(): RecentWorkspace[] {
    return this.settings.get().recent.map((r) => ({ ...r, available: existsSync(join(r.directory, MANIFEST_FILE)) || existsSync(join(r.directory, DB_FILE)) }));
  }

  forgetRecent(directory: string): RecentWorkspace[] {
    this.settings.update((s) => {
      s.recent = s.recent.filter((r) => resolve(r.directory) !== resolve(directory));
    });
    return this.recent();
  }

  suggestDirectory(name: string): string {
    const base = sanitizeFileName(name) || 'Mes projets';
    let candidate = join(this.opts.defaultWorkspacesDir, base);
    for (let i = 2; existsSync(candidate); i++) candidate = join(this.opts.defaultWorkspacesDir, `${base} (${i})`);
    return candidate;
  }

  /**
   * Arrêt immédiat : une ouverture en cours est annulée et se termine d'elle-même (l'espace n'est pas modifié, son
   * verrou est libéré au terme de l'annulation). Pour attendre ce terme avant de quitter : `shutdown`.
   */
  dispose(): void {
    this.opening?.controller.abort();
    try {
      this.detach();
    } finally {
      // CH-87 : le mot de passe du coffre applicatif ne survit pas à l'arrêt (verrouillage).
      this.vault?.dispose();
    }
  }

  /**
   * Arrêt de l'application (NOUVEAU-C-6) : une ouverture en cours est annulée puis attendue (si la mise à jour de
   * l'espace a déjà commencé, elle se termine), puis l'espace est fermé : verrou et base libérés avant de quitter.
   */
  async shutdown(): Promise<void> {
    const o = this.opening;
    if (o) {
      o.controller.abort();
      await o.settled;
    }
    await this.settleModules();
    try {
      this.detach();
    } finally {
      this.vault?.dispose();
    }
  }
}
