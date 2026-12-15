/**
 * Aperçu et accord de la boîte « Envoyer par courriel » (chantier BAO-9, étape 1 ; relance 1) et du panneau de réunion
 * « Envoyer le compte rendu (messagerie du projet) » (étape 2, `features/mailsend/`) : état et gestes, sans
 * écran, pour être essayés seuls (`tests/unit-web/bao9-accord-compte.test.ts`).
 *
 * Règles :
 * - un aperçu et un accord ne valent que pour **une entrée exacte et un compte** (`inputKeyOf`) : compte pour lequel les
 *   voies ont été décidées, voie, destinataires, objet, texte, pièce. L'accord coché sous un compte ne sert jamais à un
 *   autre ;
 * - toute saisie changée vide l'aperçu et l'accord **pour de bon** (`afterInput`) : revenir à la saisie d'avant ne les
 *   rend pas ;
 * - tout avis sur les comptes ou les droits (`access.*`) les vide aussi (`afterNotices`) ;
 * - l'aperçu et l'envoi partent par `callFor` avec le compte de la décision (D-116) : si le compte du poste a changé
 *   depuis, le noyau refuse sans rien lire ni écrire ;
 * - après un envoi, réussi ou refusé, il ne reste ni aperçu ni accord : il faut revoir le message.
 *
 * Ce n'est pas une protection : le noyau contrôle chaque appel (droit, accord, empreinte, compte attendu).
 */
import type { M365MailPreview, MailSendPreview } from '../../../core/contracts/api/connectors';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { SendRouteKind } from '../../../core/connectors/send-choice';
import { callFor, toApiError, type AccountPin, type ApiError } from '../../api/client';

export interface SmtpInput {
  id: string;
  to: string[];
  subject: string;
  body: string;
  /** Étape 2 : compte rendu publié joint (`minutes`) de la réunion `meetingId` ; mêmes champs pour les deux voies. */
  meetingId?: string;
  minutes?: { version: number; format: 'docx' | 'html' };
  /** US-021 (D-353) : invitation iCalendar portée par le message (messagerie du projet seulement), jamais avec `minutes`. */
  invitation?: { start: string; end: string; timeZone: string; location?: string };
}
export interface OutlookInput extends Omit<SmtpInput, 'invitation'> {
  projectId: string;
}
/** Ce qui sera envoyé, par la voie choisie. */
export type SendInput = { kind: 'smtp'; input: SmtpInput } | { kind: 'outlook'; input: OutlookInput };

export interface Shown {
  /** Entrée pour laquelle l'aperçu a été rendu : un aperçu ne vaut que pour elle. */
  key: string;
  kind: SendRouteKind;
  data: MailSendPreview | M365MailPreview;
}

/** Aperçu rendu et entrée pour laquelle la case d'accord a été cochée. */
export interface SendState {
  shown: Shown | null;
  consentFor: string | null;
}
export const NOTHING: SendState = { shown: null, consentFor: null };

/**
 * Clé de l'entrée : le compte de la décision d'abord (hors équipe, aucun compte choisi et compte nommé sont distincts),
 * puis la voie et tout ce qui sera envoyé.
 */
export function inputKeyOf(account: AccountPin, what: SendInput): string {
  const who = account === undefined ? ['hors-equipe'] : account === null ? ['aucun-compte'] : ['compte', account];
  return JSON.stringify([who, what.kind, what.input]);
}

/** Aperçu valable pour cette entrée, sinon `null`. */
export function previewOf(state: SendState, key: string): Shown | null {
  return state.shown && state.shown.key === key ? state.shown : null;
}

/** Vrai seulement si l'aperçu vaut pour cette entrée et si la case a été cochée pour elle. */
export function consentOf(state: SendState, key: string): boolean {
  return previewOf(state, key) !== null && state.consentFor === key;
}

/** Case d'accord cochée ou décochée : seulement devant l'aperçu de cette entrée. */
export function withConsent(state: SendState, key: string, checked: boolean): SendState {
  return previewOf(state, key) === null ? NOTHING : { shown: state.shown, consentFor: checked ? key : null };
}

/** L'entrée courante (compte compris) n'est plus celle de l'aperçu ou de l'accord : tout est vidé, sans retour. */
export function afterInput(state: SendState, key: string): SendState {
  const stale = (state.shown !== null && state.shown.key !== key) || (state.consentFor !== null && state.consentFor !== key);
  return stale ? NOTHING : state;
}

/** Avis de changement reçu : tout avis sur les comptes ou les droits (`access.*`) vide l'aperçu et l'accord. */
export function afterNotices(state: SendState, notices: readonly Pick<ChangeNotice, 'action' | 'entityKind'>[]): SendState {
  return notices.some((n) => n.action.startsWith('access.') || n.entityKind.startsWith('access_')) ? NOTHING : state;
}

/** Aperçu exact demandé au serveur, épinglé au compte de la décision. */
export async function askPreview(account: AccountPin, key: string, what: SendInput): Promise<SendState> {
  const data = what.kind === 'smtp' ? await callFor(account, 'connectors.mailPreviewSend', what.input) : await callFor(account, 'connectors.m365MailPreview', what.input);
  return { shown: { key, kind: what.kind, data }, consentFor: null };
}

export interface SendAttempt {
  state: SendState;
  /** Aperçu envoyé (`null` : rien n'est parti). */
  sent: Shown | null;
  error: ApiError | null;
}

/**
 * Envoi, épinglé au compte de la décision : sans aperçu valable pour cette entrée ni case cochée pour elle, aucun appel.
 * Après un appel, réussi ou refusé, l'aperçu et l'accord sont vidés.
 */
export async function attemptSend(state: SendState, account: AccountPin, key: string, what: SendInput): Promise<SendAttempt> {
  const preview = previewOf(state, key);
  if (!preview || !consentOf(state, key) || preview.kind !== what.kind) return { state, sent: null, error: null };
  const fingerprint = preview.data.fingerprint;
  try {
    if (what.kind === 'smtp') await callFor(account, 'connectors.mailSend', { ...what.input, fingerprint, consent: true });
    else await callFor(account, 'connectors.m365MailSend', { ...what.input, fingerprint, consent: true });
  } catch (e) {
    return { state: NOTHING, sent: null, error: toApiError(e) };
  }
  return { state: NOTHING, sent: preview, error: null };
}
