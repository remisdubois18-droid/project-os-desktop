/**
 * Suppressions définitives acceptées d'une portée (D-532). Un identifiant ne dit pas de quelle table il vient, et un programme modifié peut en reprendre
 * un : ce qui efface une ligne ne vaut que pour cette ligne, et la plus importante garde l'identifiant là où il est cité seul.
 */
import { isPurgedEventData } from '../../../../core/trash';
import type { Db } from '../../../db/sqlite';

export interface Purge {
  purgeId: string;
  stamp: string;
  /** Objet choisi par la personne ; sinon, ce qui lui appartenait. */
  target: boolean;
}

/** Tables qui ont une corbeille, de la plus importante à la moins importante : celle qui a fait naître un identifiant le garde contre les suivantes. */
export const TRASHED: readonly string[] = ['projects', 'items', 'survey_defs', 'progress_reports'];

export class Purged {
  private readonly rows = new Map<string, Purge>();
  /** Objets cités par leur seul identifiant, dans un événement ou un contenu gardé. */
  readonly named: ReadonlyMap<string, Purge>;

  /** `tidiedOnly` : seulement ce que le ménage a déjà traité. */
  constructor(db: Db, scope: string, tidiedOnly = false) {
    const named = new Map<string, Purge>();
    const higher = TRASHED.map(
      (t, i) =>
        `(b.tbl = '${t}' AND p.tbl NOT IN (${TRASHED.slice(0, i + 1)
          .map((x) => `'${x}'`)
          .join(', ')}))`,
    ).join(' OR ');
    for (const r of db.all<{ tbl: string; id: string; purge_id: string; stamp: string; target: number; kept: number }>(
      `SELECT p.tbl, p.id, p.purge_id, p.stamp, p.target, EXISTS (
         SELECT 1 FROM team_rows b INDEXED BY team_rows_key CROSS JOIN team_ops o ON o.scope = b.scope AND o.device_id = b.device_id AND o.seq = b.seq
         WHERE b.scope = p.scope AND b.key = json_array(p.id) AND b.kind = 'insert' AND o.state = 'accepted' AND b.tbl IN (${TRASHED.map((t) => `'${t}'`).join(', ')}) AND (${higher})
       ) AS kept
       FROM team_purged p WHERE p.scope = ?${tidiedOnly ? ' AND p.tidied = 1' : ''} ORDER BY p.stamp DESC, p.device_id DESC, p.seq DESC`,
      scope,
    )) {
      const purge = { purgeId: r.purge_id, stamp: r.stamp, target: r.target === 1 };
      this.rows.set(`${r.tbl} ${r.id}`, purge);
      const other = named.get(r.id);
      if (r.kept === 0) named.set(r.id, other ? { ...purge, target: purge.target || other.target } : purge);
    }
    this.named = named;
  }

  /** Cette ligne a été effacée pour de bon ; de plusieurs fois, la plus ancienne. */
  row(table: string, id: string): Purge | undefined {
    return this.rows.get(`${table} ${id}`);
  }
}

export const UUIDS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
/** Contenu d'un événement déjà effacé. */
export function isToken(data: string): boolean {
  try {
    return isPurgedEventData(JSON.parse(data));
  } catch {
    return false;
  }
}
/** Plusieurs suppressions touchent la même chose : la plus ancienne fait foi, sur chaque ordinateur. */
export const oldest = (purges: readonly (Purge | undefined)[]): Purge | undefined =>
  purges.reduce((a, b) => (!a || (b && (b.stamp < a.stamp || (b.stamp === a.stamp && b.purgeId < a.purgeId))) ? b : a), undefined);
