/**
 * Nouveau mot de passe d'un fichier chiffré saisi à l'écran (SEC-01), confirmé à l'identique. Règle unique des cartes de
 * l'écran « Sauvegarde et restauration », du dossier d'un projet, de la copie proposée à l'arrivée et de l'export du Journal.
 * D-466 (constat DON-01 de l'audit du 18/12/2026) : même règle que le mot de passe de l'espace (douze caractères, mots de
 * passe courants refusés), car une copie chiffrée s'ouvre avec ce seul mot de passe, documents compris.
 */
import { newPasswordProblem } from '../../../core/domain/workspace-password';

/** Vrai si le mot de passe est accepté par la règle et confirmé à l'identique. */
export const passwordOk = (pw: string, pw2: string): boolean => newPasswordProblem(pw, 'file') === null && pw === pw2;

/** Phrase dite sous le mot de passe d'une copie de sécurité : il suffit à tout ouvrir. */
export const COPY_PASSWORD_OPENS_ALL = 'Ce mot de passe suffit à ouvrir toute la copie, documents compris, sur n’importe quel PC.';
