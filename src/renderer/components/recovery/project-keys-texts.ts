/** Textes de la clé des projets (D-506) : une idée par phrase, 25 mots au plus. */
import type { ProjectKeysReport } from '../../../core/contracts/project-copy';
import { plural } from '../../../core/domain/text';

export const CLOSES = 'Les projets rangés dans leur dossier changent aussi de clé. Une personne qui garde une ancienne sauvegarde n’ouvrira pas leurs prochaines copies.';
export const losesPassword = (n: number): string => (n > 1 ? 'Ces projets n’auront plus de mot de passe :' : 'Ce projet n’aura plus de mot de passe :');
export const GIVE_ANOTHER = 'Pour partager encore, choisissez ensuite un nouveau mot de passe. Un dossier absent garde l’ancien mot de passe jusqu’à son retour.';
/** Ce que le geste ne reprend pas, et ce qu'il demande ensuite. */
export const LIMITS = [
  'Les copies déjà faites restent lisibles pour cette personne. Les documents des dossiers aussi : seuls les droits d’accès au dossier les protègent.',
  'La feuille de secours, s’il y en a une, reste valable : si elle a pu être vue, refaites-la.',
  'Faites une sauvegarde juste après : celles d’avant n’ouvriront plus seules ces dossiers.',
  'Si vous revenez un jour à une sauvegarde d’avant, renouvelez de nouveau la clé.',
];

export const FOLLOW_TITLE = 'Clé des projets';
export function progressLine(renewal: ProjectKeysReport['renewal']): string {
  if (renewal === null) return 'Dans les dossiers que tient cet Espace de travail, plus aucun projet en cours n’attend sa nouvelle clé.';
  if (renewal.total === 0) return 'Aucun de vos dossiers n’attend sa nouvelle clé.';
  return `Clé changée dans ${plural(renewal.done, 'dossier', 'dossiers')} sur ${renewal.total}.`;
}
export const LEFT = 'La suite se fait toute seule, dès que le dossier répond. D’ici là, rien n’y est copié avec l’ancienne clé.';
export const NEEDS_YOU = 'Un dossier garde un fichier de clé qui n’est pas le sien. Ouvrez la Fiche projet : elle dit quoi faire.';
export const ELSEWHERE = 'Ces dossiers sont tenus par un autre Espace de travail. Demandez à la personne qui les tient de changer leur clé :';
export const DROPPED = 'Mot de passe disparu : dans la Fiche projet, choisissez-en un nouveau ou dites que vous ne partagez plus.';
export const BACK_UP = 'Vos sauvegardes d’avant n’ouvrent plus seules ces dossiers.';
