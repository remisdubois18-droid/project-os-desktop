/**
 * Circuit de visa d'un document (BAO-21, étape 3 ; UC-27, UC-36) : règles pures, lues par le service, l'écran et les essais.
 * Chaque visa est un visa reçu, inscrit avec sa source par la personne qui a ouvert le circuit ; il se change avec une cause (D-274).
 * Le circuit informe : rien ici ne pose un visa ni ne change l'état du document (R-07).
 */
import { formatDateFr, isIsoDate } from '../domain/dates';
import { absencePeriodText, shortDay } from '../domain/role-absence';
import { ofName, plural } from '../domain/text';
import { sameName } from '../domain/workcal-resolve';
import { memberNameKey } from '../team/names';
import { refusalMessage } from '../team/rights/judge';

/** Mots du visa (réponse à la Q5), sur le modèle des décisions de jalon, **sans dérogation**. */
export const VISA_VERDICTS = ['favorable', 'favorable_with_reserves', 'unfavorable'] as const;
export type VisaVerdict = (typeof VISA_VERDICTS)[number];
export const VISA_LABELS: Readonly<Record<VisaVerdict, string>> = {
  favorable: 'Favorable',
  favorable_with_reserves: 'Favorable avec réserves',
  unfavorable: 'Défavorable',
};

export const CIRCUIT_STATES = ['open', 'closed', 'withdrawn'] as const;
export type CircuitState = (typeof CIRCUIT_STATES)[number];
export const CIRCUIT_STATE_LABELS: Readonly<Record<CircuitState, string>> = { open: 'Circuit ouvert', closed: 'Circuit clos', withdrawn: 'Circuit retiré' };

/** Motif d'une réserve ou d'un refus, et cause d'un changement : 2 000 signes au plus. Source d'un visa reçu : 200. */
export const VISA_REASON_MAX = 2000;
export const VISA_CAUSE_MAX = 2000;
export const VISA_SOURCE_MAX = 200;
/** Relecteurs d'un circuit : borne contre une entrée fabriquée, très au-delà de l'usage. */
export const REVIEWERS_MAX = 20;
export const REVIEWER_NAME_MAX = 200;

export type ReviewRefusal = { ok: false; code: 'VALIDATION' | 'FORBIDDEN' | 'IMMUTABLE'; message: string; path?: string };
export type ReviewCheck<T> = { ok: true; value: T } | ReviewRefusal;

const refuse = (code: ReviewRefusal['code'], message: string, path?: string): ReviewRefusal => (path ? { ok: false, code, message, path } : { ok: false, code, message });
const pass = <T>(value: T): ReviewCheck<T> => ({ ok: true, value });
const PASS = pass(null);

/** Texte nettoyé : fins de ligne ramenées à `\n`, blancs de bord retirés (comme un commentaire). */
export const normalizeReviewText = (raw: string | null | undefined): string => (typeof raw === 'string' ? raw.replace(/\r\n?/g, '\n').trim() : '');
const count = (text: string): number => Array.from(text).length;
const max = (n: number): string => n.toLocaleString('fr-FR');

/** Un motif est obligatoire pour une réserve ou un refus. */
export const visaReasonRequired = (verdict: VisaVerdict): boolean => verdict !== 'favorable';

/** Motif à enregistrer (`null` : aucun), ou la phrase du refus. */
export function checkVisaText(verdict: VisaVerdict, rawReason: string | null | undefined): ReviewCheck<string | null> {
  const reason = normalizeReviewText(rawReason);
  if (reason === '' && visaReasonRequired(verdict)) {
    return refuse('VALIDATION', `Un visa « ${VISA_LABELS[verdict]} » demande un motif : écrivez ce qui motive ${verdict === 'unfavorable' ? 'le refus' : 'la réserve'}.`, 'reason');
  }
  if (count(reason) > VISA_REASON_MAX) return refuse('VALIDATION', `Le motif est trop long : ${max(VISA_REASON_MAX)} caractères au plus.`, 'reason');
  return pass(reason === '' ? null : reason);
}

