/**
 * Textes de « Partager ce projet… » (D-485) : ce qu'un mot de passe ouvre, ce qu'il ne reprend jamais, et ce qui reste lisible. Une idée par
 * phrase, 25 mots au plus.
 */
import type { ProjectCopyState } from '../../../core/contracts/project-copy';

export const SHARE = 'Partager ce projet…';
export const SHARE_TITLE = 'Partager ce projet';
export const SHARE_LEAD = 'Pour ouvrir ce projet dans Project OS sur un autre ordinateur, une personne doit avoir accès à son dossier et connaître son mot de passe.';
export const PASSWORD_STATE = { yes: 'Ce projet a un mot de passe.', no: 'Ce projet n’a pas de mot de passe. Votre Espace de travail l’ouvre, et sa feuille de secours s’il en a une.' };
/** Vrai avec ou sans mot de passe : le dire avant de partager. */
export const CLEAR_FILES = 'Les documents, comptes rendus et pièces jointes du dossier se lisent sans mot de passe. Seuls les droits d’accès au dossier les protègent.';
export const NOT_KEPT = 'Project OS ne garde pas ce mot de passe et ne pourra pas vous le redire. Donnez-le de vive voix, jamais dans le dossier.';
/** Changer ou retirer le mot de passe ne suffit pas : dit aussi quand il n'y en a plus. */
export const NOT_TAKEN_BACK = {
  yes: 'Changer ou retirer le mot de passe n’écarte pas une personne qui l’a déjà eu : elle a pu garder de quoi ouvrir les copies suivantes.',
  no: 'Vous avez retiré un mot de passe, ou repris le projet de quelqu’un ? Tant que vous ne changez pas la clé, cette personne a pu garder de quoi ouvrir les copies suivantes.',
};

export const KEY_LEAD = 'Quelqu’un ne doit plus suivre ce projet ? Changez sa clé, et retirez-lui l’accès au dossier.';
export const CHANGE_KEY = 'Changer la clé du projet…';
export const KEY_TITLE = 'Changer la clé du projet';
export const KEY_LINES = [
  'Les prochaines copies ne s’ouvriront plus avec un ancien mot de passe.',
  'Les copies déjà faites, et ce que cette personne a lu ou copié, restent lisibles pour elle. Rien ne peut le reprendre.',
  'Les documents du dossier restent lisibles par toute personne qui y a accès : retirez-lui aussi cet accès.',
  'Votre Espace de travail ouvre toujours le projet, comme sa feuille de secours s’il en a une.',
  'Une personne qui garde une ancienne sauvegarde de votre Espace de travail ouvre encore ce projet. Pour l’écarter aussi, renouvelez la clé des données : « Paramètres », « Protection et mots de passe ».',
];
export const KEY_PASSWORD = 'Si vous partagez encore ce projet, choisissez un mot de passe qui n’a jamais servi pour lui. Sinon, laissez vide.';

export type ShareGesture = 'set' | 'removed' | 'key' | 'keyWithPassword';
/** Ce qui a été fait, puis ce qui reste à faire ou à attendre. */
export function doneLines(gesture: ShareGesture, c: ProjectCopyState): string[] {
  const done = {
    set: 'Le mot de passe du projet est en place.',
    removed: 'Ce projet n’a plus de mot de passe.',
    key: 'La clé du projet est changée. Il n’a plus de mot de passe.',
    keyWithPassword: 'La clé du projet est changée, et son nouveau mot de passe est en place.',
  }[gesture];
  const key = gesture === 'key' || gesture === 'keyWithPassword';
  return [
    done,
    ...(gesture === 'set' || gesture === 'keyWithPassword' ? [NOT_KEPT] : []),
    ...(gesture === 'removed' ? [NOT_TAKEN_BACK.no] : []),
    ...(c.sharing.waiting ? [WAITING] : []),
    ...(key && c.status !== 'upToDate' ? ['La copie fermée avec la nouvelle clé n’est pas encore dans le dossier. Elle s’y fera toute seule.'] : []),
  ];
}
/** Mot de passe parti avec un renouvellement de la clé des données. */
export const DROPPED = 'Ce projet a reçu une clé neuve, et son mot de passe a disparu. L’ancien n’ouvre plus les nouvelles copies.';
export const NOT_SHARED = 'Je ne le partage plus';
export const WAITING = 'Le dernier changement du partage n’est pas encore dans le dossier. Il y sera mis dès que le dossier répondra.';
