/**
 * Chargement des panneaux d'extension d'un emplacement (MC71-UB-7, U-12, MC72-N-1) : le droit est lu **sans trace**
 * avant l'appel (`callIfAllowed`) ; en espace d'équipe, un compte sans le droit n'appelle pas `extensions.panels`, donc
 * aucun refus n'est inscrit au Journal, et rien n'est affiché (une décision « partielle » vaut refus ici). Quand le droit
 * est acquis, la liste rendue par le service est affichée telle quelle : l'interface ne masque jamais un panneau.
 */
import type { ExtensionPanelView } from '../../../core/contracts/api/extensions';
import { callIfAllowed } from '../../components/permissions';
import type { ModulePanelContext } from '../types';

export async function loadExtensionPanels(ctx: Pick<ModulePanelContext, 'placement' | 'projectId'>): Promise<ExtensionPanelView[] | null> {
  return callIfAllowed('extensions.panels', { placement: ctx.placement, projectId: ctx.projectId }, ctx.projectId);
}
