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
      ? `durée de conservation dépassée depuis le ${day} : effacement à la prochaine ouverture de l’espace.`
      : `effacement prévu le ${day} (conservation de ${due.days} jours), à la première ouverture de l’espace après cette date.`;
  }
  const manual = 'effacement quand la règle sera appliquée (rubrique « Enregistrements » ; l’effacement automatique n’est pas activé).';
  return past ? `durée de conservation dépassée depuis le ${day} : ${manual}` : `durée de conservation atteinte le ${day} (${due.days} jours) : ${manual}`;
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

/**
 * Rappels affichés dans l'écran des réglages (information ; aucune règle juridique). Audit du 18/12/2026 (C3, PAR-T05,
 * MOT-06, MOT-10) : en mots simples, sans reste du mode équipe (D-312, D-313) ; les `RECORDING_NOTES_LEAD` premiers sont
 * visibles, les autres repliés sous « En savoir plus ».
 */
export const RECORDING_NOTES = [
  'Choisissez combien de temps garder le son et le texte des réunions : 12 mois sont proposés, et rien n’est effacé avant votre choix. Project OS n’impose aucun « minimum légal » : la durée dépend de l’usage de l’enregistrement.',
  'Les enregistrements, leurs accords et la notice restent sur ce poste : rien n’est envoyé ailleurs sans votre accord.',
  'Appliquer la durée efface ce qui est plus ancien ; une sauvegarde déjà faite n’est pas modifiée. Le texte est effacé de façon sûre ; le fichier audio est supprimé comme un fichier ordinaire, il peut donc rester récupérable sur le disque.',
  'L’effacement automatique n’est jamais activé sans votre accord ; il a lieu ensuite à chaque ouverture de l’espace et il est noté dans l’historique. Changer la durée le désactive.',
  'Tant que l’accord d’enregistrement d’une réunion est retiré ou refusé, son son et sa transcription ne peuvent pas être envoyés.',
  'Ces réglages vous aident, mais votre accord ne remplace pas les obligations envers les personnes enregistrées.',
  'Si un fichier audio ne peut pas être supprimé, il n’est plus accessible dans l’application et sa suppression est réessayée à la prochaine ouverture de l’espace.',
];

/** Nombre de rappels toujours visibles ; les suivants de `RECORDING_NOTES` sont repliés (un avertissement ajouté reste visible). */
export const RECORDING_NOTES_LEAD = 2;
