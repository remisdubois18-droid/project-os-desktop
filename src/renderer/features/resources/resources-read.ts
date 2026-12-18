/**
 * Lecture de l'onglet « Ressources » d'un projet (BAO-5, UC-18). V1 sans comptes ni droits (D-428) : la lecture part toujours ;
 * les états `limited` et `none` restent dans le type pour l'écran, qui les dit encore si un appelant les rend.
 */
import type { ProjectResources } from '../../../core/contracts/api/resources';
import { call } from '../../api/client';

export type ResourcesRead = { state: 'read'; data: ProjectResources } | { state: 'limited' } | { state: 'none' };

export async function readProjectResources(projectId: string): Promise<ResourcesRead> {
  return { state: 'read', data: await call('resources.project', { projectId }) };
}
