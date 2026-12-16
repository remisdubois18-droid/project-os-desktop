/**
 * Report à l'étape suivante des éléments ouverts qu'un jalon regarde (audit du 16/12/2026, FUN-N14, D-366) : règles et geste « sans
 * React » de `CarriedOverItems.tsx`, importables par les essais d'intégration.
 */
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';

/** Appel du geste : le seul champ « Étape » de l'élément change. */
export type ReportCall = (method: 'items.update', params: { id: string; rev: number; phase: string }) => Promise<Item>;

/** Étape qui suit `phaseKey` dans la méthode ; `null` pour la dernière. */
export function nextPhaseOf(def: MethodDefinition, phaseKey: string): { key: string; label: string } | null {
  const at = def.phases.findIndex((p) => p.key === phaseKey);
  const next = at >= 0 ? def.phases[at + 1] : undefined;
  return next ? { key: next.key, label: next.label } : null;
}

/** Phrase du bouton de report : « Reporter les 5 éléments ouverts à l'étape « Clôture »… ». */
export const reportLabel = (count: number, phaseLabel: string): string =>
  `Reporter ${count > 1 ? `les ${count} éléments ouverts` : 'l’élément ouvert'} à l’étape « ${phaseLabel} »…`;

/** Report en un lot : le champ « Étape » de chaque élément passe à `phaseKey` ; une erreur annule tout (lot). */
export async function reportItems(inBatch: ReportCall, items: readonly Item[], phaseKey: string): Promise<number> {
  for (const i of items) await inBatch('items.update', { id: i.id, rev: i.rev, phase: phaseKey });
  return items.length;
}