/** Cause d'un changement de visa : obligatoire (elle fait la trace en cas de désaccord). */
export function checkCause(raw: string | null | undefined): ReviewCheck<string> {
  const cause = normalizeReviewText(raw);
  if (cause === '') return refuse('VALIDATION', 'Un visa ne se change pas sans dire pourquoi : écrivez la cause du changement. Elle est gardée dans l’historique.', 'cause');
  if (count(cause) > VISA_CAUSE_MAX) return refuse('VALIDATION', `La cause du changement est trop longue : ${max(VISA_CAUSE_MAX)} caractères au plus.`, 'cause');
  return pass(cause);
}

/** Source d'un visa reçu (courriel, papier…) : obligatoire. */
export function checkSource(raw: string | null | undefined): ReviewCheck<string> {
  const source = normalizeReviewText(raw);
  if (source === '') return refuse('VALIDATION', 'Un visa reçu s’inscrit avec sa source : dites d’où il vient (courriel du…, papier signé, réunion du…).', 'source');
  if (count(source) > VISA_SOURCE_MAX) return refuse('VALIDATION', `La source est trop longue : ${max(VISA_SOURCE_MAX)} caractères au plus.`, 'source');
  return pass(source);
}

/** Relecteur nommé à l'ouverture. `accountId`, toujours `null`, garde la forme des événements déjà écrits. */
export interface ReviewerIdentity {
  accountId: null;
  name: string;
}

/** Relecteurs nommés à l'ouverture : au moins un, noms bornés, jamais deux fois le même nom (`sameName`). */
export function checkReviewers(raw: readonly { name: string }[]): ReviewCheck<ReviewerIdentity[]> {
  if (raw.length === 0) return refuse('VALIDATION', 'Nommez au moins un relecteur.', 'reviewers');
  if (raw.length > REVIEWERS_MAX) return refuse('VALIDATION', `Un circuit de visa nomme au plus ${REVIEWERS_MAX} relecteurs.`, 'reviewers');
  const out: ReviewerIdentity[] = [];
  for (const r of raw) {
    const name = normalizeReviewText(r.name);
    if (name === '') return refuse('VALIDATION', 'Le nom d’un relecteur est vide.', 'reviewers');
    if (count(name) > REVIEWER_NAME_MAX) return refuse('VALIDATION', `Le nom d’un relecteur est trop long : ${REVIEWER_NAME_MAX} caractères au plus.`, 'reviewers');
    if (out.some((o) => sameName(o.name, name))) return refuse('VALIDATION', `« ${name} » est nommé deux fois.`, 'reviewers');
    out.push({ accountId: null, name });
  }
  return pass(out);
}

/** Ce que les gardes lisent d'un circuit et d'un relecteur. */
export interface CircuitFacts {
  state: CircuitState;
  /** Profil du poste qui a ouvert le circuit. */
  createdByActorId: string;
}

export interface ReviewerFacts {
  name: string;
  verdict: VisaVerdict | null;
  givenByActorId: string | null;
}

/** D-610 : relecteur dont c'est le tour, dans un circuit « l'un après l'autre » ; `null` : tous ont donné leur visa. */
export const whoseTurn = <R extends { verdict: VisaVerdict | null }>(reviewers: readonly R[]): R | null => reviewers.find((r) => r.verdict === null) ?? null;

const ended = (circuit: CircuitFacts): ReviewRefusal | null =>
  circuit.state === 'open' ? null : refuse('IMMUTABLE', `Ce circuit de visa est ${circuit.state === 'closed' ? 'clos' : 'retiré'} : ses visas ne changent plus.`);

/** Seule la personne qui a ouvert le circuit inscrit un visa reçu. */
export const isOpener = (circuit: CircuitFacts, actorId: string): boolean => circuit.createdByActorId !== '' && circuit.createdByActorId === actorId;

/**
 * La personne de cet ordinateur dans un projet partagé (D-535) : un relecteur membre de l'équipe donne son visa lui-même, ou la personne responsable
 * inscrit celui qu'elle a reçu. Mêmes noms que le jugement des lots.
 */
