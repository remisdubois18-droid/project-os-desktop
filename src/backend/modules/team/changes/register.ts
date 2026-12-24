/**
 * Registre des lots (D-532) : lecture et écriture des tables `team_*`, sans règle de réunion. Rien n'est gardé en mémoire d'une transaction à
 * l'autre, sauf des listes `seen` que leur numéro désigne pour toujours : une transaction annulée ne laisse donc aucune trace.
 */
import { teamScopeKey, type TeamAct, type TeamCell, type TeamHeads, type TeamOp, type TeamRow, type TeamScope, type TeamSeen } from '../../../../core/contracts/team';
import { canonicalJson } from '../../../../core/domain/canonical';
import { UUID_PATTERN } from '../../../../core/domain/ids';
import type { OpRef } from '../../../../core/team/merge';
import type { Db } from '../../../db/sqlite';
import { sha256 } from '../../../util/hash';
import type { ExchangedTable, Row, Value } from './catalog';
import type { Write } from './fold';

export const keyText = (key: readonly (string | number)[]): string => JSON.stringify(key);
export const keyOf = (table: ExchangedTable, row: Row): string => keyText(table.key.map((c) => row[c] as string | number));
export const keyValues = (key: string): (string | number)[] => JSON.parse(key) as (string | number)[];

export type OpState = 'waiting' | 'accepted' | 'refused';

export interface OpHeader extends OpRef {
  scope: string;
  opId: string;
  gestureId: string;
  memberId: string;
  method: string;
  at: string;
  schema: string;
  part: { n: number; of: number };
  stamp: string;
  files: TeamOp['files'];
  acts: TeamAct[];
  sha256: string | null;
  state: OpState;
  reason: string | null;
}

/** Un lot en attente, avec les listes de son en-tête. */
export interface WaitingOp extends OpHeader {
  news: { seen: TeamHeads; teamSeen: TeamHeads };
}

export interface Head {
  seq: number;
  sha256: string | null;
  stamp: string;
  seen: TeamSeen;
  teamSeen: TeamSeen;
}

interface OpLine {
  scope: string;
  device_id: string;
  seq: number;
  op_id: string;
  gesture_id: string;
  member_id: string;
  method: string;
  at: string;
  schema: string;
  part_n: number;
  part_of: number;
  stamp: string;
  news: string | null;
  files: string;
  acts: string;
  sha256: string | null;
  state: OpState;
  reason: string | null;
}
const OP_COLUMNS = 'scope, device_id, seq, op_id, gesture_id, member_id, method, at, schema, part_n, part_of, stamp, news, files, acts, sha256, state, reason';
const toOp = (r: OpLine): OpHeader => ({
  scope: r.scope,
  deviceId: r.device_id,
  seq: r.seq,
  opId: r.op_id,
  gestureId: r.gesture_id,
  memberId: r.member_id,
  method: r.method,
  at: r.at,
  schema: r.schema,
  part: { n: r.part_n, of: r.part_of },
  stamp: r.stamp,
  files: JSON.parse(r.files) as TeamOp['files'],
  acts: JSON.parse(r.acts) as TeamAct[],
  sha256: r.sha256,
  state: r.state,
  reason: r.reason,
});

export class Register {
  private readonly seens = new Map<number, TeamSeen>();
  constructor(private readonly db: Db) {}

  /* ---------------------------------------------------------------- Portées */

  scopes(): { key: string; scope: TeamScope; project: string | null }[] {
    return this.db
      .all<{ scope: string; descriptor: string; of_project: string | null }>('SELECT scope, descriptor, of_project FROM team_scopes WHERE closed_at IS NULL ORDER BY scope')
      .map((r) => ({ key: r.scope, scope: JSON.parse(r.descriptor) as TeamScope, project: r.of_project }));
  }
  isOpen(scope: string): boolean {
    return this.db.get('SELECT 1 AS x FROM team_scopes WHERE scope = ? AND closed_at IS NULL', scope) !== undefined;
  }
  addScope(scope: TeamScope, at: string): void {
    this.db.run('INSERT INTO team_scopes (scope, descriptor, of_project, since) VALUES (?, ?, ?, ?)', teamScopeKey(scope), JSON.stringify(scope), scope.kind === 'project' ? scope.id : null, at);
  }
  closeScope(scope: string, at: string): void {
    this.db.run('UPDATE team_scopes SET closed_at = ? WHERE scope = ?', at, scope);
  }

