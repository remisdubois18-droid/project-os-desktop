/**
 * Textes et petits calculs de l'encart « Visas » (BAO-21, étape 3 ; UC-27, UC-36), fonctions pures essayées sans écran. Les règles
 * sont celles du noyau (`core/doc-reviews`) : l'écran ne fait que les redire avant l'appel ; le service reste seul juge.
 *
 * Mots : « visa », « relecteur », « circuit ». Le mot du signal des documents (« version à examiner », `awaitingReview`) n'est pas
 * employé ici : l'encart ne le lit pas et n'en décide rien.
 */
import type { ApiParams } from '../../../core/contracts/api';
import type { DocReviewCircuit, DocReviewList, DocReviewReviewer } from '../../../core/contracts/api/docReviews';
import type { ProjectRoleView } from '../../../core/contracts/entities';
import { dayOfInstant, isRolePerson, visaDayOf } from '../../../core/domain/obligations';
import {
  CIRCUIT_STATE_LABELS,
  VISA_LABELS,
  checkCause,
  checkReviewers,
  checkSource,
  checkVisaText,
  circuitSummary,
  normalizeReviewText,
  receivedOnError,
  roleWord,
  visaLine,
  visaStandingText,
  type ReviewerIdentity,
  type VisaVerdict,
} from '../../../core/doc-reviews';
import type { PersonChoice } from '../../components/people-context';

export const VISAS_TITLE = 'Visas';
export const VISAS_NONE = 'Aucun circuit de visa sur ce document.';
export const VISAS_UNREAD = 'Visas non lus par votre compte.';
export const VISAS_NO_WRITE = 'Votre compte ne modifie pas les documents de ce projet : vous lisez les visas, sans pouvoir en poser ni ouvrir de circuit.';
export const VISAS_NO_VERSIONS = 'Les versions de ce document ne sont pas lues par votre compte : un circuit de visa ne peut pas être ouvert d’ici.';
export const VISAS_NOT_DECIDING =
  'Le logiciel ne pose aucun visa et ne change jamais l’état du document : chaque relecteur donne son visa lui-même, et valider le document reste votre geste.';
export const VISAS_HISTORY_NOTE = 'Chaque visa et chaque changement, avec sa cause, son auteur et sa date, est gardé dans l’historique de cet élément.';
export const VISAS_OPEN = 'Ouvrir un circuit de visa';
export const VISAS_CLOSE = 'Clore le circuit';
export const VISAS_WITHDRAW = 'Retirer le circuit';
export const VISAS_END_TEXT: Readonly<Record<'close' | 'withdraw', string>> = {
  close: 'Clore le circuit : ses visas ne pourront plus être posés ni changés. Le document ne change pas d’état.',
  withdraw: 'Retirer le circuit : il est abandonné, ses visas ne pourront plus être posés ni changés, et il reste lisible dans les circuits précédents. Le document ne change pas d’état.',
};
export const VISAS_REVIEWERS_FIXED = 'Les relecteurs sont nommés à l’ouverture : pour en changer, retirez le circuit et ouvrez-en un autre.';

export type VisaAction = 'give' | 'inscribe' | 'change';

export interface VisaDraft {
  verdict: VisaVerdict;
  reason: string;
  cause: string;
  source: string;
  /** Mandat D-288, j4b (D-301) : « Date du visa reçu » (AAAA-MM-JJ), visa reçu seulement ; vide ou absente : le jour de l'inscription. */
  receivedOn?: string;
}

export interface OpenDraft {
  versionId: string;
  reviewers: ReviewerIdentity[];
  /** Nom en cours de saisie d'un relecteur sans compte. */
  extra: string;
  dueOn: string;
}

export type VisaMode =
  | { kind: 'idle' }
  | { kind: 'open'; draft: OpenDraft }
  | { kind: 'visa'; action: VisaAction; reviewerId: string; draft: VisaDraft }
  | { kind: 'end'; end: 'close' | 'withdraw'; circuitId: string };

export interface FieldIssue {
  path: string;
  message: string;
}

export interface VersionChoice {
  id: string;
  version: number;
}

/**
 * Brouillon d'un visa. `today` (j4b) : la « Date du visa reçu » proposée par défaut. Changement d'un visa reçu daté (relance 1, R2) :
 * le champ part de la date déclarée en place (corriger la source ne déplace pas le visa hors d'une absence) ; la changer reste possible.
 */