export interface TeamStanding {
  /** Tous les noms de la personne, d'hier et d'aujourd'hui, par `memberNameKey`. */
  own: ReadonlySet<string>;
  owner: boolean;
  /** Noms des autres membres, par `memberNameKey`. */
  others: ReadonlySet<string>;
}
export const isOwnVisa = (reviewer: Pick<ReviewerFacts, 'name'>, team: TeamStanding | null): boolean => team !== null && team.own.has(memberNameKey(reviewer.name));

const mayInscribe = (circuit: CircuitFacts, reviewer: ReviewerFacts, actorId: string, team: TeamStanding | null): ReviewRefusal | null => {
  if (team?.owner || isOwnVisa(reviewer, team)) return null;
  if (team?.others.has(memberNameKey(reviewer.name))) return refuse('FORBIDDEN', refusalMessage({ code: 'notReviewer' }));
  return isOpener(circuit, actorId) ? null : refuse('FORBIDDEN', 'Seule la personne qui a ouvert le circuit inscrit un visa reçu.');
};

/** Donner son propre visa : seulement dans un projet partagé, où l'ordinateur qui l'envoie est reconnu. */
export function guardGive(circuit: CircuitFacts, reviewer: ReviewerFacts, waitsFor: string | null, team: TeamStanding | null): ReviewCheck<null> {
  if (team === null) return refuse('FORBIDDEN', 'Ce projet n’est pas partagé : inscrivez le visa reçu, avec sa source.');
  if (!isOwnVisa(reviewer, team)) return refuse('FORBIDDEN', refusalMessage({ code: 'notReviewer' }));
  return awaited(circuit, reviewer, waitsFor, true);
}

/** Inscrire un visa reçu. `waitsFor` (D-610) : nom du relecteur dont le visa doit venir d'abord ; `null` : aucun. `team` : `null` hors d'un projet partagé. */
export function guardInscribe(circuit: CircuitFacts, reviewer: ReviewerFacts, actorId: string, waitsFor: string | null = null, team: TeamStanding | null = null): ReviewCheck<null> {
  return mayInscribe(circuit, reviewer, actorId, team) ?? awaited(circuit, reviewer, waitsFor, isOwnVisa(reviewer, team));
}

/** Bouton qui change un visa en place, écrit de même dans l'encart et dans le refus qui y renvoie. `own` : la personne de cet ordinateur est le relecteur. */
export const changeVisaLabel = (name: string, own: boolean): string => (own ? 'Changer mon visa' : `Changer le visa reçu : ${name}`);

function awaited(circuit: CircuitFacts, reviewer: ReviewerFacts, waitsFor: string | null, own: boolean): ReviewCheck<null> {
  const over = ended(circuit);
  if (over) return over;
  if (reviewer.verdict !== null) return refuse('IMMUTABLE', `Le visa ${ofName(reviewer.name)} est déjà inscrit : pour le changer, utilisez « ${changeVisaLabel(reviewer.name, own)} » et dites la cause du changement.`);
  if (waitsFor !== null) return refuse('VALIDATION', `Les relecteurs donnent leur visa l’un après l’autre : celui ${ofName(waitsFor)} vient d’abord.`);
  return PASS;
}

/** Changer un visa en place : qui l'a inscrit, ou, dans un projet partagé, le relecteur lui-même. */
export function guardChange(circuit: CircuitFacts, reviewer: ReviewerFacts, actorId: string, team: TeamStanding | null = null): ReviewCheck<null> {
  const own = isOwnVisa(reviewer, team);
  if (!own && !team?.owner && team?.others.has(memberNameKey(reviewer.name))) return refuse('FORBIDDEN', refusalMessage({ code: 'notReviewer' }));
  if (!own && (mayInscribe(circuit, reviewer, actorId, team) || reviewer.givenByActorId !== actorId)) {
    return refuse('FORBIDDEN', `Le visa reçu ${ofName(reviewer.name)} ne se change que par la personne qui a ouvert le circuit et qui l’avait inscrit.`);
  }
  const over = ended(circuit);
  if (over) return over;
  if (reviewer.verdict === null) return refuse('VALIDATION', 'Aucun visa n’est en place : il n’y a rien à changer.');
  return PASS;
}

