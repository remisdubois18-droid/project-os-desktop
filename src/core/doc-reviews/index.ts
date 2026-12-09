/**
 * Circuit de visa d'un document (BAO-21, étape 3 ; UC-27, UC-36) : règles pures, sans état. Lu par le service, par l'écran et par
 * les essais : une seule source pour chaque mot, chaque borne et chaque garde. Ce fichier n'importe rien hors du noyau.
 *
 * **Aucune fonction d'ici ne pose un visa ni ne change un statut** : elles disent seulement si le geste d'une personne est permis.
 * Le circuit informe ; il ne bloque rien et ne décide rien (UC-27, R-07).
 *
 * Gardes (appliquées **toujours** par le service : à l'origine, au point et au rejeu) :
 * - poser son visa : `actorId === reviewer.accountId`. Le nom n'est qu'un libellé, jamais comparé ;
 * - inscrire un visa reçu (réponse du propriétaire à la Q1, D-259) : seulement pour un relecteur **sans compte**, seulement par la
 *   personne qui a ouvert le circuit. Un relecteur qui a un compte n'est jamais inscriptible par un autre ;
 * - changer un visa (réponse du propriétaire à la Q7, D-274 : « oui tant que c'est ouvert mais il faut un historique avec la cause
 *   du changement ») : circuit ouvert, par le relecteur lui-même, ou, pour un visa reçu, par l'ouvreur qui l'avait inscrit ;
 * - clore ou retirer : circuit ouvert.
 * Contrôles d'usage (à l'origine et au point seulement) : motif exigé pour une réserve ou un refus, cause exigée pour un
 * changement, source exigée pour un visa reçu, bornes des textes, relecteurs nommés (homonyme d'un compte actif refusé).
 */
import { formatDateFr, isIsoDate } from '../domain/dates';
import { absencePeriodText } from '../domain/role-absence';
import { sameName } from '../domain/workcal-resolve';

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

/** Relecteur nommé : un compte de l'équipe (`accountId`), ou une personne sans compte (`accountId: null`). Le nom est un libellé. */
export interface ReviewerIdentity {
  accountId: string | null;
  name: string;
}

export interface ReviewAccount {
  id: string;
  name: string;
  active: boolean;
}

/** Phrase du refus d'un relecteur « sans compte » qui porte le nom d'un compte actif. */
export const homonymMessage = (name: string): string =>
  `« ${name} » est le nom d’un compte de l’équipe : choisissez ce compte comme relecteur. Son visa ne peut être posé que par cette personne elle-même.`;

/** Vrai si le nom est, par `sameName`, celui d'un compte actif. */
export const isActiveAccountName = (name: string, accounts: readonly ReviewAccount[]): boolean => accounts.some((a) => a.active && sameName(a.name, name));

/**
 * Relecteurs nommés à l'ouverture (contrôle d'usage : à l'origine et au point). Un compte doit être actif et son libellé doit être
 * son nom (un libellé qui dirait un autre nom tromperait sur qui vise). Un relecteur sans compte dont le nom est celui d'un compte
 * actif est refusé (R2-1) : son visa pourrait sinon être inscrit par un autre.
 */
export function checkReviewers(raw: readonly ReviewerIdentity[], accounts: readonly ReviewAccount[]): ReviewCheck<ReviewerIdentity[]> {
  if (raw.length === 0) return refuse('VALIDATION', 'Nommez au moins un relecteur.', 'reviewers');
  if (raw.length > REVIEWERS_MAX) return refuse('VALIDATION', `Un circuit de visa nomme au plus ${REVIEWERS_MAX} relecteurs.`, 'reviewers');
  const out: ReviewerIdentity[] = [];
  for (const r of raw) {
    const name = normalizeReviewText(r.name);
    if (name === '') return refuse('VALIDATION', 'Le nom d’un relecteur est vide.', 'reviewers');
    if (count(name) > REVIEWER_NAME_MAX) return refuse('VALIDATION', `Le nom d’un relecteur est trop long : ${REVIEWER_NAME_MAX} caractères au plus.`, 'reviewers');
    if (r.accountId === null) {
      if (isActiveAccountName(name, accounts)) return refuse('VALIDATION', homonymMessage(name), 'reviewers');
      if (out.some((o) => o.accountId === null && sameName(o.name, name))) return refuse('VALIDATION', `« ${name} » est nommé deux fois.`, 'reviewers');
    } else {
      const account = accounts.find((a) => a.id === r.accountId);
      if (!account || !account.active || !sameName(account.name, name)) {
        return refuse('VALIDATION', `Le compte du relecteur « ${name} » n’est pas un compte actif de l’équipe : rouvrez la liste et choisissez-le de nouveau.`, 'reviewers');
      }
      if (out.some((o) => o.accountId === r.accountId)) return refuse('VALIDATION', `« ${name} » est nommé deux fois.`, 'reviewers');
    }
    out.push({ accountId: r.accountId, name });
  }
  return pass(out);
}