  /* ---------------------------------------------------------------- Auteur d'ici */

  writer(): { deviceId: string; memberId: string; stamp: string } | null {
    const r = this.db.get<{ device_id: string; member_id: string; stamp: string }>('SELECT device_id, member_id, stamp FROM team_writer');
    return r ? { deviceId: r.device_id, memberId: r.member_id, stamp: r.stamp } : null;
  }
  setWriter(deviceId: string, memberId: string, stamp: string): void {
    this.db.run('INSERT INTO team_writer (id, device_id, member_id, stamp) VALUES (1, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET device_id = excluded.device_id, member_id = excluded.member_id, stamp = excluded.stamp', deviceId, memberId, stamp);
  }
  setStamp(stamp: string): void {
    this.db.run('UPDATE team_writer SET stamp = ? WHERE id = 1', stamp);
  }

  /* ---------------------------------------------------------------- Où en est chacun */

  private seenId(seen: TeamSeen): number {
    const text = canonicalJson(seen);
    this.db.run('INSERT INTO team_seens (seen) VALUES (?) ON CONFLICT (seen) DO NOTHING', text);
    return this.db.get<{ id: number }>('SELECT id FROM team_seens WHERE seen = ?', text)!.id;
  }
  /** Numéro repris par une autre liste après une annulation : la mémoire se vérifie par le texte, jamais par le seul numéro. */
  private seen(id: number, text: string): TeamSeen {
    const known = this.seens.get(id);
    if (known && this.texts.get(id) === text) return known;
    const seen = JSON.parse(text) as TeamSeen;
    if (this.seens.size > 5_000) {
      this.seens.clear();
      this.texts.clear();
    }
    this.seens.set(id, seen);
    this.texts.set(id, text);
    return seen;
  }
  private readonly texts = new Map<number, string>();

  heads(scope: string): Map<string, Head> {
    return new Map(
      this.db
        .all<{ device_id: string; seq: number; sha256: string | null; stamp: string; a: number; at: string; b: number; bt: string }>(
          `SELECT h.device_id, h.seq, h.sha256, h.stamp, a.id AS a, a.seen AS at, b.id AS b, b.seen AS bt
           FROM team_heads h JOIN team_seens a ON a.id = h.seen_id JOIN team_seens b ON b.id = h.team_seen_id WHERE h.scope = ?`,
          scope,
        )
        .map((r) => [r.device_id, { seq: r.seq, sha256: r.sha256, stamp: r.stamp, seen: this.seen(r.a, r.at), teamSeen: this.seen(r.b, r.bt) }]),
    );
  }
  received(scope: string): TeamSeen {
    return Object.fromEntries(this.db.all<{ device_id: string; seq: number }>('SELECT device_id, seq FROM team_heads WHERE scope = ?', scope).map((r) => [r.device_id, r.seq]));
  }
  setHead(scope: string, deviceId: string, head: Head): void {
    this.db.run(
      `INSERT INTO team_heads (scope, device_id, seq, sha256, stamp, seen_id, team_seen_id) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (scope, device_id) DO UPDATE SET seq = excluded.seq, sha256 = excluded.sha256, stamp = excluded.stamp, seen_id = excluded.seen_id, team_seen_id = excluded.team_seen_id`,
      scope,
      deviceId,
      head.seq,
      head.sha256,
      head.stamp,
      this.seenId(head.seen),
      this.seenId(head.teamSeen),
    );
  }

  /* ---------------------------------------------------------------- Lots */

