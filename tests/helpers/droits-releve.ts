/**
 * Relevé d'essai (D-535) : les lignes écrites par une vraie transaction, rangées en lots par projet, avec les faits que demande `judgeLot`. Il ne
 * remplace pas le relevé du produit (D-532) : il sert à juger de vrais gestes sans deux postes.
 */
import type { TeamProjectScope, TeamRow, TeamValue } from '../../src/core/contracts/team';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { Db } from '../../src/backend/db/sqlite';
import type { JudgedLot, RightsFacts } from '../../src/core/team/rights/judge';
import { FACT_COLUMNS, PROJECT_TABLE_RULES } from '../../src/core/team/rights/tables';

type Values = Record<string, TeamValue>;
interface Written {
  table: string;
  key: TeamRow['key'];
  before: Values | null;
  after: Values | null;
}

export const DEVICE = '00000000-0000-4000-8000-000000000001';
/** Colonnes propres au poste : elles ne voyagent pas. */
const isHereOnly = (table: string, column: string): boolean => column === 'rev' || (table === 'events' && column === 'seq');
const q = (name: string): string => `"${name}"`;

const columnsOf = (db: Db, table: string): string[] => db.all<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`).map((c) => c.name);

/** Pose les déclencheurs temporaires sur les tables échangées d'un projet. */
export function startCapture(db: Db): void {
  db.exec('CREATE TEMP TABLE IF NOT EXISTS droits_releve (n INTEGER PRIMARY KEY, tbl TEXT, kind TEXT, k TEXT, o TEXT, w TEXT)');
  for (const [table, rule] of Object.entries(PROJECT_TABLE_RULES)) {
    const columns = columnsOf(db, table);
    if (columns.length === 0) continue;
    const json = (row: string): string => `json_object(${columns.map((c) => `'${c}', ${row}.${q(c)}`).join(', ')})`;
    const key = (row: string): string => `json_array(${rule.key.map((c) => `${row}.${q(c)}`).join(', ')})`;
    const note = (kind: string, k: string, o: string, w: string): string => `INSERT INTO droits_releve (tbl, kind, k, o, w) VALUES ('${table}', '${kind}', ${k}, ${o}, ${w});`;
    db.exec(`CREATE TEMP TRIGGER ${q(`releve_${table}_i`)} AFTER INSERT ON main.${q(table)} BEGIN ${note('i', key('NEW'), 'NULL', json('NEW'))} END`);
    // Une clé qui change (personnes réunies) est une ligne retirée et une autre créée.
    const moved = `${key('OLD')} IS NOT ${key('NEW')}`;
    db.exec(`CREATE TEMP TRIGGER ${q(`releve_${table}_u`)} AFTER UPDATE ON main.${q(table)} WHEN NOT (${moved}) BEGIN ${note('u', key('OLD'), json('OLD'), json('NEW'))} END`);
    db.exec(`CREATE TEMP TRIGGER ${q(`releve_${table}_k`)} AFTER UPDATE ON main.${q(table)} WHEN ${moved} BEGIN ${note('d', key('OLD'), json('OLD'), 'NULL')} ${note('i', key('NEW'), 'NULL', json('NEW'))} END`);
    db.exec(`CREATE TEMP TRIGGER ${q(`releve_${table}_d`)} AFTER DELETE ON main.${q(table)} BEGIN ${note('d', key('OLD'), json('OLD'), 'NULL')} END`);
  }
}

/** Effet net de ce qui a été écrit depuis le dernier appel. */
function takeWritten(db: Db): Written[] {
  const net = new Map<string, Written>();
  for (const r of db.all<{ tbl: string; k: string; o: string | null; w: string | null }>('SELECT tbl, k, o, w FROM droits_releve ORDER BY n')) {
    const id = `${r.tbl} ${r.k}`;
    const after = r.w === null ? null : (JSON.parse(r.w) as Values);
    const known = net.get(id);
    if (known) known.after = after;
    else net.set(id, { table: r.tbl, key: JSON.parse(r.k) as TeamRow['key'], before: r.o === null ? null : (JSON.parse(r.o) as Values), after });
  }
  db.run('DELETE FROM droits_releve');
  return [...net.values()].filter((w) => w.before !== null || w.after !== null);
}

export interface CapturedLots {
  lots: JudgedLot[];
  facts: RightsFacts;
}

/** Types et projets des éléments effacés pour de bon, par base. */
const purgedItems = new WeakMap<Db, Map<string, Values>>();

export function takeLots(db: Db): CapturedLots {
  const written = takeWritten(db);
  const gone = purgedItems.get(db) ?? new Map<string, Values>();
  purgedItems.set(db, gone);
  for (const w of written) if (w.table === 'items' && w.after === null && w.before) gone.set(String(w.key[0]), w.before);
  const byId = new Map(written.map((w) => [`${w.table} ${JSON.stringify(w.key)}`, w]));

  const birth = (table: string, key: TeamRow['key']): Values | null => {
    const mine = byId.get(`${table} ${JSON.stringify(key)}`);
    if (mine) return mine.before;
    const rule = PROJECT_TABLE_RULES[table]!;
    const row = db.get<Values>(`SELECT * FROM ${q(table)} WHERE ${rule.key.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...key);
    return row ?? (table === 'items' ? (gone.get(String(key[0])) ?? null) : null);
  };
  const facts: RightsFacts = {
    known: (table, key) => birth(table, key) !== null,
    value: (table, key, column) => {
      if (!FACT_COLUMNS[table]?.includes(column)) throw new Error(`Colonne non annoncée dans FACT_COLUMNS : ${table}.${column}`);
      return birth(table, key)?.[column] ?? null;
    },
    itemType: (id) => (birth('items', [id])?.type_key as string | undefined) ?? null,
    projectMethod: (id) => {
      const p = birth('projects', [id]) ?? byId.get(`projects ${JSON.stringify([id])}`)?.after;
      return p ? { key: String(p.method_key), version: String(p.method_version) } : null;
    },
    typeTraits: (m) => {
      const row = db.get<{ definition: string }>('SELECT definition FROM method_versions WHERE method_key = ? AND version = ?', m.key, m.version);
      return row ? new Map((JSON.parse(row.definition) as MethodDefinition).objectTypes.map((t) => [t.key, t.traits])) : null;
    },
  };

  const purging = written.some((w) => w.table === 'trash_purges' && w.after);
  const lots = new Map<string, { scope: JudgedLot['scope']; rows: TeamRow[] }>();
  for (const w of written) {
    const project = projectOf(w, birth, byId);
    if (project === null) continue;
    const kind = PROJECT_TABLE_RULES[w.table]!.scope === 'time' ? 'time' : 'project';
    const row = toRow(w, purging);
    if (!row) continue;
    const at = `${kind} ${project}`;
    const lot = lots.get(at) ?? { scope: { kind, id: project, by: DEVICE } as TeamProjectScope, rows: [] };
    lot.rows.push(row);
    lots.set(at, lot);
  }
  return { lots: [...lots.values()], facts };
}

function projectOf(w: Written, birth: (table: string, key: TeamRow['key']) => Values | null, byId: ReadonlyMap<string, Written>): string | null {
  const values = (w.after ?? w.before)!;
  const rule = PROJECT_TABLE_RULES[w.table]!;
  if (rule.project === 'self') return String(values.id);
  if (!rule.project) return (values.project_id as string | null) ?? null;
  const key = [values[rule.project.column] as string];
  const parent = birth(rule.project.table, key) ?? byId.get(`${rule.project.table} ${JSON.stringify(key)}`)?.after;
  return (parent?.project_id as string | undefined) ?? null;
}

function toRow(w: Written, purging: boolean): TeamRow | null {
  const kind = w.after === null ? (purging ? 'purge' : 'delete') : w.before === null ? 'insert' : 'update';
  if (w.after === null) return w.before === null ? null : { table: w.table, key: w.key, kind, cells: [] };
  const cells = Object.entries(w.after).filter(([c, v]) => !isHereOnly(w.table, c) && (w.before === null || w.before[c] !== v));
  return cells.length === 0 ? null : { table: w.table, key: w.key, kind, cells: cells.map(([column, value]) => ({ column, value })) };
}
