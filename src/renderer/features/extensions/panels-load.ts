/**
 * Chargement des panneaux d'extension d'un emplacement (MC71-UB-7, U-12, MC72-N-1) : `extensions.panels` est appelé par
 * `call` (poste seul, sans droits en V1 : D-313) ; la liste rendue par le service est affichée telle quelle : l'interface ne
 * masque jamais un panneau.
 */
import type { ExtensionPanelView } from '../../../core/contracts/api/extensions';
import { call } from '../../api/client';
import type { ModulePanelContext } from '../types';

export async function loadExtensionPanels(ctx: Pick<ModulePanelContext, 'placement' | 'projectId'>): Promise<ExtensionPanelView[] | null> {
  return call('extensions.panels', { placement: ctx.placement, projectId: ctx.projectId });
}
