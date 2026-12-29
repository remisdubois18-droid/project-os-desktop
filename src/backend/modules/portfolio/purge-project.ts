/**
 * D-379 (DATA-N07) — effacement définitif d'un projet supprimé, partie du portefeuille. Les demandes, programmes et arbitrages
 * appartiennent à l'espace et restent ; seule la référence au projet effacé en est retirée :
 * - classement du projet (programme, direction) : effacé ;
 * - demande devenue ce projet : revient à « acceptée », sans projet ;
 * - arbitrages : la ligne du projet est retirée, et ses entrées dans les données figées (priorités, simulation de charge, essai de choix).
 *   Les totaux de l'essai sont refaits sur les lignes restantes : le coût du projet effacé ne se retrouve pas par différence.
 * - essais de choix (D-576) : le projet est retiré des choix imposés, rendus à la demande dont il est né ; rapports (D-577) : retiré des filtres ; objectifs (D-578) : retiré
 *   des projets cités ; périodes sans mise en production (D-1062) : retiré des projets concernés.
 * Appelé dans la transaction de l'effacement, protections d'ajout seul levées. Le texte libre d'une décision qui nommerait le
 * projet n'est pas réécrit (limite écrite dans le guide).
 */
import { detailWithoutProjects } from '../../../core/portfolio/shared-rows';
import type { WorkspaceSession } from '../../workspace/session';
import { purgeReports } from './reports';
import { purgeSelections } from './selections';

export function purgePortfolioProject(s: WorkspaceSession, projectId: string): number {
  const db = s.db;
  let n = db.run('DELETE FROM portfolio_project_class WHERE project_id = ?', projectId).changes;
  // Avant de détacher la demande : un essai lui rend le choix fait pour son projet.
  n += purgeSelections(s, projectId);
  n += db.run(
    `UPDATE portfolio_requests SET status = 'accepted', project_id = NULL, converted_at = NULL, rev = rev + 1 WHERE project_id = ?`,
    projectId,
  ).changes;
  n += db.run('DELETE FROM portfolio_arbitration_projects WHERE project_id = ?', projectId).changes;
  n += purgeReports(s, projectId);
  n += db.run('DELETE FROM portfolio_goal_projects WHERE project_id = ?', projectId).changes;
  // La période garde sa portée : sans projet restant, elle ne concerne plus personne, jamais tous les projets.
  n += db.run('DELETE FROM portfolio_freeze_projects WHERE project_id = ?', projectId).changes;
  for (const a of db.all<{ id: string; inputs: string }>('SELECT id, inputs FROM portfolio_arbitrations WHERE instr(inputs, ?) > 0', projectId)) {
    n += db.run('UPDATE portfolio_arbitrations SET inputs = ? WHERE id = ?', detailWithoutProjects('portfolio_arbitrations', 'inputs', a.inputs, new Set([projectId])), a.id).changes;
  }
  return n;
}
