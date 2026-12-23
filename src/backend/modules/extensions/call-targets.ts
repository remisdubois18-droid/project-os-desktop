/**
 * Cibles du journal des appels d'une exécution (`extension_calls.target`), en texte lisible : une seule fabrique. Les textes
 * ne changent pas : ceux des lignes déjà écrites restent comparables.
 */
import type { ExtensionPanelPlacement } from '../../../core/contracts/api/extensions';

export const callTarget = {
  project: (projectId: string) => `projet ${projectId}`,
  items: (projectId: string, typeKeys?: string[]) => `objets du projet ${projectId}${typeKeys ? ` (types ${typeKeys.join(', ')})` : ''}`,
  item: (itemId: string) => `objet ${itemId}`,
  creation: (typeKey: string, projectId: string) => `proposition de création (${typeKey}) dans le projet ${projectId}`,
  /** Proposition sur un objet existant ; tout genre autre que `update` s'écrit « changement d'état ». */
  change: (kind: string, itemId: string) => `proposition de ${kind === 'update' ? 'modification' : 'changement d’état'} de l’objet ${itemId}`,
  panel: (panel: { placement: ExtensionPanelPlacement; projectId: string | null } | null | undefined) =>
    `panneau (${panel ? (panel.placement === 'project' ? `projet ${panel.projectId}` : 'accueil de l’Espace de travail') : 'aucun'})`,
};
