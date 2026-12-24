/** Sous un commentaire qui mentionne quelqu'un, dans une équipe (D-540) : qui n'en saura rien, faute d'accès au projet. Rien à dire sinon. */
import type { TeamOverview, TeamProjectView } from '../../../core/contracts/api/team';
import { sameName } from '../../../core/domain/workcal-resolve';
import { mentionedPeople } from '../../../core/mentions';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePeople, type PersonChoice } from '../../components/people-context';

const listed = (names: readonly string[]) => (names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`);

/** `null` : pas d'équipe, ou chaque personne mentionnée recevra un avis. */
export function reachNote(mentioned: readonly PersonChoice[], team: TeamOverview, project: TeamProjectView): string | null {
  const others = mentioned.filter((p) => !p.self);
  if (team.kind !== 'active' || others.length === 0) return null;
  if (!project.shared) return 'Ce projet n’est pas partagé avec l’équipe : personne ne recevra d’avis.';
  const open = new Set(project.access.filter((a) => a.access.kind !== 'none').map((a) => a.memberId));
  const present = team.members.filter((m) => m.devices.length > 0);
  const namedIn = (p: PersonChoice, names: readonly string[]) => [p.name, ...(p.aliases ?? [])].some((n) => names.some((m) => sameName(m, n)));
  const [reached, inTeam] = [present.filter((m) => open.has(m.id)), present].map((ms) => ms.map((m) => m.name)) as [string[], string[]];
  const outside = others.filter((p) => !namedIn(p, inTeam)).map((p) => p.name);
  const missed = others.filter((p) => namedIn(p, inTeam) && !namedIn(p, reached)).map((p) => p.name);
  const out = outside.length === 0 ? null : outside.length === 1 ? `${outside[0]} ne recevra pas d’avis : cette personne n’est pas dans l’équipe.` : `${listed(outside)} ne recevront pas d’avis : ces personnes ne sont pas dans l’équipe.`;
  if (missed.length === 0) return out;
  const closed = missed.length === 1
    ? `${missed[0]} ne recevra pas d’avis : ce projet ne lui est pas ouvert dans l’équipe.`
    : `${listed(missed)} ne recevront pas d’avis : ce projet ne leur est pas ouvert dans l’équipe.`;
  return out ? `${closed} ${out}` : closed;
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
