import { formatDayOf } from '../dates';

/** Phrases de la clé de secours (D-485, questions 4 et 6), communes à la création de l'espace, à « Protection et mots de passe », à l'ouverture et à la restauration. */

/** Ce que la personne doit avoir compris, en trois phrases. */
export const RECOVERY_UNDERSTAND = [
  'Cette feuille ouvre tout l’Espace de travail, sans le mot de passe : rangez-la comme la clé d’un coffre.',
  'Elle ouvre aussi vos prochaines sauvegardes, sans les remplacer. Qui trouve la feuille et une sauvegarde peut tout lire : gardez-les à deux endroits.',
  'Personne ne peut la refaire à votre place si vous la perdez avec le mot de passe.',
] as const;

export const RECOVERY_PDF_WARNING = 'Imprimez sur du papier. Si vous choisissez un fichier PDF, ce fichier ouvre tout l’Espace de travail et ses sauvegardes : ne le laissez pas sur ce poste.';

/** Vérité sur l'ancienne feuille, quand on la refait ou qu'on la retire. */
export const OLD_SHEET_TRUTH =
  'L’ancienne feuille ouvre encore les anciennes copies du fichier de clé, tant que la clé des données n’est pas renouvelée. Les anciennes sauvegardes et les anciennes copies du dossier de l’Espace de travail s’ouvrent toujours avec l’ancienne feuille, même après.';

/** Ce que la feuille n'ouvre pas, dit à la restauration (D-501). */
export const BACKUP_SHEET_LIMITS = 'Une sauvegarde faite avant la clé de secours ne s’ouvre qu’avec son mot de passe. Une feuille refaite n’ouvre pas les sauvegardes d’avant.';

/** Date écrite sur la feuille, la même partout où l'on dit de quelle feuille il s'agit : « 22/12/2026 ». */
export const sheetDay = formatDayOf;
