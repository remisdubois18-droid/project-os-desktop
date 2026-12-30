/**
 * Références de projet (UC-19) : instantanés immuables du périmètre et du planning. Une nouvelle référence
 * issue d'un changement exige une demande de changement approuvée ; les références précédentes restent.
 */
import { PosError } from '../../../core/contracts/errors';
import type { Baseline, BaselineComparison, BaselineItem, BaselineMilestone, Item, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { compareBaseline, compareMilestones, snapshotItems, snapshotMilestones } from '../../../core/domain/baselines';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { referenceSpans } from '../../../core/domain/reference-spans';
import {
  compareBudgetSnapshots,
  readBudgetSnapshot,
  snapshotBudget,
  type BaselineBudgetComparison,
} from '../../../core/finance';
import { plural } from '../../../core/domain/text';
import { projectBudget } from '../../../core/finance/project-budget';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { withProtectionsLifted } from '../trash/purge';
import { notFound } from './errors';
import type { BaselineSnapshotParams } from '../../../core/contracts/api/core';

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

  /**
   * Écrit une référence capturée : numéro, ligne et événement d'historique (instantané calculé une fois par la capture).
   */
  private insert(project: Project, id: string, label: string, changeId: string | undefined, snapshot: BaselineSnapshotParams): Baseline {
    const number = Number(this.s.db.get<{ n: number }>('SELECT COALESCE(MAX(number), 0) AS n FROM project_baselines WHERE project_id = ?', project.id)?.n ?? 0) + 1;
    this.s.db.run(
      'INSERT INTO project_baselines (id, project_id, number, label, change_id, captured_at, captured_by, snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      project.id,
      number,
      label,
      changeId ?? null,
      this.s.now(),
      this.s.actor.name,
      JSON.stringify(snapshot),
    );
    this.s.record({
      projectId: project.id,
      entityKind: 'project',
      entityId: project.id,
      action: 'baseline_captured',
      data: { baselineId: id, number, label, changeId: changeId ?? null, summary: `Référence n° ${number} « ${label} » enregistrée (${plural(snapshot.items.length, 'élément', 'éléments')})` },
    });
    return this.toBaseline(this.s.db.get<BaselineRow>('SELECT * FROM project_baselines WHERE id = ?', id)!);
  }

  capture(params: { projectId: string; label: string; changeId?: string | undefined }): Baseline {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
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
      const items = snapshotItems(def, this.s.items.list({ projectId: project.id }));
      // Dates prévues des jalons de phase (écart EC-27) : capturées avec le périmètre.
      const milestones = def.phases.length > 0 ? snapshotMilestones(this.s.phases.overview(project.id).phases) : [];
      // Coût prévu (EC-55) : totaux du budget quand la méthode le configure, sinon `null` (aucun montant inventé).
      const budget = this.currentBudget(project, def, this.s.items.list({ projectId: project.id }));
      const label = params.label.trim();
      const snapshot: BaselineSnapshotParams = { methodVersion: project.methodVersion, items, milestones, budget };
      return this.insert(project, this.s.newEntityId(), label, params.changeId, snapshot);
    });
  }

  /**
   * Référence reprise d'un planning importé (D-337, `imports.execute` avec `keepProgress`) : l'état actuel du projet, où les éléments de `spans` portent
   * les dates de référence du fichier (début sur le rôle « début », fin sur le rôle « échéance », une seule date sur le rôle « date »). Rien n'est
   * enregistré (rend `null`) si la référence la plus récente a déjà ces dates pour tous ces éléments : réimporter le même fichier n'empile pas de
   * références. Même chemin d'écriture que la capture (`insert`) ; aucun journal propre.
   */
  captureWithSpans(params: { projectId: string; label: string; spans: ReadonlyMap<string, { start: string; end: string }>; correlationId?: string | undefined }): Baseline | null {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      const def = this.s.projects.methodOf(project);
      const items = snapshotItems(def, this.s.items.list({ projectId: project.id })).map((b) => {
        const span = params.spans.get(b.id);
        if (!span) return b;
        const roles = findType(def, b.typeKey)?.roles ?? {};
        return {
          ...b,
          start: roles.start ? span.start : roles.date ? span.end : b.start,
          due: roles.due ? span.end : roles.date ? span.end : b.due,
        };
      });
      const latest = this.s.db.get<BaselineRow>('SELECT * FROM project_baselines WHERE project_id = ? ORDER BY number DESC LIMIT 1', project.id);
      if (latest) {
        const latestItems = parseJson<{ items: BaselineItem[] }>(latest.snapshot, { items: [] }).items;
        const before = new Map(latestItems.map((b) => [b.id, b]));
        // D-559 : un planning exporté porte la période que montre le Gantt (une seule date sert de début et de fin, un parent suit ses sous-éléments).
        const current = this.s.items.list({ projectId: project.id });
        const shown = referenceSpans(compareBaseline(def, latestItems, current, { parentNow: this.parentNow(project.id, latestItems) }), current);
        const same = items.every((b) => {
          const span = params.spans.get(b.id);
          if (!span || (before.get(b.id)?.start === b.start && before.get(b.id)?.due === b.due)) return true;
          const was = shown.get(b.id);
          return !!was && was !== 'absent' && was.start === span.start && was.end === span.end;
        });
        if (same) return null;
      }
      const milestones = def.phases.length > 0 ? snapshotMilestones(this.s.phases.overview(project.id).phases) : [];
      const label = params.label.trim();
      const snapshot: BaselineSnapshotParams = { methodVersion: project.methodVersion, items, milestones, budget: this.currentBudget(project, def, this.s.items.list({ projectId: project.id })) };
      return this.insert(project, this.s.newEntityId(), label, undefined, snapshot);
    });
  }

  /**
   * Retire la référence qu'un import a créée (`captureWithSpans`), quand ce lot est annulé (G-planning-1) ; rend celle retirée, `null` : il n'en a pas
   * créé. Elle se reconnaît à son nom et à l'instant du lot, le même pour toutes ses écritures. Seul retrait d'une référence hors d'une suppression
   * définitive ; l'annulation du lot l'inscrit dans l'historique.
   */
  removeImported(params: { projectId: string; label: string; capturedAt: string }): Baseline | null {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(params.projectId));
      const row = this.s.db.get<BaselineRow>('SELECT * FROM project_baselines WHERE project_id = ? AND label = ? AND captured_at = ?', params.projectId, params.label, params.capturedAt);
      if (!row) return null;
      withProtectionsLifted(this.s.db, () => this.s.db.run('DELETE FROM project_baselines WHERE id = ?', row.id));
      return this.toBaseline(row);
    });
  }

  /** Champs des éléments au moment de la référence (D-865 : dates du prévu de la valeur acquise). */
  itemsAt(projectId: string, baselineId: string): BaselineItem[] {
    const row = this.s.db.get<BaselineRow>('SELECT * FROM project_baselines WHERE id = ? AND project_id = ?', baselineId, projectId);
    if (!row) throw notFound('Référence', baselineId);
    return parseJson<{ items: BaselineItem[] }>(row.snapshot, { items: [] }).items;
  }

  private currentBudget(project: Project, def: MethodDefinition, items: Item[]) {
    // Audit US-036 (D-335) : la recette unique du budget (pièces d'achat liées comptées), comme le module Finance.
    return snapshotBudget(projectBudget(def, items, project.fields));
  }

  /**
   * Comparaison du coût prévu (EC-55, lot R5) : `captured` est faux pour une référence antérieure qui ne capturait pas
   * le budget (rien n'est supposé). Exposée par `baselines.compare` (`budgetCaptured`, `budget`).
   */
  compareBudget(projectId: string, baselineId: string): { captured: boolean; comparison: BaselineBudgetComparison | null } {
    const project = this.s.projects.get(projectId);
    const row = this.s.db.get<BaselineRow>('SELECT * FROM project_baselines WHERE id = ? AND project_id = ?', baselineId, projectId);
    if (!row) throw notFound('Référence', baselineId);
    const snap = parseJson<{ budget?: unknown }>(row.snapshot, {});
    if (!('budget' in snap)) return { captured: false, comparison: null };
    const current = this.currentBudget(project, this.s.projects.methodOf(project), this.s.items.listReadable({ projectId }));
    const baseline = readBudgetSnapshot(snap.budget);
    if (!baseline && !current) return { captured: true, comparison: null };
    return { captured: true, comparison: compareBudgetSnapshots(baseline, current) };
  }

  /** Parent actuel de chaque élément, corbeille comprise : pour une référence enregistrée avant qu'elle garde son découpage (D-1235). */
  private parentNow(projectId: string, snapshot: readonly BaselineItem[]): ((id: string) => string | null) | undefined {
    if (snapshot.every((b) => b.parentId !== undefined)) return undefined;
    const rows = this.s.db.all<{ id: string; parent_id: string }>('SELECT id, parent_id FROM items WHERE project_id = ? AND parent_id IS NOT NULL', projectId);
    const parents = new Map(rows.map((r) => [r.id, r.parent_id]));
    return (id) => parents.get(id) ?? null;
  }

  compare(projectId: string, baselineId: string, typeKeys?: readonly string[]): BaselineComparison {
    const project = this.s.projects.get(projectId);
    const row = this.s.db.get<BaselineRow>('SELECT * FROM project_baselines WHERE id = ? AND project_id = ?', baselineId, projectId);
    if (!row) throw notFound('Référence', baselineId);
    const snap = parseJson<{ items: BaselineItem[]; milestones?: BaselineMilestone[] }>(row.snapshot, { items: [] });
    const def = this.s.projects.methodOf(project);
    // Référence antérieure à EC-27 : jalons non capturés, aucune comparaison supposée.
    const captured = Array.isArray(snap.milestones);
    const milestones = captured && def.phases.length > 0 ? compareMilestones(snap.milestones!, this.s.phases.overview(projectId).phases) : [];
    const cost = this.compareBudget(projectId, baselineId);
    return {
      baseline: this.toBaseline(row),
      milestonesCaptured: captured,
      milestones,
      budgetCaptured: cost.captured,
      budget: cost.comparison,
      ...compareBaseline(def, snap.items, this.s.items.listReadable({ projectId }), { typeKeys, parentNow: this.parentNow(projectId, snap.items) }),
    };
  }
}
