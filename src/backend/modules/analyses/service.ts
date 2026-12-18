/**
 * Service du module Analyses (BAO-22) : analyses d'un projet (créer, modifier avec contrôle de révision, archiver,
 * restaurer ; jamais supprimer, D-64). Chaque écriture est atomique, passe par `assertWritable` (projet clos, copie rendue ou
 * prêtée sans accord : refus) et est tracée dans l'historique du projet. Révision et état « archivée » contrôlés. Le contenu est
 * contrôlé par le schéma strict de sa sorte (noyau, `src/core/analyses/model.ts`) ; une sorte connue mais pas encore livrée est
 * refusée avec une phrase.
 *
 * Identifiants créés par `session.newEntityId()` ; heure et auteur de l'opération.
 * Résumés du Journal : la sorte seulement ; le titre est dans `data.title`, les textes saisis dans `changes`.
 */
import type { AnalysisRecord } from '../../../core/contracts/api/analyses';
import { PosError } from '../../../core/contracts/errors';
import {
  ANALYSES_PER_PROJECT_MAX,
  ANALYSIS_KIND_LABELS,
  emptyAnalysisData,
  isAnalysisKind,
  isDeliveredKind,
  normalizeAnalysisTitle,
  parseAnalysisData,
  undeliveredKindMessage,
  type AnalysisData,
  type AnalysisKind,
} from '../../../core/analyses/model';
import { OPPORTUNITY_MATRIX_PROBLEM, type OpportunityData } from '../../../core/analyses/opportunity';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  project_id: string;
  kind: string;
  title: string;
  data: string;
  rev: number;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  archived_at: string | null;
  archived_by: string | null;
}

const ENTITY = 'analysis';

function toRecord(r: Row): AnalysisRecord {
  let data: unknown;
  try {
    data = JSON.parse(r.data);
  } catch {
    data = null;
  }
  return {
    id: r.id,
    projectId: r.project_id,
    kind: (isAnalysisKind(r.kind) ? r.kind : 'swot') as AnalysisKind,
    title: r.title,
    data: data as AnalysisData,
    archived: r.archived_at !== null,
    archivedAt: r.archived_at,
    archivedBy: r.archived_by,
    createdAt: r.created_at,
    createdBy: r.created_by,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
    rev: Number(r.rev),
  };
}

const kindLabel = (kind: string): string => (isAnalysisKind(kind) ? ANALYSIS_KIND_LABELS[kind] : kind);

export class AnalysesService {
  constructor(private readonly s: WorkspaceSession) {}

  list(projectId: string, includeArchived = false): AnalysisRecord[] {
    this.s.projects.get(projectId);
    return this.s.db
      .all<Row>(`SELECT * FROM analyses WHERE project_id = ? ${includeArchived ? '' : 'AND archived_at IS NULL'} ORDER BY created_at, id`, projectId)
      .map(toRecord);
  }

  get(projectId: string, id: string): AnalysisRecord {
    this.s.projects.get(projectId);
    return toRecord(this.row(projectId, id));
  }

  /** Ligne du projet donné ; une analyse d'un autre projet n'est ni lue ni modifiée par ce chemin (même refus : aucun oracle). */
  private row(projectId: string, id: string): Row {
    const row = this.s.db.get<Row>('SELECT * FROM analyses WHERE id = ? AND project_id = ?', id, projectId);
    if (!row) throw new PosError('NOT_FOUND', 'Cette analyse n’existe pas dans ce projet.');
    return row;
  }

  /** Projet modifiable (clôturé, archivé, prêté ou rendu : refus) ; le projet doit exister. */
  private writableProject(projectId: string): void {
    this.s.projects.assertWritable(this.s.projects.get(projectId));
  }

  private checkedTitle(raw: string): string {
    const t = normalizeAnalysisTitle(raw);
    if (!t.ok) throw new PosError('VALIDATION', t.message, [{ path: 'title', message: t.message }]);
    return t.title;
  }

  private checkedData(projectId: string, kind: AnalysisKind, raw: unknown): AnalysisData {
    const v = parseAnalysisData(kind, raw);
    if (!v.ok) throw new PosError('VALIDATION', v.message, [{ path: v.path ? `data.${v.path}` : 'data', message: v.message }]);
    if (kind === 'opportunity') this.checkCitedMatrix(projectId, v.data as OpportunityData);
    return v.data;
  }

  /**
   * Étape 3 : la matrice citée par un dossier d'opportunité est une matrice de décision **de ce projet** (archivée admise :
   * le PDF le dit).
   */
  private checkCitedMatrix(projectId: string, data: OpportunityData): void {
    if (data.matrixId === null) return;
    const cited = this.s.db.get<{ kind: string }>('SELECT kind FROM analyses WHERE id = ? AND project_id = ?', data.matrixId, projectId);
    if (cited?.kind !== 'decision_matrix') throw new PosError('VALIDATION', OPPORTUNITY_MATRIX_PROBLEM, [{ path: 'data.matrixId', message: OPPORTUNITY_MATRIX_PROBLEM }]);
  }

  /**
   * Écriture à **un seul instant** (`atInstant`, comme `boards/templates.ts`) : toutes les heures écrites par l'opération
   * sont les mêmes.
   */
  private write<T>(fn: () => T): T {
    return this.s.atInstant(this.s.now(), () => this.s.tx(fn));
  }

  /** Révision après une écriture acceptée : `rev + 1` (contrôlée égale à la révision gardée) ; sans `rev`, avance d'un cran. */
  private nextRev(row: Row, rev: number | undefined): number {
    return rev !== undefined ? rev + 1 : Number(row.rev) + 1;
  }

