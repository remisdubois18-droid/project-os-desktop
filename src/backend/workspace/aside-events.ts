/**
 * Suites gardées à part (D-485, reprise d'un projet depuis son dossier). Quand deux suites d'un même projet existent et que la personne
 * choisit celle du dossier, les événements que seule l'autre portait restent au Journal, qui ne perd jamais une ligne. Ils sont notés ici :
 * ils ne font plus partie du projet, donc ni de ses copies, ni de ses fichiers d'échange, ni de la comparaison de deux historiques.
 */
import type { Db } from '../db/sqlite';

/** Table du module « projectcopy ». */
export const ASIDE_TABLE = 'project_events_aside';

const present = new WeakSet<Db>();
function hasTable(db: Db): boolean {
  if (present.has(db)) return true;
  if (db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", ASIDE_TABLE) === undefined) return false;
  present.add(db);
  return true;
}

export function asideEvents(db: Db, projectId: string): ReadonlySet<string> {
  return hasTable(db) ? new Set(db.all<{ id: string }>(`SELECT event_id AS id FROM ${ASIDE_TABLE} WHERE of_project = ?`, projectId).map((r) => r.id)) : new Set();
}

export const isAside = (db: Db, eventId: string): boolean => hasTable(db) && db.get(`SELECT 1 AS x FROM ${ASIDE_TABLE} WHERE event_id = ?`, eventId) !== undefined;

/** Condition SQL : l'événement `alias` fait partie de la suite d'aujourd'hui. */
export const liveEvent = (db: Db, alias: string): string => (hasTable(db) ? `NOT EXISTS (SELECT 1 FROM ${ASIDE_TABLE} aside WHERE aside.event_id = ${alias}.id)` : '1');

/** Dans la transaction de l'appelant : `back` rejoignent la suite d'aujourd'hui, `out` la quittent. */
export function moveAside(db: Db, projectId: string, { back, out }: { back: readonly string[]; out: readonly string[] }, at: string): void {
  for (const id of back) db.run(`DELETE FROM ${ASIDE_TABLE} WHERE event_id = ?`, id);
  for (const id of out) db.run(`INSERT INTO ${ASIDE_TABLE} (event_id, of_project, set_aside_at) VALUES (?, ?, ?)`, id, projectId, at);
}
