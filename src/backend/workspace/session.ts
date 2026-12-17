/**
 * Session d'un espace ouvert : connexion SQLite, acteur courant, transactions, historique
 * et notifications de changement. Tous les services d'écriture passent par `tx()` et `record()`
 * afin que chaque modification et son événement d'historique soient atomiques.
 *
 * Pré-câblages P3-1 et P3-2 (D3-2, D3-3) : l'auteur des écritures est le compte auteur pendant un rejeu (l'historique
 * peut nommer un auteur distinct que le rejeu porte, EC-56 : les droits restent ceux du compte auteur) ; les services
 * qui créent une entité répliquée prennent son identifiant par `newEntityId()` (imposé au rejeu) ; chaque transaction
 * d'un appel qui écrit dans l'historique est signalée au crochet de capture, dans la transaction ; une écriture faite au
 * nom d'une opération de service passe par la décision d'accès (`authorizeServiceWrite`).
 */
import { extendEventChain } from './event-chain';
import { PosError } from '../../core/contracts/errors';
import type { Actor, Change, ChangeNotice, EntityKind, Id, WorkspaceInfo } from '../../core/contracts/entities';
import { newId, UUID_PATTERN } from '../../core/domain/ids';
import { PARAMS_WITHHELD } from '../../core/contracts/capture';
import { currentCall, currentOperation, journalUnder, runAsServiceOperation, runOutsideCall, type ServiceOperation } from './call-context';
import type { Db } from '../db/sqlite';
import { HistoryService } from '../modules/core/history';
import { ItemService } from '../modules/core/items';
import { LinkService } from '../modules/core/links';
import { MethodService } from '../modules/core/methods';
import { BaselineService } from '../modules/core/baselines';
import { PhaseService } from '../modules/core/phases';
import { ProjectMigrationService } from '../modules/core/project-migration';
import { ProjectService } from '../modules/core/projects';
import { ProposalService } from '../modules/core/proposals';
import type {
  CaptureHook,
  MethodBlockValidators,
  ItemTransitionHooks,
  ProjectCreateHooks,
  ProjectDataProbes,
  ServiceWriteAction,
  ServiceWriteDecision,
  ServiceWriteInput,
  ServiceWriteTarget,
  LentWriteGate,
  HandedBackOf,
  HandedBackInfo,
  ViewColumnProviders,
  WriteAuthorizer,
} from '../modules/types';
import type { WorkspaceLock } from './lock';
import { stopFileChecks } from './file-checks';

/** Appel en cours pour le garde d'un projet donné (F3B) ; voir `WorkspaceSession.lentCallInfo`. */
export interface LentCallInfo {
  handle: object | null;
  method: string;
  params: unknown;
  depth: number;
  replayed: boolean;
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
   * mais l'avis envoyé aux écouteurs (`data.changed` à l'écran) n'en porte aucun. Posé par `access` pour un refus dont la réponse
   * a été rendue neutre : l'avis d'un refus sur un projet que le compte ne liste pas serait sinon distinct de celui d'un refus
   * sur un identifiant inexistant, qui n'a pas de projet. Absent : comportement inchangé.
   */
  noticeWithoutProject?: boolean;
}

export type Clock = () => Date;

/** Vue publique de l'appel en cours, pour les modules (contrôle d'accès au rejeu, journal de `sync`). */
export interface SessionCallInfo {
  operationId: string | null;
  method: string | null;
  depth: number;
  replayed: boolean;
  /**
   * Source du rejeu en cours (`ReplayRequest.source`, K14L-4) : `'point'` (le point rejoue : son horloge fait foi),
   * `'received'` (un poste rejoue une opération reçue du point, déjà acceptée) ; `null` hors rejeu ou si la source n'est
   * pas dite (le module applique alors la règle la plus stricte, celle du point).
   */
  replaySource: 'point' | 'received' | null;
  service: ServiceOperation | null;
}

