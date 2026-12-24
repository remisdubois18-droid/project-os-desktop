/**
 * Décisions gardées par le noyau, pour le registre unique des décisions (audit du 2026-12-11, FUN-07, D-317) : les éléments de
 * trait `decision` (avec les réunions où ils ont été pris, lien `decided_in`) et les décisions de jalon, de point de validation et de
 * clôture (`milestone_decisions`), et les réouvertures du projet (historique, FUN-N30). Lecture seule ; la mise en forme est la règle commune de `src/core/decisions`.
 */
import { DECIDED_IN } from '../../../core/raid';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { itemDecisionEntries, milestoneDecisionEntries, reopeningDecisionEntry, SUPERSEDES_LINK_KIND, type DecisionEntry } from '../../../core/decisions';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';

export function readCoreDecisions(s: WorkspaceSession, scope: { projectIds: readonly string[] }): DecisionEntry[] {
  const out: DecisionEntry[] = [];
  for (const projectId of scope.projectIds) {
    const project = s.projects.get(projectId);
    const def = s.projects.methodOf(project);
    // Seuls servent les décisions, les réunions où elles ont été prises et les actions qui les appliquent (D-572).
    const typeKeys = def.objectTypes.some((t) => t.traits.includes('decision')) ? def.objectTypes.filter((t) => (['decision', 'meeting', 'action'] as const).some((x) => t.traits.includes(x))).map((t) => t.key) : [];
    const items = typeKeys.length ? s.items.listReadable({ projectId, typeKeys }) : [];
    const links = typeKeys.length ? [DECIDED_IN, SUPERSEDES_LINK_KIND, CHAIN_LINK_KIND].flatMap((kind) => s.links.list({ projectId, kind })) : [];
    out.push(...itemDecisionEntries(def, projectId, items, links));
    out.push(...milestoneDecisionEntries(def, projectId, s.phases.listDecisions(projectId)));
    // FUN-N30 : réouvertures du projet (motif obligatoire, gardé dans l'historique), entre ses clôtures.
    for (const e of s.db.all<{ id: string; at: string; actor_name: string; data: string | null }>(
      `SELECT id, at, actor_name, data FROM events WHERE project_id = ? AND entity_kind = 'project' AND entity_id = ? AND action = 'reopened' AND ${liveEvent(s.db, 'events')} ORDER BY at`,
      projectId,
      projectId,
    )) {
      out.push(reopeningDecisionEntry({ eventId: e.id, projectId, at: e.at, actorName: e.actor_name, reason: reasonOf(e.data) }));
    }
  }
  return out;
}

function reasonOf(data: string | null): string | null {
  if (!data) return null;
  try {
    const parsed = JSON.parse(data) as { reason?: unknown };
    return typeof parsed.reason === 'string' ? parsed.reason : null;
  } catch {
    return null;
  }
}
