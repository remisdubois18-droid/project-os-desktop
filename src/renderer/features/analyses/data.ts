/**
 * Données de l'onglet « Analyses » (BAO-22). Un projet clos, une copie ou une copie rendue ne s'écrivent jamais (`projectWritable`).
 */
import type { AnalysisRecord } from '../../../core/contracts/api/analyses';
import type { Project } from '../../../core/contracts/entities';
import { projectWritable } from '../../../core/domain/project-writable';
import { call } from '../../api/client';

export interface AnalysesView {
  records: AnalysisRecord[];
  /** Gestes d'écriture offerts : projet modifiable. */
  canWrite: boolean;
}

type WritableProject = Pick<Project, 'id' | 'status'> & { copy?: true | undefined; handedBack?: Project['handedBack'] | undefined; teamRights?: Project['teamRights'] | undefined };

export async function loadAnalyses(project: WritableProject, includeArchived: boolean): Promise<AnalysesView> {
  const records = await call('analysis.list', { projectId: project.id, includeArchived });
  return { records, canWrite: projectWritable(project, 'pilotage') };
}

/** Cartes archivées du projet (identifiants), pour les écarter d'un comptage. */
export async function loadArchivedIds(projectId: string): Promise<Set<string>> {
  const state = await call('board.getArchive', { projectId });
  return new Set([...state.cards.map((c) => c.itemId), ...state.columns.flatMap((c) => c.cardIds)]);
}

/** Matrice de décision du projet qu'un dossier d'opportunité peut citer. */
export interface CitableMatrix {
  id: string;
  title: string;
  archived: boolean;
}

/** Matrices de décision du projet, archivées comprises pour nommer celle qui est citée. Aucune lecture `finance.*`. */
export async function loadCitableMatrices(projectId: string): Promise<CitableMatrix[]> {
  const records = await call('analysis.list', { projectId, includeArchived: true });
  return records.filter((r) => r.kind === 'decision_matrix').map((r) => ({ id: r.id, title: r.title, archived: r.archived }));
}

