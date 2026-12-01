/**
 * Données de l'onglet « Analyses » (BAO-22) : lecture des analyses et droit d'écrire, **sans appel pour voir** (MC69-U-2,
 * défaut trouvé à D-257) : la liste passe par `callIfAllowed` (abstention, donc aucun refus inscrit au Journal en équipe, si le
 * compte ne lit pas les analyses du projet) ; le droit d'écrire est lu par `permissionFor` (aperçu des droits, sans trace).
 * Un projet clos, une copie ou une copie rendue ne s'écrivent jamais (`projectWritable`), quel que soit le droit.
 */
import type { AnalysisRecord } from '../../../core/contracts/api/analyses';
import type { Project } from '../../../core/contracts/entities';
import { projectWritable } from '../../../core/domain/project-writable';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { readsEachItem } from '../projects/views/use-sort-state';

export interface AnalysesView {
  /** `null` : le compte ne lit pas les analyses de ce projet (aucun appel fait). */
  records: AnalysisRecord[] | null;
  /** Gestes d'écriture offerts : droit lu **et** projet modifiable. */
  canWrite: boolean;
}

type WritableProject = Pick<Project, 'id' | 'status'> & { copy?: true | undefined; handedBack?: Project['handedBack'] | undefined };

export async function loadAnalyses(project: WritableProject, includeArchived: boolean): Promise<AnalysesView> {
  const records = await callIfAllowed('analysis.list', { projectId: project.id, includeArchived }, project.id);
  if (records === null) return { records: null, canWrite: false };
  const canWrite = projectWritable(project) && (await permissionFor('analysis.create', project.id)) === 'yes';
  return { records, canWrite };
}

/**
 * Cartes archivées du projet (identifiants), pour les écarter d'un comptage : lecture par `callIfAllowed` seulement. `null` : le
 * compte ne peut pas les lire (aucun appel fait) ; le comptage est alors refusé à l'écran plutôt que de compter des cartes archivées.
 */
/**
 * Vrai si le compte lit **tous** les éléments du projet et si le projet n'est pas une copie (une copie ne porte qu'une partie des
 * éléments). Sinon, un comptage fait depuis `ctx.items` est marqué partiel. Aperçu des droits sans trace, aucun appel `items.list`.
 * EQUIPE-DROITS, relance 1 de 1b, décision (f) : c'est l'aide commune des écrans (`readsEachItem` : `items.list` **et** `items.get`
 * entiers, prédicat `wholeProjectReadable`) — avant, `items.list` seul, qui tenait pour complet le comptage d'un compte qui liste tout
 * sans tout lire.
 */
export async function readsAllItems(project: Pick<Project, 'id'> & { copy?: true | undefined }): Promise<boolean> {
  return readsEachItem(project);
}

export async function loadArchivedIds(projectId: string): Promise<Set<string> | null> {
  const state = await callIfAllowed('board.getArchive', { projectId }, projectId);
  if (state === null) return null;
  return new Set([...state.cards.map((c) => c.itemId), ...state.columns.flatMap((c) => c.cardIds)]);
}

/** Matrice de décision du projet qu'un dossier d'opportunité peut citer. */
export interface CitableMatrix {
  id: string;
  title: string;
  archived: boolean;
}

/**
 * Étape 3 : matrices de décision du projet (archivées comprises, pour nommer celle qui est citée), lues par `callIfAllowed`
 * seulement ; `null` : le compte ne lit pas les analyses (aucun appel fait). Aucune lecture `finance.*`.
 */
export async function loadCitableMatrices(projectId: string): Promise<CitableMatrix[] | null> {
  const records = await callIfAllowed('analysis.list', { projectId, includeArchived: true }, projectId);
  if (records === null) return null;
  return records.filter((r) => r.kind === 'decision_matrix').map((r) => ({ id: r.id, title: r.title, archived: r.archived }));
}

/** Étape 3 : le bouton « Exporter en PDF… » n'est montré que si l'aperçu des droits (sans trace) rend `yes`. */
export async function canExportOpportunityPdf(projectId: string): Promise<boolean> {
  return (await permissionFor('analysis.exportPdf', projectId)) === 'yes';
}
