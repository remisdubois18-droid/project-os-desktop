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

/** Bouton de report : « Reporter à l'étape « Clôture » les 5 éléments exigés par le jalon… ». L'étape en montre souvent d'autres, ouverts aussi (D-1513). */
export const reportLabel = (count: number, phaseLabel: string): string =>
  `Reporter à l’étape « ${phaseLabel} » ${count > 1 ? `les ${count} éléments exigés` : 'l’élément exigé'} par le jalon…`;

/** Références montrées à côté du bouton ; au-delà, la fenêtre de confirmation les donne toutes. */
export const reportedRefs = (refs: readonly string[]): string => (refs.length > 6 ? `${refs.slice(0, 6).join(', ')}…` : refs.join(', '));

/** Report en un lot : le champ « Étape » de chaque élément passe à `phaseKey` ; une erreur annule tout (lot). */
export async function reportItems(inBatch: ReportCall, items: readonly Item[], phaseKey: string): Promise<number> {
  for (const i of items) await inBatch('items.update', { id: i.id, rev: i.rev, phase: phaseKey });
  return items.length;
}

