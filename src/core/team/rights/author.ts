/** L'auteur d'un lot, avec les droits qu'il avait au moment de ce lot (D-535) : ce que `judgeLot` attend, tiré de l'état de l'équipe (D-531). */
import type { TeamSeen } from '../../contracts/team';
import type { TeamOpRef, TeamRefusal, TeamState } from '../acts';
import { memberNameKey } from '../names';
import { projectKey, projectRight, type LotAuthor, type ProjectRight } from './judge';

export type AuthorVerdict = { ok: true; author: LotAuthor } | { ok: false; reason: TeamRefusal };

/**
 * `informed` : ce que l'auteur savait de l'équipe pour les noms, y compris par les lots qu'il cite (D-549). Un programme modifié qui tairait un nouveau
 * nom, tout en répondant à un lot qui le connaît, serait sinon jugé sur l'ancien.
 */
export function lotAuthor(team: TeamState, ref: TeamOpRef, informed: TeamSeen = ref.teamSeen): AuthorVerdict {
  const verdict = team.judge(ref);
  if (!verdict.ok) return verdict;
  const members = team.listMembers();
  const member = members.find((m) => m.id === verdict.memberId);
  if (!member) return { ok: false, reason: 'unknown' };
  const projects = new Map<string, ProjectRight>();
  if (ref.scope.kind === 'team') for (const [key, access] of team.projectsAt(ref)) projects.set(key, projectRight(access));
  else if (ref.scope.kind !== 'admins' && verdict.access !== null) projects.set(projectKey(ref.scope), projectRight(verdict.access));
  const known = team.namesKnownBy(informed, member.id);
  const everyone = team.membersKnownBy(informed);
  // Revenue sous un nouveau membre, avec la même fiche, la personne garde les noms qu'elle avait.
  const isSame = (m: { id: string; personId: string | null }): boolean => m.id === member.id || (m.personId !== null && m.personId === member.personId);
  const names = new Set([...known, ...everyone.filter(isSame).flatMap((m) => m.names)].map(memberNameKey));
  const otherNames = new Set(everyone.filter((m) => !isSame(m)).flatMap((m) => m.names.map(memberNameKey)).filter((name) => !names.has(name)));
  return { ok: true, author: { otherNames, memberId: member.id, personId: member.personId, name: known.at(-1)!, names, admin: verdict.admin, projects } };
}