/** Ce que les gardes lisent d'un circuit et d'un relecteur. */
export interface CircuitFacts {
  state: CircuitState;
  /** Acteur qui a ouvert le circuit (compte en équipe, profil du poste hors équipe). */
  createdByActorId: string;
}

export interface ReviewerFacts extends ReviewerIdentity {
  verdict: VisaVerdict | null;
  /** Vrai : visa reçu, inscrit par un autre que le relecteur. */
  inscribed: boolean;
  givenByActorId: string | null;
}

const ended = (circuit: CircuitFacts): ReviewRefusal | null =>
  circuit.state === 'open' ? null : refuse('IMMUTABLE', `Ce circuit de visa est ${circuit.state === 'closed' ? 'clos' : 'retiré'} : ses visas ne changent plus.`);

/** Seul le compte nommé pose son visa : comparaison des **identifiants**, jamais des noms. */
export const isReviewerAccount = (reviewer: ReviewerIdentity, actorId: string): boolean => reviewer.accountId !== null && reviewer.accountId !== '' && reviewer.accountId === actorId;

/** Seule la personne qui a ouvert le circuit inscrit un visa reçu. */
export const isOpener = (circuit: CircuitFacts, actorId: string): boolean => circuit.createdByActorId !== '' && circuit.createdByActorId === actorId;

/** Poser son visa. */
export function guardGive(circuit: CircuitFacts, reviewer: ReviewerFacts, actorId: string): ReviewCheck<null> {
  if (reviewer.accountId === null) {
    return refuse('FORBIDDEN', `${reviewer.name} n’a pas de compte : son visa ne se pose pas ici. La personne qui a ouvert le circuit inscrit le visa reçu, avec sa source.`);
  }
  if (!isReviewerAccount(reviewer, actorId)) return refuse('FORBIDDEN', `Seul le relecteur nommé pose son visa : celui-ci est demandé à ${reviewer.name}.`);
  const over = ended(circuit);
  if (over) return over;
  if (reviewer.verdict !== null) return refuse('IMMUTABLE', 'Votre visa est déjà posé : pour le changer, utilisez « Changer mon visa » et dites la cause du changement.');
  return PASS;
}

/** Inscrire un visa reçu (relecteur sans compte). */
export function guardInscribe(circuit: CircuitFacts, reviewer: ReviewerFacts, actorId: string): ReviewCheck<null> {
  if (reviewer.accountId !== null) {
    return refuse('FORBIDDEN', `${reviewer.name} a un compte : son visa ne peut être posé que par cette personne elle-même, jamais inscrit par un autre.`);
  }
  if (!isOpener(circuit, actorId)) return refuse('FORBIDDEN', 'Seule la personne qui a ouvert le circuit inscrit un visa reçu.');
  const over = ended(circuit);
  if (over) return over;
  if (reviewer.verdict !== null) return refuse('IMMUTABLE', `Le visa de ${reviewer.name} est déjà inscrit : pour le changer, utilisez « Changer ce visa » et dites la cause du changement.`);
  return PASS;
}

