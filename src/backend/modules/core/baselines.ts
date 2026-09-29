/**
 * Références de projet (UC-19) : instantanés immuables du périmètre et du planning. Une nouvelle référence
 * issue d'un changement exige une demande de changement approuvée ; les références précédentes restent.
 */
import { PosError } from '../../../core/contracts/errors';
import type { Baseline, BaselineComparison, BaselineItem, BaselineMilestone } from '../../../core/contracts/entities';
import { compareBaseline, compareMilestones, snapshotItems, snapshotMilestones } from '../../../core/domain/baselines';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { notFound } from './errors';

interface BaselineRow {
  id: string;
  project_id: string;
  number: number;
  label: string;
  change_id: string | null;
  captured_at: string;
  captured_by: string;
  snapshot: string;
}

export class BaselineService {
  constructor(private readonly s: WorkspaceSession) {}

  private toBaseline(r: BaselineRow): Baseline {
    const snap = parseJson<{ items: BaselineItem[] }>(r.snapshot, { items: [] });
    return {
      id: r.id,
      projectId: r.project_id,
      number: Number(r.number),
      label: r.label,
      changeId: r.change_id,
      capturedAt: r.captured_at,
      capturedBy: r.captured_by,
      itemCount: snap.items.length,
    };
  }

  list(projectId: string): Baseline[] {
    this.s.projects.get(projectId);
    return this.s.db.all<BaselineRow>('SELECT * FROM project_baselines WHERE project_id = ? ORDER BY number DESC', projectId).map((r) => this.toBaseline(r));
  }

  capture(params: { projectId: string; label: string; changeId?: string | undefined }): Baseline {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      this.s.authorizeServiceWrite('capture', 'baselines.capture', { projectId: project.id, ...(params.changeId ? { objectId: params.changeId } : {}) });
      const def = this.s.projects.methodOf(project);
      if (params.changeId) {
        const change = this.s.items.get(params.changeId);
        const type = findType(def, change.typeKey);
        if (change.projectId !== project.id || !type?.traits.includes('change')) {
          throw new PosError('VALIDATION', 'La référence doit être liée à une demande de changement du projet.');
        }
        if (findState(findWorkflow(def, change.typeKey), change.state)?.category !== 'done') {
          throw new PosError('VALIDATION', 'Seule une demande de changement approuvée peut fonder une nouvelle référence.');
        }
        if (this.s.db.get('SELECT 1 FROM project_baselines WHERE change_id = ?', change.id)) {
          throw new PosError('CONFLICT', 'Une référence existe déjà pour cette demande de changement.');
        }
      }
      const number = Number(this.s.db.get<{ n: number }>('SELECT COALESCE(MAX(number), 0) AS n FROM project_baselines WHERE project_id = ?', project.id)?.n ?? 0) + 1;
      const items = snapshotItems(def, this.s.items.list({ projectId: project.id }));
      // Dates prévues des jalons de phase (écart EC-27) : capturées avec le périmètre.
      const milestones = def.phases.length > 0 ? snapshotMilestones(this.s.phases.overview(project.id).phases) : [];
      const id = this.s.newEntityId();
      this.s.db.run(
        'INSERT INTO project_baselines (id, project_id, number, label, change_id, captured_at, captured_by, snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        project.id,
        number,
        params.label.trim(),
        params.changeId ?? null,
        this.s.now(),
        this.s.actor.name,
        JSON.stringify({ methodVersion: project.methodVersion, items, milestones }),
      );
      this.s.record({
        projectId: project.id,
        entityKind: 'project',
        entityId: project.id,
        action: 'baseline_captured',
        data: { baselineId: id, number, label: params.label.trim(), changeId: params.changeId ?? null, summary: `Référence n° ${number} « ${params.label.trim()} » enregistrée (${items.length} élément(s))` },
      });
      return this.toBaseline(this.s.db.get<BaselineRow>('SELECT * FROM project_baselines WHERE id = ?', id)!);
    });
  }

  compare(projectId: string, baselineId: string): BaselineComparison {
    const project = this.s.projects.get(projectId);
    const row = this.s.db.get<BaselineRow>('SELECT * FROM project_baselines WHERE id = ? AND project_id = ?', baselineId, projectId);
    if (!row) throw notFound('Référence', baselineId);
    const snap = parseJson<{ items: BaselineItem[]; milestones?: BaselineMilestone[] }>(row.snapshot, { items: [] });
    const def = this.s.projects.methodOf(project);
    // Référence antérieure à EC-27 : jalons non capturés, aucune comparaison supposée.
    const captured = Array.isArray(snap.milestones);
    const milestones = captured && def.phases.length > 0 ? compareMilestones(snap.milestones!, this.s.phases.overview(projectId).phases) : [];
    return { baseline: this.toBaseline(row), milestonesCaptured: captured, milestones, ...compareBaseline(def, snap.items, this.s.items.list({ projectId })) };
  }
}
