/** Comptes d'une comparaison, montrés avant d'appliquer et gardés dans l'historique. */
import type { ConnectorSyncCounts, ConnectorSyncRow } from '../contracts/api/connectors';

export function countRows(rows: (ConnectorSyncRow & { op?: unknown; fileOp?: unknown })[]): ConnectorSyncCounts {
  const counts: ConnectorSyncCounts = { toProject: 0, toFile: 0, unchanged: 0, conflicts: 0, unresolved: 0, errors: 0, signals: 0 };
  for (const r of rows) {
    if (r.op) counts.toProject++;
    if (r.fileOp) counts.toFile++;
    if (r.status === 'unchanged') counts.unchanged++;
    if (r.status === 'error') counts.errors++;
    if (r.status === 'signal' || r.status === 'skip') counts.signals++;
    for (const c of r.changes) {
      if (c.direction !== 'conflict') continue;
      counts.conflicts++;
      if (c.resolution === null) counts.unresolved++;
    }
  }
  return counts;
}
