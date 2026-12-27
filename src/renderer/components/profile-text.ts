/** Mots des profils à pourvoir et des compétences (D-728 à D-730). Toujours « profil à pourvoir » : dans l'équipe, un « profil » règle des accès. */
import type { OpenProfile } from '../../core/contracts/api/people';
import { plural } from './text';

export const PROFILE_BADGE = 'Profil à pourvoir';
export const PROFILE_SUFFIX = '(profil à pourvoir)';
export const PROFILE_CHECK = 'C’est un profil à pourvoir, pas encore une personne';
export const FILL = 'Confier à une personne…';
export const fillLabel = (profile: string): string => `Confier « ${profile} » à une personne`;

type Place = OpenProfile['projects'][number];

/** Ce que le projet attend de ce profil : « 4 éléments, 1 affectation ». */
export function placeText(p: Pick<Place, 'items' | 'elsewhere' | 'assignments'>): string {
  return [
    p.items > 0 ? plural(p.items, 'élément', 'éléments') : '',
    p.elsewhere > 0 ? plural(p.elsewhere, 'rôle ou information du projet', 'rôles ou informations du projet') : '',
    p.assignments > 0 ? plural(p.assignments, 'affectation', 'affectations') : '',
  ]
    .filter(Boolean)
    .join(', ');
}
