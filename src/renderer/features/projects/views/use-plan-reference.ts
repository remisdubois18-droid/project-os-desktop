/**
 * Références du projet vues depuis le Gantt (UC-19, D-329 (3)) : lectures et enregistrement par les méthodes existantes (`baselines.list`,
 * `baselines.compare`, `baselines.capture`), aucune méthode nouvelle. Rangé hors de `gantt/` : les sources du Gantt ne nomment aucune propriété de
 * l'édition PRO de SVAR (`tests/unit/bao3-garde-licence.test.ts`), et la méthode du produit porte le même mot.
 */
import type { Baseline, Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { referenceSpans, type ReferenceSpan } from '../../../../core/domain/reference-spans';
import { call } from '../../../api/client';
import { callIfAllowed } from '../../../components/permissions';

export type PlanReference = Pick<Baseline, 'id' | 'number' | 'label' | 'capturedAt'>;

/** Références du projet, la plus récente d'abord ; `null` : non lues. */
export async function loadPlanReferences(projectId: string): Promise<PlanReference[] | null> {
  const list = await callIfAllowed('baselines.list', { projectId }, projectId);
  return list ? [...list].sort((a, b) => b.number - a.number).map(({ id, number, label, capturedAt }) => ({ id, number, label, capturedAt })) : null;
}

/** Période de chaque élément à la référence `referenceId` (voir `reference-spans.ts`) ; `null` : non lue. */
export async function loadReferenceSpans(def: MethodDefinition, projectId: string, referenceId: string, items: readonly Item[]): Promise<Map<string, ReferenceSpan> | null> {
  const cmp = await callIfAllowed('baselines.compare', { projectId, baselineId: referenceId }, projectId);
  return cmp ? referenceSpans(def, cmp, items) : null;
}

/** Enregistre l'état actuel du projet comme nouvelle référence (instantané immuable, jamais écrasé). */
export async function capturePlanReference(projectId: string, label: string): Promise<PlanReference> {
  const b = await call('baselines.capture', { projectId, label });
  return { id: b.id, number: b.number, label: b.label, capturedAt: b.capturedAt };
}
