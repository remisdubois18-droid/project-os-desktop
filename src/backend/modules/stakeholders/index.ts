/**
 * Module backend « stakeholders » — responsable : chantier BAO-12 (parties prenantes).
 * Le module ne stocke rien et n'a aucune méthode d'API : une partie prenante est un élément du noyau, la matrice RACI est
 * faite de liens du noyau (`stakeholders.raci_*`), le plan de communication est fait d'éléments. Il existe pour que le bloc
 * `modules.stakeholders` d'une méthode soit contrôlé (`validateMethodBlock` : problèmes à `methods.validate`, refus à la
 * publication et à l'import) : sans module installé, le noyau ne contrôle pas un bloc.
 */
import { RACI_KINDS, validateStakeholdersConfig } from '../../../core/stakeholders';
import type { BackendModule } from '../types';

/** Genres de lien du module, lus un par un par le service des liens du noyau (aucune requête directe sur sa table). */
const KINDS = Object.values(RACI_KINDS);

export const stakeholdersModule: BackendModule = {
  id: 'stakeholders',
  validateMethodBlock: (block, definition) => validateStakeholdersConfig(block, definition).issues,
  // Le projet garde son onglet tant qu'il porte une lettre de la matrice RACI, même si sa méthode a perdu le bloc (EC-21).
  hasProjectData: (session, projectId) => KINDS.some((kind) => session.links.list({ projectId, kind }).length > 0),
  migrations: [],
};
