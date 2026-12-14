/**
 * Service du module Finance : calculs à la lecture (budget, charge) et capacités des ressources, seule donnée
 * propre au module. Chaque écriture est atomique et tracée dans l'historique du projet.
 */
import type { BudgetSummary, FinanceConfigState, ResourceCapacity, WorkloadPeriodKind, WorkloadSummary } from '../../../core/contracts/api/finance';
import { computeWorkload, formatAmount, resolveFinanceConfig, splitCapacities } from '../../../core/finance';
import { projectBudget } from '../../../core/finance/project-budget';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, type PeopleDirectorySource } from '../../../core/people';
import { NO_ASSIGNMENTS_SOURCE, RESOURCE_ASSIGNMENTS_SERVICE, type ResourceAssignmentsSource } from '../../../core/resources';
import { NO_REMAINING_SOURCE, TIMESHEETS_REMAINING_SERVICE, type WorkloadRemainingSource } from '../../../core/timesheets';
import { PosError } from '../../../core/contracts/errors';
import type { WorkspaceSession } from '../../workspace/session';
import { readCalendars } from '../workcal/read';

interface CapacityRow {
  project_id: string;
  resource: string;
  capacity: number;
  unit: string | null;
  period: WorkloadPeriodKind | null;
  updated_at: string;
  updated_by: string;
}

/** « j par semaine », « h par mois » ; « par période » sans unité ni période connues (texte précédé d'une espace). */
const perText = (u: string | null, p: WorkloadPeriodKind | null) => (u !== null && p !== null ? ` ${u} par ${p === 'week' ? 'semaine' : 'mois'}` : ' par période');

const toCapacity = (r: CapacityRow): ResourceCapacity => ({
  projectId: r.project_id,
  resource: r.resource,
  capacity: r.capacity,
  unit: r.unit,
  period: r.period,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});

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
    // Écart EC-26 : une capacité saisie dans une autre unité ou pour une autre période n'est ni appliquée ni convertie.
    const { applied, ignored } = splitCapacities(state.config?.workload, this.capacities(projectId));
    // RES-PERS : la liste des personnes (lue par le serveur) regroupe les alias sous leur personne ; sans liste, rien ne change.
    const people = this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
    // BAO-5 : affectations à plusieurs personnes (lues par le serveur, par la clé du module `resources`) ; sans module ou sans affectation, rien ne change.
    // COORD-FUITES-D268, fuite 3 : seulement si le compte de l'appel lit « Budget et charge » des ressources (`resources.project`, à blanc) ; sinon aucune — ni nom ni part.
    const assignments = this.s.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, () => NO_ASSIGNMENTS_SOURCE).forProjectIfReadable(projectId);
    // BAO-4 : restes à faire connus (lus par le serveur, par la clé du module `timesheets`) — un élément qui a des temps ou un reste réestimé compte pour son reste ; sans module, rien ne change.
    const remaining = this.s.service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE).forProject(projectId);
    return { ...computeWorkload(def, state, this.s.items.list({ projectId }), applied, this.workDays(projectId), people, assignments, remaining), ignoredCapacities: ignored };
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

  capacities(projectId: string): ResourceCapacity[] {
    this.s.projects.get(projectId);
    return this.s.db
      .all<CapacityRow>('SELECT * FROM finance_capacities WHERE project_id = ? ORDER BY resource', projectId)
      .map(toCapacity);
  }

  /**
   * Capacité d'une ressource dans le projet, dans l'unité et la période de la méthode du projet (EC-26) ; `null` la
   * retire. Unité et période fournies (`entered`, paramètres facultatifs du contrat) : seules celles de la méthode sont
   * admises ; une autre valeur est refusée (`VALIDATION`, rien n'est écrit) — jamais une capacité enregistrée dans une
   * autre unité ni convertie. Même capacité, même unité et même période que la ligne existante : aucune valeur n'est
   * changée et rien n'est inscrit à l'historique ; seules l'heure et l'auteur de la dernière saisie sont réécrits.
   */
  setCapacity(projectId: string, resource: string, capacity: number | null, entered: { unit?: string | null | undefined; period?: WorkloadPeriodKind | null | undefined } = {}): ResourceCapacity[] {
    const name = resource.trim();
    this.s.tx(() => {
      const project = this.s.projects.get(projectId);
      this.s.projects.assertWritable(project);
      // Unité et période de la saisie, celles de la méthode du projet (EC-26).
      const workload = resolveFinanceConfig(this.s.projects.methodOf(project)).config?.workload;
      const unit = workload?.unit ?? null;
      const period = workload?.period ?? null;
      if (capacity !== null && ((entered.unit !== undefined && entered.unit !== unit) || (entered.period !== undefined && entered.period !== period))) {
        const asked = perText(entered.unit === undefined ? unit : entered.unit, entered.period === undefined ? period : entered.period);
        throw new PosError('VALIDATION', `Capacité de ${name} saisie en${asked}, mais la méthode du projet compte la charge en${perText(unit, period)} : rien n’est enregistré (une capacité n’est jamais enregistrée dans une autre unité que celle de la méthode, ni convertie).`);
      }
      const before = this.s.db.get<CapacityRow>('SELECT * FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, name);
      if (capacity === null) {
        if (!before) return;
        this.s.db.run('DELETE FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, name);
      } else if (before?.capacity === capacity && before.unit === unit && before.period === period) {
        // Même valeur : rien de changé ni d'inscrit à l'historique ; heure et auteur de cette saisie, ligne réécrite (captée).
        this.s.db.run('UPDATE finance_capacities SET updated_at = ?, updated_by = ? WHERE project_id = ? AND resource = ?', this.s.now(), this.s.actor.name, projectId, name);
        return;
      } else {
        this.s.db.run(
          `INSERT INTO finance_capacities (project_id, resource, capacity, unit, period, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (project_id, resource) DO UPDATE SET capacity = excluded.capacity, unit = excluded.unit, period = excluded.period,
             updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          projectId,
          name,
          capacity,
          unit,
          period,
          this.s.now(),
          this.s.actor.name,
        );
      }
      const summary =
        capacity === null
          ? `Capacité de ${name} retirée`
          : `Capacité de ${name} : ${formatAmount(capacity)}${perText(unit, period)}${before ? ` (au lieu de ${formatAmount(before.capacity)}${perText(before.unit, before.period)})` : ''}`;
      this.s.record({
        projectId,
        entityKind: 'finance_capacity',
        entityId: `${projectId}:${name}`,
        action: 'finance.capacity_set',
        // Unité et période dans les changements (R7) : le sens de la capacité, comparé au point à celui de l'auteur.
        changes: [
          { field: 'capacity', before: before?.capacity ?? null, after: capacity },
          { field: 'unit', before: before?.unit ?? null, after: capacity === null ? null : unit },
          { field: 'period', before: before?.period ?? null, after: capacity === null ? null : period },
        ],
        data: { ref: 'Capacité', title: name, summary, resource: name, unit: capacity === null ? null : unit, period: capacity === null ? null : period },
      });
    });
    return this.capacities(projectId);
  }
}
