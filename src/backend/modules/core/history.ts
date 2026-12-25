/** Lecture de l'historique (UC-37). L'écriture passe exclusivement par `WorkspaceSession.record`. */
import type { Change, HistoryEvent, LinkEnd } from '../../../core/contracts/entities';
import type { StateCategory } from '../../../core/contracts/method';
import { parseJson } from '../../util/json';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';

interface EventRow {
  seq: number;
  id: string;
  at: string;
  actor_id: string | null;
  actor_name: string | null;
  project_id: string | null;
  entity_kind: string;
  entity_id: string;
  action: string;
  changes: string;
  data: string | null;
  correlation_id: string | null;
}

export const toEvent = (r: EventRow): HistoryEvent => ({
  seq: Number(r.seq),
  id: r.id,
  at: r.at,
  actorId: r.actor_id,
  actorName: r.actor_name,
  projectId: r.project_id,
  entityKind: r.entity_kind,
  entityId: r.entity_id,
  action: r.action,
  changes: parseJson<Change[]>(r.changes, []),
  data: parseJson<unknown>(r.data, null),
  correlationId: r.correlation_id,
});

/**
 * Ligne `link_ends` (lot L5, §D1/D8 — même lecture que `links.ts`, recopiée ici : ce fichier-là appartient au lot
 * L5-3 en vol). La charge D8 est renvoyée telle que stockée ; les valeurs absentes replient plutôt que de mentir.
 */
interface LinkEndRow {
  item_id: string;
  project_id: string;
  ref: string | null;
  title: string | null;
  state_label: string | null;
  category: string | null;
  deleted: number | null;
  computed_at: string | null;
}

const toLinkEnd = (r: LinkEndRow): LinkEnd => ({
  itemId: r.item_id,
  projectId: r.project_id,
  ref: r.ref ?? '',
  title: r.title ?? '',
  stateLabel: r.state_label,
  category: (r.category ?? null) as StateCategory | null,
  deleted: r.deleted === 1,
  computedAt: r.computed_at ?? '',
});

/** Paramètres de lecture ; `includeIncomingLinks` n'a d'effet qu'avec `projectId` (EC-14, lot R1). */
export interface HistoryListParams {
  projectId?: string | undefined;
  entityId?: string | undefined;
  limit?: number | undefined;
  beforeSeq?: number | undefined;
  /**
   * Ajoute aux événements du projet ceux des liens d'autres projets qui le visent (`data.toProjectId`, écrit par
   * `links.create` et `links.delete`) : une dépendance entre projets apparaît aussi dans l'historique du projet amont,
   * sans second événement stocké. L'événement garde son `projectId` (celui du projet aval, propriétaire du lien).
   */
  includeIncomingLinks?: boolean | undefined;
  /** Genres d'événement à garder (TL2) : filtrés dans la requête, avant la borne ; absent : tous. Valeurs déjà validées par le contrat. */
  kinds?: readonly string[] | undefined;
  /** Exceptions justifiées seules (`isDerogation` de l'écran) : filtrées dans la requête, avant la borne. */
  derogations?: true | undefined;
}

/**
 * Borne par défaut de `list` (COORD-FUITES-D268, relance 1, B1).
 */
export const HISTORY_DEFAULT_LIMIT = 200;

export class HistoryService {
  constructor(private readonly s: WorkspaceSession) {}

  list(params: HistoryListParams = {}): HistoryEvent[] {
    const incoming = params.includeIncomingLinks === true && params.projectId !== undefined;
    // `kinds` s'applique à l'ensemble de la clause du projet (ET, clause entière entre parenthèses), avant `LIMIT` ; les genres sont
    // des valeurs liées, jamais du texte assemblé.
    const kinds = params.kinds ?? [];
    // DATA-N11 : clauses posées seulement quand le filtre est donné (un « ? IS NULL OR … » empêche SQLite de lire par
    // index) : l'historique d'un projet se lit par `events_project`, celui d'un élément par `events_entity`. Les liens
    // entrants d'autres projets (`includeIncomingLinks`) restent lus par balayage : rares et bornés par `LIMIT`.
    const where: string[] = [];
    const args: unknown[] = [];
    if (params.projectId !== undefined && params.projectId !== null) {
      if (incoming) {
        where.push(`(project_id = ? OR (entity_kind = 'link' AND project_id <> ? AND json_extract(data, '$.toProjectId') = ?))`);
        args.push(params.projectId, params.projectId, params.projectId);
      } else {
        where.push('project_id = ?');
        args.push(params.projectId);
      }
    }
    if (params.entityId !== undefined && params.entityId !== null) {
      where.push('entity_id = ?');
      args.push(params.entityId);
    }
    // Suite gardée à part (D-485) : au Journal, plus dans l'historique du projet ni de ses éléments.
    if (where.length > 0) where.push(liveEvent(this.s.db, 'events'));
    if (params.beforeSeq !== undefined && params.beforeSeq !== null) {
      where.push('seq < ?');
      args.push(params.beforeSeq);
    }
    if (kinds.length > 0) {
      where.push(`entity_kind IN (${kinds.map(() => '?').join(', ')})`);
      args.push(...kinds);
    }
    if (params.derogations) where.push(`((action = 'transitioned' AND json_extract(data, '$.derogation') IS NOT NULL) OR (action IN ('milestone_decided', 'closed') AND json_extract(data, '$.kind') = 'derogation'))`);
    return this.s.db
      .all<EventRow>(`SELECT * FROM events ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY seq DESC LIMIT ?`, ...args, params.limit ?? HISTORY_DEFAULT_LIMIT)
      .map((r) => this.withEnd(toEvent(r)));
  }

  /**
   * Résolution d'extrémité **à la lecture** (lot L5-4, arbitrage REP-20261009-1030 §7 — `events` reste en ajout
   * seul, rien n'est réécrit) : pour un événement de lien dont la cible (`data.toId`) n'est pas un objet de la
   * copie détenue, la charge D8 posée avec le lien (`link_ends` — même condition structurelle que
   * `isReplacementEnd`, MC108 : ligne pour la cible et objet absent d'`items`) est jointe au détail sous
   * `data.toEnd`, pour un rendu borné (référence, titre, état — jamais de nom ni de statut de projet cible).
   * Lien retiré (extrémité partie en CASCADE) ou objet présent : rien de joint, l'événement reste tel qu'écrit.
   */
  private withEnd(ev: HistoryEvent): HistoryEvent {
    if (ev.entityKind !== 'link' || !ev.data || typeof ev.data !== 'object') return ev;
    const data = ev.data as Record<string, unknown> & { toId?: unknown; toEnd?: unknown };
    if (typeof data.toId !== 'string' || data.toEnd !== undefined) return ev;
    const r = this.s.db.get<LinkEndRow>(
      `SELECT e.item_id, e.project_id, e.ref, e.title, e.state_label, e.category, e.deleted, e.computed_at
       FROM link_ends e
       WHERE e.link_id = ? AND e.item_id = ? AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = e.item_id)
       LIMIT 1`,
      ev.entityId,
      data.toId,
    );
    return r ? { ...ev, data: { ...data, toEnd: toLinkEnd(r) } } : ev;
  }
}
