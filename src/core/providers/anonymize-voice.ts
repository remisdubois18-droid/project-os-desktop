/**
 * Avertissement avant d'envoyer la voix à une transcription en ligne (chantier IA-ANON, relance 1 ; UC-31, UC-41).
 * Réponse du propriétaire à la question 7 (2026-11-18, D-256) : « Prévenir avant ». La transcription en ligne envoie
 * l'enregistrement lui-même : aucun masquage n'est possible sur la voix, et l'écran le dit **avant** la case d'accord.
 * Texte seul, sans état ni appel : montré par l'écran de transcription (zone de la coordination, passage borné).
 */
export const VOICE_NOT_MASKED = 'La voix part telle quelle : les noms prononcés ne peuvent pas être masqués. Préférez le moteur de ce poste.';
