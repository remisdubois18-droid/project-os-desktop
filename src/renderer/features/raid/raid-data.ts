/**
 * Lectures de l'onglet « RAID » (BAO-11), sans JSX : droits lus sans trace (`callIfAllowed`, `permissionFor`), jamais un
 * appel « pour voir » qui inscrirait un refus au Journal.
 */
import type { RiskLevelRef } from '../../../core/contracts/api/risks';
import { callIfAllowed } from '../../components/permissions';

/** Niveaux des risques lus dans le registre (même règle que l'onglet « Risques ») ; `denied` : droit absent, rien n'a été appelé. */
export type RiskLevels =
  | { status: 'denied' }
  | { status: 'unconfigured'; explanation: string }
  | { status: 'ready'; levels: Map<string, RiskLevelRef | null>; scores: Map<string, number | null>; scoreLabel: string };

export async function loadRiskLevels(projectId: string): Promise<RiskLevels> {
  const reg = await callIfAllowed('risks.register', { projectId, scope: 'all' }, projectId);
  if (reg === null) return { status: 'denied' };
  if (!reg.configured) return { status: 'unconfigured', explanation: reg.explanations[0] ?? '' };
  return { status: 'ready', levels: new Map(reg.rows.map((r) => [r.id, r.level])), scores: new Map(reg.rows.map((r) => [r.id, r.score])), scoreLabel: reg.scoreLabel };
}
