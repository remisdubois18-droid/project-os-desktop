/** Chez qui arrive aussi un geste sur un projet partagé (supprimer, effacer) : l'écran le dit avant de demander l'accord. */
import type { TeamOverview, TeamProjectView } from '../contracts/api/team';

export interface SharedReach {
  /** Les autres personnes qui ont le projet ; `null` : pas encore lues, ou lecture en échec. */
  names: readonly string[] | null;
  /** La personne a d'autres ordinateurs dans l'équipe. */
  mine: boolean;
  /** Elle peut arrêter le partage : chacun garde alors sa copie. */
  canStop: boolean;
}

/** `null` : le geste ne concerne que cet ordinateur. Une personne sans accès, ou partie de l'équipe, garde ce qu'elle a reçu. */
export function sharedReach(view: TeamProjectView, team: TeamOverview): SharedReach | null {
  // `mine` absent : la copie d'ici est à part, rien ne s'échange avec elle.
  if (!view.shared || view.mine === null || team.kind !== 'active') return null;
  const open = new Set(view.access.flatMap((a) => (a.access.kind === 'none' ? [] : [a.memberId])));
  const names = team.members.filter((m) => !m.me && open.has(m.id) && m.devices.length > 0).map((m) => m.name);
  const mine = team.members.some((m) => m.me && m.devices.some((d) => !d.here));
  if (names.length === 0 && !mine) return null;
  return { names: names.sort((a, b) => a.localeCompare(b, 'fr')), mine, canStop: view.canNameOwners };
}