  op(scope: string, { deviceId, seq }: OpRef): OpHeader | null {
    const r = this.db.get<OpLine>(`SELECT ${OP_COLUMNS} FROM team_ops WHERE scope = ? AND device_id = ? AND seq = ?`, scope, deviceId, seq);
    return r ? toOp(r) : null;
  }
  waiting(scope: string, { deviceId, seq }: OpRef): WaitingOp | null {
    const r = this.db.get<OpLine>(`SELECT ${OP_COLUMNS} FROM team_ops WHERE scope = ? AND device_id = ? AND seq = ? AND state = 'waiting'`, scope, deviceId, seq);
    return r ? { ...toOp(r), news: JSON.parse(r.news!) as WaitingOp['news'] } : null;
  }
  /** Ordinateurs qui ont des lots en attente dans une portée. */
  waitingDevices(scope: string): string[] {
    return this.db.all<{ d: string }>("SELECT DISTINCT device_id AS d FROM team_ops WHERE scope = ? AND state = 'waiting' ORDER BY device_id", scope).map((r) => r.d);
  }
  seensOf(scope: string, { deviceId, seq }: OpRef): { seen: TeamSeen; teamSeen: TeamSeen } | null {
    const r = this.db.get<{ a: number; at: string; b: number; bt: string }>(
      `SELECT a.id AS a, a.seen AS at, b.id AS b, b.seen AS bt FROM team_ops o JOIN team_seens a ON a.id = o.seen_id JOIN team_seens b ON b.id = o.team_seen_id
       WHERE o.scope = ? AND o.device_id = ? AND o.seq = ?`,
      scope,
      deviceId,
      seq,
    );
    return r ? { seen: this.seen(r.a, r.at), teamSeen: this.seen(r.b, r.bt) } : null;
  }