export const emptyVisaDraft = (r?: Pick<DocReviewReviewer, 'verdict' | 'reason' | 'receivedOn'> & Partial<Pick<DocReviewReviewer, 'inscribed' | 'givenAt'>>, today = ''): VisaDraft => ({
  verdict: r?.verdict ?? 'favorable',
  reason: r?.reason ?? '',
  cause: '',
  source: '',
  receivedOn: (r ? visaDayOfReceived(r) : null) ?? today,
});

/**
 * Jour d'un visa **reçu** en place (relance 2, R1) : sa date déclarée, sinon le jour local de son inscription — la règle du jalon
 * (`visaDayOf`), sans copie. Visa posé par un compte, ou sans visa : `null`.
 */
const visaDayOfReceived = (r: Pick<DocReviewReviewer, 'receivedOn'> & Partial<Pick<DocReviewReviewer, 'inscribed' | 'givenAt'>>): string | null =>
  r.receivedOn ? r.receivedOn : r.inscribed ? visaDayOf({ givenAt: r.givenAt ?? null, receivedOn: null }) : null;

/** Aide du champ « Date du visa reçu » au changement d'un visa reçu : « date du visa reçu : 19/12/2026 » ; `null` sans date. */
export const receivedOnHint = (r: (Pick<DocReviewReviewer, 'receivedOn'> & Partial<Pick<DocReviewReviewer, 'inscribed' | 'givenAt'>>) | null | undefined): string | null => {
  const day = r ? visaDayOfReceived(r) : null;
  return day ? `date du visa reçu : ${dueOnText(day)}` : null;
};

/** Jour local d'aujourd'hui (AAAA-MM-JJ), lu par l'écran. */
export const localToday = (now: Date = new Date()): string => dayOfInstant(now.toISOString()) ?? now.toISOString().slice(0, 10);

/** Brouillon d'ouverture : la version courante est proposée (sinon la plus récente lue). */
export function emptyOpenDraft(versions: readonly VersionChoice[], currentVersion: number | null): OpenDraft {
  const sorted = [...versions].sort((a, b) => b.version - a.version);
  const chosen = sorted.find((v) => v.version === currentVersion) ?? sorted[0];
  return { versionId: chosen?.id ?? '', reviewers: [], extra: '', dueOn: '' };
}

/** Circuit ouvert du document (un seul à la fois), sinon `null`. */
export const openCircuit = (list: DocReviewList): DocReviewCircuit | null => list.circuits.find((c) => c.state === 'open') ?? null;

/** Date souhaitée « JJ/MM/AAAA ». */
export const dueOnText = (iso: string): string => iso.split('-').reverse().join('/');

/** État écrit d'un circuit : « Circuit ouvert — 2 visas sur 3, 1 réserve ». */
export function circuitStateText(c: DocReviewCircuit): string {
  const summary = circuitSummary(c.state, c.reviewers).text;
  return c.state === 'open' ? `${CIRCUIT_STATE_LABELS.open} — ${summary}` : summary;
}

/** Ce que l'encart dit d'un relecteur. Un visa inscrit par un autre n'est jamais dit « posé par » le relecteur. */
export function reviewerText(r: DocReviewReviewer, team: boolean, formatDate: (iso: string) => string): string {
  if (r.verdict === null) return `${r.name} : visa attendu`;
  return visaLine({ name: r.name, verdict: r.verdict, inscribed: r.inscribed, source: r.source, byName: r.givenByName ?? 'une personne', date: r.givenAt ? formatDate(r.givenAt) : 'date inconnue', team });
}

/**
 * Nature de l'avis (mandat D-288, s24a) : le rôle du projet que tient ce relecteur, « rôle « RSSI » » ou « rôles « RSSI »,
 * « Référent métier » ». Règle de la preuve au jalon (`isRolePerson`, CH-12) : même compte en équipe, sinon même nom sans compte.
 * Rôles de la méthode du projet (`inMethod`) qui ont une personne ; rôles non lus (`null`) ou aucun rôle : `null`, rien n'est dit.
 *
 * Mandat D-288, j4b (D-298, remplace le choix 7 de s24a) : sur un visa donné, le rôle **au moment du visa**, gardé avec lui
 * (« rôle « Suppléant » au moment du visa ; par délégation de Marie Martin (« Responsable du budget »), absence du 10/12 au 20/12 ») ;
 * un visa sans relevé dit le rôle d'aujourd'hui, comme tel (« rôle d'aujourd'hui : « RSSI » ») ; un visa reçu daté dit ses deux dates.
 * Un relecteur qui n'a pas encore donné son visa : le rôle d'aujourd'hui, comme avant.
 */
