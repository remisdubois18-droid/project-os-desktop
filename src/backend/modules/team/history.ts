/** Écritures acceptées de la portée « équipe », avec leur auteur prouvé par la signature du lot (D-1041) : ce que lit le journal commun. */
import { teamScopeKey, type TeamCell } from '../../../core/contracts/team';
import type { TeamWrite } from '../../../core/team/history';
import type { WorkspaceSession } from '../../workspace/session';
import { keyText, keyValues } from './changes/register';
import { teamHere } from './rights/port';

interface Row {
  gesture: string;
  member: string;
  at: string;
  tbl: string;
  key: string;
  kind: TeamWrite['kind'];
  cells: string;
}

export function teamHistory(s: WorkspaceSession, tables: readonly string[]): TeamWrite[] {
  const here = teamHere(s);
  if (!here) return [];
  const names = new Map(here.state.listMembers().map((m) => [m.id, m.name]));
  return s.db
    .all<Row>(
      `SELECT o.gesture_id AS gesture, o.member_id AS member, o.at, r.tbl, r.key, r.kind, r.cells FROM team_rows r
       JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
       WHERE r.tbl IN (${tables.map(() => '?').join(', ')}) AND r.scope = ? AND o.state = 'accepted'
       ORDER BY o.stamp, o.device_id, o.seq, r.n`,
      ...tables,
      teamScopeKey({ kind: 'team' }),
    )
    .map((r) => ({
      gesture: r.gesture,
      table: r.tbl,
      id: String(keyValues(r.key)[0]),
      kind: r.kind,
      cells: JSON.parse(r.cells) as TeamCell[],
      at: r.at,
      by: names.get(r.member) ?? 'Une personne de l’équipe',
      mine: r.member === here.memberId,
    }));
}

export function isReceivedEvent(s: WorkspaceSession, eventId: string): boolean {
  const memberId = teamHere(s)?.memberId ?? '';
  return s.db.get("SELECT 1 AS x FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq WHERE r.tbl = 'events' AND r.key = ? AND o.member_id <> ? LIMIT 1", keyText([eventId]), memberId) !== undefined;
}
