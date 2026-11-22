/**
 * Module backend « resources » — responsable : chantier BAO-5 (ressources : taux, affectations multiples, coût prévu ; UC-18).
 * Migrations : identifiants `resources.NNNN_nom`. Méthodes d'API : `resources.*` (contrat : src/core/contracts/api/resources.ts).
 *
 * **Propre au poste** tant que le partage en équipe est en pause, comme la liste des personnes (`people`) que ses tables désignent :
 * les trois tables ne sont ni répliquées ni dans le fichier d'un projet, aucune méthode n'est captée ni rejouée, et ses événements
 * (`resource_rate`, `resource_assignment`) restent dans l'historique de ce poste. Un projet ouvert sur un autre poste n'a donc ni
 * taux ni affectations (limite écrite au guide).
 */
import type { ResourcesApi } from '../../../core/contracts/api';
import { RESOURCE_ASSIGNMENTS_SERVICE, type ResourceAssignmentsSource } from '../../../core/resources';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import type { WorkspaceSession } from '../../workspace/session';
import { resourcesMigrations } from './migrations';
import { ResourcesService } from './service';

const service = (s: WorkspaceSession): ResourcesService => s.service('resources', (x) => new ResourcesService(x));

function createResourcesHandlers(ctx: ModuleContext): Handlers<keyof ResourcesApi & string> {
  const svc = () => service(ctx.requireSession());
  return {
    'resources.project': (p) => svc().project(p.projectId),
    'resources.person': (p) => svc().person(p.personId),
    'resources.setRate': (p) => svc().setRate(p.personId, p.amount, p.currency, p.unit),
    'resources.assign': (p) => svc().assign(p.projectId, p.itemId, p.parts),
  };
}

export const resourcesModule: BackendModule = {
  id: 'resources',
  migrations: resourcesMigrations,
  createHandlers: createResourcesHandlers,
  /** Lecteur des affectations pour la charge du projet et son recalcul en lecture partielle, retrouvé par sa clé (des noms et des parts, jamais un taux). */
  onSessionOpen(session) {
    session.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, (s) => ({
      forProject: (projectId) => service(s).workloadAssignments(projectId),
      forProjectIfReadable: (projectId) => service(s).readableWorkloadAssignments(projectId),
    }));
  },
  replication: {
    stationTables: ['resources_rates', 'resources_assignments', 'resources_known_people'],
    uncapturedMethods: ['resources.*'],
    stationEventKinds: ['resource_rate', 'resource_assignment'],
  },
};