/** Clore ou retirer : seulement un circuit ouvert. */
export function guardEnd(circuit: Pick<CircuitFacts, 'state'>): ReviewCheck<null> {
  return circuit.state === 'open' ? PASS : refuse('IMMUTABLE', `Ce circuit de visa est déjà ${circuit.state === 'closed' ? 'clos' : 'retiré'}.`);
}

export interface CircuitSummary {
  total: number;
  given: number;
  favorable: number;
  reserves: number;
  unfavorable: number;
  /** État écrit (jamais seulement une couleur) : « 2 visas sur 3, 1 réserve ». */
  text: string;
}

/** « , 1 réserve, 2 défavorables », à la suite d'un décompte ; vide sans avis de ce genre. */
export function objectionsText({ reserves, unfavorable }: Pick<CircuitSummary, 'reserves' | 'unfavorable'>): string {
  return `${reserves > 0 ? `, ${plural(reserves, 'réserve', 'réserves')}` : ''}${unfavorable > 0 ? `, ${plural(unfavorable, 'défavorable', 'défavorables')}` : ''}`;
}

/** État d'un circuit : un décompte, **jamais une décision** (rien n'est « validé » par le logiciel). */
export function circuitSummary(state: CircuitState, reviewers: readonly { verdict: VisaVerdict | null }[]): CircuitSummary {
  const total = reviewers.length;
  const of = (v: VisaVerdict) => reviewers.filter((r) => r.verdict === v).length;
  const favorable = of('favorable');
  const reserves = of('favorable_with_reserves');
  const unfavorable = of('unfavorable');
  const given = favorable + reserves + unfavorable;
  let text = `${given === 0 ? 'Aucun visa' : plural(given, 'visa', 'visas')} sur ${total}${objectionsText({ reserves, unfavorable })}`;
  if (state !== 'open') text = `${CIRCUIT_STATE_LABELS[state]} : ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  return { total, given, favorable, reserves, unfavorable, text };
}

/** Un visa porte sur sa version numérotée : une version nouvelle n'est pas visée (`null` : rien à dire). */
export function versionNotice(circuitVersion: number, currentVersion: number | null): string | null {
  if (currentVersion === null || currentVersion === circuitVersion) return null;
  return `Ces visas portent sur la version ${circuitVersion} ; la version ${currentVersion} n’est pas visée.`;
}

export interface VisaLineInput {
  /** Nom du relecteur. */
  name: string;
  verdict: VisaVerdict;
  inscribed: boolean;
  source: string | null;
  /** Nom de la personne qui a posé ou inscrit le visa. */
  byName: string;
  /** Date déjà mise en forme. */
  date: string;
  /** Projet partagé (D-535) : le visa a pu être inscrit sur un autre ordinateur. */
  shared?: boolean | undefined;
}

/** Phrase d'un visa. Un visa inscrit n'est **jamais** présenté comme posé par le relecteur ; `inscribed` faux : donné par le relecteur lui-même (D-535), ou ligne ancienne. */
export function visaLine(v: VisaLineInput): string {
  const head = `Visa ${ofName(v.name)} : ${VISA_LABELS[v.verdict]}`;
  if (!v.inscribed) return `${head}, posé par ${v.byName} le ${v.date}`;
  if (v.shared) return `${head}, reçu et inscrit par ${v.byName} le ${v.date}, source : ${v.source ?? 'non dite'}`;
  return `${head}, inscrit sur ce poste par ${v.byName} (nom du profil) le ${v.date}, source : ${v.source ?? 'non dite'}`;
}

/** « — visa donné le 19/12/2026 » : date déclarée d'un visa reçu (j4b, D-301) ; rien sans elle (texte d'avant). */
const givenOnWords = (receivedOn: string | null | undefined): string => (receivedOn ? ` — visa donné le ${formatDateFr(receivedOn)}` : '');

/** Fait d'un événement du circuit, pour son résumé. */
export type ReviewEventFacts =
  | { kind: 'opened'; version: number; reviewers: number; dueOn: string | null }
  | { kind: 'visaInscribed'; version: number; name: string; verdict: VisaVerdict; reason: string | null; source: string | null; receivedOn?: string | null }
  | { kind: 'visaGiven'; version: number; name: string; verdict: VisaVerdict; reason: string | null }
  | { kind: 'visaChanged'; own?: boolean; version: number; name: string; before: VisaVerdict | null; verdict: VisaVerdict; reason: string | null; cause: string; source: string | null; receivedOn?: string | null }
  | { kind: 'closed' | 'withdrawn'; version: number };

/**
 * Résumé en français d'un événement du circuit (`data.summary`), montré par l'historique de l'élément : sans clé technique ni
 * identifiant. Un changement dit l'ancien visa, le nouveau et la cause.
 */
export function reviewEventSummary(e: ReviewEventFacts): string {
  const on = `(version ${e.version})`;
  switch (e.kind) {
    case 'opened':
      return `Circuit de visa ouvert sur la version ${e.version} : ${plural(e.reviewers, 'relecteur', 'relecteurs')}${e.dueOn ? `, visas souhaités pour le ${e.dueOn.split('-').reverse().join('/')}` : ''}`;
    case 'visaInscribed':
      return `Visa reçu ${ofName(e.name)} inscrit ${on} : ${VISA_LABELS[e.verdict]}${e.reason ? ` — motif : ${e.reason}` : ''}${e.source ? ` — source : ${e.source}` : ''}${givenOnWords(e.receivedOn)}`;
    case 'visaGiven':
      return `Visa donné par ${e.name} ${on} : ${VISA_LABELS[e.verdict]}${e.reason ? ` — motif : ${e.reason}` : ''}`;
    case 'visaChanged':
      return `${e.own ? 'Visa' : 'Visa reçu'} ${ofName(e.name)} changé ${on} : ${e.before ? VISA_LABELS[e.before] : 'aucun'} → ${VISA_LABELS[e.verdict]}${e.reason ? ` — motif : ${e.reason}` : ''} — cause : ${e.cause}${e.source ? ` — source : ${e.source}` : ''}${givenOnWords(e.receivedOn)}`;
    case 'closed':
      return `Circuit de visa clos ${on}`;
    case 'withdrawn':
      return `Circuit de visa retiré ${on}`;
  }
}

/** Pourquoi l'encart n'offre aucun geste, dans les mots du fil de commentaires de la même fiche. */
export const VISAS_PROJECT_CLOSED = 'Ce projet n’est plus actif : ses visas sont en lecture seule.';
export const VISAS_DOCUMENT_DELETED = 'Document supprimé : ses visas sont en lecture seule.';

/** Limite dite à l'écran. */
export const VISA_LIMIT_MESSAGE =
  'Chaque visa est un visa reçu, inscrit sous le nom de votre profil avec sa source. Le logiciel ne peut pas prouver que le relecteur l’a lui-même donné.';

/** La même limite dans un projet partagé : le visa d'un membre vient de son ordinateur (D-535). */
export const VISA_TEAM_LIMIT_MESSAGE =
  'Un membre de l’équipe donne son visa depuis son ordinateur. Celui d’une autre personne est inscrit avec sa source, sans preuve qu’elle l’a donné.';

/* ------------------------------------------------------------------ Rôle au moment du visa et date déclarée (mandat D-288, j4b) */

/**
 * Ce que tenait le relecteur **au moment du visa** (D-298) : relevé au poste d'origine par la règle unique (`visaStandingOf` de
 * `domain/obligations`), gardé sur la ligne du relecteur, jamais recalculé ensuite. `roles` : rôles du projet dont il était le
 * titulaire ce jour-là ; `delegations` (D-297) : rôle d'un titulaire absent ce jour-là, dont il tenait un rôle délégataire prévu.
 */
export interface VisaStanding {
  roles: { key: string; label: string }[];
  delegations: { roleKey: string; label: string; holder: string; from: string; to: string; asKey: string; asLabel: string }[];
}

/** Bornes de transport d'un relevé (très au-delà de l'usage). */
export const STANDING_ENTRIES_MAX = 50;

/** « rôle » ou « rôles », sans le nombre (jamais « (s) »). */
export const roleWord = (n: number): string => plural(n, 'rôle', 'rôles').replace(/^\d+ /, '');
const quoted = (labels: readonly string[]): string => labels.map((l) => `« ${l} »`).join(', ');

/** « par délégation de Marie Martin (« Responsable du budget »), absence du 10/12 au 20/12 » (textes neutres, sans genre). */
export const delegationText = (d: VisaStanding['delegations'][number]): string => `par délégation ${ofName(d.holder)} (« ${d.label} »), absence ${absencePeriodText(d)}`;


/** « visa du 19/12, inscrit le 21/12 » : les deux dates d'un visa reçu daté (D-301) ; `inscribedOn` : jour local de l'inscription. */
export function receivedDatesText(receivedOn: string, inscribedOn: string | null): string {
  const year = inscribedOn?.slice(0, 4) ?? null;
  return `visa du ${shortDay(receivedOn, year)}${inscribedOn ? `, inscrit le ${shortDay(inscribedOn, receivedOn.slice(0, 4))}` : ''}`;
}

/**
 * Ce que l'encart dit du rôle d'un relecteur (D-298, remplace le choix 7 de s24a) :
 * - relevé gardé : « rôle « Suppléant » au moment du visa ; par délégation de Marie Martin (« Responsable du budget »), absence du 10/12
 *   au 20/12 » ; rien s'il ne tenait aucun rôle ;
 * - visa sans relevé (visa d'avant, ou appel sans relevé) : « rôle d'aujourd'hui : « RSSI » » (`todayLabels`), dit comme tel ;
 * - visa reçu daté : « visa du 19/12, inscrit le 21/12 » à la suite.
 * `null` : rien à dire.
 */
export function visaStandingText(v: { givenAs: VisaStanding | null; todayLabels: readonly string[]; receivedOn: string | null; inscribedOn: string | null }): string | null {
  const parts: string[] = [];
  if (v.givenAs) {
    if (v.givenAs.roles.length > 0) parts.push(`${roleWord(v.givenAs.roles.length)} ${quoted(v.givenAs.roles.map((r) => r.label))} au moment du visa`);
    for (const d of v.givenAs.delegations) parts.push(delegationText(d));
  } else if (v.todayLabels.length > 0) {
    parts.push(`${roleWord(v.todayLabels.length)} d’aujourd’hui : ${quoted(v.todayLabels)}`);
  }
  if (v.receivedOn) parts.push(receivedDatesText(v.receivedOn, v.inscribedOn));
  return parts.length > 0 ? parts.join(' ; ') : null;
}

/**
 * Date déclarée d'un visa reçu (D-301) : jamais dans le futur, jamais avant l'ouverture du circuit. `today` et `openedOn` : jours
 * locaux (AAAA-MM-JJ). Même phrase au noyau et à l'écran ; `null` si la date est recevable.
 */
export function receivedOnError(receivedOn: string, today: string, openedOn: string | null): string | null {
  if (!isIsoDate(receivedOn)) return 'La date du visa reçu n’est pas une date du calendrier.';
  if (receivedOn > today) return `La date du visa reçu (${formatDateFr(receivedOn)}) est dans le futur : saisissez le jour où le visa a été donné.`;
  if (openedOn !== null && receivedOn < openedOn) {
    return `La date du visa reçu (${formatDateFr(receivedOn)}) est avant l’ouverture du circuit (${formatDateFr(openedOn)}) : un visa ne peut pas précéder le circuit.`;
  }
  return null;
}

/** Forme canonique d'un relevé (membres dans un ordre fixe) : texte gardé et comparé tel quel. */
export function canonicalStanding(s: VisaStanding): VisaStanding {
  return {
    roles: s.roles.map((r) => ({ key: r.key, label: r.label })),
    delegations: s.delegations.map((d) => ({ roleKey: d.roleKey, label: d.label, holder: d.holder, from: d.from, to: d.to, asKey: d.asKey, asLabel: d.asLabel })),
  };
}

/** Deux relevés égaux (rôles et délégations, dans l'ordre) ? Contrôle du relevé porté par l'appel, au poste d'origine. */
export function sameStanding(a: VisaStanding | null, b: VisaStanding | null): boolean {
  return JSON.stringify(a && canonicalStanding(a)) === JSON.stringify(b && canonicalStanding(b));
}