  private checkRev(row: Row, rev: number | undefined): void {
    if (rev !== undefined && rev !== Number(row.rev)) {
      throw new PosError('CONFLICT', 'Cette analyse a été modifiée entre-temps : rechargez-la avant de l’enregistrer.', { currentRev: Number(row.rev) });
    }
  }

  create(projectId: string, kind: AnalysisKind, rawTitle: string, rawData?: unknown): AnalysisRecord {
    return this.write(() => {
      this.writableProject(projectId);
      if (!isDeliveredKind(kind)) throw new PosError('VALIDATION', undeliveredKindMessage(kind), [{ path: 'kind', message: undeliveredKindMessage(kind) }]);
      const title = this.checkedTitle(rawTitle);
      const data = this.checkedData(projectId, kind, rawData === undefined ? emptyAnalysisData(kind) : rawData);
      const n = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM analyses WHERE project_id = ?', projectId)?.n ?? 0);
      if (n >= ANALYSES_PER_PROJECT_MAX) throw new PosError('VALIDATION', `Un projet porte au plus ${ANALYSES_PER_PROJECT_MAX} analyses, archivées comprises.`);
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO analyses (id, project_id, kind, title, data, rev, created_at, created_by, updated_at, updated_by, archived_at, archived_by)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, NULL, NULL)`,
        id, projectId, kind, title, JSON.stringify(data), now, who, now, who,
      );
      this.s.record({
        projectId,
        entityKind: ENTITY,
        entityId: id,
        action: 'analysis.created',
        data: { ref: 'Analyse', title, kind, summary: `Analyse ${ANALYSIS_KIND_LABELS[kind]} créée` },
      });
      return toRecord(this.row(projectId, id));
    });
  }

  update(projectId: string, id: string, rev: number, rawTitle: string, rawData: unknown): AnalysisRecord {
    return this.write(() => {
      this.writableProject(projectId);
      const before = this.row(projectId, id);
      this.checkRev(before, rev);
      if (before.archived_at !== null) throw new PosError('IMMUTABLE', 'Cette analyse est archivée : restaurez-la avant de la modifier.');
      if (!isAnalysisKind(before.kind) || !isDeliveredKind(before.kind)) {
        throw new PosError('VALIDATION', isAnalysisKind(before.kind) ? undeliveredKindMessage(before.kind) : 'Sorte d’analyse inconnue.');
      }
      const title = this.checkedTitle(rawTitle);
      const data = this.checkedData(projectId, before.kind, rawData);
      const dataText = JSON.stringify(data);
      const changes: { field: string; before: unknown; after: unknown }[] = [];
      if (title !== before.title) changes.push({ field: 'title', before: before.title, after: title });
      // Contenu d'avant **non gardé** (`before: null`) : `events.changes` n'a pas de borne et le contenu entier avant et après
      // irait jusqu'à deux fois ANALYSIS_DATA_MAX_BYTES, répliqué. L'après reste : le dossier de récupération verse `after`
      // (règle `update`, `recovery-fields.ts`), jamais `before`. L'historique du projet montre le résumé du module.
      if (dataText !== before.data) changes.push({ field: 'data', before: null, after: data });
      // Écriture acceptée sans changement : la révision avance quand même (`nextRev`) ; aucun événement.
      this.s.db.run(
        'UPDATE analyses SET title = ?, data = ?, updated_at = ?, updated_by = ?, rev = ? WHERE id = ? AND project_id = ?',
        title, dataText, this.s.now(), this.s.actor.name, this.nextRev(before, rev), id, projectId,
      );
      if (changes.length === 0) return toRecord(this.row(projectId, id));
      this.s.record({
        projectId,
        entityKind: ENTITY,
        entityId: id,
        action: 'analysis.updated',
        changes,
        data: { ref: 'Analyse', title, kind: before.kind, summary: `Analyse ${kindLabel(before.kind)} modifiée` },
      });
      return toRecord(this.row(projectId, id));
    });
  }

  archive(projectId: string, id: string, rev?: number): AnalysisRecord {
    return this.setArchived(projectId, id, true, rev);
  }

  restore(projectId: string, id: string, rev?: number): AnalysisRecord {
    return this.setArchived(projectId, id, false, rev);
  }

  private setArchived(projectId: string, id: string, archived: boolean, rev?: number): AnalysisRecord {
    return this.write(() => {
      this.writableProject(projectId);
      const before = this.row(projectId, id);
      const now = this.s.now();
      const who = this.s.actor.name;
      if ((before.archived_at !== null) === archived) {
        // Déjà dans l'état voulu. Sans `rev` : rien. Avec `rev` : contrôlée puis avancée comme une écriture (relance 3).
        if (rev === undefined) return toRecord(before);
        this.checkRev(before, rev);
        this.s.db.run('UPDATE analyses SET updated_at = ?, updated_by = ?, rev = ? WHERE id = ? AND project_id = ?', now, who, this.nextRev(before, rev), id, projectId);
        return toRecord(this.row(projectId, id));
      }
      this.checkRev(before, rev);
      this.s.db.run(
        'UPDATE analyses SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ?, rev = ? WHERE id = ? AND project_id = ?',
        archived ? now : null, archived ? who : null, now, who, this.nextRev(before, rev), id, projectId,
      );
      this.s.record({
        projectId,
        entityKind: ENTITY,
        entityId: id,
        action: archived ? 'analysis.archived' : 'analysis.restored',
        data: { ref: 'Analyse', title: before.title, kind: before.kind, summary: `Analyse ${kindLabel(before.kind)} ${archived ? 'archivée' : 'restaurée'}` },
      });
      return toRecord(this.row(projectId, id));
    });
  }
}
