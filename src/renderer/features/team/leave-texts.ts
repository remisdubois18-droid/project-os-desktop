/** Avant un départ de l'équipe (D-548) : les projets qui n'auraient plus de responsable, ou que personne d'autre n'a encore reçus. */
import type { TeamActiveView, TeamMemberView, TeamSharedProjectView } from '../../../core/contracts/api/team';
import { plural } from '../../components/text';
import { hasLeft, KEEPS_RECEIVED, sortMembers } from './team-texts';

const quoted = (projects: readonly Pick<TeamSharedProjectView, 'name'>[]): string => projects.map((p) => `« ${p.name} »`).join(', ');
const adminNames = (team: TeamActiveView): string => team.members.filter((m) => m.admin && !hasLeft(team, m)).map((m) => m.name).join(', ');

/** Elle en est la seule responsable encore là : qui reprend ? */
export const toHandOver = (projects: readonly TeamSharedProjectView[], memberId: string): TeamSharedProjectView[] => projects.filter((p) => p.ownerIds.length === 1 && p.ownerIds[0] === memberId);
/** Une autre personne en est responsable, mais aucun autre ordinateur ne pourrait encore le lire. */
export const notYetReceived = (projects: readonly TeamSharedProjectView[], memberId: string): TeamSharedProjectView[] =>
  projects.filter((p) => p.ownerIds.some((id) => id !== memberId) && p.holderIds.length === 1 && p.holderIds[0] === memberId);

export const successorsOf = (team: TeamActiveView, leaving: TeamMemberView): TeamMemberView[] => sortMembers(team.members).filter((m) => m.id !== leaving.id && !hasLeft(team, m));

/** Ce que devient la personne qui part, et ce qu'elle garde. */
export function leavingLines(member: Pick<TeamMemberView, 'me' | 'devices'>): string[] {
  if (!member.me) return [`Plus rien ne lui sera envoyé. ${KEEPS_RECEIVED} Pour revenir, il lui faudra une nouvelle invitation.`];
  return [
    `Plus rien ne s’échangera avec l’équipe. ${member.devices.length > 1 ? `Vos ${member.devices.length} ordinateurs en sortent. ` : ''}Pour revenir, il faudra une nouvelle invitation.`,
    'Vous gardez ce que vous avez reçu. Les projets dont vous étiez responsable se modifient de nouveau librement ici, à part de ceux de l’équipe. Les autres projets partagés restent en lecture.',
  ];
}

export const askAdminNote = (team: TeamActiveView): string => `Avant de partir, demandez à un administrateur de nommer une autre personne : ${adminNames(team)}. Vous pouvez aussi partir sans attendre.`;
/** Le choix « Personne » : ce qui attend le projet. */
export const nobodyNote = (p: TeamSharedProjectView, memberId: string): string =>
  p.holderIds.some((id) => id !== memberId) ? 'Un administrateur pourra nommer quelqu’un plus tard.' : 'Personne d’autre n’a reçu ce projet : l’équipe ne l’aura plus.';

/** Deux temps : une autre personne est nommée, mais le contenu ne pourrait pas encore arriver chez elle. */
export const waitLines = (name: string, waiting: readonly TeamSharedProjectView[]): string[] => [
  `Pour le moment, seul l’ordinateur de ${name} a le contenu de ${quoted(waiting)}.`,
  `Attendez qu’il ait échangé une fois : le projet arrivera chez la personne qui reprend. Revenez ensuite retirer ${name}.`,
  `Si vous retirez ${name} maintenant, l’équipe n’aura plus ce contenu.`,
];
export const unsentLine = (toSend: number, filesLeft: boolean, problem: string | null): string =>
  `${toSend > 0 ? `${plural(toSend, 'modification n’est pas encore partie', 'modifications ne sont pas encore parties')}. ` : ''}${filesLeft ? 'Des fichiers sont encore en route. ' : ''}${problem ?? 'Laissez un échange se faire avant de partir.'}`;

/** Des saisies attendent parce qu'un projet reçu ici n'a plus personne pour en changer la clé ; `null` : rien à dire. */
export function heldNote(team: TeamActiveView): string | null {
  const held = team.projects.filter((p) => p.here && p.notice === undefined && p.held && p.ownerIds.length === 0);
  if (held.length === 0) return null;
  return `${held.length > 1 ? 'Ces projets n’ont' : 'Ce projet n’a'} plus de responsable : ${quoted(held)}. Vos changements y attendent. Ils partiront quand un administrateur aura échangé ou nommé un responsable : ${adminNames(team)}.`;
}