export class WorkspaceSession {
  readonly db: Db;
  private baseActor: Actor;
  /** Crochet de capture (module `sync`, pré-câblage P3-1) ; `null` : aucune capture. */
  captureHook: CaptureHook | null = null;
  /** Décision des écritures de service (module `access`, pré-câblage P3-2) ; `null` : tout est permis. */
  writeAuthorizer: WriteAuthorizer | null = null;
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
  /** Crochets après transition d'un objet, fournis par les modules installés (SCR-A2b). */
  readonly itemTransitionHooks: ItemTransitionHooks;
  /** Crochets après création d'un projet, fournis par les modules installés (P1a). */
  readonly projectCreateHooks: ProjectCreateHooks;
  private pending: ChangeNotice[] = [];
  /** Lot atomique ouvert (DATA-01) : transaction de premier niveau tenue entre plusieurs appels. */
  private batchOpen = false;
  /** D-345 : nettoyages des fichiers écrits pendant le lot ouvert, faits seulement s'il est annulé. */
  private batchCleanups: (() => void)[] = [];
  private readonly listeners = new Set<(notices: ChangeNotice[]) => void>();
  private readonly services = new Map<string, unknown>();
  private closed = false;

  constructor(opts: {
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
    itemTransitionHooks?: ItemTransitionHooks;
    projectCreateHooks?: ProjectCreateHooks;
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
    this.itemTransitionHooks = opts.itemTransitionHooks ?? new Map();
    this.projectCreateHooks = opts.projectCreateHooks ?? new Map();
  }

  /**
   * Heure des écritures : celle de l'opération d'origine pendant le gestionnaire d'un rejeu (revue P31-7) ; sinon, et
   * pendant les contrôles d'accès (trace locale d'un refus), l'heure du poste (revue de levée LP31-4).
   */
  now(): string {
    return this.pinnedAt ?? (currentOperation()?.replay?.at || this.clock().toISOString());
  }

  /** Instant imposé par `atInstant` (REP-IMP-3, K), `null` hors de celui-ci. */
  private pinnedAt: string | null = null;

  /**
   * Exécute `fn` (synchrone) avec **un seul instant** pour toutes les écritures : `now()` rend `at`. L'opération journalisée
   * porte alors cet instant (`CaptureTransaction.at`), que les autres postes et le point reprennent au rejeu : les objets
   * écrits par un lot (import, annulation de lot) ont les mêmes heures partout (sinon chaque écriture locale a sa
   * milliseconde, le rejeu l'heure de l'opération, et la concordance voit une fausse divergence).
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

  /**
   * Heure de l'horloge de ce processus (poste ou point), **jamais** l'heure d'origine d'un rejeu (lot K-14, K14L-4) :
   * pour une échéance comparée à l'heure locale (`recordingShares.retire` : à l'origine et au point). Les écritures
   * gardent `now()`.
   */
  clockNow(): string {
    return this.clock().toISOString();
  }

  /**
   * Compte d'une opération de service en cours (CH-80, constat B-18 ; D3-3) : celui qui a configuré ou lancé
   * l'opération — les écritures faites en son nom lui sont attribuées (historique, journal de synchronisation),
   * jamais au compte actif du poste au moment de l'écriture. Compte inconnu (`null`, titulaire du jeton non
   * résolu) : le compte du poste reste l'acteur.
   */
  private get serviceActor(): Actor | null {
    const service = currentCall()?.service;
    return service?.accountId ? { id: service.accountId, name: service.accountName } : null;
  }

  /**
   * Compte des écritures : le compte auteur pendant un rejeu (réservé au module `sync`) ; celui de l'opération de
   * service en cours (B-18) ; sinon le compte actif du poste (ou le profil du poste en mode individuel). Il décide
   * des droits et nomme les colonnes d'auteur du contenu ; l'historique peut nommer un auteur distinct pendant un
   * rejeu (`historyActor`, EC-56). Propre à chaque appel : un rejeu ne change pas le compte d'un appel concurrent.
   */
  get actor(): Actor {
    const op = currentCall()?.operation;
    return op && !op.ended && op.replay ? op.replay.actor : (this.serviceActor ?? this.baseActor);
  }

  /** Change le compte actif du poste (jamais l'auteur d'un rejeu en cours). */
  set actor(actor: Actor) {
    this.baseActor = actor;
  }

  /**
   * Auteur inscrit à l'historique (`record()`) : pendant un rejeu, l'auteur distinct qu'il porte (EC-56,
   * `ReplayRequest.actorId`) ou, à défaut, le compte auteur ; sinon `actor`. Les droits restent décidés pour `actor`.
   */
  private get historyActor(): Actor {
    const op = currentCall()?.operation;
    return op && !op.ended && op.replay ? (op.replay.historyActor ?? op.replay.actor) : (this.serviceActor ?? this.baseActor);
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
      replayed: !!op?.replay,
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
      replayed: !!op?.replay,
      replaySource: op?.replay?.source ?? null,
      service: frame?.service ?? null,
    };
  }

