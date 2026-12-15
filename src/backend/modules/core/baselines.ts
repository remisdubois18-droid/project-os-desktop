/**
 * Références de projet (UC-19) : instantanés immuables du périmètre et du planning. Une nouvelle référence
 * issue d'un changement exige une demande de changement approuvée ; les références précédentes restent.
 */
import { PosError } from '../../../core/contracts/errors';
import type { Baseline, BaselineComparison, BaselineItem, BaselineMilestone, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { compareBaseline, compareMilestones, snapshotItems, snapshotMilestones } from '../../../core/domain/baselines';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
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
import { notFound } from './errors';
import type { ApiParsedParams } from '../../../core/contracts/api';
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
   * Taille maximale de l'opération `baselines.apply` telle que le journal de synchronisation l'écrira et que le poste
   * l'enverra (même borne que `ImportService.MAX_REPLICATED_BYTES`) : une référence plus grosse est **refusée** avant toute
   * écriture, jamais tronquée ni envoyée en partie.
   */
  static readonly MAX_REPLICATED_BYTES = 4 * 1024 * 1024;
  /** Octets de l'enveloppe d'une opération journalisée (compte, horloge, nœud, heure, identifiant créé : < 1 Kio). */
  private static readonly OPERATION_ENVELOPE_BYTES = 2048;

  private static journalBytes(params: ApiParsedParams<'baselines.apply'>): number {
    return Buffer.byteLength(JSON.stringify(params), 'utf8') + BaselineService.OPERATION_ENVELOPE_BYTES;
  }

  private static tooLarge(bytes: number): PosError {
    return new PosError(
      'VALIDATION',
      `Cette référence est trop volumineuse pour être partagée avec l’équipe en une seule opération (${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo, limite ${BaselineService.MAX_REPLICATED_BYTES / 1024 / 1024} Mo). Rien n’a été enregistré.`,
    );
  }

  /** Ce que le journal de synchronisation retient : espace d'équipe dont un point est configuré (comme les imports). */
  private isJournaled(): boolean {
    return false; // V1 individuelle (D-313) : aucun journal de synchronisation
  }

  /**
   * Écrit une référence : numéro, ligne et événement d'historique. Chemin commun de la capture (instantané calculé là, une
   * fois) et de son rejeu (`apply`, instantané reçu tel quel). Identifiant imposé, heure et auteur sont ceux de
   * l'opération, donc les mêmes sur tous les postes.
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
      const items = snapshotItems(def, this.s.items.list({ projectId: project.id }));
      // Dates prévues des jalons de phase (écart EC-27) : capturées avec le périmètre.
      const milestones = def.phases.length > 0 ? snapshotMilestones(this.s.phases.overview(project.id).phases) : [];
      // Coût prévu (EC-55) : totaux du budget quand la méthode le configure, sinon `null` (aucun montant inventé).
      const budget = this.currentBudget(project, def);
      const label = params.label.trim();
      const snapshot: BaselineSnapshotParams = { methodVersion: project.methodVersion, items, milestones, budget };
      // S3 de `COLLAB_CONFLITS` : l'instantané est calculé une seule fois, ici, sur l'état que voit l'auteur ; les autres
      // postes l'écrivent tel quel (`apply`) au lieu de le recalculer sur le leur.
      this.declareReplication({ projectId: project.id, label, ...(params.changeId ? { changeId: params.changeId } : {}), snapshot });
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
      this.s.authorizeServiceWrite('capture', 'baselines.capture', { projectId: project.id });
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
        const before = new Map(parseJson<{ items: BaselineItem[] }>(latest.snapshot, { items: [] }).items.map((b) => [b.id, b]));
        const same = items.filter((b) => params.spans.has(b.id)).every((b) => before.get(b.id)?.start === b.start && before.get(b.id)?.due === b.due);
        if (same) return null;
      }
      const milestones = def.phases.length > 0 ? snapshotMilestones(this.s.phases.overview(project.id).phases) : [];
      const label = params.label.trim();
      const snapshot: BaselineSnapshotParams = { methodVersion: project.methodVersion, items, milestones, budget: this.currentBudget(project, def) };
      // Pas de journal propre : le lot d'import qui l'appelle porte la référence (`imports.apply`, champ `reference`) et la refait au rejeu.
      return this.insert(project, this.s.newEntityId(), label, undefined, snapshot);
    });
  }

  /**
   * Déclare que la capture se journalise sous `baselines.apply` (instantané compris), avant la première écriture validée
   * de l'opération. Hors de l'équipe ou sans point, rien n'est journalisé : ni borne ni droit de rejeu à vérifier ; la
   * déclaration reste faite (la couche de capture voit la même opération) et son refus éventuel ne bloque pas.
   */
  private declareReplication(params: ApiParsedParams<'baselines.apply'>): void {
    if (!this.isJournaled()) {
      try {
        this.s.journalUnder('baselines.apply', params);
      } catch {
        /* sans effet hors de l'équipe */
      }
      return;
    }
    const bytes = BaselineService.journalBytes(params);
    if (bytes > BaselineService.MAX_REPLICATED_BYTES) throw BaselineService.tooLarge(bytes);
    this.s.journalUnder('baselines.apply', params);
  }

  /**
   * Rejeu d'une référence reçue d'un autre poste (`baselines.apply`, jamais appelée directement : garde du dispatcher).
   * L'instantané est celui de l'auteur : **aucun calcul** ici. Les droits de l'auteur sont revalidés comme pour une
   * capture ; l'état « approuvée » de la demande de changement a été vérifié par l'auteur et n'est pas rejugé. Rejouée
   * deux fois (même identifiant imposé) : une seule ligne.
   */
  apply(params: ApiParsedParams<'baselines.apply'>): Baseline {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      this.s.authorizeServiceWrite('capture', 'baselines.capture', { projectId: project.id, ...(params.changeId ? { objectId: params.changeId } : {}) });
      const bytes = BaselineService.journalBytes(params);
      if (bytes > BaselineService.MAX_REPLICATED_BYTES) throw BaselineService.tooLarge(bytes);
      const id = this.s.newEntityId();
      const existing = this.s.db.get<BaselineRow>('SELECT * FROM project_baselines WHERE id = ?', id);
      if (existing) return this.toBaseline(existing);
      if (params.changeId) {
        const change = this.s.items.get(params.changeId);
        if (change.projectId !== project.id) throw new PosError('VALIDATION', 'La référence doit être liée à une demande de changement du projet.');
        if (this.s.db.get('SELECT 1 FROM project_baselines WHERE change_id = ?', change.id)) {
          throw new PosError('CONFLICT', 'Une référence existe déjà pour cette demande de changement.');
        }
      }
      return this.insert(project, id, params.label.trim(), params.changeId, params.snapshot);
    });
  }

  private currentBudget(project: Project, def: MethodDefinition) {
    // Audit US-036 (D-335) : la recette unique du budget (pièces d'achat liées comptées), comme le module Finance.
    return snapshotBudget(projectBudget(def, this.s.items.list({ projectId: project.id }), project.fields));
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
    const current = this.currentBudget(project, this.s.projects.methodOf(project));
    const baseline = readBudgetSnapshot(snap.budget);
    if (!baseline && !current) return { captured: true, comparison: null };
    return { captured: true, comparison: compareBudgetSnapshots(baseline, current) };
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
    const cost = this.compareBudget(projectId, baselineId);
    return {
      baseline: this.toBaseline(row),
      milestonesCaptured: captured,
      milestones,
      budgetCaptured: cost.captured,
      budget: cost.comparison,
      ...compareBaseline(def, snap.items, this.s.items.list({ projectId })),
    };
  }
}
