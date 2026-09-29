/**
 * Conservation des enregistrements (R-31 ; mission 2, UC-30, UC-31) : deux règles séparées (audio, transcription),
 * **sans durée par défaut** ; une règle absente ne supprime rien ; aucun minimum légal n'est codé (le responsable de
 * l'espace fixe la durée selon la finalité et la justifie). Fonctions pures : l'application est toujours explicite.
 */
import type { RetentionKind } from '../contracts/api/recordings';

export const RETENTION_LABELS: Record<RetentionKind, string> = {
  audio: 'Audio des enregistrements',
  transcript: 'Transcriptions',
};

const DAY_MS = 24 * 60 * 60 * 1000;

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
  'Aucune durée de conservation n’est réglée par défaut : sans règle, rien n’est supprimé. Project OS n’applique aucun « minimum légal » : la durée se fixe selon la finalité, par le responsable de l’espace.',
  'Appliquer une règle de conservation supprime les éléments de l’espace ; une sauvegarde déjà faite n’est pas modifiée. Le texte d’une transcription est effacé de la base (effacement sécurisé) ; un fichier audio est supprimé par le système de fichiers, sans écrasement de ses octets sur le disque.',
  'L’application automatique d’une règle n’est jamais activée par défaut : le responsable l’active après avoir vu l’aperçu ; elle s’applique ensuite à chaque ouverture de l’espace, tracée dans l’historique. Modifier la règle la désactive.',
  'Tant que l’accord d’enregistrement d’une réunion est retiré (ou refusé), aucun envoi de son audio ni de sa transcription n’est possible, même avec un accord d’envoi.',
  'L’application aide au paramétrage, sans prétendre garantir seule la conformité ; l’accord de l’utilisateur ne remplace pas les obligations envers les personnes enregistrées.',
  'En mode équipe, les accords, les enregistrements, les transcriptions et les règles appartiennent à l’espace (partagés entre les postes) ; les clés des moteurs restent dans le coffre de chaque poste.',
];
