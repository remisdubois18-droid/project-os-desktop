/**
 * Conservation des enregistrements (R-31 ; mission 2, UC-30, UC-31) : deux règles séparées (audio, transcription) ;
 * une règle absente ne supprime rien ; aucun minimum légal n'est codé (le responsable de l'espace fixe la durée selon
 * la finalité et la justifie). Fonctions pures : l'application est toujours explicite.
 *
 * D-421 (SEC-N15, choix du propriétaire du 17/12/2026 : « laisser le choix à l'utilisateur ») et D-1251 (son choix du
 * 30/12/2026 : « 6 mois à partir du moment où le compte rendu est fait ») : à la mise en route des enregistrements, une durée de
 * **6 mois après le compte rendu** est **proposée** (présélectionnée, modifiable, « sans limite » compris) ; rien n'est réglé ni
 * effacé tant que la personne ne l'a pas validée.
 */
import type { RetentionDue, RetentionKind, RetentionRule, RetentionStart } from '../contracts/api/recordings';
import { RECORDING_NOTICE_DAYS } from './retention-notice';

export const RETENTION_LABELS: Record<RetentionKind, string> = {
  audio: 'Audio des enregistrements',
  transcript: 'Transcriptions',
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Durée proposée à la mise en route (D-1251) : 6 mois, comptés 180 jours (la règle se compte en jours ; jamais plus de 6 mois). */
export const RETENTION_DEFAULT_DAYS = 180;
/** Justification proposée avec la durée par défaut, modifiable (la justification reste obligatoire). */
export const RETENTION_DEFAULT_JUSTIFICATION = 'Durée proposée par Project OS (6 mois après le compte rendu), acceptée à la mise en route des enregistrements.';

const YEAR_DAYS = 365;

/** Durée d'une règle en toutes lettres : « 6 mois », « 12 mois », « 2 ans », sinon en jours. */
export function retentionLength(days: number): string {
  if (days === RETENTION_DEFAULT_DAYS) return '6 mois';
  if (days === YEAR_DAYS) return '12 mois';
  return days % YEAR_DAYS === 0 ? `${days / YEAR_DAYS} ans` : days === 1 ? '1 jour' : `${days} jours`;
}

/** Durée et départ d'une règle : « 6 mois après le compte rendu » (D-1251), « 30 jours ». */
export const retentionSpan = (days: number, from: RetentionStart): string => `${retentionLength(days)}${from === 'minutes' ? ' après le compte rendu' : ''}`;
export const RETENTION_DEFAULT_LABEL = retentionSpan(RETENTION_DEFAULT_DAYS, 'minutes');

/**
 * Départ de la durée d'un son ou d'un texte (D-1251). Règle `minutes` : la première publication du compte rendu, qu'une correction
 * publiée plus tard ne repousse pas ; sans compte rendu, ou si l'enregistrement est ajouté ensuite, l'ajout de l'enregistrement : la
 * garde a toujours une fin. Le texte part avec le son : son départ est celui de l'enregistrement, pas celui de sa dernière version. Une
 * exception : un son transcrit alors que cette durée est déjà passée (`firstTextAt`, première version encore gardée). Sa durée part alors de
 * la transcription : un texte ne naît jamais échu, ce qui l'effacerait à l'ouverture suivante.
 *
 * `knownAt` : la création de la réunion, que l'enregistrement suit toujours. Un départ antérieur vient d'un ordinateur dont la date retardait
 * (D-1441) : la durée part alors de `knownAt`, plus tard, jamais plus tôt.
 */
export function retentionStartOf(
  rule: { from: RetentionStart; days: number | null },
  item: { createdAt: string; recordedAt: string; minutesAt: string | null; firstTextAt?: string | null; knownAt?: string | null },
): { at: string; since: RetentionDue['since'] } {
  const notBefore = (at: string) => (item.knownAt && Date.parse(item.knownAt) > Date.parse(at) ? item.knownAt : at);
  if (rule.from === 'created') return { at: notBefore(item.createdAt), since: 'created' };
  const published = item.minutesAt !== null && Date.parse(item.minutesAt) >= Date.parse(item.recordedAt);
  const at = notBefore(published ? item.minutesAt! : item.recordedAt);
  const due = retentionDueAt(at, rule.days);
  if (item.firstTextAt && due !== null && Date.parse(item.firstTextAt) >= Date.parse(due)) return { at: item.firstTextAt, since: 'created' };
  return { at, since: published ? 'minutes' : item.minutesAt === null ? 'no_minutes' : 'created' };
}

/**
 * Mise en route à proposer (D-421) : aucune des deux règles n'a encore été choisie (ni durée, ni « sans limite »). Dès
 * qu'une règle a été enregistrée une fois, le choix de la personne est gardé tel quel.
 */
export function retentionChoicePending(retention: Record<RetentionKind, Pick<RetentionRule, 'setAt'>>): boolean {
  return retention.audio.setAt === null && retention.transcript.setAt === null;
}

/**
 * Échéance d'un élément (D-421) : instant à partir duquel la règle le supprime (départ + durée) ; `null` sans durée. Un élément
 * est supprimé par la première application de la règle **après** cet instant (à l'ouverture de l'espace si l'application
 * automatique est activée et que l'effacement a été annoncé, D-1441 ; sinon quand la règle est appliquée à la main).
 */
export function retentionDueAt(startAt: string, days: number | null): string | null {
  if (days === null) return null;
  const t = Date.parse(startAt);
  return Number.isNaN(t) ? null : new Date(t + days * DAY_MS).toISOString();
}

/** Jour d'une date ISO, en français (JJ/MM/AAAA, heure locale du poste). */
export function dayFr(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Phrase de l'échéance d'un son ou d'une transcription (D-421), sans majuscule initiale : « effacement prévu le … ». */
export function retentionDueSentence(due: RetentionDue, now: Date): string {
  if (due.held) return 'pas d’effacement tant que le projet est gelé (rubrique « Durées de conservation »).';
  const day = dayFr(due.dueAt);
  const past = Date.parse(due.dueAt) <= now.getTime();
  // Sans compte rendu, la phrase le dit : le publier repousse la date (D-1251).
  const why = due.since === 'minutes' ? retentionSpan(due.days, 'minutes') : due.since === 'no_minutes' ? `${retentionLength(due.days)} après l’ajout de l’enregistrement, car aucun compte rendu n’est publié` : null;
  const late = `durée de conservation dépassée depuis le ${day}${why ? ` (${why})` : ''}`;
  if (due.automatic) {
    return past
      ? `${late} : effacement annoncé à l’écran, puis fait ${RECORDING_NOTICE_DAYS} jours plus tard au moins.`
      : `effacement prévu à partir du ${day} (${why ?? `conservation de ${due.days} jours`}), annoncé à l’écran au moins ${RECORDING_NOTICE_DAYS} jours avant.`;
  }
  const manual = 'effacement quand la règle sera appliquée (Portefeuille, Réunions, affichage « Enregistrements » ; l’effacement automatique n’est pas activé).';
  return past ? `${late} : ${manual}` : `durée de conservation atteinte le ${day} (${why ?? `${due.days} jours`}) : ${manual}`;
}

/**
 * Durée de conservation dite aux participants (D-1247) : tirée des règles en vigueur, elle ne peut pas les contredire. Sans règle, la
 * phrase le dit au lieu de promettre une durée. Une durée qui part du compte rendu dit aussi ce qui se passe sans lui (D-1251).
 */
export function noticeDurationSentence(retention: Record<RetentionKind, NoticeRule>): string {
  const { audio, transcript } = retention;
  const one = (what: string, r: NoticeRule) =>
    r.days === null ? `Aucune durée n’est fixée pour ${what.toLowerCase()} : il est gardé jusqu’à ce que le responsable le supprime.` : `${what} est gardé ${retentionSpan(r.days, r.from)}, puis effacé${r.auto ? '' : ' par le responsable'}.`;
  if (audio.days === null && transcript.days === null) return 'Aucune durée n’est fixée : le son et le texte sont gardés jusqu’à ce que le responsable les supprime.';
  const same = audio.days !== null && audio.days === transcript.days && audio.from === transcript.from && !audio.auto === !transcript.auto;
  const said = same ? `Le son et le texte sont gardés ${retentionSpan(audio.days!, audio.from)}, puis effacés${audio.auto ? '' : ' par le responsable'}.` : `${one('Le son', audio)} ${one('Le texte', transcript)}`;
  return [audio, transcript].some((r) => r.days !== null && r.from === 'minutes') ? `${said} ${RETENTION_WITHOUT_MINUTES}` : said;
}

type NoticeRule = { days: number | null; from: RetentionStart; auto: unknown };

/** Ce que devient la durée sans compte rendu (D-1251) : dite aux participants et au moment du choix. */
export const RETENTION_WITHOUT_MINUTES = 'Sans compte rendu publié, ou si l’enregistrement arrive après lui, la durée part du jour où l’enregistrement est ajouté dans Project OS.';

/** Date limite : un élément dont la durée part strictement avant elle serait supprimé ; `null` sans règle (rien n'est supprimé). */
export function retentionCutoff(days: number | null, now: Date): Date | null {
  if (days === null) return null;
  return new Date(now.getTime() - days * DAY_MS);
}

/** Éléments qui seraient supprimés : durée partie avant la date limite et pas encore supprimés. */
export function retentionCandidates<T extends { startAt: string; deletedAt: string | null }>(items: readonly T[], days: number | null, now: Date): T[] {
  const cutoff = retentionCutoff(days, now);
  if (!cutoff) return [];
  return items.filter((i) => !i.deletedAt && new Date(i.startAt).getTime() < cutoff.getTime());
}

/** Problèmes d'une règle saisie (justification exigée quand une durée est fixée). */
export function retentionRuleProblems(days: number | null, justification: string | undefined): string[] {
  if (days === null) return [];
  return justification && justification.trim().length >= 3 ? [] : ['Justifiez la durée choisie par la finalité de l’enregistrement (aucune durée n’est imposée par Project OS).'];
}

/** Rappels affichés dans l'écran des réglages (information ; aucune règle juridique). */
export const RECORDING_NOTES = [
  'À la mise en route des enregistrements, une durée de conservation de 6 mois après le compte rendu est proposée. Sans compte rendu publié, elle part du jour où l’enregistrement est ajouté. Vous pouvez choisir une autre durée, ou aucune limite. Rien n’est réglé ni supprimé tant que vous n’avez pas validé. Sans règle, rien n’est supprimé. Project OS n’applique aucun « minimum légal » : la durée se fixe selon la finalité, par le responsable de l’Espace de travail.',
  'Appliquer une règle de conservation supprime les éléments de l’Espace de travail ; une sauvegarde déjà faite n’est pas modifiée. Le texte d’une transcription est effacé de la base (effacement sécurisé). Un fichier audio est supprimé par le système de fichiers, sans écrasement de ses octets sur le disque.',
  'L’application automatique d’une règle n’est jamais activée sans votre accord. À la mise en route, sa case est proposée décochée. Cochée, elle s’active à la validation si rien ne dépasse déjà la durée. Sinon, le responsable l’active après avoir vu l’aperçu. Elle s’applique ensuite à chaque ouverture de l’Espace de travail, tracée dans l’historique. Ce qui va être effacé est annoncé à l’écran au moins 7 jours avant. Rien n’est effacé dans un projet gelé. Modifier la règle la désactive.',
  'Si l’accord d’enregistrement d’une réunion est retiré ou refusé, son audio et sa transcription ne peuvent pas être envoyés. Un accord d’envoi n’y change rien. Les enregistrements déjà faits restent sur ce poste : l’écran propose de les supprimer.',
  'L’application aide au paramétrage, sans prétendre garantir seule la conformité ; l’accord de l’utilisateur ne remplace pas les obligations envers les personnes enregistrées.',
  'Les accords d’enregistrement, la notice, les originaux audio, les transcriptions et leurs règles de conservation restent propres à ce poste. Ils ne sont pas synchronisés automatiquement. Les clés des moteurs restent dans le coffre de chaque poste.',
  'Si un fichier audio ne peut pas être supprimé, il devient inaccessible dans l’application et sa suppression physique reste en attente. L’application réessaie à la prochaine ouverture de l’Espace de travail ou application d’une règle ; l’historique distingue la demande et la suppression effective.',
];
