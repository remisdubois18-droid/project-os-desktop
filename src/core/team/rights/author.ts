/** L'auteur d'un lot, avec les droits qu'il avait au moment de ce lot (D-535) : ce que `judgeLot` attend, tiré de l'état de l'équipe (D-531). */
import type { TeamSeen } from '../../contracts/team';
import type { TeamOpRef, TeamRefusal, TeamState } from '../acts';
import { memberNameKey } from '../names';
import { projectKey, projectRight, type LotAuthor, type ProjectRight } from './judge';

export type AuthorVerdict = { ok: true; author: LotAuthor } | { ok: false; reason: TeamRefusal };

/** Les noms de l'équipe pour ce membre, d'après ce qu'un lot savait d'elle. */
export function namesFor(team: TeamState, { id, personId }: { id: string; personId: string | null }, teamSeen: TeamSeen): Pick<LotAuthor, 'name' | 'names' | 'otherNames'> {
  const everyone = team.membersKnownBy(teamSeen);
  // Revenue sous un nouveau membre, avec la même fiche, la personne garde les noms qu'elle avait.
  const isSame = (m: { id: string; personId: string | null }): boolean => m.id === id || (m.personId !== null && m.personId === personId);
  const known = team.namesKnownBy(teamSeen, id);
  const names = new Set([...known, ...everyone.filter(isSame).flatMap((m) => m.names)].map(memberNameKey));
  const otherNames = new Set(everyone.filter((m) => !isSame(m)).flatMap((m) => m.names.map(memberNameKey)).filter((name) => !names.has(name)));
  return { name: known.at(-1)!, names, otherNames };
}

export function lotAuthor(team: TeamState, ref: TeamOpRef): AuthorVerdict {
  const verdict = team.judge(ref);
  if (!verdict.ok) return verdict;
  const members = team.listMembers();
  const member = members.find((m) => m.id === verdict.memberId);
  if (!member) return { ok: false, reason: 'unknown' };
  const projects = new Map<string, ProjectRight>();
  if (ref.scope.kind === 'team') for (const [key, access] of team.projectsAt(ref)) projects.set(key, projectRight(access));
  else if (ref.scope.kind !== 'admins' && verdict.access !== null) projects.set(projectKey(ref.scope), projectRight(verdict.access));
  return { ok: true, author: { ...namesFor(team, member, ref.teamSeen), memberId: member.id, personId: member.personId, admin: verdict.admin, projects, members: new Set(team.membersKnownBy(ref.teamSeen).map((m) => m.id)), edition: team.editionFor(ref), suppliers: team.holdsSuppliers(member.id, ref) } };
}
