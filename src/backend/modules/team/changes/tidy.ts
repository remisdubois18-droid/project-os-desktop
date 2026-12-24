/**
 * Ménage du registre (D-532) : ce qu'une suppression définitive a effacé des tables quitte aussi le registre, une fois que plus personne ne peut
 * encore écrire sans la connaître. Les lignes restent, vidées : le contrôle des droits demande qui a changé quoi, et sur quel objet. Sans effet sur ce que le poste montre.
 */
import type { TeamCell, TeamSeen } from '../../../../core/contracts/team';
import { isPurgedEventData, scrubPurgedJson, type PurgedEventData } from '../../../../core/trash';
import type { OpRef } from '../../../../core/team/merge';
import type { Db } from '../../../db/sqlite';
import type { Capture } from './capture';
import type { Catalog, ExchangedTable } from './catalog';
import { blankCells, keyValues, type Register } from './register';
import { tidyTimes } from './time-rows';
import { erasuresOf } from './time-scope';

/** Ce que les autres ordinateurs encore dans l'équipe ont dit au même moment, dans une portée. */
export interface ScopeReports {
  /** Dernier lot d'ici sûrement déposé. */
  deposited: number;
  /** `received` : ce qu'il avait reçu et jugé ; `made` et `teamMade` : le dernier lot qu'il avait écrit, ici et dans la portée « équipe ». */
  others: readonly { deviceId: string; received: TeamSeen; made: number; teamMade: number }[];
}

interface Line {
  device_id: string;
  seq: number;
  n: number;
  key: string;
  kind: string;
  cells: string;
}

/** Dans la transaction de l'appelant. Vrai : des contenus ont été retirés. */
export function tidyScope(db: Db, catalog: Catalog, register: Register, capture: Capture, scope: string, reports: ScopeReports): boolean {
  const received = register.received(scope);
  // Un lot écrit avant d'avoir vu la suppression est peut-être encore en route.
  const team = register.received('team');
  if (reports.others.some((o) => (received[o.deviceId] ?? 0) < o.made || (team[o.deviceId] ?? 0) < o.teamMade)) return false;
  const everyoneHas = ({ deviceId, seq }: OpRef): boolean => reports.others.every((o) => (o.deviceId === deviceId ? o.made : (o.received[deviceId] ?? 0)) >= seq);

  const own = register.writer()?.deviceId ?? '';
  const held = Math.min(reports.deposited, ...reports.others.map((o) => o.received[own] ?? 0));
  // Ceux de l'équipe restent entiers chez leur auteur. Des autres il garde le scellé, dont il refait l'enveloppe si la place les perd (D-546), tant que leur contenu est au registre.
  if (scope !== 'team') db.run(`UPDATE team_ops SET envelope = json_set(envelope, '$.data', '') WHERE scope = ? AND device_id = ? AND seq <= ? AND json_extract(envelope, '$.data') <> ''`, scope, own, held);
  // Ceux des autres, de même : ce que tous ont reçu n'est plus à redonner.
  if (scope !== 'team') {
    for (const { d } of db.all<{ d: string }>('SELECT DISTINCT device_id AS d FROM team_kept WHERE scope = ?', scope)) {
      const all = Math.min(...reports.others.map((o) => (o.deviceId === d ? o.made : (o.received[d] ?? 0))));
      db.run('DELETE FROM team_kept WHERE scope = ? AND device_id = ? AND seq <= ?', scope, d, Math.min(all, Number.MAX_SAFE_INTEGER));
    }
  }

  const project = register.scopes().find((s) => s.key === scope)?.project ?? null;
  if (project !== null && erasuresOf(scope) !== scope) return tidyTimes(db, scope, project);

  const known = db
    .all<{ device_id: string; seq: number; last: number }>(
      `SELECT DISTINCT p.device_id, p.seq, o.seq + o.part_of - o.part_n AS last FROM team_purged p JOIN team_ops o ON o.scope = p.scope AND o.device_id = p.device_id AND o.seq = p.seq
       WHERE p.scope = ? AND p.tidied = 0`,
      scope,
    )
    .filter((p) => everyoneHas({ deviceId: p.device_id, seq: p.last }) && (p.device_id !== own || p.last <= reports.deposited));
  if (known.length === 0) return false;
  const gone = new Map<string, string>();
  for (const p of known) db.run('UPDATE team_purged SET tidied = 1 WHERE scope = ? AND device_id = ? AND seq = ?', scope, p.device_id, p.seq);
  for (const r of db.all<{ id: string; purge_id: string }>('SELECT id, purge_id FROM team_purged WHERE scope = ? AND tidied = 1 ORDER BY stamp DESC', scope)) gone.set(r.id, r.purge_id);

  const whole = project !== null && gone.has(project);
  for (const table of catalog.tables) tidyTable(db, register, capture, scope, table, gone, whole, (l) => l.kind === 'purge' && known.some((p) => p.device_id === l.device_id && l.seq >= p.seq && l.seq <= p.last));

  const cited = new Set(db.all<{ cells: string }>("SELECT cells FROM team_rows WHERE cells LIKE '%\"large\"%'").flatMap((r) => (JSON.parse(r.cells) as TeamCell[]).flatMap((c) => ('large' in c ? [c.large] : []))));
  for (const { sha256 } of db.all<{ sha256: string }>('SELECT sha256 FROM team_texts')) if (!cited.has(sha256)) db.run('DELETE FROM team_texts WHERE sha256 = ?', sha256);
  return true;
}

