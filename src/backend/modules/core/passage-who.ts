/** Qui fait un changement de statut, et à qui il est réservé (D-631) : la règle est dans `core/domain/passage-who.ts`. */
import type { MethodDefinition } from '../../../core/contracts/method';
import { passageWho, type PassageFacts, type PassageWho } from '../../../core/domain/passage-who';
import { dueKey } from '../../../core/domain/work-due';
import type { EffectContext } from '../../../core/domain/workflow';
import { sameName } from '../../../core/domain/workcal-resolve';
import { assigneeOf } from '../../../core/reminders/work';
import { memberNameKey } from '../../../core/team/names';
import type { WorkspaceSession } from '../../workspace/session';
import { dueOnWorkday } from '../workcal/read';
import { ownPersonName } from './person-names';

/**
 * Ce nom est-il celui de la personne de cet ordinateur, dans ce projet ? Les noms sont lus à la première question. Dans un projet partagé, seuls
 * comptent ses noms de membre : le nom de l'ordinateur se change librement, et suffirait sinon à se faire passer pour le décideur.
 */
export function isMeIn(s: WorkspaceSession, projectId: string): (name: string) => boolean {
  let names: { shared: boolean; own: ReadonlySet<string> | undefined; mine: string[] } | undefined;
  return (name) => {
    const { shared, own, mine } = (names ??= { shared: !!s.teamRightsOf?.(s, projectId), own: s.teamNamesOf?.(s, projectId)?.own, mine: [s.actor.name, ownPersonName(s)] });
    return shared ? !!own?.has(memberNameKey(name)) : mine.some((n) => sameName(n, name));
  };
}

export function passageWhoOf(s: WorkspaceSession, def: MethodDefinition, projectId: string, lastAuthor: PassageFacts['lastAuthor']): PassageWho {
  // Lus à la première question seulement : la plupart des passages ne sont pas réservés.
  let held: ReturnType<WorkspaceSession['phases']['assignments']> | undefined;
  let shared: boolean | undefined;
  return passageWho({
    get shared() {
      return (shared ??= !!s.teamRightsOf?.(s, projectId));
    },
    roleLabel: (key) => def.projectRoles?.find((r) => r.key === key)?.label ?? key,
    holderOf: (key) => (held ??= s.phases.assignments(projectId))[key]?.person ?? null,
    isMe: isMeIn(s, projectId),
    lastAuthor,
  });
}

/** Jour où tombe une échéance posée par un passage (D-1424) : les jours de travail sont lus au besoin, pour la personne qui a l'élément. */
export const dueOfPassage = (s: WorkspaceSession, def: MethodDefinition, projectId: string, typeKey: string): EffectContext['due'] => ({
  key: dueKey(def, typeKey),
  on: (day, fields) => dueOnWorkday(s.db, projectId, assigneeOf(def, { typeKey, fields }), day),
});
