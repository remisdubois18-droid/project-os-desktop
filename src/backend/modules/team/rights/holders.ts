/** Qui garde un projet partagé si une personne s'en va (D-548), et si ce qui s'y écrit peut partir. */
import { teamScopeKey, type TeamProjectScope } from '../../../../core/contracts/team';
import type { TeamActOp, TeamState } from '../../../../core/team/acts';
import { timeScopeOf } from '../changes/time-scope';

/**
 * Personnes dont un ordinateur encore là a reçu toutes les clés du projet et de ses temps : elles liront tout ce qui est déjà déposé, même sans les
 * autres. Nommée par quelqu'un qui ne tient pas ces clés, une personne n'y est qu'après le passage d'un ordinateur qui les a.
 */
export function holdersOf(state: TeamState, ops: readonly TeamActOp[], scope: TeamProjectScope): string[] {
  const given = new Set<string>();
  for (const op of ops) {
    const refused = state.refusedActs.get(`${op.deviceId} ${op.seq}`) ?? [];
    op.acts.forEach((act, i) => {
      if (act.kind === 'key-turn' && !refused.includes(i)) for (const { deviceId } of act.for) given.add(`${teamScopeKey(act.scope)} ${act.keyId} ${deviceId}`);
    });
  }
  const keys = [scope, timeScopeOf(scope)].flatMap((x) => state.keyIdsOf(x).map((keyId) => `${teamScopeKey(x)} ${keyId}`));
  return [...new Set(state.readersOf(scope).filter((d) => keys.every((key) => given.has(`${key} ${d.id}`))).map((d) => d.memberId))];
}

/** Aucune clé en service, par exemple après un départ : ce qui s'écrit attend qu'un responsable ou un administrateur en tire une neuve. */
export const waitsForKey = (state: TeamState, scope: TeamProjectScope): boolean => [scope, timeScopeOf(scope)].some((x) => state.usableKeyId(x) === null);
