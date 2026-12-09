/**
 * Mot de passe d'un fichier chiffré saisi à l'écran (SEC-01) : 8 caractères au moins, confirmé à l'identique. Règle unique des
 * cartes de l'écran « Sauvegarde et restauration » (déplacée de `BackupPage.tsx` pour la carte du dossier d'un projet, mandat
 * D-288, s36a1, CH-350 ; même règle, mot pour mot).
 */
export const passwordOk = (pw: string, pw2: string): boolean => pw.length >= 8 && pw === pw2;
