/**
 * Décisions gardées par le noyau, pour le registre unique des décisions (audit du 2026-12-11, FUN-07, D-317) : les éléments de
 * trait `decision` (avec les réunions où ils ont été pris, lien `decided_in`) et les décisions de jalon, de point de validation et de
 * clôture (`milestone_decisions`). Lecture seule ; la mise en forme est la règle commune de `src/core/decisions`.
 */
import { DECIDED_IN } from '../../../core/raid';
import { itemDecisionEntries, milestoneDecisionEntries, type DecisionEntry } from '../../../core/decisions';
import type { WorkspaceSession } from '../../workspace/session';

export function readCoreDecisions(s: WorkspaceSession, scope: { projectIds: readonly string[] }): DecisionEntry[] {
  const out: DecisionEntry[] = [];
  for (const projectId of scope.projectIds) {
    const project = s.projects.get(projectId);
    const def = s.projects.methodOf(project);
    const items = s.items.list({ projectId });
    const links = s.links.list({ projectId, kind: DECIDED_IN });
    out.push(...itemDecisionEntries(def, projectId, items, links));
    out.push(...milestoneDecisionEntries(def, projectId, s.phases.listDecisions(projectId)));
  }
  return out;
}
