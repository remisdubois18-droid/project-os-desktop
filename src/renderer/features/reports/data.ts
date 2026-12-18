/**
 * Lectures des écrans des points d'avancement (BAO-7). V1 sans comptes ni droits (D-428) : appels directs, `readProjectRights`
 * ne garde que la garde « chargement dépassé ».
 */
import type { ReportSection } from '../../../core/contracts/api/reports';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { useQuery } from '../../api/hooks';
import { readProjectRights } from '../../components/permissions';

export const concernsReports = (projectId: string) => (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId && (x.entityKind === 'report' || x.entityKind === 'project'));

export interface ReportRights {
  create: boolean;
  update: boolean;
  remove: boolean;
  /**
   * Tranche l3-4b (L3.8-e) : « Diffuser… » — changer le point **et** ranger l'export comme document du projet (importer un document,
   * ou une version) **et** lister les documents (le serveur relit la version rangée). Sans l'un d'eux : bouton absent.
   */
  diffuse: boolean;
  /** Tranche l3-4b (L3.8-d) : « Ajouter des pièces… » — changer le point et lister les documents du projet. */
  addPieces: boolean;
}

const NONE: ReportRights = { create: false, update: false, remove: false, diffuse: false, addPieces: false };

/** Méthodes dont l'écran des points lit le droit (sans trace) ; tranche l3-4b : celles de « Diffuser… » et des pièces ajoutées. */
export const REPORT_RIGHT_METHODS = ['report.create', 'report.update', 'report.remove', 'documents.list', 'documents.importFile', 'documents.importVersion'] as const;

/** Droits de l'écran tirés de l'aperçu (`can`) : une seule règle, pour l'écran et son essai. */
export function reportRightsOf(can: (method: string) => boolean): ReportRights {
  const update = can('report.update');
  return {
    create: can('report.create'),
    update,
    remove: can('report.remove'),
    diffuse: update && can('documents.list') && can('documents.importFile') && can('documents.importVersion'),
    addPieces: update && can('documents.list'),
  };
}

/**
 * Droits d'écriture du compte courant sur les points du projet (bouton absent sans droit). Un projet clos, supprimé ou une copie
 * ne s'écrit pas : aucun bouton. `null` : en cours de lecture.
 */
export function useReportRights(project: { id: string; copy?: true; status: 'active' | 'closed' | 'archived'; deletedAt?: string | null | undefined; handedBack?: unknown }): ReportRights | null {
  const q = useQuery(
    async () => {
      if (project.copy || project.handedBack || projectWriteRefusal(project)) return NONE;
      return reportRightsOf(await (await readProjectRights(REPORT_RIGHT_METHODS)).forProject(project.id, false));
    },
    [project.id, project.copy, project.status, project.deletedAt, project.handedBack],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (q.error && !q.data) return NONE;
  return q.data ?? null;
}

/** Sections facultatives lues (toutes en V1, sans comptes ni droits, D-428) : un seul chemin, export et diffusion. */
export async function permittedSections(_projectId: string): Promise<ReportSection[]> {
  return ['risks', 'budget', 'baseline'];
}
