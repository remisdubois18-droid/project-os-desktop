/** Aides de lecture des écrans des points d'avancement (BAO-7). */
import type { ReportSection } from '../../../core/contracts/api/reports';
import type { ChangeNotice, Project } from '../../../core/contracts/entities';
import { projectWriteRefusal } from '../../../core/domain/project-trash';

export const concernsReports = (projectId: string) => (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId && (x.entityKind === 'report' || x.entityKind === 'project'));

/** Boutons d'écriture des points : absents sur un projet clos ou supprimé, une copie reçue ou une copie rendue. */
export function reportsWritable(project: Pick<Project, 'status' | 'copy' | 'handedBack'> & { deletedAt?: string | null | undefined }): boolean {
  return !project.copy && !project.handedBack && projectWriteRefusal(project) === null;
}

/** Sections facultatives demandées par l'export et la diffusion d'un point : toutes. */
export const REPORT_SECTIONS: ReportSection[] = ['risks', 'budget', 'baseline'];
