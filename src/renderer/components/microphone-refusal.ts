/** Refus de repli, quand le système ne dit pas pourquoi. */
export const MIC_UNAVAILABLE = 'Le micro est indisponible sur ce poste : vérifiez qu’il est branché et autorisé, puis réessayez.';

/** Refus du micro par le système, dit en français (nom de l'erreur de `getUserMedia`). */
export function microphoneRefusal(e: unknown): string {
  const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
    return 'Le micro est refusé par le système : autorisez l’accès au micro pour Project OS dans les réglages de confidentialité, puis réessayez.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'Aucun micro n’est branché ou reconnu sur ce poste.';
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'Le micro ne répond pas ou est déjà utilisé par une autre application.';
  // Repli : une phrase fixe, jamais le message brut du navigateur (souvent en anglais).
  return MIC_UNAVAILABLE;
}
