/** L'auteur d'un lot, avec les droits qu'il avait au moment de ce lot (D-535) : ce que `judgeLot` attend, tiré de l'état de l'équipe (D-531). */
import type { TeamOpRef, TeamRefusal, TeamState } from '../acts';
import { memberNameKey } from '../names';
import { projectKey, projectRight, type LotAuthor, type ProjectRight } from './judge';

export type AuthorVerdict = { ok: true; author: LotAuthor } | { ok: false; reason: TeamRefusal };

export function lotAuthor(team: TeamState, ref: TeamOpRef): AuthorVerdict {
  const verdict = team.judge(ref);
  if (!verdict.ok) return verdict;
  const members = team.listMembers();
  const member = members.find((m) => m.id === verdict.memberId);
  if (!member) return { ok: false, reason: 'unknown' };
  const projects = new Map<string, ProjectRight>();
  if (ref.scope.kind === 'team') for (const [key, access] of team.projectsAt(ref)) projects.set(key, projectRight(access));
  else if (ref.scope.kind !== 'admins' && verdict.access !== null) projects.set(projectKey(ref.scope), projectRight(verdict.access));
  const known = team.namesKnownBy(ref, member.id);
  const names = new Set(known.map(memberNameKey));
  const otherNames = new Set(team.membersKnownBy(ref).filter((m) => m.id !== member.id).flatMap((m) => m.names.map(memberNameKey)).filter((name) => !names.has(name)));
  return { ok: true, author: { otherNames, memberId: member.id, personId: member.personId, name: known.at(-1)!, names, admin: verdict.admin, projects } };
}

