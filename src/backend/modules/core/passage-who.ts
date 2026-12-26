/** Qui fait un changement de statut, et à qui il est réservé (D-631) : la règle est dans `core/domain/passage-who.ts`. */
import type { MethodDefinition } from '../../../core/contracts/method';
import { passageWho, type PassageFacts, type PassageWho } from '../../../core/domain/passage-who';
import { sameName } from '../../../core/domain/workcal-resolve';
import { memberNameKey } from '../../../core/team/names';
import type { WorkspaceSession } from '../../workspace/session';
import { ownPersonName } from './person-names';

export function passageWhoOf(s: WorkspaceSession, def: MethodDefinition, projectId: string, lastAuthor: PassageFacts['lastAuthor']): PassageWho {
  // Lus à la première question seulement : la plupart des passages ne sont pas réservés.
  let facts: { held: ReturnType<WorkspaceSession['phases']['assignments']>; team: ReturnType<NonNullable<WorkspaceSession['teamNamesOf']>>; mine: string[] } | undefined;
  const read = () => (facts ??= { held: s.phases.assignments(projectId), team: s.teamNamesOf?.(s, projectId) ?? null, mine: [s.actor.name, ownPersonName(s)] });
  let shared: boolean | undefined;
  return passageWho({
    get shared() {
      return (shared ??= !!s.teamRightsOf?.(s, projectId));
    },
    roleLabel: (key) => def.projectRoles?.find((r) => r.key === key)?.label ?? key,
    holderOf: (key) => read().held[key]?.person ?? null,
    // Un nom qu'un autre membre de l'équipe porte n'est jamais le mien, même si la liste des personnes les rapproche.
    isMe: (name) => {
      const { team, mine } = read();
      const key = memberNameKey(name);
      return !!team?.own.has(key) || (!team?.others.has(key) && mine.some((n) => sameName(n, name)));
    },
    lastAuthor,
  });
}
