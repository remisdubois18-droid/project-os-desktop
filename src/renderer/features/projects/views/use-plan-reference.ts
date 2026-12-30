/**
 * Références du projet vues depuis le Gantt (UC-19, D-329 (3)) : lectures et enregistrement par les méthodes existantes (`baselines.list`,
 * `baselines.compare`, `baselines.capture`), aucune méthode nouvelle. Rangé hors de `gantt/` : les sources du Gantt ne nomment aucune propriété de
 * l'édition PRO de SVAR (`tests/unit/bao3-garde-licence.test.ts`), et la méthode du produit porte le même mot.
 */
import type { Baseline, Item } from '../../../../core/contracts/entities';
import { referenceSpans, type ReferenceSpan } from '../../../../core/domain/reference-spans';
import { call } from '../../../api/client';

export type PlanReference = Pick<Baseline, 'id' | 'number' | 'label' | 'capturedAt'>;

/** Références du projet, la plus récente d'abord ; `null` : non lues. */
export async function loadPlanReferences(projectId: string): Promise<PlanReference[] | null> {
  const list = await call('baselines.list', { projectId });
  return list ? [...list].sort((a, b) => b.number - a.number).map(({ id, number, label, capturedAt }) => ({ id, number, label, capturedAt })) : null;
}

/** Référence comparée : période de chaque élément (`reference-spans.ts`) et dernier jour du planning d'alors, pour les types de la vue. */
export interface ReferencePlan {
  spans: Map<string, ReferenceSpan>;
  finish: string | null;
}

export async function loadReferencePlan(projectId: string, referenceId: string, typeKeys: string[], items: readonly Item[]): Promise<ReferencePlan | null> {
  const cmp = await call('baselines.compare', { projectId, baselineId: referenceId, typeKeys });
  return cmp ? { spans: referenceSpans(cmp, items), finish: cmp.plan.finish } : null;
}

/** Enregistre l'état actuel du projet comme nouvelle référence (instantané immuable, jamais écrasé). */
export async function capturePlanReference(projectId: string, label: string): Promise<PlanReference> {
  const b = await call('baselines.capture', { projectId, label });
  return { id: b.id, number: b.number, label: b.label, capturedAt: b.capturedAt };
}
