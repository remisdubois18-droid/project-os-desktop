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
  changeVisaLabel,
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

export const VISAS_TITLE = 'Visas';
export const VISAS_NONE = 'Aucun circuit de visa sur ce document.';
export const VISAS_UNREAD = 'Les visas n’ont pas pu être lus.';
export const VISAS_NO_VERSIONS = 'Ce document n’a encore aucune version : un circuit de visa ne peut pas être ouvert.';
export const VISAS_NOT_DECIDING =
  'Le logiciel ne pose aucun visa et ne change jamais l’état du document : chaque relecteur donne son visa lui-même, et valider le document reste votre geste.';
export const VISAS_HISTORY_NOTE = 'Chaque visa et chaque changement, avec sa cause, son auteur et sa date, est gardé dans l’historique de cet élément.';
export const VISAS_OPEN = 'Ouvrir un circuit de visa';
export const VISAS_CLOSE = 'Clore le circuit';
export const VISAS_WITHDRAW = 'Retirer le circuit';
export type VisaEnd = 'close' | 'withdraw' | 'renew';
export const VISAS_RENEW = 'Demander ces visas';
export const renewLabel = (version: number): string => `Faire viser la version ${version} par les mêmes relecteurs`;
export const VISAS_END_TEXT: Readonly<Record<VisaEnd, string>> = {
  renew: 'Un circuit s’ouvre sur la nouvelle version, avec les mêmes relecteurs. L’ancien est clos : ses visas restent lisibles, aucun n’est repris.',
  close: 'Clore le circuit : ses visas ne pourront plus être posés ni changés. Le document ne change pas d’état.',
  withdraw: 'Retirer le circuit : il est abandonné, ses visas ne pourront plus être posés ni changés, et il reste lisible dans les circuits précédents. Le document ne change pas d’état.',
};
export const VISAS_REVIEWERS_FIXED = 'Les relecteurs sont nommés à l’ouverture : pour en changer, retirez le circuit et ouvrez-en un autre.';

/** `give` et `changeOwn` : le visa de la personne de cet ordinateur, dans un projet partagé (D-535). */
export type VisaAction = 'inscribe' | 'change' | 'give' | 'changeOwn';
export const isOwnAction = (action: VisaAction): boolean => action === 'give' || action === 'changeOwn';
export const isChangeAction = (action: VisaAction): boolean => action === 'change' || action === 'changeOwn';
export const VISAS_TEAM_HINT = 'Un membre de l’équipe donne son visa lui-même : reprenez son nom exact. S’il ne peut pas modifier les Documents, la personne responsable du projet l’inscrit. Pour une personne extérieure, vous inscrirez le visa reçu avec sa source.';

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
  /** Nom en cours de saisie d'un relecteur. */
  extra: string;
  dueOn: string;
  /** D-610 : l'un après l'autre, dans l'ordre de la liste. */
  inTurn: boolean;
}

export type VisaMode =
  | { kind: 'idle' }
  | { kind: 'open'; draft: OpenDraft }
  | { kind: 'visa'; action: VisaAction; reviewerId: string; draft: VisaDraft }
  | { kind: 'end'; end: VisaEnd; circuitId: string };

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
 * (`visaDayOf`), sans copie. Visa donné sans inscription, ou sans visa : `null`.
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
  return { versionId: chosen?.id ?? '', reviewers: [], extra: '', dueOn: '', inTurn: false };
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

/**
 * Ce que l'encart dit d'un relecteur. Un visa inscrit n'est jamais dit « posé par » le relecteur. Ici et dans les gestes, aucun « de »
 * devant un nom de personne : « de Inès » se lit mal.
 */
export function reviewerText(r: DocReviewReviewer, formatDate: (iso: string) => string, shared = false): string {
  if (r.verdict === null) return r.waitsFor ? `${r.name} : visa attendu après ${r.waitsFor}` : `${r.name} : visa attendu`;
  return visaLine({ name: r.name, verdict: r.verdict, inscribed: r.inscribed, source: r.source, byName: r.givenByName ?? 'une personne', date: r.givenAt ? formatDate(r.givenAt) : 'date inconnue', shared });
}

/**
 * Nature de l'avis (D-288, s24a ; D-298) : visa attendu, le rôle d'aujourd'hui ; visa donné, le rôle au moment du visa, gardé avec lui
 * (sans relevé : le rôle d'aujourd'hui, dit comme tel) et les deux dates d'un visa reçu daté. Même règle que la preuve au jalon
 * (`isRolePerson`). Rôles non lus ou aucun rôle : `null`.
 */
