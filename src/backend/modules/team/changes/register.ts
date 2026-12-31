/**
 * Registre des lots (D-532) : lecture et écriture des tables `team_*`, sans règle de réunion. Rien n'est gardé en mémoire d'une transaction à
 * l'autre, sauf des listes `seen` que leur numéro désigne pour toujours : une transaction annulée ne laisse donc aucune trace.
 */
import { scryptSync } from 'node:crypto';
import { PosError } from '../../../../core/contracts/errors';
import { teamScopeKey, type TeamAct, type TeamCell, type TeamHeads, type TeamOp, type TeamRow, type TeamScope, type TeamSeen } from '../../../../core/contracts/team';
import { canonicalJson } from '../../../../core/domain/canonical';
import { UUID_PATTERN } from '../../../../core/domain/ids';
import { knewOp, type OpRef } from '../../../../core/team/merge';
import { eraseLines } from '../../../../core/team/rights/erased';
import { ADMIN_TABLE_RULES, PROJECT_TABLE_RULES } from '../../../../core/team/rights/tables';
import { memberNameKey } from '../../../../core/team/names';
import type { Db } from '../../../db/sqlite';
import { sha256 } from '../../../util/hash';
import type { ExchangedTable, Row } from './catalog';
import type { Write } from './fold';
import { projectOf } from './time-scope';

const ADMINS = teamScopeKey({ kind: 'admins' });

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

/** À qui est un projet, d'après les actes acceptés de l'équipe. */
export interface ProjectOwners {
  /** Membres qui ont un jour partagé ce projet, ou dont un ordinateur l'a créé. */
  ofProject(projectId: string): ReadonlySet<string>;
  ofDevice(deviceId: string): string;
}

export class Register {
  private readonly seens = new Map<number, TeamSeen>();
  constructor(private readonly db: Db) {}

  /* ---------------------------------------------------------------- Portées */