function tidyTable(db: Db, register: Register, capture: Capture, scope: string, table: ExchangedTable, gone: Map<string, string>, whole: boolean, erased: (l: Line) => boolean): void {
  const lines = db.all<Line>('SELECT device_id, seq, n, key, kind, cells FROM team_rows WHERE scope = ? AND tbl = ?', scope, table.name);
  const write = (l: Line, cells: readonly TeamCell[]): void => {
    const text = JSON.stringify(cells);
    if (text !== l.cells) db.run('UPDATE team_rows SET cells = ? WHERE scope = ? AND device_id = ? AND seq = ? AND n = ?', text, scope, l.device_id, l.seq, l.n);
  };
  const cellsOf = (l: Line): TeamCell[] => JSON.parse(l.cells) as TeamCell[];
  if (whole) return lines.forEach((l) => write(l, blankCells(cellsOf(l))));
  if (table.name === 'events') return lines.forEach((l) => write(l, withoutErased(capture, table, l, cellsOf(l), gone)));
  const withoutIds = (c: TeamCell): TeamCell => {
    if (!table.scrubbed.includes(c.column)) return c;
    if ('value' in c) return typeof c.value === 'string' ? { ...c, value: scrubPurgedJson(c.value, ids) ?? c.value } : c;
    const text = register.hasText(c.large) ? scrubPurgedJson(register.text(c.large), ids) : null;
    return text === null ? c : { ...c, large: register.keepText(text) };
  };
  const byKey = new Map<string, Line[]>();
  for (const l of lines) byKey.set(l.key, [...(byKey.get(l.key) ?? []), l]);
  const parents = new Set(table.references.filter((r) => r.required && r.from.length === 1).map((r) => r.from[0]!));
  const ids = new Set(gone.keys());
  for (const [key, all] of byKey) {
    const id = table.key.length === 1 ? String(keyValues(key)[0]) : null;
    const lost = all.some(erased) || (id !== null && gone.has(id)) || (parents.size > 0 && all.some((l) => l.kind === 'insert' && cellsOf(l).some((c) => parents.has(c.column) && 'value' in c && gone.has(String(c.value)))));
    if (lost) {
      for (const l of all) write(l, blankCells(cellsOf(l)));
      // Ce qui en dépendait part à son tour : les tables se suivent, parentes d'abord.
      if (id !== null && !gone.has(id)) gone.set(id, '');
    } else if (table.scrubbed.length > 0) {
      for (const l of all) write(l, cellsOf(l).map(withoutIds));
    }
  }
}

/** Un événement garde son jeton : celui que le poste montre, ou, s'il n'en montre rien (lot refusé), celui de la suppression. */
function withoutErased(capture: Capture, table: ExchangedTable, l: Line, cells: TeamCell[], gone: ReadonlyMap<string, string>): TeamCell[] {
  const shown = capture.read(table, l.key);
  let token: string | null = null;
  if (shown) token = typeof shown.data === 'string' && isPurgedEventData(JSON.parse(shown.data)) ? shown.data : null;
  else {
    const entity = cells.find((c) => c.column === 'entity_id');
    const cited = [entity && 'value' in entity ? String(entity.value) : '', ...(l.cells.match(UUIDS) ?? [])].map((id) => gone.get(id)).filter((p) => p);
    if (cited[0]) token = JSON.stringify({ purged: cited[0] } satisfies PurgedEventData);
  }
  return token === null ? cells : cells.map((c) => (c.column === 'data' ? { column: 'data', value: token } : c.column === 'changes' ? { column: 'changes', value: '[]' } : c));
}
const UUIDS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
