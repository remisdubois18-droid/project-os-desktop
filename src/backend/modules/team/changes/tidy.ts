/**
 * Ménage du registre (D-532) : ce qu'une suppression définitive a effacé des tables quitte aussi le registre, une fois que plus personne ne peut
 * encore écrire sans la connaître. Les lignes restent, vidées : le contrôle des droits demande qui a changé quoi, et sur quel objet. Sans effet sur ce que le poste montre.
 */
import type { TeamCell, TeamSeen } from '../../../../core/contracts/team';
import { scrubPurgedJson, type PurgedEventData } from '../../../../core/trash';
import type { OpRef } from '../../../../core/team/merge';
import { ERASED, isErased, markNumber } from '../../../../core/team/rights/marks';
import type { Db } from '../../../db/sqlite';
import { cellsWithoutProjects } from './admin-scope';
import type { Catalog, ExchangedTable } from './catalog';
import { isToken, oldest, Purged, UUIDS, type Purge } from './purged';
import { blankLines, keyText, keyValues, type OpState, type Register } from './register';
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
  state: OpState;
}

/** Ce qui est effacé et que tous connaissent : les lignes nommées par une suppression, puis celles qui en dépendaient. */
interface Gone {
  purged: Purged;
  has(table: string, id: string): boolean;
  follows(table: string, id: string): void;
}

/** Dans la transaction de l'appelant. Vrai : des contenus ont été retirés. */
export function tidyScope(db: Db, catalog: Catalog, register: Register, scope: string, reports: ScopeReports): boolean {
  const received = register.received(scope);
  // Un lot écrit avant d'avoir vu la suppression est peut-être encore en route.
  const team = register.received('team');
  if (reports.others.some((o) => (received[o.deviceId] ?? 0) < o.made || (team[o.deviceId] ?? 0) < o.teamMade)) return false;
  // Ni celui d'un ordinateur parti que d'autres ont reçu, ni un lot qui attend son tour : il se juge avec son contenu, et ne s'ajoute pas après coup.
  if (reports.others.some((o) => Object.entries(o.received).some(([deviceId, seq]) => seq > (received[deviceId] ?? 0)))) return false;
  if (db.get("SELECT 1 AS x FROM team_ops WHERE scope IN (?, 'team') AND state = 'waiting' LIMIT 1", scope)) return false;
  const everyoneHas = ({ deviceId, seq }: OpRef): boolean => reports.others.every((o) => (o.deviceId === deviceId ? o.made : (o.received[deviceId] ?? 0)) >= seq);

  const own = register.writer()?.deviceId ?? '';
  // Un lot d'ici pas encore déposé partirait vidé.
  if ((received[own] ?? 0) > reports.deposited) return false;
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
  if (project !== null && erasuresOf(scope) !== scope) return tidyTimes(db, catalog, register, scope, project);

  const known = db
    .all<{ device_id: string; seq: number; last: number }>(
      `SELECT DISTINCT p.device_id, p.seq, o.seq + o.part_of - o.part_n AS last FROM team_purged p JOIN team_ops o ON o.scope = p.scope AND o.device_id = p.device_id AND o.seq = p.seq
       WHERE p.scope = ? AND p.tidied = 0`,
      scope,
    )
    .filter((p) => everyoneHas({ deviceId: p.device_id, seq: p.last }) && (p.device_id !== own || p.last <= reports.deposited));
  if (known.length === 0) return false;
  for (const p of known) db.run('UPDATE team_purged SET tidied = 1 WHERE scope = ? AND device_id = ? AND seq = ?', scope, p.device_id, p.seq);
  const purged = new Purged(db, scope, true);

  const whole = project !== null && purged.row('projects', project) !== undefined;
  const members = register.memberNames();
  const followers = new Set<string>();
  const gone: Gone = { purged, has: (name, id) => purged.row(name, id) !== undefined || followers.has(`${name} ${id}`), follows: (name, id) => void followers.add(`${name} ${id}`) };
  for (const table of catalog.tables) tidyTable(db, register, scope, table, gone, whole, members, (l) => l.kind === 'purge' && known.some((p) => p.device_id === l.device_id && l.seq >= p.seq && l.seq <= p.last));

  const cited = new Set(db.all<{ cells: string }>("SELECT cells FROM team_rows WHERE cells LIKE '%\"large\"%'").flatMap((r) => (JSON.parse(r.cells) as TeamCell[]).flatMap((c) => ('large' in c ? [c.large] : []))));
  for (const { sha256 } of db.all<{ sha256: string }>('SELECT sha256 FROM team_texts')) if (!cited.has(sha256)) db.run('DELETE FROM team_texts WHERE sha256 = ?', sha256);
  return true;
}

/** Lignes que la suppression définitive d'un élément emporte sans que la base les y rattache. Celles d'un lot refusé ne sont nulle part : leur texte part ici. */
const GOES_WITH_ITEM: Readonly<Record<string, readonly string[]>> = {
  proposals: ['target_item_id', 'result_item_id', 'source_id'],
  flow_runs: ['item'],
  flow_due: ['item'],
  form_receipts: ['entity'],
  rule_runs: ['card'],
  rule_fired: ['card'],
  import_rows: ['item_id'],
  automation_runs: ['target_card'],
  automation_due_repeats: ['target_card'],
  automation_due_occurrences: ['card', 'next_card'],
};