  addOp(op: OpHeader, rows: readonly TeamRow[], extra: { news?: WaitingOp['news']; seen?: TeamSeen; teamSeen?: TeamSeen; envelope?: string | null }): void {
    this.db.run(
      `INSERT INTO team_ops (scope, device_id, seq, op_id, gesture_id, member_id, method, at, schema, part_n, part_of, stamp, news, seen_id, team_seen_id, files, acts, sha256, envelope, state, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      op.scope,
      op.deviceId,
      op.seq,
      op.opId,
      op.gestureId,
      op.memberId,
      op.method,
      op.at,
      op.schema,
      op.part.n,
      op.part.of,
      op.stamp,
      extra.news ? JSON.stringify(extra.news) : null,
      extra.seen ? this.seenId(extra.seen) : null,
      extra.teamSeen ? this.seenId(extra.teamSeen) : null,
      JSON.stringify(op.files),
      JSON.stringify(op.acts),
      op.sha256,
      extra.envelope ?? null,
      op.state,
      op.reason,
    );
    rows.forEach((r, n) => {
      this.db.run('INSERT INTO team_rows (scope, device_id, seq, n, tbl, key, kind, cells) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', op.scope, op.deviceId, op.seq, n, r.table, keyText(r.key), r.kind, JSON.stringify(r.cells));
    });
  }
  /** Tour venu : listes entières et verdict. */
  settleOp(scope: string, { deviceId, seq }: OpRef, seen: TeamSeen, teamSeen: TeamSeen, state: 'accepted' | 'refused', reason: string | null): void {
    this.db.run(
      "UPDATE team_ops SET news = CASE scope WHEN 'team' THEN news END, seen_id = ?, team_seen_id = ?, state = ?, reason = ? WHERE scope = ? AND device_id = ? AND seq = ?",
      this.seenId(seen),
      this.seenId(teamSeen),
      state,
      reason,
      scope,
      deviceId,
      seq,
    );
  }
  setVerdict(scope: string, { deviceId, seq }: OpRef, state: 'accepted' | 'refused', reason: string | null): void {
    this.db.run('UPDATE team_ops SET state = ?, reason = ? WHERE scope = ? AND device_id = ? AND seq = ?', state, reason, scope, deviceId, seq);
  }
  rowsOf(scope: string, { deviceId, seq }: OpRef): TeamRow[] {
    return this.db
      .all<{ tbl: string; key: string; kind: TeamRow['kind']; cells: string }>('SELECT tbl, key, kind, cells FROM team_rows WHERE scope = ? AND device_id = ? AND seq = ? ORDER BY n', scope, deviceId, seq)
      .map((r) => ({ table: r.tbl, key: keyValues(r.key), kind: r.kind, cells: JSON.parse(r.cells) as TeamCell[] }));
  }

  /* ---------------------------------------------------------------- Écritures d'une ligne */

  writes(scope: string, table: string, key: string): Write[] {
    return this.db
      .all<{ device_id: string; seq: number; stamp: string; kind: TeamRow['kind']; cells: string; s: number; seen: string }>(
        `SELECT r.device_id, r.seq, o.stamp, r.kind, r.cells, s.id AS s, s.seen FROM team_rows r
         JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
         JOIN team_seens s ON s.id = o.seen_id
         WHERE r.tbl = ? AND r.key = ? AND r.scope = ? AND o.state = 'accepted' ORDER BY o.stamp`,
        table,
        key,
        scope,
      )
      .map((r) => ({ deviceId: r.device_id, seq: r.seq, stamp: r.stamp, seen: this.seen(r.s, r.seen), kind: r.kind, cells: JSON.parse(r.cells) as TeamCell[] }));
  }
  /** Portée ouverte où cette ligne est connue. */
  scopeOf(table: string, key: string): string | null {
    return (
      this.db.get<{ scope: string }>(
        `SELECT r.scope FROM team_rows r JOIN team_scopes s ON s.scope = r.scope JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
         WHERE r.tbl = ? AND r.key = ? AND s.closed_at IS NULL AND o.state = 'accepted' LIMIT 1`,
        table,
        key,
      )?.scope ?? null
    );
  }

  /* ---------------------------------------------------------------- Textes longs */

  keepText(text: string): string {
    const sha = sha256(text);
    this.db.run('INSERT INTO team_texts (sha256, text) VALUES (?, ?) ON CONFLICT (sha256) DO NOTHING', sha, text);
    return sha;
  }
  hasText(sha: string): boolean {
    return this.db.get('SELECT 1 AS x FROM team_texts WHERE sha256 = ?', sha) !== undefined;
  }
  readonly text = (sha: string): string => {
    const r = this.db.get<{ text: string }>('SELECT text FROM team_texts WHERE sha256 = ?', sha);
    if (!r) throw new Error('Un texte long de la ligne manque au registre.');
    return r.text;
  };

  /* ---------------------------------------------------------------- Faits de naissance */

  /**
   * Valeurs de naissance d'une ligne : sa première création reçue. `except` : lots à ne pas compter (celui qu'on juge). Gardées, pour les seuls
   * identifiants, après le retrait des écritures.
   */
  birth(scope: string, table: string, key: string, except: readonly OpRef[] = []): Row | null {
    const rows = this.db
      .all<{ device_id: string; seq: number; cells: string }>(
        `SELECT r.device_id, r.seq, r.cells FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
         WHERE r.tbl = ? AND r.key = ? AND r.scope = ? AND r.kind = 'insert' AND o.state <> 'waiting' ORDER BY o.stamp`,
        table,
        key,
        scope,
      )
      .filter((r) => !except.some((e) => e.deviceId === r.device_id && e.seq === r.seq));
    if (rows[0]) return birthFacts(JSON.parse(rows[0].cells) as TeamCell[]);
    const kept = this.db.get<{ facts: string }>('SELECT facts FROM team_births WHERE scope = ? AND tbl = ? AND key = ?', scope, table, key);
    return kept ? (JSON.parse(kept.facts) as Row) : null;
  }
}

const FACT_NAME = /^(id|type_key|kind|entity_kind)$|_id$/;
/** Identifiants et sortes d'une ligne, sans aucun texte saisi. */
export function birthFacts(cells: readonly TeamCell[]): Row {
  const out: Record<string, Value> = {};
  for (const c of cells) {
    if (!('value' in c) || c.key !== undefined || !FACT_NAME.test(c.column)) continue;
    if (c.value === null || typeof c.value === 'number' || !c.column.endsWith('_id') || UUID_PATTERN.test(c.value)) out[c.column] = c.value;
  }
  return out;
}
