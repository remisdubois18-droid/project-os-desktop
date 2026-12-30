/**
 * Session d'un espace ouvert : connexion SQLite, acteur courant, transactions, historique
 * et notifications de changement. Tous les services d'écriture passent par `tx()` et `record()`
 * afin que chaque modification et son événement d'historique soient atomiques.
 *
 * Pré-câblage P3-2 (D3-3) : l'auteur des écritures d'une opération de service est le compte qui l'a lancée. La capture et
 * le rejeu des opérations entre postes sont retirés (V1 locale, D-313, D-428).
 */
import { extendEventChain } from './event-chain';
import { PosError } from '../../core/contracts/errors';
import type { Actor, Change, ChangeNotice, EntityKind, Id, Item, WorkspaceInfo } from '../../core/contracts/entities';
import { newId } from '../../core/domain/ids';
import { inView } from '../util/fs';
import { currentCall, currentOperation, runAsServiceOperation, runOutsideCall, type ServiceOperation } from './call-context';
import type { Db } from '../db/sqlite';
import { HistoryService } from '../modules/core/history';
import { ItemService } from '../modules/core/items';
import { LinkService } from '../modules/core/links';
import { MethodService } from '../modules/core/methods';
import { BaselineService } from '../modules/core/baselines';
import { ExpectedItems } from '../modules/core/expected-items';
import { PhaseService } from '../modules/core/phases';
import { ProjectMigrationService } from '../modules/core/project-migration';
import { ProjectSpaceService } from '../modules/core/project-spaces';
import { ProjectService } from '../modules/core/projects';
import { ProposalService } from '../modules/core/proposals';
import type {
  MethodBlockValidators,
  ItemHooks,
  ItemTransitionHooks,
  ProjectCreateHooks,
  ProjectMigrationHooks,
  ProjectDataProbes,
  LentWriteGate,
  HandedBackOf,
  HandedBackInfo,
  TeamNamesOf,
  TeamRightsOf,
  ViewColumnProviders,
} from '../modules/types';
import type { WorkspaceLock } from './lock';
import { toIsoDate } from '../../core/domain/dates';
import { logTech } from '../app/tech-log';

/** Écriture refusée : l'espace a été repris sur un autre poste (RCD-02). Texte vérifié par les essais. */
export const LOCK_LOST_MESSAGE =
  'Cet Espace de travail a été repris depuis un autre poste ou une autre fenêtre du logiciel : plus rien n’est enregistré ici, pour que deux postes n’écrivent pas en même temps. Ce que vous venez de faire n’a pas été enregistré. Choisissez « Changer d’Espace de travail » ; vous pourrez le rouvrir quand l’autre poste l’aura fermé.';
import { stopFileChecks } from './file-checks';

/** Appel en cours pour le garde d'un projet donné (F3B) ; voir `WorkspaceSession.lentCallInfo`. */
export interface LentCallInfo {
  handle: object | null;
  method: string;
  params: unknown;
  depth: number;
  service: boolean;
}

export interface RecordInput {
  projectId: Id | null;
  entityKind: EntityKind;
  entityId: string;
  action: string;
  changes?: Change[];
  data?: unknown;
  correlationId?: string | null;
  /**
   * Heure et auteur à inscrire à la place de ceux du poste (R-9, K-15 : décision reçue du point, écrite par le chemin
   * normal, écouteurs avertis). Absent : heure et auteur du poste, comportement inchangé. Ajout du chantier R.
   */
  recordedAs?: { at: string; actorId: string | null; actorName: string };
  /**
   * Avis de changement sans projet (COORD-FUITES-D268, relance 1, m2 ; CH-175) : l'événement garde son projet dans l'historique,
   * mais l'avis envoyé aux écouteurs (`data.changed` à l'écran) n'en porte aucun. Posé autrefois par le contrôle d'accès (retiré, D-428) pour un refus dont la réponse
   * a été rendue neutre : l'avis d'un refus sur un projet que le compte ne liste pas serait sinon distinct de celui d'un refus
   * sur un identifiant inexistant, qui n'a pas de projet. Absent : comportement inchangé.
   */
  noticeWithoutProject?: boolean;
}

