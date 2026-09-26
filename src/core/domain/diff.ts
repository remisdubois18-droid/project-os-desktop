/** Calcul des changements tracés dans l'historique (UC-37). */
import type { Change } from '../contracts/entities';
import { jsonEqual } from './canonical';

export function diffRecords(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  prefix = '',
): Change[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changes: Change[] = [];
  for (const key of [...keys].sort()) {
    const b = before[key] ?? null;
    const a = after[key] ?? null;
    if (!jsonEqual(b, a)) changes.push({ field: `${prefix}${key}`, before: b, after: a });
  }
  return changes;
}
