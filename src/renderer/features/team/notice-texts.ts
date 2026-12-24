/** Phrases des avis de l'équipe (D-618) : fonctions pures, essayées à part. Ce qui est arrivé d'abord, puis ce que cela change ici. */
import type { TeamNotice, TeamNoticeKind } from '../../../core/contracts/api/team-life';
import { plural } from '../../components/text';
import { profileLines } from './team-texts';

/** Où se retrouve un projet supprimé : les mots de la page « Projets » (`project-trash-model.ts`), tenus d'accord par un essai. */
export const TRASHED_PLACE = 'dans « Projets », rubrique « Supprimés »';

const NAMES_SHOWN = 3;
const quoted = (name: string): string => `« ${name} »`;

/** « A », « B », « C » et 7 autres. */
function nameList({ projects, count }: TeamNotice): string {
  const names = projects.slice(0, NAMES_SHOWN).map((p) => quoted(p.name));
  const more = count - names.length;
  const parts = more > 0 ? [...names, plural(more, 'autre', 'autres')] : names;
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`;
}

export interface NoticeText {
  /** Ce qui est arrivé, avec son auteur. */
  what: string;
  /** Ce que cela change pour la personne ; vide : rien à ajouter. */
  then: string;
}

export function noticeText(n: TeamNotice): NoticeText {
  const { by, count, access } = n;
  const only = count === 1 ? n.projects[0] : undefined;
  const one = count === 1;
  const project = only ? quoted(only.name) : 'un projet partagé';
  const many = plural(count, 'projet', 'projets');
  const list = nameList(n);
  const team = `l’équipe ${quoted(n.teamName)}`;
  const withProfile = access?.kind === 'profile' ? `, avec le profil ${quoted(access.name)}` : '';
  const owner = access?.kind === 'owner';
  const say = (what: string, then = ''): NoticeText => ({ what, then });

  switch (n.kind) {
    case 'rivals':
      return say('Deux de vos ordinateurs se sont retirés l’un l’autre.', 'Dites à un administrateur lequel est perdu.');
    case 'removed':
      return say(by ? `${by} vous a retiré de ${team}.` : `Vous ne faites plus partie de ${team}.`, 'Plus rien ne s’échange. Les projets déjà reçus restent ici.');
    case 'deviceRemoved':
      return say(by ? `${by} a retiré cet ordinateur de ${team}.` : `Cet ordinateur ne fait plus partie de ${team}.`, 'Plus rien ne s’échange ici. Les projets déjà reçus restent ici.');
    case 'out':
      return say(`Cet ordinateur ne fait plus partie de ${team}.`, 'Plus rien ne s’échange ici.');
    case 'adminGiven':
      return say(by ? `${by} vous a nommé administrateur de l’équipe.` : 'Vous êtes maintenant administrateur de l’équipe.', 'Vous pouvez inviter et retirer des personnes.');
    case 'adminTaken':
      return say(by ? `${by} a mis fin à votre rôle d’administrateur de l’équipe.` : 'Vous n’êtes plus administrateur de l’équipe.', 'Vos accès aux projets ne changent pas.');
    case 'erased': {
      const what = one ? 'un projet partagé' : plural(count, 'projet partagé', 'projets partagés');
      const passive = one ? 'Un projet partagé a été effacé pour de bon.' : `${what} ont été effacés pour de bon.`;
      return say(by ? `${by} a effacé pour de bon ${what}.` : passive, one ? 'Il n’est plus sur cet ordinateur et ne peut pas être retrouvé ici.' : 'Ils ne sont plus sur cet ordinateur et ne peuvent pas être retrouvés ici.');
    }
    case 'trashed': {
      const then = `Vous ${one ? 'le' : 'les'} trouverez ${TRASHED_PLACE}.`;
      if (one) return say(by ? `${by} a supprimé ${project}.` : `${project} a été supprimé.`, then);
      return say(by ? `${by} a supprimé ${many} : ${list}.` : `${many} ont été supprimés : ${list}.`, then);
    }
    case 'restored':
      if (one) return say(by ? `${by} a restauré ${project}.` : `${project} a été restauré.`, `Il est de nouveau dans vos projets${withProfile}.`);
      return say(by ? `${by} a restauré ${many} : ${list}.` : `${many} ont été restaurés : ${list}.`, 'Ils sont de nouveau dans vos projets.');
    case 'stopped': {
      const then = `${one ? 'Votre copie reste' : 'Vos copies restent'} ici. Ce que vous y changez n’est plus envoyé à personne.`;
      if (one) return say(by ? `${by} a arrêté le partage de ${project}.` : `${project} n’est plus partagé.`, then);
      return say(by ? `${by} a arrêté le partage de ${many} : ${list}.` : `${many} ne sont plus partagés : ${list}.`, then);
    }
    case 'closed': {
      const then = 'Vous n’en recevez plus rien. Ce que vous avez déjà reçu reste ici.';
      if (one) return say(by ? `${by} a retiré votre accès à ${project}.` : `${project} ne vous est plus ouvert.`, then);
      return say(by ? `${by} a retiré votre accès à ${many} : ${list}.` : `${many} ne vous sont plus ouverts : ${list}.`, then);
    }
    case 'changed':
      if (!one) return say(by ? `${by} a changé votre accès à ${many} : ${list}.` : `Votre accès à ${many} a changé : ${list}.`);
      if (owner) return say(by ? `${by} vous a nommé responsable de ${project}.` : `Vous êtes maintenant responsable de ${project}.`);
      return say(by ? `${by} a changé votre accès à ${project}.` : `Votre accès à ${project} a changé.`, access?.kind === 'profile' ? `Votre profil est maintenant ${quoted(access.name)}.` : '');
    case 'profile': {
      const where = `le vôtre dans ${one ? project : many}`;
      const name = quoted(n.profile?.name ?? '');
      return say(by ? `${by} a changé le profil ${name}, ${where}.` : `Le profil ${name}, ${where}, a changé.`, `Il permet maintenant : ${profileLines(n.profile?.cells ?? {}).join(' · ')}.`);
    }
    case 'opened':
      if (!one) return say(by ? `${by} vous a ouvert ${many} : ${list}.` : `${many} vous sont maintenant ouverts : ${list}.`);
      if (owner) return say(by ? `${by} vous a nommé responsable de ${project}.` : `Vous êtes maintenant responsable de ${project}.`);
      return say(by ? `${by} vous a ouvert ${project}${withProfile}.` : `${project} vous est maintenant ouvert${withProfile}.`);
  }
}

const MEMBERSHIP: ReadonlySet<TeamNoticeKind> = new Set(['rivals', 'removed', 'deviceRemoved', 'out']);
/** La place de la personne dans l'équipe : la suite est page « Équipe ». */
export const isMembership = ({ kind }: TeamNotice): boolean => MEMBERSHIP.has(kind);
/** Ce qui s'arrête se distingue de ce qui commence ou change. */
export const isLoss = (n: TeamNotice): boolean => isMembership(n) || n.kind === 'erased' || n.kind === 'stopped' || n.kind === 'closed';
/** Le projet que l'avis propose d'ouvrir ; `null` : plusieurs, ou plus rien à y voir de neuf. */
export const projectToOpen = (n: TeamNotice): string | null => (n.count === 1 && (n.kind === 'opened' || n.kind === 'restored' || n.kind === 'changed') ? (n.projects[0]?.id ?? null) : null);

/** « 1 autre avis », « 2 autres avis » ; vide : c'est le seul. */
export const othersText = (others: number): string => (others === 0 ? '' : plural(others, 'autre avis', 'autres avis'));
