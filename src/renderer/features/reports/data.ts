/**
 * Lectures des écrans des points d'avancement (BAO-7). Toute lecture facultative passe par `callIfAllowed` ou les droits lus
 * sans trace (`readProjectRights`) : jamais un appel « pour voir », qui inscrirait un refus au Journal en équipe.
 */
import type { ChangeNotice } from '../../../core/contracts/entities';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { useQuery } from '../../api/hooks';
import { readProjectRights } from '../../components/permissions';

export const concernsReports = (projectId: string) => (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId && (x.entityKind === 'report' || x.entityKind === 'project'));

export interface ReportRights {
  create: boolean;
  update: boolean;
  remove: boolean;
}

const NONE: ReportRights = { create: false, update: false, remove: false };

/**
 * Droits d'écriture du compte courant sur les points du projet (bouton absent sans droit). Un projet clos, supprimé ou une copie
 * ne s'écrit pas : aucun bouton. `null` : en cours de lecture.
 */
export function useReportRights(project: { id: string; copy?: true; status: 'active' | 'closed' | 'archived'; deletedAt?: string | null | undefined; handedBack?: unknown }): ReportRights | null {
  const q = useQuery(
    async () => {
      if (project.copy || project.handedBack || projectWriteRefusal(project)) return NONE;
      const can = await (await readProjectRights(['report.create', 'report.update', 'report.remove'])).forProject(project.id, false);
      return { create: can('report.create'), update: can('report.update'), remove: can('report.remove') };
    },
    [project.id, project.copy, project.status, project.deletedAt, project.handedBack],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (q.error && !q.data) return NONE;
  return q.data ?? null;
}
