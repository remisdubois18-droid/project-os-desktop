/** Lignes de la portée « temps » (D-539) qui suivent leur fiche : revues quand elle est effacée ou revient, vidées au ménage. */
import type { TeamCell } from '../../../../core/contracts/team';
import type { Db } from '../../../db/sqlite';
import { blankCells, keyValues } from './register';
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
export function tidyTimes(db: Db, scope: string, project: string): boolean {
  const gone = new Set(db.all<{ id: string }>('SELECT DISTINCT id FROM team_purged WHERE scope = ? AND tidied = 1', erasuresOf(scope)).map((r) => r.id));
  if (gone.size === 0) return false;
  let changed = false;
  for (const r of db.all<{ device_id: string; seq: number; n: number; key: string; cells: string }>('SELECT device_id, seq, n, key, cells FROM team_rows WHERE scope = ?', scope)) {
    if (!gone.has(project) && !gone.has(String(keyValues(r.key)[0]))) continue;
    const cells = JSON.stringify(blankCells(JSON.parse(r.cells) as TeamCell[]));
    if (cells === r.cells) continue;
    db.run('UPDATE team_rows SET cells = ? WHERE scope = ? AND device_id = ? AND seq = ? AND n = ?', cells, scope, r.device_id, r.seq, r.n);
    changed = true;
  }
  return changed;
}
