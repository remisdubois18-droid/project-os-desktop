/** « Ce qui change » (SM-16). ÉTAPE DES ESSAIS ROUGES : forme seulement. */
import type { MethodChanges } from '../../../core/domain/method-diff';

export type ChangesState = { kind: 'loading' } | { kind: 'failed' } | { kind: 'first' } | { kind: 'ready'; previous: string; changes: MethodChanges };

export function ChangesView(_props: { state: ChangesState; level: 2 | 3 }) {
  return null;
}
export function ChangesAgainstPrevious() {
  return null;
}
