/**
 * Méthode d'essai de BAO-19 : copie de « Scrum : itérations courtes » 2.0.0 (lue seulement, jamais modifiée dans la
 * bibliothèque) avec un bloc `modules.agile`, et fabrique d'éléments pour les calculs purs.
 */
import type { Item } from '../../../src/core/contracts/entities';
import type { MethodDefinition } from '../../../src/core/contracts/method';
import type { AgileConfig } from '../../../src/core/agile/config';
import { iterationsCourtes_2_0_0 } from '../../../src/core/methods/library/iterations-courtes-2.0.0';

export const AGILE_BLOCK: AgileConfig = {
  sprintType: 'sprint',
  items: [{ typeKey: 'histoire', pointsField: 'estimation', sprintField: 'sprint' }],
  unit: 'points',
  velocityWindow: 2,
};

export function agileMethod(key = 'essai.agile', block: AgileConfig = AGILE_BLOCK): MethodDefinition {
  const def = structuredClone(iterationsCourtes_2_0_0);
  return { ...def, key, name: 'Essai agile', modules: { ...(def.modules ?? {}), agile: block } };
}

let n = 0;
export function item(typeKey: string, state: string | null, fields: Record<string, unknown> = {}, title = `${typeKey} ${++n}`): Item {
  const id = `${typeKey}-${++n}`;
  return {
    id, projectId: 'p', typeKey, ref: id.toUpperCase(), title, state, fields: fields as Item['fields'], phase: null,
    origin: { kind: 'manual' }, createdAt: '2026-01-01T00:00:00.000Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00.000Z',
    updatedBy: 't', rev: 1, deletedAt: null,
  };
}
