/**
 * Service du module Finance : calculs à la lecture (budget, charge) et capacités des ressources, seule donnée
 * propre au module. Chaque écriture est atomique et tracée dans l'historique du projet.
 */
import type { BudgetSummary, FinanceConfigState, ResourceCapacity, WorkloadPeriodKind, WorkloadSummary } from '../../../core/contracts/api/finance';
import { computeBudget, computeWorkload, formatAmount, resolveFinanceConfig, splitCapacities } from '../../../core/finance';
import type { WorkspaceSession } from '../../workspace/session';

interface CapacityRow {
  project_id: string;
  resource: string;
  capacity: number;
  unit: string | null;
  period: WorkloadPeriodKind | null;
  updated_at: string;
  updated_by: string;
}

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
    return computeBudget(def, resolveFinanceConfig(def), this.s.items.list({ projectId }), project.fields);
  }

  workload(projectId: string): WorkloadSummary {
    const { def } = this.methodOf(projectId);
    const state = resolveFinanceConfig(def);
    // Écart EC-26 : une capacité saisie dans une autre unité ou pour une autre période n'est ni appliquée ni convertie.
    const { applied, ignored } = splitCapacities(state.config?.workload, this.capacities(projectId));
    return { ...computeWorkload(def, state, this.s.items.list({ projectId }), applied), ignoredCapacities: ignored };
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
      // Unité et période de la saisie, celles de la méthode du projet (EC-26).
      const workload = resolveFinanceConfig(this.s.projects.methodOf(project)).config?.workload;
      const unit = workload?.unit ?? null;
      const period = workload?.period ?? null;
      const before = this.s.db.get<CapacityRow>('SELECT * FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, name);
      if (capacity === null) {
        if (!before) return;
        this.s.db.run('DELETE FROM finance_capacities WHERE project_id = ? AND resource = ?', projectId, name);
      } else {
        if (before?.capacity === capacity && before.unit === unit && before.period === period) return;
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
      const per = (u: string | null, p: WorkloadPeriodKind | null) => (u !== null && p !== null ? ` ${u} par ${p === 'week' ? 'semaine' : 'mois'}` : ' par période');
      const summary =
        capacity === null
          ? `Capacité de ${name} retirée`
          : `Capacité de ${name} : ${formatAmount(capacity)}${per(unit, period)}${before ? ` (au lieu de ${formatAmount(before.capacity)}${per(before.unit, before.period)})` : ''}`;
      this.s.record({
        projectId,
        entityKind: 'finance_capacity',
        entityId: `${projectId}:${name}`,
        action: 'finance.capacity_set',
        changes: [{ field: 'capacity', before: before?.capacity ?? null, after: capacity }],
        data: { ref: 'Capacité', title: name, summary, resource: name, unit: capacity === null ? null : unit, period: capacity === null ? null : period },
      });
    });
    return this.capacities(projectId);
  }
}
