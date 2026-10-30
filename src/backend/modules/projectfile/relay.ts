/**
 * Relais d'un projet (F3, UC-42 partiel) : accès à la table `project_relays` (propre au poste) et lecture de l'état des
 * relais de ce poste. Aucune écriture dans ce fichier à ce stade ; les transitions (donner, rendre, reprendre la main,
 * prolonger) viennent aux étapes suivantes. Lecture seule, refusée en espace d'équipe.
 */
import type { ProjectRelayView } from '../../../core/contracts/api/projectfile';
import type { RelayClosedReason, RelayKind, RelayRole, RelayState } from '../../../core/contracts/project-relay';
import { displayText } from '../../../core/domain/project-file';
import { relayDue } from '../../../core/domain/project-relay';
import { dueText } from '../../../core/domain/relay-text';
import type { WorkspaceSession } from '../../workspace/session';

export const RELAY_TABLE = 'project_relays';

export interface RelayRow {
  id: string;
  project_id: string;
  role: RelayRole;
  kind: RelayKind;
  state: RelayState;
  closed_reason: RelayClosedReason | null;
  offer_id: string;
  counterpart_id: string | null;
  counterpart_name: string | null;
  until_date: string | null;
  opened_at: string;
  closed_at: string | null;
  state_head_event_id: string | null;
  state_events: number | null;
  state_rows_sha256: string | null;
  file_name: string | null;
  file_body_sha256: string | null;
  motive: string | null;
}

/** Le relais ouvert d'un projet sur ce poste (au plus un : index unique partiel). */
export function openRelayOf(session: WorkspaceSession, projectId: string): RelayRow | null {
  return session.db.get<RelayRow>(`SELECT * FROM ${RELAY_TABLE} WHERE project_id = ? AND state = 'open'`, projectId) ?? null;
}

/** Ligne qui porte un dernier état commun : celle désignée par `inReplyTo` (son `offer_id`), sinon la plus récente. */
export function commonStateRelay(session: WorkspaceSession, projectId: string, inReplyTo?: string | null): RelayRow | null {
  if (inReplyTo) {
    return session.db.get<RelayRow>(`SELECT * FROM ${RELAY_TABLE} WHERE project_id = ? AND offer_id = ? AND state_rows_sha256 IS NOT NULL ORDER BY opened_at DESC, rowid DESC LIMIT 1`, projectId, inReplyTo) ?? null;
  }
  return session.db.get<RelayRow>(`SELECT * FROM ${RELAY_TABLE} WHERE project_id = ? AND state_rows_sha256 IS NOT NULL ORDER BY opened_at DESC, rowid DESC LIMIT 1`, projectId) ?? null;
}

/** Jour AAAA-MM-JJ du poste (l'horloge de la session, injectée dans les essais). */
export function todayOf(session: WorkspaceSession): string {
  return session.now().slice(0, 10);
}

/** Les relais de ce poste, ouverts d'abord (les plus récents en tête), avec l'échéance calculée d'après le jour de ce poste. */
export function listRelays(session: WorkspaceSession): ProjectRelayView[] {
  const today = todayOf(session);
  const rows = session.db.all<RelayRow & { project_name: string | null }>(
    `SELECT r.*, p.name AS project_name FROM ${RELAY_TABLE} r LEFT JOIN projects p ON p.id = r.project_id
     ORDER BY (r.state = 'open') DESC, r.opened_at DESC, r.rowid DESC`,
  );
  return rows.map((r) => {
    const due = r.state === 'open' ? relayDue(r.until_date, today) : { state: 'none' as const, days: 0 };
    return {
      id: r.id,
      projectId: r.project_id,
      projectName: displayText(r.project_name ?? ''),
      role: r.role,
      kind: r.kind,
      state: r.state,
      closedReason: r.closed_reason,
      counterpartName: r.counterpart_name === null ? null : displayText(r.counterpart_name),
      until: r.until_date,
      openedAt: r.opened_at,
      closedAt: r.closed_at,
      due: { ...due, text: dueText(due, r.until_date) },
      fileWritten: r.file_name !== null,
    };
  });
}