/** Changer un visa en place. */
export function guardChange(circuit: CircuitFacts, reviewer: ReviewerFacts, actorId: string): ReviewCheck<null> {
  const allowed = reviewer.accountId !== null ? isReviewerAccount(reviewer, actorId) : isOpener(circuit, actorId) && reviewer.givenByActorId !== null && reviewer.givenByActorId === actorId;
  if (!allowed) {
    return refuse(
      'FORBIDDEN',
      reviewer.accountId !== null
        ? `Seul le relecteur change son visa : celui-ci est celui de ${reviewer.name}.`
        : `Le visa reçu de ${reviewer.name} ne se change que par la personne qui a ouvert le circuit et qui l’avait inscrit.`,
    );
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

const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** État d'un circuit : un décompte, **jamais une décision** (rien n'est « validé » par le logiciel). */
export function circuitSummary(state: CircuitState, reviewers: readonly { verdict: VisaVerdict | null }[]): CircuitSummary {
  const total = reviewers.length;
  const of = (v: VisaVerdict) => reviewers.filter((r) => r.verdict === v).length;
  const favorable = of('favorable');
  const reserves = of('favorable_with_reserves');
  const unfavorable = of('unfavorable');
  const given = favorable + reserves + unfavorable;
  let text = `${given === 0 ? 'Aucun visa' : plural(given, 'visa', 'visas')} sur ${total}`;
  if (reserves > 0) text += `, ${plural(reserves, 'réserve', 'réserves')}`;
  if (unfavorable > 0) text += `, ${plural(unfavorable, 'défavorable', 'défavorables')}`;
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
  /** Faux : poste seul (aucun compte ; tout visa est un visa reçu, inscrit sous le profil du poste). */
  team: boolean;
}

/** Phrase d'un visa. Un visa inscrit par un autre n'est **jamais** présenté comme posé par le relecteur. */
export function visaLine(v: VisaLineInput): string {
  const head = `Visa de ${v.name} : ${VISA_LABELS[v.verdict]}`;
  if (!v.inscribed) return `${head}, posé par ${v.byName} le ${v.date}`;
  const who = v.team ? `inscrit par ${v.byName}` : `inscrit sur ce poste par ${v.byName} (nom du profil)`;
  return `${head}, ${who} le ${v.date}, source : ${v.source ?? 'non dite'}`;
}

/** « — visa donné le 19/12/2026 » : date déclarée d'un visa reçu (j4b, D-301) ; rien sans elle (texte d'avant). */
const givenOnWords = (receivedOn: string | null | undefined): string => (receivedOn ? ` — visa donné le ${formatDateFr(receivedOn)}` : '');

/** Fait d'un événement du circuit, pour son résumé. */
export type ReviewEventFacts =
  | { kind: 'opened'; version: number; reviewers: number; dueOn: string | null }
  | { kind: 'visaGiven' | 'visaInscribed'; version: number; name: string; verdict: VisaVerdict; reason: string | null; source: string | null; receivedOn?: string | null }
  | { kind: 'visaChanged'; version: number; name: string; inscribed: boolean; before: VisaVerdict | null; verdict: VisaVerdict; reason: string | null; cause: string; source: string | null; receivedOn?: string | null }
  | { kind: 'closed' | 'withdrawn'; version: number };

/**
 * Résumé en français d'un événement du circuit (`data.summary`) : la ligne que montre l'historique de la fiche de l'élément, sans
 * clé technique. L'auteur et la date sont ceux de l'événement. Un changement dit l'ancien visa, le nouveau et la cause. Le nom du
 * relecteur n'y est écrit que pour un visa reçu (l'auteur de l'événement n'est alors pas le relecteur). Aucun identifiant.
 */
export function reviewEventSummary(e: ReviewEventFacts): string {
  const on = `(version ${e.version})`;
  switch (e.kind) {
    case 'opened':
      return `Circuit de visa ouvert sur la version ${e.version} : ${plural(e.reviewers, 'relecteur', 'relecteurs')}${e.dueOn ? `, visas souhaités pour le ${e.dueOn.split('-').reverse().join('/')}` : ''}`;
    case 'visaGiven':
      return `Visa posé ${on} : ${VISA_LABELS[e.verdict]}${e.reason ? ` — motif : ${e.reason}` : ''}`;
    case 'visaInscribed':
      return `Visa reçu de ${e.name} inscrit ${on} : ${VISA_LABELS[e.verdict]}${e.reason ? ` — motif : ${e.reason}` : ''}${e.source ? ` — source : ${e.source}` : ''}${givenOnWords(e.receivedOn)}`;
    case 'visaChanged':
      return `Visa ${e.inscribed ? `reçu de ${e.name} ` : ''}changé ${on} : ${e.before ? VISA_LABELS[e.before] : 'aucun'} → ${VISA_LABELS[e.verdict]}${e.reason ? ` — motif : ${e.reason}` : ''} — cause : ${e.cause}${e.inscribed && e.source ? ` — source : ${e.source}` : ''}${givenOnWords(e.receivedOn)}`;
    case 'closed':
      return `Circuit de visa clos ${on}`;
    case 'withdrawn':
      return `Circuit de visa retiré ${on}`;
  }
}

/** Limite dite à l'écran et au guide sur un poste seul. */
export const SOLO_LIMIT_MESSAGE =
  'Sur un poste seul, aucun relecteur n’a de compte : chaque visa est un visa reçu, inscrit sous le profil de ce poste avec sa source. Le logiciel ne peut pas prouver que le relecteur a lui-même donné son visa.';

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
const roleWord = (n: number): string => (n > 1 ? 'rôles' : 'rôle');
const quoted = (labels: readonly string[]): string => labels.map((l) => `« ${l} »`).join(', ');

/** « par délégation de Marie Martin (« Responsable du budget »), absence du 10/12 au 20/12 » (textes neutres, sans genre). */
export const delegationText = (d: VisaStanding['delegations'][number]): string => `par délégation de ${d.holder} (« ${d.label} »), absence ${absencePeriodText(d)}`;

/** Jour écrit « 19/12 », ou en entier si l'année diffère de celle de référence. */
const shortDay = (day: string, refYear: string | null): string => (refYear !== null && day.slice(0, 4) === refYear ? formatDateFr(day).slice(0, 5) : formatDateFr(day));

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
