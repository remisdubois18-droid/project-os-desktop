/** Mots de « Ce qui change » (SM-16). ÉTAPE DES ESSAIS ROUGES : formes seulement. */
import type { MethodChanges } from '../domain/method-diff';

export function summaryLine(_c: MethodChanges): string {
  return '';
}
export function changeLines(_c: MethodChanges): string[] {
  return [];
}
export function limitNote(_c: MethodChanges): string | null {
  return null;
}
export function previousVersion(_all: readonly { version: string; status: string }[], _shown: string): string | null {
  return null;
}
import type { MethodDefinition } from '../contracts/method';

export async function compareWithPrevious(
  _deps: { list: () => Promise<{ version: string; status: string }[]>; get: (version: string) => Promise<MethodDefinition> },
  _shown: string,
  _definition: MethodDefinition,
  _versions?: readonly { version: string; status: string }[],
): Promise<{ previous: string | null; changes: MethodChanges | null }> {
  return { previous: null, changes: null };
}
