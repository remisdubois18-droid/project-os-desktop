/** Ce que les écrans disent d'un projet partagé (D-548) : où en est la copie d'ici, et s'il lui reste un responsable. */
import type { TeamActiveView, TeamSharedProjectView } from '../../../core/contracts/api/team';
import { hasLeft } from './team-texts';

export const COPY_APART = 'Une autre copie de ce projet est déjà sur cet ordinateur. Rien ne s’échange avec elle.';

/** Avant de prendre celle de l'équipe : rien d'ici ne se perd, et rien ne se mélange. */
export const takeCopyQuestion = (name: string) => ({
  title: `Prendre « ${name} » de l’équipe ?`,
  message: `Votre copie reste sur cet ordinateur, à part, sous le nom « ${name} (ma copie) ». Celle de l’équipe arrive au prochain échange. Rien n’est mélangé : ce que vous aviez écrit dans la vôtre n’ira pas dans celle de l’équipe.`,
  confirmLabel: 'Prendre celle de l’équipe',
  cancelLabel: 'Garder la vôtre',
  danger: false,
});

/** Où en est la copie de cet ordinateur. `null` : elle s'échange. */
export function copyNote(p: Pick<TeamSharedProjectView, 'here' | 'notice'>): string | null {
  switch (p.notice) {
    case 'copy':
      return COPY_APART;
    case 'trashed':
      return 'À la corbeille.';
    case 'closed':
      return p.here ? 'Il ne vous est plus ouvert : cet ordinateur garde ce qu’il a reçu.' : 'Il ne vous est pas ouvert.';
    default:
      return p.here ? null : 'Pas encore reçu sur cet ordinateur.';
  }
}

/** Projet sans responsable : quoi faire, ou à qui s'adresser. */
export function orphanNote(team: TeamActiveView, canNameOwners: boolean): string {
  if (canNameOwners) return 'Ce projet n’a plus de responsable. Nommez-en un, vous par exemple.';
  const admins = team.members.filter((m) => m.admin && !hasLeft(team, m)).map((m) => m.name);
  return `Ce projet n’a plus de responsable. Demandez à un administrateur d’en nommer un${admins.length > 0 ? ` : ${admins.join(', ')}` : ''}.`;
}
