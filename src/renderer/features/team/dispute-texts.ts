/** Textes d'un retrait croisé entre administrateurs (D-545) : fonctions pures, essayées à part. */
import type { TeamActiveView, TeamDisputeRemovalView, TeamDisputeView, TeamMemberView, TeamOverview } from '../../../core/contracts/api/team';
import { formatDateTime } from '../../components/dates';
import { KEEPS_RECEIVED, ofPerson } from './team-texts';

type Party = TeamDisputeView['parties'][number];

/** « Ana, Bo et Cy » ; `last` : le mot avant le dernier. */
const listed = (names: readonly string[], last = 'et'): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} ${last} ${names.at(-1)!}`);

/** Personne de cet ordinateur en cause dans ce litige. */
export const isParty = (team: TeamActiveView, dispute: TeamDisputeView): boolean => dispute.parties.some((p) => team.members.some((m) => m.me && m.id === p.memberId));

/** « Ana et Bo se sont retirés l'un l'autre ». Une seule personne en cause : l'autre côté est déjà parti. */
export function disputeTitle(team: TeamActiveView, { parties }: TeamDisputeView): string {
  const me = team.members.find((m) => m.me)?.id;
  const others = parties.filter((p) => p.memberId !== me).map((p) => p.name);
  const names = listed([...(others.length < parties.length ? ['Vous'] : []), ...others]);
  if (parties.length < 2) return others.length === 0 ? 'Votre retrait est à confirmer' : `Le retrait ${ofPerson(names)} est à confirmer`;
  const each = parties.length === 2 ? 'l’un l’autre' : 'les uns les autres';
  return others.length < parties.length ? `${names} vous êtes retirés ${each}` : `${names} se sont retirés ${each}`;
}

/** « Bo a retiré Ana, le 24/12/2026 à 14:05 ». */
export function removalLine({ by, target, device, rankOnly, at }: TeamDisputeRemovalView): string {
  const what = rankOnly ? `le rôle d’administrateur ${ofPerson(target.name)}` : device ? `l’ordinateur « ${device.label} » ${ofPerson(target.name)}` : target.name;
  return `${by.name} a retiré ${what}, le ${formatDateTime(at)}`;
}

/** Ce qui se passe en attendant, puis qui peut choisir. */
export function disputeAdvice(team: TeamActiveView, dispute: TeamDisputeView): string[] {
  const waiting = 'En attendant, chacun reste dans l’équipe et lit encore. Leurs décisions d’administrateur ne comptent pas.';
  if (dispute.canSettle) return [waiting, 'Parlez-leur, puis retirez la personne qui doit partir. L’autre restera.'];
  const mine = isParty(team, dispute) ? ['Ce que vous écrivez maintenant peut ne pas arriver aux autres.'] : [];
  if (dispute.voterNames.length === 0) return [waiting, ...mine, 'Aucun autre administrateur ne peut choisir. L’une de ces personnes peut quitter l’équipe. Sinon, créez une nouvelle équipe.'];
  return [waiting, ...mine, `${listed(dispute.voterNames, 'ou')} peut choisir qui reste.`];
}

/** Choix déjà fait par la personne de cet ordinateur : le refaire n'y changerait rien. */
export const hasChosen = (team: TeamActiveView, { removals }: TeamDisputeView, { memberId, device }: Party): boolean =>
  removals.some((r) => r.target.memberId === memberId && (r.device?.id ?? null) === (device?.id ?? null) && team.members.some((m) => m.me && m.id === r.by.memberId));

/** Après un choix : la personne est partie, ou il en faut un autre. */
export const afterChoice = (after: TeamOverview, { memberId, name, device }: Party): string => {
  const waits = after.kind === 'active' && after.disputes.some((d) => d.parties.some((p) => p.memberId === memberId));
  if (waits) return 'Votre choix est noté. Celui d’un autre administrateur est encore attendu.';
  return device ? `« ${device.label} » est retiré` : `${name} ne fait plus partie de l’équipe`;
};

/** Question posée avant de retirer quelqu'un d'autre. Un administrateur ne peut pas s'y opposer, la personne qui a créé l'équipe non plus. */
export const removalQuestion = ({ name, admin, founder }: Pick<TeamMemberView, 'name' | 'admin' | 'founder'>): string =>
  admin || founder
    ? `Vous allez retirer ${name}, ${founder ? 'qui a créé l’équipe' : 'qui est administrateur'}. Cette personne ne peut pas s’y opposer. Elle perd l’accès aux projets partagés et garde ce qu’elle a déjà reçu. Pour revenir, il lui faudra une nouvelle invitation.`
    : `Plus rien ne lui sera envoyé. ${KEEPS_RECEIVED} Pour revenir, il lui faudra une nouvelle invitation.`;

const ENOUGH_ADMINS = 3;
/** À partir de trois personnes, trois administrateurs : si deux se retirent l'un l'autre, le troisième choisit. */
export function adminsAdvice(team: TeamActiveView): string | null {
  const there = team.members.filter((m) => m.devices.length > 0);
  if (!team.admin || there.length < ENOUGH_ADMINS || there.filter((m) => m.admin).length >= ENOUGH_ADMINS) return null;
  return 'Nommez trois administrateurs. Si deux d’entre eux se retirent l’un l’autre, le troisième choisit.';
}
