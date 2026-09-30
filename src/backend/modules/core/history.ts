/** Lecture de l'historique (UC-37). L'écriture passe exclusivement par `WorkspaceSession.record`. */
import type { Change, HistoryEvent } from '../../../core/contracts/entities';
import { parseJson } from '../../util/json';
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

/** Paramètres de lecture ; `includeIncomingLinks` n'a d'effet qu'avec `projectId` (EC-14, lot R1). */
export interface HistoryListParams {
  projectId?: string | undefined;
  entityId?: string | undefined;
  limit?: number | undefined;
  beforeSeq?: number | undefined;
  /**
   * Ajoute aux événements du projet ceux des liens d'autres projets qui le visent (`data.toProjectId`, écrit par
   * `links.create` et `links.delete`) : une dépendance entre projets apparaît aussi dans l'historique du projet amont,
   * sans second événement stocké. L'événement garde son `projectId` (celui du projet aval, propriétaire du lien) ; le
   * filtre des droits (`filterResult`) le traite donc comme un événement de ce projet-là.
   */
  includeIncomingLinks?: boolean | undefined;
}

export class HistoryService {
  constructor(private readonly s: WorkspaceSession) {}

  list(params: HistoryListParams = {}): HistoryEvent[] {
    const incoming = params.includeIncomingLinks === true && params.projectId !== undefined;
    return this.s.db
      .all<EventRow>(
        `SELECT * FROM events
         WHERE (? IS NULL OR project_id = ?
                OR (? = 1 AND entity_kind = 'link' AND project_id <> ? AND json_extract(data, '$.toProjectId') = ?))
           AND (? IS NULL OR entity_id = ?) AND (? IS NULL OR seq < ?)
         ORDER BY seq DESC LIMIT ?`,
        params.projectId ?? null,
        params.projectId ?? null,
        incoming ? 1 : 0,
        params.projectId ?? null,
        params.projectId ?? null,
        params.entityId ?? null,
        params.entityId ?? null,
        params.beforeSeq ?? null,
        params.beforeSeq ?? null,
        params.limit ?? 200,
      )
      .map(toEvent);
  }
}
