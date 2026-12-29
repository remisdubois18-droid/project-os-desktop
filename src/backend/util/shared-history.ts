/** Lecture du journal commun (D-1041) : les envois de l'équipe, et le Journal d'ici pour ce qui s'est fait sans elle. */
import { NO_TEAM_HISTORY, sharedHistory, TEAM_HISTORY_SERVICE, type LocalLine, type SharedHistory, type TeamHistory, type Teller, type HistoryStep } from '../../core/team/history';
import type { WorkspaceSession } from '../workspace/session';

export function readSharedHistory(s: WorkspaceSession, tables: readonly string[], kinds: readonly string[], tellerOf: (steps: readonly HistoryStep[]) => Teller): SharedHistory {
  const local = s.db.all<Omit<LocalLine, 'by' | 'text'> & { by: string | null; text: string | null }>(
    `SELECT id, entity_id AS entityId, at, actor_name AS by, json_extract(data, '$.summary') AS text FROM events WHERE entity_kind IN (${kinds.map(() => '?').join(', ')}) ORDER BY seq`,
    ...kinds,
  );
  const team = s.service<TeamHistory>(TEAM_HISTORY_SERVICE, () => NO_TEAM_HISTORY);
  const lines = local.flatMap((l): LocalLine[] => (l.text === null || team.isReceived(l.id) ? [] : [{ ...l, by: l.by ?? '', text: l.text }]));
  return sharedHistory(team.writes(tables), lines, tellerOf);
}