  /**
   * « Journaliser sous » (REP-IMP) : déclare, avant la première écriture de l'appel de premier niveau, l'opération
   * réplicable du **même module** qui remplace cet appel local dans le journal de synchronisation (voir `journalUnder` de
   * `call-context.ts` ; contrôles du dispatcher). Passage par la session : un module n'atteint jamais le contexte d'appel.
   */
  journalUnder(method: string, params: unknown): void {
    journalUnder(method, params);
  }

  /**
   * Exécute `fn` hors de l'opération en cours (trace d'un refus, boucle, minuterie) : ses écritures sont signalées
   * `outside-call` et ne comptent pas dans l'opération (revue P31-3). L'auteur est le compte actif du poste ; une
   * opération de service en cours reste appliquée (décision d'accès). Jamais dans une transaction ouverte (erreur).
   */
  outsideOperation<T>(fn: () => T): T {
    // Dans une transaction ouverte, les écritures appartiendraient quand même à la transaction de l'opération (LP31-3).
    if (this.db.inTransaction) throw new Error('outsideOperation() ne peut pas être appelée dans une transaction ouverte.');
    return runOutsideCall(fn);
  }

  /**
   * Identifiant d'une **entité répliquée** créée (P3-1) : nouveau hors rejeu, noté dans l'opération en cours ; pendant un
   * rejeu, l'identifiant imposé suivant (jamais accepté d'un appel de l'interface). Divergence (plus d'identifiants
   * demandés qu'imposés) : `CONFLICT`, la transaction est annulée.
   */
  newEntityId(): string {
    const op = currentOperation();
    if (op?.replay) {
      const r = op.replay;
      const id = r.imposedIds[r.next];
      if (id === undefined) {
        r.diverged = true;
        throw new PosError('CONFLICT', 'Rejeu divergent : l’opération crée plus d’entités que l’original. Rien n’a été appliqué.', {
          operationId: op.id,
          imposed: r.imposedIds.length,
        });
      }
      // Un identifiant imposé n'a que la forme de ceux de l'application : il peut bâtir un chemin (SEC-REPLAY-NOYAU).
      if (!UUID_PATTERN.test(id)) {
        throw new PosError('VALIDATION', 'Identifiant reçu invalide : rien n’a été appliqué.', { operationId: op.id });
      }
      r.next += 1;
      op.createdIds.push(id);
      return id;
    }
    const id = newId();
    op?.createdIds.push(id);
    return id;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /**
   * Transaction atomique ; les notifications ne partent qu'après validation. Appelée dans une transaction déjà ouverte :
   * ouvre un SAVEPOINT (CH-80, constat D-10) dont l'échec annule les seules écritures et notifications de `fn`.
   * Transaction de premier niveau qui a écrit dans l'historique : signalée au crochet de capture **avant la
   * validation** (P3-1) ; annulée, elle ne laisse aucune trace dans l'opération (identifiants créés et rang de rejeu
   * rétablis).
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
    const op = currentOperation();
    const idsBefore = op?.createdIds.length ?? 0;
    const replayBefore = op?.replay?.next ?? 0;
    let counted = false;
    let result: T;
    try {
      result = this.db.transaction(() => {
        const changesBefore = this.totalChanges();
        const out = fn();
        const events = this.pending.length;
        const changes = this.totalChanges() - changesBefore;
        // Signalée si elle a écrit l'historique **ou** modifié des lignes sans historique (revue P31-11).
        if (events > 0 || changes > 0) {
          const hook = this.captureHook;
          if (hook) {
            const uncaptured = op ? op.uncaptured : 'outside-call';
            hook.onTransaction({
              operationId: op?.id ?? null,
              method: op?.method ?? null,
              params: op && !(uncaptured && PARAMS_WITHHELD.includes(uncaptured)) ? op.params : null,
              uncaptured,
              replayed: !!op?.replay,
              txIndex: op?.transactions ?? 0,
              createdIds: op ? op.createdIds.slice(idsBefore) : [],
              actor: this.actor,
              events,
              changes,
              notices: this.pending.map((n) => ({ entityKind: n.entityKind, entityId: n.entityId, action: n.action })),
              at: this.now(),
              session: this,
            });
          }
          if (op) {
            op.transactions += 1;
            op.session ??= this;
            counted = true;
          }
        }
        return out;
      });
    } catch (e) {
      this.pending = [];
      if (op) {
        op.createdIds.length = idsBefore;
        if (op.replay) op.replay.next = replayBefore;
        if (counted) op.transactions -= 1;
      }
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

  /**
   * Lot atomique (audit du 2026-12-11, DATA-01) : ouvre une transaction de premier niveau qui reste ouverte entre
   * plusieurs appels. Chaque `tx` faite ensuite est un SAVEPOINT de ce lot ; ses notifications attendent la validation
   * du lot. `commitBatch` valide tout et notifie ; `abortBatch` annule tout, sans notifier. Processus arrêté avant la
   * validation : rien n'est gardé (annulation par SQLite à la réouverture). Une seule transaction ouverte à la fois.
   */
  beginBatch(): void {
    if (this.closed) throw new PosError('WORKSPACE_NOT_OPEN', 'Aucun espace de travail n’est ouvert.');
    if (this.batchOpen || this.db.inTransaction) throw new PosError('CONFLICT', 'Une autre opération est en cours : réessayez dans un instant.');
    this.db.begin();
    this.pending = [];
    this.batchOpen = true;
  }

  get inBatch(): boolean {
    return this.batchOpen;
  }

  commitBatch(): void {
    if (!this.batchOpen) throw new PosError('CONFLICT', 'Aucune opération en plusieurs étapes n’est ouverte.');
    try {
      this.db.commit();
    } catch (e) {
      this.batchOpen = false;
      this.pending = [];
      this.batchCleanups = [];
      throw e;
    }
    this.batchOpen = false;
    this.batchCleanups = [];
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
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        /* un fichier verrouillé reste en place, sans ligne qui le référence */
      }
    }
  }

  /**
   * D-345 : à appeler par un service qui écrit un fichier pendant un lot ouvert (`inBatch`) ; `fn` le retire si le lot est
   * annulé, et est oubliée à la validation. Sans lot : sans effet.
   */
  onBatchAbort(fn: () => void): void {
    if (this.batchOpen) this.batchCleanups.push(fn);
  }

  /** Nombre cumulé de lignes modifiées par la connexion (SQLite `total_changes()`). */
  private totalChanges(): number {
    return Number(this.db.get<{ n: number }>('SELECT total_changes() AS n')?.n ?? 0);
  }

  /**
   * Exécute `fn` au nom d'une opération de service (P3-2, D3-3 : connecteur, import, extension, assistant) : chaque
   * écriture des services du noyau faite dans `fn` passe par la décision d'accès, pour le compte de l'opération.
   */
  runServiceOperation<T>(operation: ServiceOperation, fn: () => T): T {
    return runAsServiceOperation(operation, fn);
  }

  /**
   * Décision à blanc (P3-2) : ce que la décision d'accès répondrait pour cette écriture, sans rien écrire (analyse d'un
   * connecteur ou d'un import : objets refusés présentés avant l'application). Sans décision installée : permis.
   */
  checkServiceWrite(input: ServiceWriteInput): ServiceWriteDecision {
    return this.writeAuthorizer ? this.writeAuthorizer(input, this) : { allowed: true };
  }

  /**
   * Contrôle d'une écriture des services du noyau (P3-2) : sans effet hors d'une opération de service (un appel direct
   * est déjà contrôlé par le dispatcher) ; refus → `FORBIDDEN` (la transaction de l'écriture est annulée).
   */
  authorizeServiceWrite(action: ServiceWriteAction, method: string, target: ServiceWriteTarget): void {
    const operation = currentCall()?.service;
    if (!operation) return;
    const decision = this.checkServiceWrite({ operation, action, method, target });
    if (!decision.allowed) {
      // LIRE (M8, M2 de la relecture LHB) : aucun refus ne transmet la cible (valeurs actuelles d'un élément que le compte
      // peut ne pas lire) ; le message et les détails de la décision suffisent.
      throw new PosError('FORBIDDEN', decision.message, { operation, action, method, target: null, details: decision.details ?? null });
    }
  }

  /** Ajoute un événement d'historique (doit être appelé dans `tx`), au nom de `historyActor` (EC-56). */
  record(input: RecordInput): { id: string; seq: number } {
    if (!this.db.inTransaction) throw new Error('record() doit être appelé dans une transaction.');
    const id = newId();
    const author = this.historyActor;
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
  get projectMigrations(): ProjectMigrationService {
    return this.service('core.projectMigrations', (s) => new ProjectMigrationService(s));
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