export function reviewerRoleText(r: Pick<DocReviewReviewer, 'accountId' | 'name'> & Partial<Pick<DocReviewReviewer, 'otherNames' | 'verdict' | 'givenAs' | 'receivedOn' | 'givenAt'>>, roles: readonly ProjectRoleView[] | null | undefined): string | null {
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

/** Gestes proposés pour un relecteur, d'après les gardes rendues par le noyau. */
export function reviewerActions(r: DocReviewReviewer): { action: VisaAction; label: string }[] {
  const out: { action: VisaAction; label: string }[] = [];
  if (r.mine) {
    if (r.canGive) out.push({ action: 'give', label: 'Donner mon visa' });
    if (r.canChange) out.push({ action: 'changeOwn', label: visaFormTitle('changeOwn', r.name) });
    return out;
  }
  if (r.canInscribe) out.push({ action: 'inscribe', label: visaFormTitle('inscribe', r.name) });
  if (r.canChange) out.push({ action: 'change', label: visaFormTitle('change', r.name) });
  return out;
}

export const visaFormTitle = (action: VisaAction, name: string): string =>
  action === 'give' ? 'Donner mon visa' : action === 'inscribe' ? `Inscrire le visa reçu : ${name}` : changeVisaLabel(name, action === 'changeOwn');

/**
 * Premier manque d'un brouillon de visa, avec les phrases du noyau ; `null` : rien à redire avant l'appel. `dates` (j4b) : jour
 * d'aujourd'hui et jour d'ouverture du circuit, pour la « Date du visa reçu » (même phrase que le noyau).
 */
export function checkVisaDraft(action: VisaAction, d: VisaDraft, dates?: { today: string; openedOn: string | null }): FieldIssue | null {
  const reason = checkVisaText(d.verdict, d.reason);
  if (!reason.ok) return { path: reason.path ?? 'reason', message: reason.message };
  if (isChangeAction(action)) {
    const cause = checkCause(d.cause);
    if (!cause.ok) return { path: 'cause', message: cause.message };
  }
  if (isOwnAction(action)) return null;
  if (action === 'inscribe' || normalizeReviewText(d.source) !== '') {
    const source = checkSource(d.source);
    if (!source.ok) return { path: 'source', message: source.message };
  }
  if (dates && d.receivedOn) {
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
export function visaParams(action: 'inscribe', reviewerId: string, d: VisaDraft, extra?: VisaExtra): ApiParams<'docReview.inscribeVisa'>;
export function visaParams(action: 'change', reviewerId: string, d: VisaDraft, extra?: VisaExtra): ApiParams<'docReview.changeVisa'>;
export function visaParams(action: 'give', reviewerId: string, d: VisaDraft): ApiParams<'docReview.giveVisa'>;
export function visaParams(action: 'changeOwn', reviewerId: string, d: VisaDraft): ApiParams<'docReview.changeVisa'>;
export function visaParams(action: VisaAction, reviewerId: string, d: VisaDraft, extra?: VisaExtra): Record<string, unknown> {
  const reason = normalizeReviewText(d.reason) === '' ? {} : { reason: d.reason };
  if (action === 'give') return { reviewerId, verdict: d.verdict, ...reason };
  if (action === 'changeOwn') return { reviewerId, verdict: d.verdict, ...reason, cause: d.cause };
  if (action === 'inscribe') return { reviewerId, verdict: d.verdict, ...reason, source: d.source, ...receivedOnParam(d, extra?.today) };
  return { reviewerId, verdict: d.verdict, ...reason, cause: d.cause, ...(normalizeReviewText(d.source) !== '' ? { source: d.source } : {}), ...receivedOnParam(d, extra?.today) };
}

export interface VisaExtra {
  today: string;
}

/** Premier manque d'un brouillon d'ouverture (mêmes règles que le noyau). */
export function checkOpenDraft(d: OpenDraft): FieldIssue | null {
  if (d.versionId === '') return { path: 'versionId', message: 'Choisissez la version à viser.' };
  const check = checkReviewers(d.reviewers);
  if (!check.ok) return { path: 'reviewers', message: check.message };
  if (d.dueOn !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(d.dueOn)) return { path: 'dueOn', message: 'La date souhaitée n’est pas une date.' };
  return null;
}

/** Ajoute un relecteur au brouillon, ou dit pourquoi non (vide, doublon). */
export function addNamedReviewer(d: OpenDraft): { draft: OpenDraft; issue: FieldIssue | null } {
  const name = normalizeReviewText(d.extra);
  if (name === '') return { draft: d, issue: { path: 'extra', message: 'Écrivez le nom du relecteur.' } };
  const next = { ...d, reviewers: [...d.reviewers, { accountId: null, name }], extra: '' };
  const check = checkReviewers(next.reviewers);
  return check.ok ? { draft: next, issue: null } : { draft: d, issue: { path: 'extra', message: check.message } };
}

/** Relecteur avancé d'un rang (D-610). */
export function movedUp(d: OpenDraft, index: number): OpenDraft {
  if (index <= 0 || index >= d.reviewers.length) return d;
  const reviewers = [...d.reviewers];
  [reviewers[index - 1], reviewers[index]] = [reviewers[index]!, reviewers[index - 1]!];
  return { ...d, reviewers };
}

export function openParams(documentId: string, d: OpenDraft, versions: readonly VersionChoice[]): ApiParams<'docReview.open'> {
  const version = versions.find((v) => v.id === d.versionId);
  return { documentId, versionId: d.versionId, version: version?.version ?? 0, reviewers: d.reviewers, ...(d.inTurn && d.reviewers.length > 1 ? { inTurn: true } : {}), ...(d.dueOn === '' ? {} : { dueOn: d.dueOn }) };
}

export { VISA_LABELS };
