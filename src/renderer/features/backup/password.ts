/**
 * Nouveau mot de passe d'un fichier chiffré saisi à l'écran (SEC-01) : même règle que l'espace depuis l'audit du 21/12/2026
 * (constats FDP-02 et ERG-17) — douze caractères au moins, mots de passe courants refusés (`secretPasswordProblem`, mêmes
 * phrases que la partie locale) — et confirmé à l'identique. Règle unique des cartes de l'écran « Sauvegarde et
 * restauration », du dossier d'un projet, de la proposition de copie et de l'export du journal. Un fichier déjà écrit avec
 * un mot de passe plus court s'ouvre toujours : la règle ne vaut que pour un nouveau fichier.
 */
import { WORKSPACE_PASSWORD_MIN, secretPasswordProblem } from '../../../core/domain/workspace-password';

export const passwordOk = (pw: string, pw2: string): boolean => secretPasswordProblem(pw, 'fichier') === null && pw === pw2;

/** Rappel de la règle, sous les champs. */
export const FILE_PASSWORD_RULE = `${WORKSPACE_PASSWORD_MIN} caractères au moins, comme le mot de passe de l’espace ; les mots de passe courants sont refusés (une phrase de quatre mots convient bien).`;

/**
 * Pourquoi le bouton qui écrit le fichier est grisé (ERG-17 : un bouton grisé dit pourquoi), en français simple ; `null`
 * quand le mot de passe est prêt, ou quand l'écart des deux saisies est déjà dit sous les champs.
 */
export function passwordBlocker(pw: string, pw2: string): string | null {
  if (pw.length === 0) return 'Saisissez et confirmez le mot de passe pour activer ce bouton.';
  const problem = secretPasswordProblem(pw, 'fichier');
  if (problem) return problem;
  if (pw2.length === 0) return 'Confirmez le mot de passe pour activer ce bouton.';
  return null;
}
