/**
 * Panneau « Outlook » d'une réunion (chantier CONN-M365-2) : état de la lecture des versions publiées du compte rendu
 * et condition du bouton d'aperçu. Fonctions pures, pour l'écran.
 */

/** `reading` : lecture en cours ; `unreadable` : lecture en échec ; `none` : aucune version publiée ; `published` : au moins une. */
export type MinutesReadState = 'reading' | 'unreadable' | 'none' | 'published';

/**
 * Des versions déjà lues restent proposées pendant une relecture ; sinon, tant qu'une lecture est en cours, l'état est
 * « lecture en cours » (jamais « aucune version publiée » avant d'en être sûr).
 */
export function minutesReadState(q: { loading: boolean; error: unknown; data: { minutesVersions: readonly unknown[] } | undefined }): MinutesReadState {
  if ((q.data?.minutesVersions.length ?? 0) > 0) return 'published';
  if (q.loading) return 'reading';
  return q.error ? 'unreadable' : 'none';
}

/**
 * Le bouton « Voir le message exact » est-il désactivé ? Oui pendant une action, sans destinataire, objet ou texte, et
 * tant que les versions publiées sont en cours de lecture (l'aperçu serait préparé sans la pièce).
 */
export function previewBlocked(p: { busy: boolean; to: string; subject: string; body: string; minutes: MinutesReadState }): boolean {
  return p.busy || p.minutes === 'reading' || !p.to.trim() || !p.subject.trim() || !p.body.trim();
}
