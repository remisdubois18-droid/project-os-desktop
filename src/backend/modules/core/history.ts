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

export class HistoryService {
  constructor(private readonly s: WorkspaceSession) {}

  list(params: { projectId?: string | undefined; entityId?: string | undefined; limit?: number | undefined; beforeSeq?: number | undefined } = {}): HistoryEvent[] {
    return this.s.db
      .all<EventRow>(
        `SELECT * FROM events
         WHERE (? IS NULL OR project_id = ?) AND (? IS NULL OR entity_id = ?) AND (? IS NULL OR seq < ?)
         ORDER BY seq DESC LIMIT ?`,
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
