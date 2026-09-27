/**
 * Session d'un espace ouvert : connexion SQLite, acteur courant, transactions, historique
 * et notifications de changement. Tous les services d'écriture passent par `tx()` et `record()`
 * afin que chaque modification et son événement d'historique soient atomiques.
 */
import type { Actor, Change, ChangeNotice, EntityKind, Id, WorkspaceInfo } from '../../core/contracts/entities';
import { newId } from '../../core/domain/ids';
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
import type { MethodBlockValidators, ProjectDataProbes, ViewColumnProviders } from '../modules/types';
import type { WorkspaceLock } from './lock';

export interface RecordInput {
  projectId: Id | null;
  entityKind: EntityKind;
  entityId: string;
  action: string;
  changes?: Change[];
  data?: unknown;
  correlationId?: string | null;
}

export type Clock = () => Date;

export class WorkspaceSession {
  readonly db: Db;
  actor: Actor;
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
  private pending: ChangeNotice[] = [];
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
  }) {
    this.db = opts.db;
    this.info = opts.info;
    this.actor = opts.actor;
    this.appVersion = opts.appVersion;
    this.clock = opts.clock ?? (() => new Date());
    this.lock = opts.lock ?? null;
    this.methodBlockValidators = opts.methodBlockValidators ?? new Map();
    this.projectDataProbes = opts.projectDataProbes ?? new Map();
    this.viewColumnProviders = opts.viewColumnProviders ?? new Map();
  }

  now(): string {
    return this.clock().toISOString();
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /** Transaction atomique ; les notifications ne partent qu'après validation. */
  tx<T>(fn: () => T): T {
    if (this.db.inTransaction) return fn();
    try {
      const result = this.db.transaction(fn);
      const notices = this.pending;
      this.pending = [];
      if (notices.length > 0) for (const l of this.listeners) l(notices);
      return result;
    } catch (e) {
      this.pending = [];
      throw e;
    }
  }

  /** Ajoute un événement d'historique (doit être appelé dans `tx`). */
  record(input: RecordInput): { id: string; seq: number } {
    if (!this.db.inTransaction) throw new Error('record() doit être appelé dans une transaction.');
    const id = newId();
    const r = this.db.run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      this.now(),
      this.actor.id,
      this.actor.name,
      input.projectId,
      input.entityKind,
      input.entityId,
      input.action,
      JSON.stringify(input.changes ?? []),
      input.data === undefined ? null : JSON.stringify(input.data),
      input.correlationId ?? null,
    );
    this.pending.push({ entityKind: input.entityKind, entityId: input.entityId, projectId: input.projectId, action: input.action });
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
      this.db.close();
    } finally {
      this.lock?.release();
    }
  }
}