  scopes(): { key: string; scope: TeamScope; project: string | null }[] {
    return this.db
      .all<{ scope: string; descriptor: string }>('SELECT scope, descriptor FROM team_scopes WHERE closed_at IS NULL ORDER BY scope')
      .map((r) => ({ key: r.scope, scope: JSON.parse(r.descriptor) as TeamScope }))
      .map((x) => ({ ...x, project: projectOf(x.scope) }));
  }
  isOpen(scope: string): boolean {
    return this.db.get('SELECT 1 AS x FROM team_scopes WHERE scope = ? AND closed_at IS NULL', scope) !== undefined;
  }
  /** À qui sont les projets : posé par le moteur, qui lit les actes de l'équipe. */
  owners: () => ProjectOwners = () => ({ ofProject: () => new Set(), ofDevice: (id) => id });
  /** Portée sous laquelle ce projet s'est échangé ici en dernier, arrêtée ou non. */
  lastScopeOf(project: string): TeamScope | null {
    const found = this.db.get<{ descriptor: string }>('SELECT descriptor FROM team_scopes WHERE of_project = ? ORDER BY closed_at IS NULL DESC, closed_at DESC LIMIT 1', project);
    return found ? (JSON.parse(found.descriptor) as TeamScope) : null;
  }
  addScope(scope: TeamScope, at: string): void {
    this.db.run('INSERT INTO team_scopes (scope, descriptor, of_project, since) VALUES (?, ?, ?, ?)', teamScopeKey(scope), JSON.stringify(scope), scope.kind === 'project' ? scope.id : null, at);
  }
  closedAt(scope: string): string | null {
    return this.db.get<{ at: string | null }>('SELECT closed_at AS at FROM team_scopes WHERE scope = ?', scope)?.at ?? null;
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
  /** Lots jugés depuis cette date, toutes portées, dans l'ordre des dates : un lot y vient toujours après ceux qu'il cite. */
  settledSince(stamp: string): { scope: string; deviceId: string; seq: number }[] {
    return this.db.all("SELECT scope, device_id AS deviceId, seq FROM team_ops WHERE stamp >= ? AND part_n = 1 AND state <> 'waiting' ORDER BY stamp, scope = 'team' DESC", stamp);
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
  setSeens(scope: string, { deviceId, seq }: OpRef, seen: TeamSeen, teamSeen: TeamSeen, news: WaitingOp['news'] | null): void {
    this.db.run('UPDATE team_ops SET seen_id = ?, team_seen_id = ?, news = ? WHERE scope = ? AND device_id = ? AND seq = ?', this.seenId(seen), this.seenId(teamSeen), news && JSON.stringify(news), scope, deviceId, seq);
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
      .all<{ device_id: string; seq: number; stamp: string; method: string; kind: TeamRow['kind']; cells: string; s: number; seen: string }>(
        `SELECT r.device_id, r.seq, o.stamp, o.method, r.kind, r.cells, s.id AS s, s.seen FROM team_rows r
         JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
         JOIN team_seens s ON s.id = o.seen_id
         WHERE r.tbl = ? AND r.key = ? AND r.scope = ? AND o.state = 'accepted' ORDER BY o.stamp`,
        table,
        key,
        scope,
      )
      .map((r) => ({ deviceId: r.device_id, seq: r.seq, stamp: r.stamp, seen: this.seen(r.s, r.seen), kind: r.kind, cells: JSON.parse(r.cells) as TeamCell[], cleaning: r.method.startsWith('trash.') }));
  }
  /** Un lot qui dit connaître `since` alors que son auteur n'avait lu que `seen` ne doit pas écraser sans avis ce qu'un collègue a écrit entre les deux. */
  requireUntouched(scope: string, rows: readonly TeamRow[], writer: string, seen: TeamSeen, since: TeamSeen): TeamSeen {
    const missed = (w: Write): boolean => w.deviceId !== writer && w.seq > (seen[w.deviceId] ?? 0) && w.seq <= (since[w.deviceId] ?? 0);
    if (!rows.some((r) => this.writes(scope, r.table, keyText(r.key)).some(missed))) return since;
    throw new PosError('CONFLICT', 'Un collègue a changé la même ligne avant que cet ordinateur rejoigne l’équipe. Son changement est gardé : refaites le vôtre s’il le faut.');
  }
  /**
   * Celles qui comptent pour montrer la ligne. Un administrateur peut taire l'arrivée d'une personne, et recréer sous le même identifiant ce qu'elle a
   * décidé : la création venue de l'ordinateur qui a fait l'identifiant l'emporte. Un arbitrage emporte ses projets.
   */
  counted(scope: string, table: string, key: string, writes: readonly Write[]): readonly Write[] {
    // Une note, une mesure, un gain ou un projet cité n'est à personne : retiré par l'un, il se remet par un autre.
    const rule = ADMIN_TABLE_RULES[table];
    if (scope !== ADMINS || (rule?.remove && rule.key.length > 1)) return writes;
    const [id] = keyValues(key).map(String) as [string];
    const births = table === 'portfolio_arbitration_projects' ? this.writes(scope, 'portfolio_arbitrations', keyText([id])) : writes;
    const maker = births.find((w) => w.kind === 'insert' && isMadeBy(id, w.deviceId))?.deviceId;
    return maker === undefined ? writes : writes.filter((w) => w.kind !== 'insert' || w.deviceId === maker);
  }
  /** Projets que des lots reçus rattachent à cet arbitrage. */
  arbitrated(id: string): string[] {
    // « - » suit « , » : toutes les clés qui commencent par cet identifiant, par l'index.
    const start = JSON.stringify([id]).slice(0, -1);
    return this.db.all<{ key: string }>("SELECT DISTINCT key FROM team_rows WHERE scope = ? AND tbl = 'portfolio_arbitration_projects' AND key >= ? AND key < ?", ADMINS, `${start},`, `${start}-`).map((r) => r.key);
  }
  /** Portées ouvertes où cette ligne est connue : une seule, sauf identifiant copié. */
  scopesOf(table: string, key: string): { key: string; project: string | null }[] {
    return this.db
      .all<{ scope: string; descriptor: string }>(
        `SELECT DISTINCT r.scope, s.descriptor FROM team_rows r JOIN team_scopes s ON s.scope = r.scope JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
         WHERE r.tbl = ? AND r.key = ? AND s.closed_at IS NULL AND o.state = 'accepted' ORDER BY r.scope`,
        table,
        key,
      )
      .map((r) => ({ key: r.scope, project: projectOf(JSON.parse(r.descriptor) as TeamScope) }));
  }
  /** Noms de tous ceux qui sont ou ont été dans l'équipe, par `memberNameKey` ; aussi d'un acte refusé, qu'un autre peut rétablir. */
  memberNames(): ReadonlySet<string> {
    const acts = this.db.all<{ acts: string }>("SELECT acts FROM team_ops WHERE scope = 'team' AND acts <> '[]'").flatMap((r) => JSON.parse(r.acts) as TeamAct[]);
    return new Set(acts.flatMap((a) => ('member' in a ? [memberNameKey(a.member.name)] : [])));
  }
  knows(scope: string, table: string, key: string): boolean {
    return this.scopesOf(table, key).some((s) => s.key === scope);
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
   * Identifiants de naissance d'une ligne, et l'ordinateur qui l'a créée, parmi les lots que voyait l'auteur de `at`, refusés compris. D'abord une
   * création de l'ordinateur dont l'identifiant porte la marque ; sinon de celui qui a partagé (`by`) ; sinon la première acceptée ; sinon la première.
   * Là où une création refusée ne fixe rien (`retried`), une création acceptée passe avant toutes.
   * Un lot mal formé ne crée rien, ni un lot écarté (`mayBear`). `onlyRefused` : aucune création acceptée.
   */
  birth(scope: string, table: string, key: string, at: OpRef & { seen: TeamSeen; stamp: string }, mayBear: (ref: OpRef) => boolean, by: string | null): (OpRef & { row: Row; onlyRefused: boolean }) | null {
    const all = this.db
      .all<{ device_id: string; seq: number; stamp: string; state: OpState; cells: string }>(
        `SELECT r.device_id, r.seq, o.stamp, o.state, r.cells FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
         WHERE r.tbl = ? AND r.key = ? AND r.scope = ? AND r.kind = 'insert' AND o.state <> 'waiting' AND coalesce(o.reason, '') NOT IN ('malformed', 'dated') ORDER BY o.stamp`,
        table,
        key,
        scope,
      )
      .filter((r) => knewOp(at, { deviceId: r.device_id, seq: r.seq, stamp: r.stamp }) && (r.state === 'accepted' || mayBear({ deviceId: r.device_id, seq: r.seq })));
    const own = keyValues(key).length === 1 ? String(keyValues(key)[0]) : '';
    const maker = (from: typeof all) => from.find((r) => isMadeBy(own, r.device_id)) ?? from.find((r) => r.device_id === by);
    const accepted = all.filter((r) => r.state === 'accepted');
    const isRetried = Object.hasOwn(PROJECT_TABLE_RULES, table) && PROJECT_TABLE_RULES[table]!.retried;
    const first = (isRetried ? (maker(accepted) ?? accepted[0]) : undefined) ?? maker(all) ?? accepted[0] ?? all[0];
    return first ? { row: birthFacts(JSON.parse(first.cells) as TeamCell[]), deviceId: first.device_id, seq: first.seq, onlyRefused: accepted.length === 0 } : null;
  }
}

const marks = new Map<string, string>();
/**
 * Marque d'un ordinateur dans les identifiants qu'il fait (`setIdMaker`). Un ordinateur choisit son propre identifiant : le calcul, lent exprès,
 * empêche d'en essayer assez pour tomber sur la marque d'un autre.
 */
export function idMark(deviceId: string): string {
  let mark = marks.get(deviceId);
  if (mark === undefined) marks.set(deviceId, (mark = scryptSync(deviceId, 'project-os/marque', 6, { N: 16_384, r: 8, p: 1 }).toString('hex')));
  return mark;
}
export const isMadeBy = (id: string, deviceId: string): boolean => UUID_PATTERN.test(id) && id.endsWith(idMark(deviceId));

/** Aussi ce que les droits (D-535) lisent d'une ligne effacée : origine d'une proposition, cartes et règle d'une avance automatique. */
const FACT_NAME = /^(id|type_key|kind|entity_kind|source_kind|target_type_key|card|next_card|series|rule|flow|form|item|undone|target_card)$|_id$/;
const isFact = (c: TeamCell): c is Extract<TeamCell, { value: unknown }> =>
  'value' in c && c.key === undefined && FACT_NAME.test(c.column) && (c.value === null || typeof c.value === 'number' || !c.column.endsWith('_id') || UUID_PATTERN.test(c.value));

/** Identifiants et sortes d'une ligne, sans aucun texte saisi. */
export const birthFacts = (cells: readonly TeamCell[]): Row => Object.fromEntries(cells.filter(isFact).map((c) => [c.column, c.value]));

/** Toutes les lignes d'un objet, vidées de ce qui a été saisi : le contrôle des droits y lit encore qui a changé quoi, et sur quel objet. */
export const blankLines = (table: ExchangedTable, lines: readonly { key: string; cells: readonly TeamCell[] }[], members: ReadonlySet<string>): TeamCell[][] =>
  eraseLines(table.name, table.key, lines.map((l) => ({ key: keyValues(l.key), cells: l.cells })), isFact, members);
