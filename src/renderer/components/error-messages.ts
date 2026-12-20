/**
 * Conduite à tenir après une erreur (audit du 18/12/2026, MOT-11) : l'encadré d'erreur commun (`ErrorBanner`) ajoute au message
 * reçu une phrase qui dit quoi faire, choisie d'après le code de l'erreur. Seuls les codes dont le message ne le dit pas déjà
 * reçoivent un conseil : une erreur de saisie (`VALIDATION`) ou un refus expliqué garde son seul message. Rien n'y affirme que
 * les données sont intactes : une opération en plusieurs temps peut s'être arrêtée en route, et son message le dit alors lui-même.
 */
import type { ErrorCode } from '../../core/contracts/errors';

/** Phrase par défaut d'un échec sans message (remplace l'ancien « Échec inattendu. »). */
export const UNEXPECTED_FAILURE = 'L’opération n’a pas abouti. Réessayez ; si cela recommence, notez ce message et faites une sauvegarde.';

/**
 * Conseil ajouté sous le message, par code. Un code absent : aucun conseil, le message du moteur le dit déjà (les codes
 * `NOT_FOUND`, `CONFLICT`, `WORKSPACE_INVALID` servent à des cas trop différents pour un conseil commun ; `STORAGE`
 * dit déjà quoi faire, disque plein ou en lecture seule, dans `storageErrorData`).
 */
export const ERROR_ADVICE: Partial<Record<ErrorCode, string>> = {
  INTERNAL: 'Fermez puis rouvrez la page. Si cela recommence, notez ce message et faites une sauvegarde.',
  WORKSPACE_NOT_OPEN: 'Rouvrez votre espace depuis l’accueil, puis réessayez.',
};

/** Conseil à montrer pour une erreur ; `null` quand le message se suffit. */
export function errorAdvice(error: { code?: unknown; message: string }): string | null {
  // Le message porte déjà la phrase par défaut : ne pas la répéter.
  if (error.message === UNEXPECTED_FAILURE) return null;
  const code = typeof error.code === 'string' ? (error.code as ErrorCode) : null;
  return code ? (ERROR_ADVICE[code] ?? null) : null;
}

/** Message d'une erreur quelconque, ou la phrase par défaut quand elle n'en a pas. */
export function failureMessage(err: unknown): string {
  const m = (err as { message?: unknown } | null | undefined)?.message;
  return typeof m === 'string' && m !== '' ? m : UNEXPECTED_FAILURE;
}
