/**
 * Service du module Finance : calculs à la lecture (budget, charge). Aucune donnée propre : la capacité d'une personne est celle de sa
 * fiche (D-328, audit US-012 : une seule capacité par personne, lue du module `resources` par sa clé), dans l'unité et la période de la
 * méthode du projet (EC-26 : jamais convertie).
 */
import type { BudgetSummary, FinanceConfigState, WorkloadSummary } from '../../../core/contracts/api/finance';
import { computeWorkload, resolveFinanceConfig, splitCapacities } from '../../../core/finance';
import { projectBudget } from '../../../core/finance/project-budget';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, type PeopleDirectorySource } from '../../../core/people';
import { NO_ASSIGNMENTS_SOURCE, NO_CAPACITIES_SOURCE, RESOURCE_ASSIGNMENTS_SERVICE, RESOURCE_CAPACITIES_SERVICE, type ResourceAssignmentsSource, type ResourceCapacitiesSource } from '../../../core/resources';
import { NO_REMAINING_SOURCE, TIMESHEETS_REMAINING_SERVICE, type WorkloadRemainingSource } from '../../../core/timesheets';
import type { WorkspaceSession } from '../../workspace/session';
import { readCalendars } from '../workcal/read';

export class FinanceService {
  constructor(private readonly s: WorkspaceSession) {}

  private methodOf(projectId: string) {
    const project = this.s.projects.get(projectId);
    return { project, def: this.s.projects.methodOf(project) };
  }

  config(projectId: string): FinanceConfigState {
    return resolveFinanceConfig(this.methodOf(projectId).def);
  }

  budget(projectId: string): BudgetSummary {
    const { project, def } = this.methodOf(projectId);
    // Recette d'appel partagée avec le filtre d'accès (COORD-FUITES-D268, relance 4, m5).
    return projectBudget(def, this.s.items.list({ projectId }), project.fields);
  }

  workload(projectId: string): WorkloadSummary {
    const { def } = this.methodOf(projectId);
    const state = resolveFinanceConfig(def);
    // D-328 : la capacité de chaque personne, celle de sa fiche. Écart EC-26 : une capacité saisie dans une autre unité ou pour une autre
    // période n'est ni appliquée ni convertie ; elle n'est dite que pour une personne qui a une charge dans ce projet et aucune capacité applicable.
    const stored = this.s.service<ResourceCapacitiesSource>(RESOURCE_CAPACITIES_SERVICE, () => NO_CAPACITIES_SOURCE).list();
    const { applied, ignored } = splitCapacities(
      state.config?.workload,
      stored.map((c) => ({ resource: c.name, capacity: c.capacity, unit: c.unit, period: c.period })),
    );
    // RES-PERS : la liste des personnes (lue par le serveur) regroupe les alias sous leur personne ; sans liste, rien ne change.
    const people = this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
    // BAO-5 : affectations à plusieurs personnes (lues par le serveur, par la clé du module `resources`) ; sans module ou sans affectation, rien ne change.
    // COORD-FUITES-D268, fuite 3 : seulement si le compte de l'appel lit « Budget et charge » des ressources (`resources.project`, à blanc) ; sinon aucune — ni nom ni part.
    const assignments = this.s.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, () => NO_ASSIGNMENTS_SOURCE).forProjectIfReadable(projectId);
    // BAO-4 : restes à faire connus (lus par le serveur, par la clé du module `timesheets`) — un élément qui a des temps ou un reste réestimé compte pour son reste ; sans module, rien ne change.
    const remaining = this.s.service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE).forProject(projectId);
    const summary = computeWorkload(def, state, this.s.items.list({ projectId }), applied, this.workDays(projectId), people, assignments, remaining);
    const charged = new Set(summary.resources.flatMap((r) => (r.resource !== null && r.capacity === null ? [r.resource] : [])));
    return { ...summary, ignoredCapacities: ignored.filter((c) => charged.has(c.resource)) };
  }

  /**
   * Jours de travail de la charge (CAL-g, D-170) : **lus par le serveur** (`workcal/read.ts`), jamais envoyés par l'écran (contrat strict). Illisibles (échec de
   * lecture) : jours du calendrier (`null`), dits à l'écran. Lire n'écrit rien.
   */
  private workDays(projectId: string) {
    try {
      // CAL-i (D-177) : un projet tenu par un prêt se compte avec les jours portés (« Marie compte alors comme Paul ») ; copie illisible : l'appel lève,
      // donc `null` (jours du calendrier, dits à l'écran), jamais un repli sur les jours de l'emprunteur.
      return { calendars: readCalendars(this.s.db, { projectId }), asOf: this.s.now().slice(0, 10) };
    } catch {
      return null;
    }
  }
}
