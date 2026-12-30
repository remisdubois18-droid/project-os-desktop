/**
 * Périodes d'une référence de projet (UC-19, D-329 (3)), pour les montrer dans le Gantt sous la barre actuelle (« planning de référence » de Microsoft
 * Project) : noyau pur, sans base ni horloge. Elles viennent de la référence seule (`plan` de `baselines.compare`, D-1235), avec les règles du Gantt :
 * une seule date sert de début et de fin, un parent va du premier au dernier jour de ses sous-éléments. Découper, annuler ou supprimer un élément
 * aujourd'hui n'y change rien.
 *
 * Élément ajouté depuis la référence : aucune période (`absent`). Élément sans date à la référence : `null`.
 */
import type { BaselineComparison, Item } from '../contracts/entities';

export type ReferenceSpan = { start: string; end: string } | null | 'absent';

export function referenceSpans(cmp: Pick<BaselineComparison, 'added' | 'plan'>, current: readonly Pick<Item, 'id' | 'deletedAt'>[]): Map<string, ReferenceSpan> {
  const added = new Set(cmp.added.map((a) => a.id));
  const bars = new Map(cmp.plan.bars.map(({ id, start, end }) => [id, { start, end }]));
  return new Map(current.flatMap((i): [string, ReferenceSpan][] => (i.deletedAt ? [] : [[i.id, added.has(i.id) ? 'absent' : (bars.get(i.id) ?? null)]])));
}
