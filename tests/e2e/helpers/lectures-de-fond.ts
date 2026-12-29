/**
 * Lectures que l'application fait d'elle-même pendant qu'un écran est ouvert (rappels, menu, raccourci d'ajout). Un parcours qui vérifie
 * qu'un geste n'écrit rien les laisse passer ; une lecture nouvelle s'ajoute ici, une seule fois.
 */
const FOND: ReadonlySet<string> = new Set([
  'activity.seen',
  'followups.projects',
  'shell.getQuickAddShortcut',
  'ui.waitingDrafts',
]);
const LECTURE = /\.(get\w*|list|status|myPermissions|validate|overview|counts|progress|review|notices)$/;

export const estUneLecture = (methode: string): boolean => FOND.has(methode) || LECTURE.test(methode);
