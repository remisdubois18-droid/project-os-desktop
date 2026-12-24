/** Lignes de la portée « temps » (D-539) qui suivent leur fiche : revues quand elle est effacée ou revient, vidées au ménage. */
import type { TeamCell } from '../../../../core/contracts/team';
import type { Db } from '../../../db/sqlite';
import type { Catalog } from './catalog';
import { blankLines, keyValues, type Register } from './register';
import { erasuresOf, timeKeyOf } from './time-scope';

/** Lignes de temps de ces fiches, à revoir : effacées pour de bon, elles ne se montrent plus ; revenues, si. */
export function timesOf(db: Db, scope: string, items: ReadonlySet<string>): { scope: string; table: string; key: string }[] {
  const time = timeKeyOf(scope);
  if (time === scope || items.size === 0) return [];
  return db
    .all<{ tbl: string; key: string }>('SELECT DISTINCT tbl, key FROM team_rows WHERE scope = ?', time)
    .flatMap((r) => (items.has(String(keyValues(r.key)[0])) ? [{ scope: time, table: r.tbl, key: r.key }] : []));
}

/** Ménage : les temps d'une fiche ou d'un projet effacés pour de bon, et que le ménage du projet a déjà retirés, quittent aussi le registre. */
export function tidyTimes(db: Db, catalog: Catalog, register: Register, scope: string, project: string): boolean {
  const gone = new Set(db.all<{ id: string }>('SELECT DISTINCT id FROM team_purged WHERE scope = ? AND tidied = 1', erasuresOf(scope)).map((r) => r.id));
  if (gone.size === 0) return false;
  const members = register.memberNames();
  const objects = new Map<string, Line[]>();
  for (const l of db.all<Line>('SELECT device_id, seq, n, tbl, key, cells FROM team_rows WHERE scope = ?', scope)) {
    if (!gone.has(project) && !gone.has(String(keyValues(l.key)[0]))) continue;
    const id = `${l.tbl} ${l.key}`;
    const all = objects.get(id);
    if (all) all.push(l);
    else objects.set(id, [l]);
  }
  let changed = false;
  for (const all of objects.values()) {
    const table = catalog.byName.get(all[0]!.tbl);
    if (!table) continue;
    blankLines(table, all.map((l) => ({ key: l.key, cells: JSON.parse(l.cells) as TeamCell[] })), members).forEach((blank, i) => {
      const l = all[i]!;
      const cells = JSON.stringify(blank);
      if (cells === l.cells) return;
      db.run('UPDATE team_rows SET cells = ? WHERE scope = ? AND device_id = ? AND seq = ? AND n = ?', cells, scope, l.device_id, l.seq, l.n);
      changed = true;
    });
  }
  return changed;
}

interface Line {
  device_id: string;
  seq: number;
  n: number;
  tbl: string;
  key: string;
  cells: string;
}
