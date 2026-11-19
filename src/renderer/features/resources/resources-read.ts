/**
 * Lecture de l'onglet « Ressources » d'un projet selon le droit du compte, lu **sans trace** avant l'appel (BAO-5, UC-18) :
 *   - droit acquis : la lecture part, pour le compte de la décision ;
 *   - droit « selon l'élément » (droits limités à un type, à des éléments, ou tenus sur un autre projet) : **aucune lecture** — le
 *     centre des droits la refuserait avant le service et inscrirait ce refus au Journal (essai
 *     `tests/integration/bao5-relance1.test.ts`) ; l'écran dit que les droits ne couvrent pas tout le projet ;
 *   - droit refusé : aucune lecture.
 * Un compte dont la lecture « Budget et charge » du projet est accordée et dont les éléments sont limités a le droit acquis : le
 * service lui rend alors les seuls éléments qu'il lit.
 */
import type { ProjectResources } from '../../../core/contracts/api/resources';
import { callFor } from '../../api/client';
import { decisionFor } from '../../components/permissions';

export type ResourcesRead = { state: 'read'; data: ProjectResources } | { state: 'limited' } | { state: 'none' };

export async function readProjectResources(projectId: string): Promise<ResourcesRead> {
  const decision = await decisionFor('resources.project', projectId);
  if (decision.permission === 'partial') return { state: 'limited' };
  if (decision.permission !== 'yes') return { state: 'none' };
  return { state: 'read', data: await callFor(decision.account, 'resources.project', { projectId }) };
}
