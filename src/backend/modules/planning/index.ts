/**
 * Module backend « planning » — responsable : chantier CAL-JOURS-DE-TRAVAIL, lot CAL-h (D-175 ; UC-16, UC-36 visés). **Lecture seule** : aucune migration, aucune table, aucune
 * réplication, aucune écriture, aucun événement. Méthode d'API : `planning.workdays` (contrat : src/core/contracts/api/planning.ts).
 *
 * Le gestionnaire rend la réponse **entière** du projet (V1 sans équipe : la personne du poste lit tout, D-313, D-428).
 */
import type { PlanningApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { PlanningService } from './service';

function createPlanningHandlers(ctx: ModuleContext): Handlers<keyof PlanningApi & string> {
  const svc = () => ctx.requireSession().service('planning', (s) => new PlanningService(s));
  return {
    'planning.workdays': (p) => svc().workdays(p),
  };
}

export const planningModule: BackendModule = {
  id: 'planning',
  migrations: [],
  createHandlers: createPlanningHandlers,
};