export type Clock = () => Date;

/** Vue publique de l'appel en cours, pour les modules. */
export interface SessionCallInfo {
  operationId: string | null;
  method: string | null;
  depth: number;
  service: ServiceOperation | null;
}

/** Crochets d'une transaction de premier niveau ou d'un lot (D-532), dans la transaction : un refus de `beforeCommit` annule tout. */
export interface TransactionHooks {
  afterBegin(): void;
  beforeCommit(): void;
}

export class WorkspaceSession {
  readonly db: Db;
  private baseActor: Actor;
  readonly appVersion: string;
  info: WorkspaceInfo;
  private readonly clock: Clock;
  private readonly lock: WorkspaceLock | null;
  /** Contrôleurs des blocs `modules.<id>` des méthodes, fournis par les modules installés (EC-15). */
  readonly methodBlockValidators: MethodBlockValidators;
  /** Indicateurs de données par module pour un projet, fournis par les modules installés (EC-21). */
  readonly projectDataProbes: ProjectDataProbes;
  /** Calcul des colonnes de vue par module (EC-09, EC-16). */
  readonly viewColumnProviders: ViewColumnProviders;
  /** Garde d'un projet donné (F3B), fournie par le module `projectfile` ; `null` : aucun garde. */
  readonly lentWriteGate: LentWriteGate | null;
  /** Copies rendues (F3D), fournies par le module `projectfile` ; `null` : aucune. */
  readonly handedBackProvider: HandedBackOf | null;
  /** Droits d'équipe d'un projet (D-535), fournis par le module `team` ; `null` : aucune équipe. */
  readonly teamRightsOf: TeamRightsOf | null;
  readonly teamNamesOf: TeamNamesOf | null;
  readonly teamIdOf: ((session: WorkspaceSession) => string | null) | null;
  /** Identité stable de la personne de cet ordinateur dans l'équipe (identifiant de membre) ; `null` hors équipe. */
  readonly teamMemberIdOf: ((session: WorkspaceSession) => string | null) | null;
  /** Crochets après transition d'un objet, fournis par les modules installés (SCR-A2b). */
  readonly itemTransitionHooks: ItemTransitionHooks;
  /** Ce que chaque module note avec un changement de statut (`itemTransitionFacts`). */
  readonly itemTransitionFacts: readonly ((s: WorkspaceSession, item: Item) => Record<string, unknown> | null)[];
  /** Crochets après création et modification d'un élément, et gestes prêtés aux automatismes (D-603). */
  readonly itemHooks: ItemHooks;
  /** Crochets après création d'un projet, fournis par les modules installés (P1a). */
  readonly projectCreateHooks: ProjectCreateHooks;
  /** Crochets du changement de version de la méthode d'un projet et de son annulation (studio-1). */
  readonly projectMigrationHooks: ProjectMigrationHooks;
  private pending: ChangeNotice[] = [];
  private hooks: TransactionHooks | null = null;
  /** Lot atomique ouvert (DATA-01) : transaction de premier niveau tenue entre plusieurs appels. */
  private batchOpen = false;
  /** D-345 : nettoyages des fichiers écrits pendant le lot ouvert, faits seulement s'il est annulé. */
  private batchCleanups: (() => void)[] = [];
  /** D-490 : ce qui attend la fin du lot ouvert, validé ou annulé. */
  private batchEnds: ((committed: boolean) => void)[] = [];
  private readonly listeners = new Set<(notices: ChangeNotice[]) => void>();
  private readonly services = new Map<string, unknown>();
  private closed = false;
  /** D-485 : repère de la feuille de secours qui a ouvert l'espace, tant qu'un nouveau mot de passe est à choisir ; `null` ensuite. */
  openedWithRecovery: string | null = null;
  /** D-485 : clé de secours modifiée hors de l'application, refusée et remise à cette ouverture ; dit une fois à la personne. */
  recoveryRestored = false;

