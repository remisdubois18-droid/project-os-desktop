/**
 * Service du module Finance : calculs à la lecture (budget, charge) et capacités des ressources, seule donnée
 * propre au module. Chaque écriture est atomique et tracée dans l'historique du projet.
 */
import type { BudgetSummary, FinanceConfigState, ResourceCapacity, WorkloadSummary } from '../../../core/contracts/api/finance';
import { computeBudget, computeWorkload, formatAmount, resolveFinanceConfig } from '../../../core/finance';
import type { WorkspaceSession } from '../../workspace/session';

interface CapacityRow {
  project_id: string;
  resource: string;
  capacity: number;
  updated_at: string;
  updated_by: string;
}

const toCapacity = (r: CapacityRow): ResourceCapacity => ({
  projectId: r.project_id,
  resource: r.resource,
  capacity: r.capacity,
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
    return computeBudget(def, resolveFinanceConfig(def), this.s.items.list({ projectId }), project.fields);
  }

  workload(projectId: string): WorkloadSummary {
    const { def } = this.methodOf(projectId);
    const capacities = Object.fromEntries(this.capacities(projectId).map((c) => [c.resource, c.capacity]));
    return computeWorkload(def, resolveFinanceConfig(def), this.s.items.list({ projectId }), capacities);
  }

  capacities(projectId: string): ResourceCapacity[] {
    this.s.projects.get(projectId);
    return this.s.db
      .all<CapacityRow>('SELECT * FROM finance_capacities WHERE project_id = ? ORDER BY resource', projectId)
      .map(toCapacity);
  }

  setCapacity(projectId: string, resource: string, capacity: number | null): ResourceCapacity[] {
    const name = resource.trim();
    this.s.tx(() => {
      const project = this.s.projects.get(projectId);
      this.s.projects.assertWritable(project);
      const before = this.s.db.get<CapacityRow>('SELECT * FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, name);
      if (capacity === null) {
        if (!before) return;
        this.s.db.run('DELETE FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, name);
      } else {
        if (before?.capacity === capacity) return;
        this.s.db.run(
          `INSERT INTO finance_capacities (project_id, resource, capacity, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (project_id, resource) DO UPDATE SET capacity = excluded.capacity, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          projectId,
          name,
          capacity,
          this.s.now(),
          this.s.actor.name,
        );
      }
      const summary =
        capacity === null
          ? `Capacité de ${name} retirée`
          : `Capacité de ${name} : ${formatAmount(capacity)} par période${before ? ` (au lieu de ${formatAmount(before.capacity)})` : ''}`;
      this.s.record({
        projectId,
        entityKind: 'finance_capacity',
        entityId: `${projectId}:${name}`,
        action: 'finance.capacity_set',
        changes: [{ field: 'capacity', before: before?.capacity ?? null, after: capacity }],
        data: { ref: 'Capacité', title: name, summary, resource: name },
      });
    });
    return this.capacities(projectId);
  }
}
