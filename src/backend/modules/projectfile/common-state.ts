/**
 * Dernier état commun d'un prêt (F3) : tête d'historique, nombre d'événements et empreinte des lignes retenues par `collectProject`. Un
 * prêt noté avant D-543 comptait aussi les événements du portefeuille, qui ne partent plus : il se compare sous sa forme d'alors, sinon
 * le projet prêté serait dit changé et ne reviendrait plus.
 */
import { isPortfolioEvent } from '../../../core/journal/station-events';
import type { CanonicalTable } from '../../../core/domain/project-relay';
import type { Db } from '../../db/sqlite';
import type { BackendModule } from '../types';
import { isSameState, stateSha256 } from './older-file';
import { collectProject, type Collected } from './select';
import { stationDataOf } from './station-data';

export interface CommonState {
  headEventId: string;
  events: number;
  rowsSha256: string;
  /** Lignes comptées : un état noté par une version plus ancienne se compare sans les ajouts faits depuis (D-619). */
  tables: readonly CanonicalTable[];
}

/** Colonnes de `project_relays` qui portent l'état commun. */
interface KeptState {
  project_id: string;
  state_head_event_id: string | null;
  state_events: number | null;
  state_rows_sha256: string | null;
}

/** `null` : le projet n'a aucun événement qui parte. */
export function commonStateOf(collected: Pick<Collected, 'tables' | 'eventIds' | 'head'>): CommonState | null {
  if (collected.head === null) return null;
  return { headEventId: collected.head.eventId, events: collected.eventIds.length, rowsSha256: stateSha256(collected.tables), tables: collected.tables };
}

const same = (db: Db, state: CommonState | null, kept: KeptState): boolean =>
  state !== null && state.headEventId === kept.state_head_event_id && state.events === kept.state_events && isSameState(db, state.tables, kept.state_rows_sha256);

/** L'état d'ici (`now`) est-il celui que la ligne a gardé ? */
export function isKeptState(db: Db, modules: readonly BackendModule[], now: CommonState | null, kept: KeptState): boolean {
  if (same(db, now, kept)) return true;
  const former = formerEvents(db, modules, kept);
  return former.size > 0 && same(db, commonStateOf(collectProject(db, modules, kept.project_id, former)), kept);
}

/** Événements du portefeuille que la ligne comptait : ceux d'avant sa tête. Un arbitrage noté depuis ne change pas le projet prêté. */
function formerEvents(db: Db, modules: readonly BackendModule[], kept: KeptState): ReadonlySet<string> {
  const kinds = new Set(stationDataOf(modules).eventKinds);
  const rows = db.all<{ id: string; action: string; entity_kind: string }>(
    'SELECT id, action, entity_kind FROM events WHERE project_id = ? AND seq <= (SELECT seq FROM events WHERE id = ?)',
    kept.project_id,
    kept.state_head_event_id,
  );
  return new Set(rows.filter((e) => isPortfolioEvent(e.action) && !kinds.has(e.entity_kind)).map((e) => e.id));
}