export function reviewerRoleText(r: Pick<DocReviewReviewer, 'accountId' | 'name'> & Partial<Pick<DocReviewReviewer, 'verdict' | 'givenAs' | 'receivedOn' | 'givenAt'>>, roles: readonly ProjectRoleView[] | null | undefined): string | null {
  const today = (roles ?? []).filter((x) => x.inMethod && x.person !== null && isRolePerson(x, r)).map((x) => x.label);
  if (r.verdict === null || r.verdict === undefined) {
    if (today.length === 0) return null;
    // Le mot seul (jamais « (s) ») : même aide que le texte du relevé.
    return `${roleWord(today.length)} ${today.map((l) => `« ${l} »`).join(', ')}`;
  }
  return visaStandingText({ givenAs: r.givenAs ?? null, todayLabels: today, receivedOn: r.receivedOn ?? null, inscribedOn: dayOfInstant(r.givenAt ?? null) });
}

/** « Changé le … — cause : … » (la date du visa en place est celle du dernier changement). */
export function changedText(r: DocReviewReviewer, formatDate: (iso: string) => string): string | null {
  if (r.changeCause === null) return null;
  return `Changé le ${r.givenAt ? formatDate(r.givenAt) : 'date inconnue'} — cause : ${r.changeCause}`;
}

/** Gestes proposés pour un relecteur, d'après les gardes rendues par le noyau (jamais d'après les droits d'un autre). */
export function reviewerActions(r: DocReviewReviewer): { action: VisaAction; label: string }[] {
  const out: { action: VisaAction; label: string }[] = [];
  if (r.canGive) out.push({ action: 'give', label: 'Poser mon visa' });
  if (r.canInscribe) out.push({ action: 'inscribe', label: `Inscrire le visa reçu de ${r.name}` });
  if (r.canChange) out.push({ action: 'change', label: r.inscribed ? `Changer le visa reçu de ${r.name}` : 'Changer mon visa' });
  return out;
}

export const visaFormTitle = (action: VisaAction, name: string): string =>
  action === 'give' ? 'Poser mon visa' : action === 'inscribe' ? `Inscrire le visa reçu de ${name}` : `Changer le visa de ${name}`;

/**
 * Premier manque d'un brouillon de visa, avec les phrases du noyau ; `null` : rien à redire avant l'appel. `dates` (j4b) : jour
 * d'aujourd'hui et jour d'ouverture du circuit, pour la « Date du visa reçu » (même phrase que le noyau).
 */
export function checkVisaDraft(action: VisaAction, d: VisaDraft, inscribed = false, dates?: { today: string; openedOn: string | null }): FieldIssue | null {
  const reason = checkVisaText(d.verdict, d.reason);
  if (!reason.ok) return { path: reason.path ?? 'reason', message: reason.message };
  if (action === 'change') {
    const cause = checkCause(d.cause);
    if (!cause.ok) return { path: 'cause', message: cause.message };
  }
  if (action === 'inscribe' || (action === 'change' && inscribed && normalizeReviewText(d.source) !== '')) {
    const source = checkSource(d.source);
    if (!source.ok) return { path: 'source', message: source.message };
  }
  if (dates && (action === 'inscribe' || (action === 'change' && inscribed)) && d.receivedOn) {
    const error = receivedOnError(d.receivedOn, dates.today, dates.openedOn);
    if (error) return { path: 'receivedOn', message: error };
  }
  return null;
}

/** Date déclarée à envoyer : seulement si elle est dite et n'est pas le jour même (sinon la date d'inscription suffit). */
const receivedOnParam = (d: VisaDraft, today: string | undefined): { receivedOn?: string } => (d.receivedOn && d.receivedOn !== today ? { receivedOn: d.receivedOn } : {});

