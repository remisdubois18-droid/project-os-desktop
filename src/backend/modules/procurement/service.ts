/**
 * Service du module Marchés et achats (BAO-10) : calcul à la lecture depuis les objets du projet. Aucune table, aucune
 * écriture : historique, équipe, vues, exports, corbeille et rappels sont ceux des objets.
 */
import type { ProcurementConfigState, ProcurementSummary } from '../../../core/contracts/api/procurement';
import { toIsoDate } from '../../../core/domain/dates';
import { computeProcurement, resolveProcurementConfig } from '../../../core/procurement';
import type { WorkspaceSession } from '../../workspace/session';

export class ProcurementService {
  constructor(private readonly s: WorkspaceSession) {}

  private methodOf(projectId: string) {
    const project = this.s.projects.get(projectId);
    return { project, def: this.s.projects.methodOf(project) };
  }

  config(projectId: string): ProcurementConfigState {
    return resolveProcurementConfig(this.methodOf(projectId).def);
  }

  summary(projectId: string): ProcurementSummary {
    const { def } = this.methodOf(projectId);
    return computeProcurement(def, resolveProcurementConfig(def), this.s.items.listReadable({ projectId }), toIsoDate(new Date(this.s.now())));
  }
}