  constructor(private readonly opts: {
    db: Db;
    info: WorkspaceInfo;
    actor: Actor;
    appVersion: string;
    clock?: Clock;
    lock?: WorkspaceLock | null;
    methodBlockValidators?: MethodBlockValidators;
    projectDataProbes?: ProjectDataProbes;
    viewColumnProviders?: ViewColumnProviders;
    lentWriteGate?: LentWriteGate | null;
    handedBackOf?: HandedBackOf | null;
    teamRightsOf?: TeamRightsOf | null;
    teamNamesOf?: TeamNamesOf | null;
    teamIdOf?: ((session: WorkspaceSession) => string | null) | null;
    teamMemberIdOf?: ((session: WorkspaceSession) => string | null) | null;
    itemTransitionHooks?: ItemTransitionHooks;
    itemTransitionFacts?: WorkspaceSession['itemTransitionFacts'];
    itemHooks?: ItemHooks;
    projectCreateHooks?: ProjectCreateHooks;
    projectMigrationHooks?: ProjectMigrationHooks;
  }) {
    this.db = opts.db;
    this.info = opts.info;
    this.baseActor = opts.actor;
    this.appVersion = opts.appVersion;
    this.clock = opts.clock ?? (() => new Date());
    this.lock = opts.lock ?? null;
    this.methodBlockValidators = opts.methodBlockValidators ?? new Map();
    this.projectDataProbes = opts.projectDataProbes ?? new Map();
    this.viewColumnProviders = opts.viewColumnProviders ?? new Map();
    this.lentWriteGate = opts.lentWriteGate ?? null;
    this.handedBackProvider = opts.handedBackOf ?? null;
    this.teamRightsOf = opts.teamRightsOf ?? null;
    this.teamNamesOf = opts.teamNamesOf ?? null;
    this.teamIdOf = opts.teamIdOf ?? null;
    this.teamMemberIdOf = opts.teamMemberIdOf ?? null;
    this.itemTransitionHooks = opts.itemTransitionHooks ?? new Map();
    this.itemTransitionFacts = opts.itemTransitionFacts ?? [];
    this.itemHooks = opts.itemHooks ?? { created: [], updated: [], hours: [], marked: [], undoing: [], gestures: new Map() };
    this.projectCreateHooks = opts.projectCreateHooks ?? new Map();
    this.projectMigrationHooks = opts.projectMigrationHooks ?? new Map();
  }

  /** Heure des écritures : l'instant imposé par `atInstant`, sinon l'heure du poste. */
  now(): string {
    return this.pinnedAt ?? this.clock().toISOString();
  }

  /**
   * RCD-12 (audit du 21/12/2026) : date du jour du poste (AAAA-MM-JJ, heure locale) de l'instant `now()`. Jamais la date en temps
   * universel (`now().slice(0, 10)`), qui donne la veille entre minuit et 1 h (2 h en été) à Paris : même date que les rappels
   * et les étapes de méthode (`dayOfInstant`).
   */
  today(): string {
    const at = new Date(this.now());
    return Number.isNaN(at.getTime()) ? this.now().slice(0, 10) : toIsoDate(at);
  }

  /** Instant imposé par `atInstant` (REP-IMP-3, K), `null` hors de celui-ci. */
  private pinnedAt: string | null = null;

  /**
   * Exécute `fn` (synchrone) avec **un seul instant** pour toutes les écritures : `now()` rend `at`. Les objets écrits par
   * un lot (import, annulation de lot) portent ainsi la même heure.
   */
  atInstant<T>(at: string, fn: () => T): T {
    const before = this.pinnedAt;
    this.pinnedAt = at;
    try {
      return fn();
    } finally {
      this.pinnedAt = before;
    }
  }

  /** Heure de l'horloge du poste, jamais l'instant imposé par `atInstant` : pour une échéance comparée à l'heure locale. */
  clockNow(): string {
    return this.clock().toISOString();
  }