/**
 * Paramètres de l'appel : seulement ce que le geste demande. `extra` (j4b) : le jour d'aujourd'hui (une « Date du visa reçu » égale à
 * aujourd'hui n'est pas envoyée). Le rôle au moment du visa n'est pas envoyé : le service le calcule au poste d'origine (relance 1, R1).
 */
export function visaParams(action: 'give', reviewerId: string, d: VisaDraft, inscribed?: boolean, extra?: VisaExtra): ApiParams<'docReview.giveVisa'>;
export function visaParams(action: 'inscribe', reviewerId: string, d: VisaDraft, inscribed?: boolean, extra?: VisaExtra): ApiParams<'docReview.inscribeVisa'>;
export function visaParams(action: 'change', reviewerId: string, d: VisaDraft, inscribed?: boolean, extra?: VisaExtra): ApiParams<'docReview.changeVisa'>;
export function visaParams(action: VisaAction, reviewerId: string, d: VisaDraft, inscribed = false, extra?: VisaExtra): Record<string, unknown> {
  const reason = normalizeReviewText(d.reason) === '' ? {} : { reason: d.reason };
  if (action === 'give') return { reviewerId, verdict: d.verdict, ...reason };
  if (action === 'inscribe') return { reviewerId, verdict: d.verdict, ...reason, source: d.source, ...receivedOnParam(d, extra?.today) };
  return { reviewerId, verdict: d.verdict, ...reason, cause: d.cause, ...(inscribed && normalizeReviewText(d.source) !== '' ? { source: d.source } : {}), ...(inscribed ? receivedOnParam(d, extra?.today) : {}) };
}

export interface VisaExtra {
  today: string;
}

/** Comptes proposés comme relecteurs : les personnes de l'écran qui ont un compte (leur nom seul ; rien de leurs droits). */
export const accountChoices = (people: readonly PersonChoice[] | null): { accountId: string; name: string }[] =>
  (people ?? []).flatMap((p) => (p.accountId ? [{ accountId: p.accountId, name: p.name }] : []));

/** Premier manque d'un brouillon d'ouverture (mêmes règles que le noyau, d'après les comptes proposés à l'écran). */
export function checkOpenDraft(d: OpenDraft, people: readonly PersonChoice[] | null): FieldIssue | null {
  if (d.versionId === '') return { path: 'versionId', message: 'Choisissez la version à viser.' };
  const accounts = accountChoices(people).map((a) => ({ id: a.accountId, name: a.name, active: true }));
  const check = checkReviewers(d.reviewers, accounts);
  if (!check.ok) return { path: 'reviewers', message: check.message };
  if (d.dueOn !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(d.dueOn)) return { path: 'dueOn', message: 'La date souhaitée n’est pas une date.' };
  return null;
}

/** Ajoute un relecteur sans compte au brouillon, ou dit pourquoi non (vide, homonyme d'un compte, doublon). */
export function addNamedReviewer(d: OpenDraft, people: readonly PersonChoice[] | null): { draft: OpenDraft; issue: FieldIssue | null } {
  const name = normalizeReviewText(d.extra);
  if (name === '') return { draft: d, issue: { path: 'extra', message: 'Écrivez le nom du relecteur.' } };
  const next = { ...d, reviewers: [...d.reviewers, { accountId: null, name }], extra: '' };
  const accounts = accountChoices(people).map((a) => ({ id: a.accountId, name: a.name, active: true }));
  const check = checkReviewers(next.reviewers, accounts);
  return check.ok ? { draft: next, issue: null } : { draft: d, issue: { path: 'extra', message: check.message } };
}

/** Coche ou décoche un compte comme relecteur. */
export function toggleAccountReviewer(d: OpenDraft, account: { accountId: string; name: string }): OpenDraft {
  const has = d.reviewers.some((r) => r.accountId === account.accountId);
  return { ...d, reviewers: has ? d.reviewers.filter((r) => r.accountId !== account.accountId) : [...d.reviewers, { accountId: account.accountId, name: account.name }] };
}

export function openParams(documentId: string, d: OpenDraft, versions: readonly VersionChoice[]): ApiParams<'docReview.open'> {
  const version = versions.find((v) => v.id === d.versionId);
  return { documentId, versionId: d.versionId, version: version?.version ?? 0, reviewers: d.reviewers, ...(d.dueOn === '' ? {} : { dueOn: d.dueOn }) };
}

export { VISA_LABELS };
