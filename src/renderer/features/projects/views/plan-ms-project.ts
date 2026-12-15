/**
 * Export du planning vers Microsoft Project depuis le Gantt (D-337) : fenêtre d'enregistrement commune (R-41 : un fichier existant n'est remplacé que si
 * la personne l'a confirmé), puis `documents.exportProjectPlanXml` (données relues par le serveur, jamais celles de l'écran). Rangé hors de `gantt/` :
 * la méthode porte le mot de la référence du produit (`tests/unit/bao3-garde-licence.test.ts`).
 */
import type { ApiResult } from '../../../../core/contracts/api';
import { portableFileName } from '../../../../core/domain/archive-paths';
import { call } from '../../../api/client';

export type PlanExport = ApiResult<'documents.exportProjectPlanXml'>;

/** Choisit le fichier puis exporte ; `null` : fenêtre fermée sans choix. `referenceId` : référence montrée dans le Gantt (écrite en référence n° 0). */
export async function exportPlanToMsProject(p: { projectId: string; projectName: string; viewKey: string; referenceId: string | null; title: string }): Promise<PlanExport | null> {
  const target = await call('shell.chooseSaveTarget', {
    title: p.title,
    defaultPath: `${portableFileName(p.projectName, 'Planning', 120)}.xml`,
    filters: [{ name: 'XML de projet (.xml)', extensions: ['xml'] }],
  });
  if (!target) return null;
  return call('documents.exportProjectPlanXml', {
    projectId: p.projectId,
    viewKey: p.viewKey,
    ...(p.referenceId ? { baselineId: p.referenceId } : {}),
    targetPath: target.path,
    overwrite: target.replaceConfirmed,
  });
}