  /**
   * Compte d'une opération de service en cours (CH-80, constat B-18 ; D3-3) : celui qui a configuré ou lancé
   * l'opération — les écritures faites en son nom lui sont attribuées (historique),
   * jamais au compte actif du poste au moment de l'écriture. Compte inconnu (`null`, titulaire du jeton non
   * résolu) : le compte du poste reste l'acteur.
   */
  private get serviceActor(): Actor | null {
    const service = currentCall()?.service;
    return service?.accountId ? { id: service.accountId, name: service.accountName } : null;
  }

  /**
   * Compte des écritures : celui de l'opération de service en cours (B-18) ; sinon le compte actif du poste (le profil
   * du poste). Il nomme les colonnes d'auteur du contenu et l'historique.
   */
  get actor(): Actor {
    return this.serviceActor ?? this.baseActor;
  }

  /** Change le compte actif du poste. */
  set actor(actor: Actor) {
    this.baseActor = actor;
  }

  /**
   * Appel en cours, vu par le garde d'un projet donné (F3B) : les modules n'importent pas le contexte d'appel (port réservé,
   * `capture-declarations`), la session leur donne ce qu'il faut. `handle` : l'opération de premier niveau (clé d'un accord
   * consommé), `null` hors appel d'API, pendant les contrôles ou après la fin de l'appel (écriture de fond).
   */
  /** Ce projet est-il une copie rendue sur ce poste (F3D, C4) ? `null` sinon. Une seule requête ; lecture seule. */
  handedBack(projectId: string): HandedBackInfo | null {
    return this.handedBackProvider?.(this, projectId).get(projectId) ?? null;
  }

  lentCallInfo(): LentCallInfo {
    const frame = currentCall();
    const op = currentOperation(frame);
    return {
      handle: op,
      method: op?.method ?? '',
      params: op?.params,
      depth: op && frame ? frame.depth : 0,
      service: !!frame?.service,
    };
  }

  /** Appel en cours, vu par les modules. */
  callInfo(): SessionCallInfo {
    const frame = currentCall();
    const op = frame?.operation && !frame.operation.ended ? frame.operation : null;
    return {
      operationId: op?.id ?? null,
      method: op?.method ?? null,
      depth: op ? frame!.depth : 0,
      service: frame?.service ?? null,
    };
  }

  /**
   * Exécute `fn` hors de l'opération en cours (trace d'un refus, boucle, minuterie) : ses écritures n'appartiennent à
   * aucun appel (revue P31-3). L'auteur est le compte actif du poste ; une
   * opération de service en cours reste appliquée. Jamais dans une transaction ouverte (erreur).
   */
  outsideOperation<T>(fn: () => T): T {
    // Dans une transaction ouverte, les écritures appartiendraient quand même à la transaction de l'opération (LP31-3).
    if (this.db.inTransaction) throw new Error('outsideOperation() ne peut pas être appelée dans une transaction ouverte.');
    return runOutsideCall(fn);
  }

  /** Identifiant d'une entité créée (nom gardé du pré-câblage P3-1 : il n'est plus jamais imposé, D-428). */
  newEntityId(): string {
    return newId();
  }

