/**
 * Conservation des enregistrements (R-31 ; mission 2, UC-30, UC-31) : deux règles séparées (audio, transcription) ;
 * une règle absente ne supprime rien ; aucun minimum légal n'est codé (le responsable de l'espace fixe la durée selon
 * la finalité et la justifie). Fonctions pures : l'application est toujours explicite.
 *
 * D-421 (SEC-N15, choix du propriétaire du 17/12/2026 : « laisser le choix à l'utilisateur mais par défaut proposer
 * 12 mois ») : à la mise en route des enregistrements, une durée de **12 mois** est **proposée** (présélectionnée,
 * modifiable, « sans limite » compris) ; rien n'est réglé ni effacé tant que la personne ne l'a pas validée.
 */
import type { RetentionDue, RetentionKind, RetentionRule } from '../contracts/api/recordings';

export const RETENTION_LABELS: Record<RetentionKind, string> = {
  audio: 'Audio des enregistrements',
  transcript: 'Transcriptions',
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Durée proposée à la mise en route (D-421) : 12 mois, comptés 365 jours (la règle se compte en jours). */
export const RETENTION_DEFAULT_DAYS = 365;
export const RETENTION_DEFAULT_LABEL = '12 mois';
/** Justification proposée avec la durée par défaut, modifiable (la justification reste obligatoire). */
export const RETENTION_DEFAULT_JUSTIFICATION = 'Durée proposée par Project OS (12 mois), acceptée à la mise en route des enregistrements.';

/**
 * Mise en route à proposer (D-421) : aucune des deux règles n'a encore été choisie (ni durée, ni « sans limite »). Dès
 * qu'une règle a été enregistrée une fois, le choix de la personne est gardé tel quel.
 */
export function retentionChoicePending(retention: Record<RetentionKind, Pick<RetentionRule, 'setAt'>>): boolean {
  return retention.audio.setAt === null && retention.transcript.setAt === null;
}

/**
 * Échéance d'un élément (D-421) : instant à partir duquel la règle le supprime (créé + durée) ; `null` sans durée. Un élément
 * est supprimé par la première application de la règle **après** cet instant (à l'ouverture de l'espace si l'application
 * automatique est activée, sinon quand la règle est appliquée à la main).
 */
export function retentionDueAt(createdAt: string, days: number | null): string | null {
  if (days === null) return null;
  const t = Date.parse(createdAt);
  return Number.isNaN(t) ? null : new Date(t + days * DAY_MS).toISOString();
}

/** Jour d'une date ISO, en français (JJ/MM/AAAA, heure locale du poste). */
export function dayFr(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Phrase de l'échéance d'un son ou d'une transcription (D-421), sans majuscule initiale : « effacement prévu le … ». */
export function retentionDueSentence(due: RetentionDue, now: Date): string {
  const day = dayFr(due.dueAt);
  const past = Date.parse(due.dueAt) <= now.getTime();
  if (due.automatic) {
    return past
      ? `durée de conservation dépassée depuis le ${day} : effacement à la prochaine ouverture de l’Espace de travail.`
      : `effacement prévu le ${day} (conservation de ${due.days} jours), à la première ouverture de l’Espace de travail après cette date.`;
  }
  const manual = 'effacement quand la règle sera appliquée (rubrique « Enregistrements » ; l’effacement automatique n’est pas activé).';
  return past ? `durée de conservation dépassée depuis le ${day} : ${manual}` : `durée de conservation atteinte le ${day} (${due.days} jours) : ${manual}`;
}

/**
 * Durée de conservation dite aux participants (D-1247) : tirée des règles en vigueur, elle ne peut pas les contredire. Sans règle, la
 * phrase le dit au lieu de promettre une durée.
 */
export function noticeDurationSentence(retention: Record<RetentionKind, { days: number | null; auto: unknown }>): string {
  const { audio, transcript } = retention;
  const length = (days: number) => (days === RETENTION_DEFAULT_DAYS ? RETENTION_DEFAULT_LABEL : days % RETENTION_DEFAULT_DAYS === 0 ? `${days / RETENTION_DEFAULT_DAYS} ans` : days === 1 ? '1 jour' : `${days} jours`);
  const one = (what: string, r: { days: number | null; auto: unknown }) =>
    r.days === null ? `Aucune durée n’est fixée pour ${what.toLowerCase()} : il est gardé jusqu’à ce que le responsable le supprime.` : `${what} est gardé ${length(r.days)}, puis effacé${r.auto ? '' : ' par le responsable'}.`;
  if (audio.days === null && transcript.days === null) return 'Aucune durée n’est fixée : le son et le texte sont gardés jusqu’à ce que le responsable les supprime.';
  if (audio.days !== null && audio.days === transcript.days && !audio.auto === !transcript.auto) return `Le son et le texte sont gardés ${length(audio.days)}, puis effacés${audio.auto ? '' : ' par le responsable'}.`;
  return `${one('Le son', audio)} ${one('Le texte', transcript)}`;
}

/** Date limite : un élément créé strictement avant elle serait supprimé ; `null` sans règle (rien n'est supprimé). */
export function retentionCutoff(days: number | null, now: Date): Date | null {
  if (days === null) return null;
  return new Date(now.getTime() - days * DAY_MS);
}

/** Éléments qui seraient supprimés : créés avant la date limite et pas encore supprimés. */
export function retentionCandidates<T extends { createdAt: string; deletedAt: string | null }>(items: readonly T[], days: number | null, now: Date): T[] {
  const cutoff = retentionCutoff(days, now);
  if (!cutoff) return [];
  return items.filter((i) => !i.deletedAt && new Date(i.createdAt).getTime() < cutoff.getTime());
}

/** Problèmes d'une règle saisie (justification exigée quand une durée est fixée). */
export function retentionRuleProblems(days: number | null, justification: string | undefined): string[] {
  if (days === null) return [];
  return justification && justification.trim().length >= 3 ? [] : ['Justifiez la durée choisie par la finalité de l’enregistrement (aucune durée n’est imposée par Project OS).'];
}

/** Rappels affichés dans l'écran des réglages (information ; aucune règle juridique). */
export const RECORDING_NOTES = [
  'À la mise en route des enregistrements, une durée de conservation de 12 mois est proposée. Vous pouvez choisir une autre durée, ou aucune limite. Rien n’est réglé ni supprimé tant que vous n’avez pas validé. Sans règle, rien n’est supprimé. Project OS n’applique aucun « minimum légal » : la durée se fixe selon la finalité, par le responsable de l’Espace de travail.',
  'Appliquer une règle de conservation supprime les éléments de l’Espace de travail ; une sauvegarde déjà faite n’est pas modifiée. Le texte d’une transcription est effacé de la base (effacement sécurisé). Un fichier audio est supprimé par le système de fichiers, sans écrasement de ses octets sur le disque.',
  'L’application automatique d’une règle n’est jamais activée sans votre accord. À la mise en route, sa case est proposée décochée. Cochée, elle s’active à la validation si rien ne dépasse déjà la durée. Sinon, le responsable l’active après avoir vu l’aperçu. Elle s’applique ensuite à chaque ouverture de l’Espace de travail, tracée dans l’historique. Modifier la règle la désactive.',
  'Si l’accord d’enregistrement d’une réunion est retiré ou refusé, son audio et sa transcription ne peuvent pas être envoyés. Un accord d’envoi n’y change rien. Les enregistrements déjà faits restent sur ce poste : l’écran propose de les supprimer.',
  'L’application aide au paramétrage, sans prétendre garantir seule la conformité ; l’accord de l’utilisateur ne remplace pas les obligations envers les personnes enregistrées.',
  'Les accords d’enregistrement, la notice, les originaux audio, les transcriptions et leurs règles de conservation restent propres à ce poste. Ils ne sont pas synchronisés automatiquement. Les clés des moteurs restent dans le coffre de chaque poste.',
  'Si un fichier audio ne peut pas être supprimé, il devient inaccessible dans l’application et sa suppression physique reste en attente. L’application réessaie à la prochaine ouverture de l’Espace de travail ou application d’une règle ; l’historique distingue la demande et la suppression effective.',
];
