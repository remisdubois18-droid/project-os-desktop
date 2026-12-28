/**
 * Module backend « followups » (D-793, D-794) : sans table ni migration, il contrôle le bloc `modules.followups` d'une définition de méthode et
 * dit quels projets clôturés ont encore des suites à rappeler. Une suite reste un élément du noyau.
 */
import type { FollowupsApi } from '../../../core/contracts/api';
import { followupType, validateFollowupsBlock } from '../../../core/followups/config';
import { isClosedItem } from '../../../core/domain/work-due';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';

/** Une copie ou un projet rendu ne rappelle rien ici : l'original le fait ailleurs. */
function openProjects(session: WorkspaceSession): { id: string; typeKey: string }[] {
  const rows = session.db.all<{ project_id: string; type_key: string; state: string | null }>(
    "SELECT DISTINCT i.project_id, i.type_key, i.state FROM items i JOIN projects p ON p.id = i.project_id WHERE p.status <> 'active' AND p.deleted_at IS NULL AND i.deleted_at IS NULL",
  );
  const out: { id: string; typeKey: string }[] = [];
  for (const id of new Set(rows.map((r) => r.project_id))) {
    const project = session.projects.get(id);
    if (project.copy || session.handedBack(id)) continue;
    const def = session.projects.methodOf(project);
    const typeKey = followupType(def);
    if (typeKey && rows.some((r) => r.project_id === id && r.type_key === typeKey && !isClosedItem(def, { typeKey, state: r.state }, false))) out.push({ id, typeKey });
  }
  return out;
}

const createHandlers = (ctx: ModuleContext): Handlers<keyof FollowupsApi & string> => ({ 'followups.projects': () => openProjects(ctx.requireSession()) });

export const followupsModule: BackendModule = {
  id: 'followups',
  validateMethodBlock: (block, definition) => validateFollowupsBlock(block, definition),
  migrations: [],
  createHandlers,
};
