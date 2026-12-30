/** Les écarts entre deux ordinateurs (D-1360), dits avec les noms que la personne connaît. */
import type { TeamDifferenceView } from '../../../../core/contracts/api/team';
import type { WorkspaceSession } from '../../../workspace/session';
import type { Difference } from '../changes/same-view';
import { teamChangesOf } from '../changes/service';
import { projectOf } from '../changes/time-scope';
import { rowWord } from '../review/words';
import { teamHere } from '../rights/port';

/** « À vérifier » dit une fiche par sa référence, et jamais le Journal. */
const OTHERS: ReadonlyMap<string, string> = new Map([['items', 'Tâche ou fiche'], ['events', 'Journal']]);
const wordOf = (table: string): string => OTHERS.get(table) ?? rowWord(table);

export function differencesOf(s: WorkspaceSession, differences: readonly Difference[]): TeamDifferenceView[] {
  if (differences.length === 0) return [];
  const state = teamHere(s)?.state;
  if (!state) return [];
  const devices = new Map(state.listDevices().map((d) => [d.device.id, d]));
  const names = new Map(state.listMembers().map((m) => [m.id, m.name]));
  const scopes = new Map(teamChangesOf(s).register.scopes().map(({ key, scope }) => [key, scope]));
  return differences.flatMap(({ deviceId, scope: at, tables, at: since, step }) => {
    const there = devices.get(deviceId);
    const scope = scopes.get(at);
    if (!there || !scope) return [];
    const project = projectOf(scope);
    const name = project === null ? null : (s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', project)?.name ?? null);
    // Projet parti d'ici depuis : la comparaison suivante l'oubliera.
    if (project !== null && name === null) return [];
    return [{ deviceId, label: there.label, memberName: names.get(there.device.memberId) ?? '', projectName: name, what: [...new Set(tables.map(wordOf))], since, step }];
  });
}
