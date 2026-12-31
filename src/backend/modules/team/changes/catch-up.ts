/**
 * Après une mise à jour de Project OS, chaque ordinateur relit une fois ce qu'il avait déjà jugé (D-1206) : les règles et la façon de réunir les saisies
 * ont pu changer. Sans cela, il garderait ce que l'ancienne version acceptait, et un ordinateur entré plus tard montrerait autre chose.
 */
import type { WorkspaceSession } from '../../../workspace/session';
import { DIFFERENCES_META } from './same-view';
import { teamChangesOf } from './service';

/** Version de l'application dont viennent les verdicts d'ici. Absente avant la 0.10.11. */
export const JUDGED_BY_META = 'equipe_jugee_par';

export function catchUp(s: WorkspaceSession): void {
  if (s.db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', JUDGED_BY_META)?.value === s.appVersion) return;
  s.tx(() => {
    // Les désaccords aussi : la nouvelle version en réunit peut-être.
    const apart = s.db.all<{ scope: string; tbl: string; key: string }>('SELECT DISTINCT scope, tbl, key FROM team_conflicts');
    teamChangesOf(s).judgeAgain(null, apart.map(({ scope, tbl, key }) => ({ scope, table: tbl, key })));
    // Tout se compare de nouveau avec cette version (D-1360).
    s.db.run('DELETE FROM workspace_meta WHERE key = ?', DIFFERENCES_META);
    s.db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', JUDGED_BY_META, s.appVersion);
  });
}
