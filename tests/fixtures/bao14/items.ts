/** Éléments d'essai du chantier BAO-14 (forme `Item` du noyau, sans base). */
import type { Item, Link } from '../../../src/core/contracts/entities';

let n = 0;
export function item(id: string, typeKey: string, state: string | null, fields: Record<string, unknown> = {}, extra: Partial<Item> = {}): Item {
  n += 1;
  return {
    id,
    projectId: 'p1',
    typeKey,
    ref: extra.ref ?? `${typeKey.toUpperCase()}-${id}`,
    title: extra.title ?? `Titre ${id}`,
    state,
    fields: fields as Item['fields'],
    phase: null,
    origin: { kind: 'manual' },
    createdAt: `2026-11-01T00:00:${String(n % 60).padStart(2, '0')}.000Z`,
    createdBy: extra.createdBy ?? 'Alice',
    updatedAt: '2026-11-01T00:00:00.000Z',
    updatedBy: 'Alice',
    rev: 1,
    deletedAt: null,
    ...extra,
  };
}

export function link(fromId: string, toId: string, kind: string): Link {
  return { id: `${fromId}-${kind}-${toId}`, projectId: 'p1', fromId, toId, kind, createdAt: '2026-11-01T00:00:00.000Z', createdBy: 'Alice' };
}
