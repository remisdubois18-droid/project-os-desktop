/**
 * Module backend « resources » — responsable : chantier BAO-5 (ressources : taux, affectations multiples, coût prévu ; UC-18).
 * Migrations : identifiants `resources.NNNN_nom`. Méthodes d'API : `resources.*` (contrat : src/core/contracts/api/resources.ts).
 *
 * **Hors du fichier d'un projet**, comme la liste des personnes (`people`) que ses tables désignent : ses événements (`resource_rate`,
 * `resource_assignment`) restent dans l'historique de ce poste, et un projet reçu par fichier n'a ni taux ni affectations (limite écrite au guide).
 * Dans une équipe (D-539), les affectations d'un projet partagé et la capacité des personnes citées s'échangent ; ses taux aussi, fermés pour ses seuls
 * responsables (D-544). La liste des taux de ce poste, elle, n'en sort pas.
 *
 * **Lecteur interne des taux** (`RESOURCE_RATES_SERVICE`, D-274, S1-D1) : inscrit à l'ouverture de l'espace pour la source du réalisé
 * valorisé (BAO-4) ; aucune méthode de l'API ni aucun écran ne l'expose.
 */
import type { ResourcesApi } from '../../../core/contracts/api';
import { ITEM_SHARES_SERVICE, type ItemSharesPort, PROJECT_RATES_SERVICE, type ProjectRatesPort, RESOURCE_ASSIGNMENTS_SERVICE, RESOURCE_CAPACITIES_SERVICE, RESOURCE_RATES_SERVICE, RESOURCES_PEOPLE_SERVICE, type ResourceAssignmentsSource, type ResourceCapacitiesSource, type ResourceRatesSource, type ResourcesPeoplePort } from '../../../core/resources';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import type { WorkspaceSession } from '../../workspace/session';
import { resourcesMigrations } from './migrations';
import { ResourcesService } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

const service = (s: WorkspaceSession): ResourcesService => s.service('resources', (x) => new ResourcesService(x));

function createResourcesHandlers(ctx: ModuleContext): Handlers<keyof ResourcesApi & string> {
  const svc = () => service(ctx.requireSession());
  return {
    'resources.project': (p) => svc().project(p.projectId, p.cancelled),
    'resources.person': (p) => svc().person(p.personId, p.projectId),
    'resources.setRate': (p) => svc().setRate(p.personId, p, p.projectId),
    'resources.rateEffect': (p) => svc().rateEffect(p.personId, p, p.projectId),
    'resources.assign': (p) => svc().assign(p.projectId, p.itemId, p.parts),
    'resources.leftovers': (p) => svc().leftovers(p.projectId),
    'resources.takeOver': (p) => svc().takeOver(p.projectId, p.from, p.to),
    'resources.capacities': () => svc().capacities(),
    'resources.setCapacity': (p) => svc().setCapacity(p.personId, p.unit, p.period, p.capacity),
  };
}

export const resourcesModule: BackendModule = {
  id: 'resources',
  /** Suppression définitive (D-326) : affectations de personnes à un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'resources_assignments', 'item_id', itemIds)),
  purgeProjectData: (session, projectId) => Number(session.db.run('DELETE FROM resources_project_rates WHERE project_id = ?', projectId).changes),
  migrations: resourcesMigrations,
  createHandlers: createResourcesHandlers,
  /**
   * Lecteur des affectations pour la charge du projet , retrouvé par sa clé (des noms et des parts,
   * jamais un taux) ; lecteur interne des taux enregistrés pour le réalisé valorisé.
   */
  onSessionOpen(session) {
    session.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, (s) => ({
      forProject: (projectId) => service(s).workloadAssignments(projectId),
    }));
    session.service<ItemSharesPort>(ITEM_SHARES_SERVICE, (s) => ({
      set: (projectId, wanted, correlationId) => service(s).shareOut(projectId, wanted, correlationId),
      undo: (projectId, changes, correlationId) => service(s).undoShares(projectId, changes, correlationId),
    }));
    session.service<ResourceRatesSource>(RESOURCE_RATES_SERVICE, (s) => ({ stored: (projectId) => service(s).storedRates(projectId) }));
    session.service<ProjectRatesPort>(PROJECT_RATES_SERVICE, (s) => ({ missing: (projectId, known) => service(s).listedRates(projectId, known), keep: (projectId) => service(s).keepRates(projectId) }));
    // D-328 : la capacité unique de chaque personne, lue par la charge des projets et du portefeuille.
    session.service<ResourceCapacitiesSource>(RESOURCE_CAPACITIES_SERVICE, (s) => ({ list: () => service(s).workloadCapacities() }));
    session.service<ResourcesPeoplePort>(RESOURCES_PEOPLE_SERVICE, (s) => ({
      personRemoved: (id, cited) => service(s).personRemoved(id, cited),
      handOver: (projectId, from, to) => service(s).handOver(projectId, from, to),
      assignmentsOf: (id) => service(s).assignmentsOf(id),
    }));
  },
  replication: {
    stationTables: ['resources_rates', 'resources_project_rates', 'resources_assignments', 'resources_known_people', 'resources_capacities'],
    stationEventKinds: ['resource_rate', 'resource_assignment', 'resource_capacity'],
  },
};