  /**
   * La même session sur une copie figée de la base (D-1280), pour une lecture qui dure : mêmes services et mêmes règles, rien ne s'y écrit
   * (la copie est ouverte en lecture seule). Nom, personne et heure sont ceux du moment de l'appel.
   */
  onFrozenCopy(db: Db): WorkspaceSession {
    const at = new Date(this.now());
    return new WorkspaceSession({
      ...this.opts,
      db,
      info: { ...this.info },
      actor: this.actor,
      clock: () => at,
      lock: null,
    });
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /**
   * Transaction atomique ; les notifications ne partent qu'après validation. Appelée dans une transaction déjà ouverte :
   * ouvre un SAVEPOINT (CH-80, constat D-10) dont l'échec annule les seules écritures et notifications de `fn`.
   */
  tx<T>(fn: () => T): T {
    if (this.db.inTransaction) {
      // Imbriquée : SAVEPOINT (CH-80, D-10). Si l'échec est rattrapé par l'extérieur, les notifications
      // déjà accumulées par `fn` sont annulées aussi — sinon elles partirait au commit externe pour des
      // écritures qui n'existent plus.
      const noticesBefore = this.pending.length;
      try {
        return this.db.transaction(fn);
      } catch (e) {
        this.pending.length = noticesBefore;
        throw e;
      }
    }
    this.requireLockOwned();
    let result: T;
    try {
      result = this.db.transaction(() => {
        this.hooks?.afterBegin();
        const out = fn();
        this.hooks?.beforeCommit();
        return out;
      });
    } catch (e) {
      this.pending = [];
      throw e;
    }
    // Le COMMIT est acquis. Un écran disparu ou un écouteur fautif ne doit jamais faire
    // croire à un rollback (ni déclencher la compensation des fichiers déjà persistés).
    const notices = this.pending;
    this.pending = [];
    if (notices.length > 0) {
      for (const listener of [...this.listeners]) {
        try {
          listener(notices);
        } catch {
          // Les autres consommateurs reçoivent encore les changements. Le résultat durable
          // reste celui de la transaction ; la prochaine lecture recharge l'état courant.
        }
      }
    }
    return result;
  }

  /** Vrai pendant un essai : un service qui retient en mémoire ce qu'il vient de voir écrire ne retient rien. */
  rehearsing = false;

  /**
   * Essai (D-980) : fait vraiment ce que fait `fn`, avec tous les contrôles, rend son résultat, puis annule toutes ses écritures et ses
   * notifications. Rien n'est validé, même processus arrêté au milieu.
   */
  rehearse<T>(fn: () => T): T {
    const undo = new Error('Essai terminé : tout est annulé.');
    const before = this.rehearsing;
    let done: { value: T } | null = null;
    this.rehearsing = true;
    try {
      this.tx(() => {
        done = { value: fn() };
        throw undo;
      });
    } catch (e) {
      if (e !== undo) throw e;
    } finally {
      this.rehearsing = before;
    }
    return done!.value;
  }

  /**
   * Lot atomique (audit du 2026-12-11, DATA-01) : ouvre une transaction de premier niveau qui reste ouverte entre
   * plusieurs appels. Chaque `tx` faite ensuite est un SAVEPOINT de ce lot ; ses notifications attendent la validation
   * du lot. `commitBatch` valide tout et notifie ; `abortBatch` annule tout, sans notifier. Processus arrêté avant la
   * validation : rien n'est gardé (annulation par SQLite à la réouverture). Une seule transaction ouverte à la fois.
   */
  beginBatch(): void {
    if (this.closed) throw new PosError('WORKSPACE_NOT_OPEN', 'Aucun Espace de travail n’est ouvert.');
    if (this.batchOpen || this.db.inTransaction) throw new PosError('CONFLICT', 'Une autre opération est en cours : réessayez dans un instant.');
    this.requireLockOwned();
    this.db.begin();
    this.pending = [];
    this.batchOpen = true;
    try {
      this.hooks?.afterBegin();
    } catch (e) {
      this.abortBatch();
      throw e;
    }
  }

  private lockLostLogged = false;

  /**
   * RCD-02 et FSE-01 (audit du 21/12/2026) : avant chaque écriture de premier niveau (transaction, lot), le jeton du verrou
   * de l'espace est relu. Repris sur un autre poste après confirmation, l'espace n'est plus écrit ici : l'écriture est
   * refusée avec un message clair, et la session reste en lecture jusqu'à sa fermeture (fermer puis rouvrir l'espace).
   * L'autre poste qui ferme ne rend pas la main (V-09) ; seul le jeton revenu (reprise échouée ailleurs, verrou remis) la rend.
   * À appeler aussi juste avant d'écrire un fichier de l'espace hors d'une transaction (fichier de clé, V-02).
   */
  requireLockOwned(): void {
    if (!this.lock || this.lock.stillOwned()) return;
    // Fermée ici, le verrou est rendu : personne n'a repris l'espace.
    if (this.closed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant ce geste. Rouvrez-le, puis recommencez.');
    if (!this.lockLostLogged) {
      this.lockLostLogged = true;
      logTech({ code: 'LOCK_LOST' });
    }
    throw new PosError('WORKSPACE_LOCKED', LOCK_LOST_MESSAGE, { lockLost: true });
  }

  /** Vrai quand le verrou de l'espace a été repris ailleurs : plus aucune écriture n'est acceptée ici (RCD-02). */
  get lockLost(): boolean {
    return !!this.lock && !this.lock.stillOwned();
  }

  get inBatch(): boolean {
    return this.batchOpen;
  }

  commitBatch(): void {
    if (!this.batchOpen) throw new PosError('CONFLICT', 'Aucune opération en plusieurs étapes n’est ouverte.');
    // Relecture RCD-02 (point 4) : espace repris ailleurs pendant le lot : le lot est annulé, rien n'est validé.
    if (this.lock && !this.lock.stillOwned()) {
      this.abortBatch();
      this.requireLockOwned();
    }
    try {
      this.hooks?.beforeCommit();
    } catch (e) {
      this.abortBatch();
      throw e;
    }
    try {
      this.db.commit();
    } catch (e) {
      // Base en échec, ou geste refusé dans un projet partagé (D-535) : tout est annulé, fichiers du lot compris.
      this.abortBatch();
      throw e;
    }
    this.batchOpen = false;
    this.batchCleanups = [];
    this.endBatch(true);
    const notices = this.pending;
    this.pending = [];
    if (notices.length > 0) {
      for (const listener of [...this.listeners]) {
        try {
          listener(notices);
        } catch {
          /* même règle qu'après une transaction : la validation est acquise */
        }
      }
    }
  }

  abortBatch(): void {
    if (!this.batchOpen) return;
    this.batchOpen = false;
    this.pending = [];
    const cleanups = this.batchCleanups;
    this.batchCleanups = [];
    this.db.rollback();
    // D-345 : fichiers écrits par les appels du lot annulé, retirés après l'annulation de la base (jamais avant).
    // Le dernier écrit d'abord : il a pu remplacer ce qu'un autre avait posé.
    for (const fn of cleanups.reverse()) {
      try {
        fn();
      } catch {
        /* un fichier verrouillé reste en place, sans ligne qui le référence */
      }
    }
    this.endBatch(false);
  }

  private endBatch(committed: boolean): void {
    const ends = this.batchEnds.splice(0);
    for (const fn of committed ? ends : ends.reverse()) fn(committed);
  }

  /** D-490 : `fn` est appelée une fois le lot ouvert validé ou annulé ; elle ne lève jamais. */
  onBatchEnd(fn: (committed: boolean) => void): void {
    this.batchEnds.push(fn);
  }

  /**
   * D-345 : à appeler par un service qui écrit un fichier pendant un lot ouvert (`inBatch`) ; `fn` le retire si le lot est
   * annulé, et est oubliée à la validation. Sans lot : sans effet.
   */
  onBatchAbort(fn: () => void): void {
    // Geste mené sur une vue : rien n'est encore écrit, et c'est lui qui défait ce qu'il publie (`shared/share-run.ts`).
    if (this.batchOpen && !inView()) this.batchCleanups.push(fn);
  }

  /**
   * Exécute `fn` au nom d'une opération de service (P3-2, D3-3 : connecteur, import, extension, assistant) : l'historique
   * nomme l'opération, et la garde d'un projet prêté la tient pour un appelant automatique (F3B).
   */
  runServiceOperation<T>(operation: ServiceOperation, fn: () => T): T {
    return runAsServiceOperation(operation, fn);
  }

  /** Ajoute un événement d'historique (doit être appelé dans `tx`), au nom de `actor`. */
  record(input: RecordInput): { id: string; seq: number } {
    if (!this.db.inTransaction) throw new Error('record() doit être appelé dans une transaction.');
    const id = newId();
    const author = this.actor;
    const r = this.db.run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.recordedAs?.at ?? this.now(),
      input.recordedAs ? input.recordedAs.actorId : author.id,
      input.recordedAs?.actorName ?? author.name,
      input.projectId,
      input.entityKind,
      input.entityId,
      input.action,
      JSON.stringify(input.changes ?? []),
      input.data === undefined ? null : JSON.stringify(input.data),
      input.correlationId ?? null,
    );
    // Maillon du Journal chaîné (D-397, DATA-N12) : cette seule ligne, dans la même transaction.
    extendEventChain(this.db, r.lastInsertRowid - 1);
    this.pending.push({ entityKind: input.entityKind, entityId: input.entityId, projectId: input.noticeWithoutProject ? null : input.projectId, action: input.action });
    return { id, seq: r.lastInsertRowid };
  }

  /** Mode équipe (D-532) : un seul abonné, le relevé des changements. */
  setTransactionHooks(hooks: TransactionHooks | null): void {
    this.hooks = hooks;
  }

  /** Avis de changement sans événement : lignes reçues d'un autre ordinateur. Part après la validation, comme ceux de `record`. */
  notify(notice: ChangeNotice): void {
    if (!this.db.inTransaction) throw new Error('notify() doit être appelé dans une transaction.');
    this.pending.push(notice);
  }

  onChange(listener: (notices: ChangeNotice[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Service rattaché à la session, créé à la demande (utilisé aussi par les modules). */
  service<T>(key: string, factory: (session: WorkspaceSession) => T): T {
    if (!this.services.has(key)) this.services.set(key, factory(this));
    return this.services.get(key) as T;
  }

  get methods(): MethodService {
    return this.service('core.methods', (s) => new MethodService(s));
  }
  get projects(): ProjectService {
    return this.service('core.projects', (s) => new ProjectService(s));
  }
  get items(): ItemService {
    return this.service('core.items', (s) => new ItemService(s));
  }
  get links(): LinkService {
    return this.service('core.links', (s) => new LinkService(s));
  }
  get proposals(): ProposalService {
    return this.service('core.proposals', (s) => new ProposalService(s));
  }
  get baselines(): BaselineService {
    return this.service('core.baselines', (s) => new BaselineService(s));
  }
  get phases(): PhaseService {
    return this.service('core.phases', (s) => new PhaseService(s));
  }
  get expectedItems(): ExpectedItems {
    return this.service('core.expectedItems', (s) => new ExpectedItems(s));
  }
  get projectMigrations(): ProjectMigrationService {
    return this.service('core.projectMigrations', (s) => new ProjectMigrationService(s));
  }
  get projectSpaces(): ProjectSpaceService {
    return this.service('core.projectSpaces', (s) => new ProjectSpaceService(s));
  }
  get history(): HistoryService {
    return this.service('core.history', (s) => new HistoryService(s));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.listeners.clear();
    try {
      this.abortBatch();
      this.disposeServices();
      stopFileChecks(this.db);
      this.db.close();
    } finally {
      this.lock?.release();
    }
  }

  /**
   * Libère, à la fermeture de l'espace, les services qui ont une méthode `dispose()`, dans l'ordre inverse de leur
   * création (demande L-12, choix réversible) : un dossier privé de session est ainsi vidé sans attendre la sortie du
   * processus. Un échec n'arrête ni les autres libérations ni la fermeture de la base.
   */
  private disposeServices(): void {
    const services = [...this.services.values()].reverse();
    this.services.clear();
    for (const service of services) {
      const dispose = (service as { dispose?: unknown } | null)?.dispose;
      if (typeof dispose !== 'function') continue;
      try {
        dispose.call(service);
      } catch {
        // la sortie du processus reste le dernier recours du service
      }
    }
  }
}