/** Le nom d'une étiquette de modèle est dans sa clé. */
function hideLabelNames(db: Db, scope: string, table: ExchangedTable, keys: readonly string[]): void {
  const at = table.key.indexOf('label_name');
  let last = keys.reduce((max, k) => Math.max(max, markNumber(String(keyValues(k)[at])) ?? 0), 0);
  for (const key of keys) {
    const parts = keyValues(key);
    if (isErased(parts[at])) continue;
    parts[at] = `${ERASED} ${(last += 1)}`;
    db.run('UPDATE team_rows SET key = ? WHERE scope = ? AND tbl = ? AND key = ?', keyText(parts), scope, table.name, key);
  }
}

function tidyTable(db: Db, register: Register, scope: string, table: ExchangedTable, gone: Gone, whole: boolean, members: ReadonlySet<string>, erased: (l: Line) => boolean): void {
  const lines = db.all<Line>(
    'SELECT r.device_id, r.seq, r.n, r.key, r.kind, r.cells, o.state FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq WHERE r.scope = ? AND r.tbl = ?',
    scope,
    table.name,
  );
  const write = (l: Line, cells: readonly TeamCell[]): void => {
    const text = JSON.stringify(cells);
    if (text !== l.cells) db.run('UPDATE team_rows SET cells = ? WHERE scope = ? AND device_id = ? AND seq = ? AND n = ?', text, scope, l.device_id, l.seq, l.n);
  };
  const cellsOf = (l: Line): TeamCell[] => JSON.parse(l.cells) as TeamCell[];
  if (table.name === 'events' && !whole) return lines.forEach((l) => write(l, withoutErased(cellsOf(l), gone.purged.named, register)));
  const withoutIds = (c: TeamCell): TeamCell => {
    if (!table.scrubbed.includes(c.column)) return c;
    if ('value' in c) return typeof c.value === 'string' ? { ...c, value: scrubPurgedJson(c.value, ids) ?? c.value } : c;
    const text = register.hasText(c.large) ? scrubPurgedJson(register.text(c.large), ids) : null;
    return text === null ? c : { ...c, large: register.keepText(text) };
  };
  const byKey = new Map<string, Line[]>();
  for (const l of lines) {
    const all = byKey.get(l.key);
    if (all) all.push(l);
    else byKey.set(l.key, [l]);
  }
  const blank = (all: readonly Line[]): void => blankLines(table, all.map((l) => ({ key: l.key, cells: cellsOf(l) })), members).forEach((cells, i) => write(all[i]!, cells));
  if (whole) {
    for (const all of byKey.values()) blank(all);
    if (table.name === 'board_card_template_labels') hideLabelNames(db, scope, table, [...byKey.keys()]);
    return;
  }
  /** Colonne qui rattache la ligne, et la table où elle mène. */
  const parents = table.references.filter((r) => r.required && r.from.length === 1).map((r): [string, string] => [r.from[0]!, r.table]);
  const ids = new Set(gone.purged.named.keys());
  for (const [key, all] of byKey) {
    const id = table.key.length === 1 ? String(keyValues(key)[0]) : null;
    // Une ligne que l'équipe a acceptée ne part que par ce qu'elle dit elle-même : un lot refusé qui la réécrit n'emporte pas celle d'un autre.
    const births = all.filter((l) => l.kind === 'insert');
    const agreed = births.filter((l) => l.state === 'accepted');
    const citing = agreed.length > 0 ? parents : [...parents, ...(GOES_WITH_ITEM[table.name] ?? []).map((c): [string, string] => [c, 'items'])];
    const cites = (l: Line): boolean => cellsOf(l).some((c) => 'value' in c && citing.some(([column, to]) => c.column === column && gone.has(to, String(c.value))));
    const orphan = citing.length > 0 && !births.some((l) => l.state === 'waiting') && (agreed.length > 0 ? agreed : births).some(cites);
    const lost = all.some(erased) || (id !== null && gone.has(table.name, id)) || orphan;
    if (lost) {
      blank(all);
      // Ce qui en dépendait part à son tour : les tables se suivent, parentes d'abord.
      if (id !== null) gone.follows(table.name, id);
    } else {
      for (const l of births) if (citing.length > 0 && l.state === 'refused' && cites(l)) blank([l]);
      if (table.scope === 'admins') {
        for (const l of all) if (!(l.kind === 'insert' && l.state === 'refused' && cites(l))) write(l, cellsWithoutProjects(register, table.name, keyValues(key), cellsOf(l), ids));
      } else if (table.scrubbed.length > 0) for (const l of all) write(l, cellsOf(l).map(withoutIds));
    }
  }
}

/**
 * Un événement qui cite un objet effacé perd son contenu. Le jeton que les écrans montrent se choisit à la réception (`arrange.ts`), d'après tout ce que
 * l'événement cite, même effacé plus tard : `changes` garde donc ces identifiants, et eux seuls.
 */
function withoutErased(cells: TeamCell[], named: ReadonlyMap<string, Purge>, register: Register): TeamCell[] {
  const textOf = (column: string): string => {
    const c = cells.find((x) => x.column === column);
    return c === undefined ? '' : 'value' in c ? String(c.value ?? '') : register.hasText(c.large) ? register.text(c.large) : '';
  };
  const [entity, data, changes] = [textOf('entity_id'), textOf('data'), textOf('changes')];
  const cited = [...new Set([...(changes.match(UUIDS) ?? []), ...(isToken(data) ? [] : (data.match(UUIDS) ?? []))])].sort();
  const purge = oldest([named.get(entity), ...cited.map((id) => named.get(id)).filter((p) => p?.target)]);
  if (!purge) return cells;
  const token = isToken(data) ? data : JSON.stringify({ purged: purge.purgeId } satisfies PurgedEventData);
  return cells.map((c) => (c.column === 'data' ? { column: 'data', value: token } : c.column === 'changes' ? { column: 'changes', value: JSON.stringify(cited) } : c));
}
