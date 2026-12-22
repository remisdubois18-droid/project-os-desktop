/**
 * Inscription au Journal d'un geste déjà fait hors de la base (fichier écrit, réglage du poste). L'espace a pu être fermé ou repris
 * ailleurs entre-temps (V-09) : le geste reste fait et annoncé tel quel, seul le Journal ne se remplit plus d'ici.
 */
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext } from '../types';

export function recordAfterCopy(ctx: ModuleContext, s: WorkspaceSession, action: string, data: Record<string, unknown>): void {
  if (ctx.app.currentSession !== s || s.isClosed) return;
  try {
    s.tx(() => s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action, data }));
  } catch (e) {
    if (!s.lockLost) throw e;
  }
}
