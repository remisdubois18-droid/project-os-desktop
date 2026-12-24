/**
 * Ménage du registre (D-532) : ce qu'une suppression définitive a effacé des tables quitte aussi le registre, une fois que plus personne ne peut
 * encore écrire sans la connaître. Restent des identifiants, que le contrôle des droits demande. Sans effet sur ce que le poste montre.
 */
import type { TeamCell, TeamSeen } from '../../../../core/contracts/team';
import { isPurgedEventData, scrubPurgedJson } from '../../../../core/trash';
import type { OpRef } from '../../../../core/team/merge';
import type { Db } from '../../../db/sqlite';
import type { Capture } from './capture';
import type { Catalog, ExchangedTable } from './catalog';
import { keyValues, type Register } from './register';

/** Ce que les autres ordinateurs encore dans l'équipe ont dit au même moment, dans une portée. */
export interface ScopeReports {
  /** Dernier lot d'ici sûrement déposé. */
  deposited: number;
  /** `received` : ce qu'il avait reçu et jugé ; `made` : le dernier lot qu'il avait écrit. */
  others: readonly { deviceId: string; received: TeamSeen; made: number }[];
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
  if (reports.others.some((o) => (received[o.deviceId] ?? 0) < o.made)) return false;
  const everyoneHas = ({ deviceId, seq }: OpRef): boolean => reports.others.every((o) => (o.deviceId === deviceId ? o.made : (o.received[deviceId] ?? 0)) >= seq);

  const own = register.writer()?.deviceId ?? '';
  const held = Math.min(reports.deposited, ...reports.others.map((o) => o.received[own] ?? 0));
  // Ceux de l'équipe restent chez leur auteur, qui peut ainsi remettre un fichier disparu du dossier partagé.
  if (scope !== 'team') db.run('UPDATE team_ops SET envelope = NULL WHERE scope = ? AND device_id = ? AND seq <= ? AND envelope IS NOT NULL', scope, own, held);

  const known = db
    .all<{ device_id: string; seq: number; last: number }>(
      `SELECT DISTINCT p.device_id, p.seq, o.seq + o.part_of - o.part_n AS last FROM team_purged p JOIN team_ops o ON o.scope = p.scope AND o.device_id = p.device_id AND o.seq = p.seq
       WHERE p.scope = ? AND p.tidied = 0`,
      scope,
    )
    .filter((p) => everyoneHas({ deviceId: p.device_id, seq: p.last }) && (p.device_id !== own || p.last <= reports.deposited));
  if (known.length === 0) return false;
  const gone = new Set<string>();
  for (const p of known) {
    for (const r of db.all<{ id: string }>('SELECT id FROM team_purged WHERE scope = ? AND device_id = ? AND seq = ?', scope, p.device_id, p.seq)) gone.add(r.id);
    db.run('UPDATE team_purged SET tidied = 1 WHERE scope = ? AND device_id = ? AND seq = ?', scope, p.device_id, p.seq);
  }
  const erasedBy = (l: Line): boolean => l.kind === 'purge' && known.some((p) => p.device_id === l.device_id && l.seq >= p.seq && l.seq <= p.last);

  const project = register.scopes().find((s) => s.key === scope)?.project ?? null;
  if (project !== null && gone.has(project)) db.run("DELETE FROM team_rows WHERE scope = ? AND NOT (tbl = 'projects' AND kind = 'purge')", scope);
  else for (const table of catalog.tables) tidyTable(db, register, capture, scope, table, gone, erasedBy);

  const cited = new Set(db.all<{ cells: string }>("SELECT cells FROM team_rows WHERE cells LIKE '%\"large\"%'").flatMap((r) => (JSON.parse(r.cells) as TeamCell[]).flatMap((c) => ('large' in c ? [c.large] : []))));
  for (const { sha256 } of db.all<{ sha256: string }>('SELECT sha256 FROM team_texts')) if (!cited.has(sha256)) db.run('DELETE FROM team_texts WHERE sha256 = ?', sha256);
  return true;
}

function tidyTable(db: Db, register: Register, capture: Capture, scope: string, table: ExchangedTable, gone: Set<string>, erasedBy: (l: Line) => boolean): void {
  const lines = db.all<Line>('SELECT device_id, seq, n, key, kind, cells FROM team_rows WHERE scope = ? AND tbl = ?', scope, table.name);
  if (table.name === 'events' || table.scrubbed.length > 0) return lines.forEach((l) => blank(db, capture, scope, table, l, gone));
  const byKey = new Map<string, Line[]>();
  for (const l of lines) byKey.set(l.key, [...(byKey.get(l.key) ?? []), l]);
  const parents = table.references.filter((r) => r.required && r.from.length === 1);
  for (const [key, all] of byKey) {
    const lost = all.some(erasedBy) || (parents.length > 0 && all.some((l) => l.kind === 'insert' && (JSON.parse(l.cells) as TeamCell[]).some((c) => 'value' in c && gone.has(String(c.value)) && parents.some((r) => r.from[0] === c.column))));
    if (!lost) continue;
    const facts = register.birth(scope, table.name, key);
    if (facts) db.run('INSERT INTO team_births (scope, tbl, key, facts) VALUES (?, ?, ?, ?) ON CONFLICT (scope, tbl, key) DO NOTHING', scope, table.name, key, JSON.stringify(facts));
    db.run("DELETE FROM team_rows WHERE scope = ? AND tbl = ? AND key = ? AND kind <> 'purge'", scope, table.name, key);
    // Ce qui en dépendait part à son tour : les tables se suivent, parentes d'abord.
    if (table.key.length === 1) gone.add(String(keyValues(key)[0]));
  }
}

/** Un événement garde son jeton, une copie d'état perd ce qui citait l'objet effacé : la même valeur que celle que le poste montre. */
function blank(db: Db, capture: Capture, scope: string, table: ExchangedTable, l: Line, gone: ReadonlySet<string>): void {
  const cells = JSON.parse(l.cells) as TeamCell[];
  let next: TeamCell[];
  if (table.name === 'events') {
    const shown = l.kind === 'insert' ? capture.read(table, l.key) : null;
    if (!shown || typeof shown.data !== 'string' || !isPurgedEventData(JSON.parse(shown.data))) return;
    next = cells.map((c) => (c.column === 'data' || c.column === 'changes' ? { column: c.column, value: shown[c.column] ?? null } : c));
  } else next = cells.map((c) => (table.scrubbed.includes(c.column) && 'value' in c && typeof c.value === 'string' ? { ...c, value: scrubPurgedJson(c.value, new Set(gone)) ?? c.value } : c));
  const text = JSON.stringify(next);
  if (text !== l.cells) db.run('UPDATE team_rows SET cells = ? WHERE scope = ? AND device_id = ? AND seq = ? AND n = ?', text, scope, l.device_id, l.seq, l.n);
}
