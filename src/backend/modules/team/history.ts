/** Écritures acceptées de la portée « équipe », avec leur auteur prouvé par la signature du lot (D-1041) : ce que lit le journal commun. */
import { teamScopeKey, type TeamAct, type TeamCell } from '../../../core/contracts/team';
import type { TeamWrite } from '../../../core/team/history';
import type { TeamWho } from '../../../core/team/who';
import type { WorkspaceSession } from '../../workspace/session';
import { MAX_AHEAD_MS, parseHlc } from '../../../core/team/hlc';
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
  deviceId: string;
  seq: number;
  stamp: string;
}

/**
 * L'heure écrite est-elle en retard sur ce que l'ordinateur avait déjà reçu ? La date logique d'un lot ne recule jamais. Une horloge peut avancer de
 * `MAX_AHEAD_MS` sans être arrêtée, et entraîner celle des autres : cet écart-là ne dit rien.
 */
const isLate = (r: Pick<Row, 'at' | 'stamp'>): boolean => parseHlc(r.stamp).wall - Date.parse(r.at) > 2 * MAX_AHEAD_MS;

export function teamHistory(s: WorkspaceSession, tables: readonly string[]): TeamWrite[] {
  const here = teamHere(s);
  if (!here) return [];
  const names = new Map(here.state.listMembers().map((m) => [m.id, m.name]));
  return s.db
    .all<Row>(
      `SELECT o.gesture_id AS gesture, o.member_id AS member, o.at, o.device_id AS deviceId, o.seq, o.stamp, r.tbl, r.key, r.kind, r.cells FROM team_rows r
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
      deviceId: r.deviceId,
      seq: r.seq,
      late: isLate(r),
    }));
}

const TEAM = teamScopeKey({ kind: 'team' });
export const receivedHeads = (s: WorkspaceSession): Record<string, number> => Object.fromEntries(s.db.all<{ id: string; seq: number }>('SELECT device_id AS id, seq FROM team_heads WHERE scope = ?', TEAM).map((r) => [r.id, r.seq]));

/** Ce qu'avait reçu la personne qui a accepté cet ordinateur. */
export function headsAtEntry(s: WorkspaceSession): Record<string, number> {
  const deviceId = teamHere(s)?.deviceId;
  if (deviceId === undefined) return {};
  const rows = s.db.all<{ acts: string; seen: string; deviceId: string; seq: number }>("SELECT o.acts, s.seen, o.device_id AS deviceId, o.seq FROM team_ops o JOIN team_seens s ON s.id = o.seen_id WHERE o.scope = ? AND o.state = 'accepted' AND o.acts LIKE '%device-add%'", TEAM);
  const entry = rows.find((r) => (JSON.parse(r.acts) as TeamAct[]).some((a) => a.kind === 'device-add' && a.device.id === deviceId));
  return entry ? { ...(JSON.parse(entry.seen) as Record<string, number>), [entry.deviceId]: entry.seq } : {};
}

export function isReceivedEvent(s: WorkspaceSession, eventId: string): boolean {
  const memberId = teamHere(s)?.memberId ?? '';
  return s.db.get("SELECT 1 AS x FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq WHERE r.tbl = 'events' AND r.key = ? AND o.member_id <> ? LIMIT 1", keyText([eventId]), memberId) !== undefined;
}

export const whoOf = (s: WorkspaceSession): TeamWho => ({
  members: () => {
    const here = teamHere(s);
    return here ? here.state.listMembers().map((m) => ({ id: m.id, name: m.name, me: m.id === here.memberId })) : [];
  },
  isShared: (table, id) => s.db.get('SELECT 1 AS x FROM team_rows WHERE scope = ? AND tbl = ? AND key = ? LIMIT 1', TEAM, table, keyText([id])) !== undefined,
});
