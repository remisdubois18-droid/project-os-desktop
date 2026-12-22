/** Phrases de la clé de secours (D-485, question 4), communes à la création de l'espace, au Coffre à mots de passe et à l'ouverture. */

/** Ce que la personne doit avoir compris, en trois phrases. */
export const RECOVERY_UNDERSTAND = [
  'Cette feuille ouvre tout l’espace, sans le mot de passe : rangez-la comme la clé d’un coffre.',
  'Elle ne remplace pas une sauvegarde.',
  'Personne ne peut la refaire à votre place si vous la perdez avec le mot de passe.',
] as const;

export const RECOVERY_PDF_WARNING = 'Imprimez sur du papier. Si vous choisissez un fichier PDF, ce fichier ouvre tout l’espace : ne le laissez pas sur ce poste.';

/** Vérité sur l'ancienne feuille, quand on la refait ou qu'on la retire. */
export const OLD_SHEET_TRUTH =
  'L’ancienne feuille ouvre encore les anciennes copies du fichier de clé, tant que la clé des données n’est pas renouvelée. Les anciennes sauvegardes et les anciennes copies du dossier gardent l’ancienne feuille, même après.';

/** Date écrite sur la feuille, la même partout où l'on dit de quelle feuille il s'agit : « 22 décembre 2026 ». */
export const sheetDay = (createdAt: string): string => new Date(createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
