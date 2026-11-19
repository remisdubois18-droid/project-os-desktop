/**
 * Historique d'un changement de parent (BAO-2, D-259) : « Parent : A-3 → A-7 », « (aucun) » pour la racine. Les
 * références viennent de l'événement (`data.parentRefs`), jamais l'identifiant. Pur : lu par `history-text.ts`.
 */
import type { Change } from '../../../../core/contracts/entities';

export interface ParentRefs {
  before: string | null;
  after: string | null;
}

/** Références portées par l'événement, ou `null` si l'événement n'en porte pas (forme inattendue). */
export function parentRefsOf(data: unknown): ParentRefs | null {
  const refs = (data as { parentRefs?: unknown } | null)?.parentRefs as Partial<ParentRefs> | undefined;
  if (!refs || typeof refs !== 'object') return null;
  const norm = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return { before: norm(refs.before), after: norm(refs.after) };
}

/** Phrase d'un changement `parentId` ; un parent dont la référence manque est dit « (élément inconnu) », jamais par son identifiant. */
export function parentChangeText(change: Pick<Change, 'before' | 'after'>, refs: ParentRefs | null): string {
  const side = (id: unknown, ref: string | null | undefined) => (id === null || id === undefined || id === '' ? '(aucun)' : ref ?? '(élément inconnu)');
  return `Parent : ${side(change.before, refs?.before)} → ${side(change.after, refs?.after)}`;
}
