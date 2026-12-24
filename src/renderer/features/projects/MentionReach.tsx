/** Sous un commentaire qui mentionne quelqu'un, dans une équipe (D-540) : qui n'en saura rien, faute d'accès au projet. Rien à dire sinon. */
import type { TeamOverview, TeamProjectView } from '../../../core/contracts/api/team';
import { sameName } from '../../../core/domain/workcal-resolve';
import { mentionedPeople } from '../../../core/mentions';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePeople, type PersonChoice } from '../../components/people-context';

/** `null` : pas d'équipe, ou chaque personne mentionnée recevra un avis. */
export function reachNote(mentioned: readonly PersonChoice[], team: TeamOverview, project: TeamProjectView): string | null {
  const others = mentioned.filter((p) => !p.self);
  if (team.kind !== 'active' || others.length === 0) return null;
  if (!project.shared) return 'Ce projet n’est pas partagé avec l’équipe : personne ne recevra d’avis.';
  const open = new Set(project.access.filter((a) => a.access.kind !== 'none').map((a) => a.memberId));
  const names = team.members.filter((m) => open.has(m.id) && m.devices.length > 0).map((m) => m.name);
  const missed = others.filter((p) => ![p.name, ...(p.aliases ?? [])].some((n) => names.some((m) => sameName(m, n)))).map((p) => p.name);
  if (missed.length === 0) return null;
  return missed.length === 1
    ? `${missed[0]} ne recevra pas d’avis : ce projet ne lui est pas ouvert dans l’équipe.`
    : `${missed.slice(0, -1).join(', ')} et ${missed.at(-1)} ne recevront pas d’avis : ce projet ne leur est pas ouvert dans l’équipe.`;
}

function Reach({ projectId, mentioned }: { projectId: string; mentioned: readonly PersonChoice[] }) {
  const q = useQuery(() => Promise.all([call('team.overview'), call('team.project', { projectId })]), [projectId], () => false);
  const note = q.data ? reachNote(mentioned, ...q.data) : null;
  return (
    <p className="small muted" role="status" data-testid="mention-reach">
      {note}
    </p>
  );
}

export function MentionReach({ projectId, text }: { projectId: string; text: string }) {
  const people = usePeople();
  const mentioned = people && text.includes('@') ? mentionedPeople(text, people).map((i) => people[i]!) : [];
  return mentioned.some((p) => !p.self) ? <Reach projectId={projectId} mentioned={mentioned} /> : null;
}
