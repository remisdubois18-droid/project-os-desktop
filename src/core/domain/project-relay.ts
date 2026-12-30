/**
 * Fonctions pures du relais d'un projet (F3, UC-42 partiel) : lecture de l'offre, états et transitions d'une ligne de
 * relais, règle du motif, dates de fin et échéances, noms de fichier de don et de retour, forme canonique des lignes d'un
 * projet (dernier état commun) et synthèse « pendant votre absence ». Aucune base, aucun fichier, aucune importation hors du
 * noyau. Aucun message ne recopie une valeur lue dans un fichier.
 */
import {
  RELAY_LIMITS,
  RELAY_DATE_PATTERN,
  relayOfferSchema,
  type RelayLine,
  type RelayOffer,
} from '../contracts/project-relay';
import { PROJECT_FILE_EXTENSION, type ProjectFileReason } from '../contracts/project-file';
import { canonicalJson } from './canonical';
import { addDays, localDay } from './dates';
import { UUID_PATTERN } from './ids';
import { displayText, findForbiddenKey, isCleanText, isListableName, projectFileName } from './project-file';
import { hasInvisibleChar } from './text';
import { countWorkdays, isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from './workdays';

/* ------------------------------------------------------------------ Offre -------------------------------------- */

const DIRECTION_AND_C1 = /[\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const UUID_ANYWHERE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Vrai si `date` est un jour réel du calendrier au format AAAA-MM-JJ (le 30 février n'existe pas). */
export function isRealDate(date: string): boolean {
  if (!RELAY_DATE_PATTERN.test(date)) return false;
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  if (y < 1 || m < 1 || m > 12 || d < 1) return false;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/**
 * Lit l'offre d'un en-tête. Retourne `null` (« fichier ordinaire », jamais un refus) pour toute offre absente, illisible,
 * incohérente ou dont `headEventId` n'est pas la tête d'historique de l'en-tête (`head`). Rien n'est exécuté.
 */
export function parseRelayOffer(value: unknown, head: string | null): RelayOffer | null {
  if (value === undefined || value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  if (findForbiddenKey(value)) return null;
  const checked = relayOfferSchema.safeParse(value);
  if (!checked.success) return null;
  const o = checked.data;
  if (head === null || o.headEventId !== head) return null;
  if (o.until !== null && !isRealDate(o.until)) return null;
  const texts = [o.from.id, o.from.name, o.headEventId, ...(o.to ? [o.to.name, ...(o.to.id !== undefined ? [o.to.id] : [])] : [])];
  if (!texts.every(isCleanText)) return null;
  if (o.to?.id !== undefined && o.to.id === '') return null;
  // Cohérence de genre : un don porte un destinataire éventuel et pas de réponse ; un retour répond à un don.
  if (o.kind === 'return' && o.inReplyTo === null) return null;
  if (o.kind !== 'return' && o.inReplyTo !== null) return null;
  if (o.kind === 'return' && o.until !== null) return null;
  return o;
}

/* ------------------------------------------------------------------ États -------------------------------------- */

export type RelayDenial = Extract<ProjectFileReason, 'relay_busy' | 'holding' | 'not_lent' | 'not_given'>;
export type RelayVerdict = { ok: true; closesHolding: boolean } | { ok: false; reason: RelayDenial };

/**
 * Donner : au plus un relais ouvert par projet et par poste. Un détenteur d'un **prêt** ne redonne pas (`holding`) ; un
 * détenteur définitif (don définitif ou reprise) peut donner, sa ligne se ferme `handed_on` dans la même transaction.
 */
export function canGive(open: RelayLine | null): RelayVerdict {
  if (open === null) return { ok: true, closesHolding: false };
  if (open.role === 'gave') return { ok: false, reason: 'relay_busy' };
  if (open.kind === 'lend') return { ok: false, reason: 'holding' };
  return { ok: true, closesHolding: true };
}

/** Rendre : seulement une ligne `holds` + `lend` ouverte. */
export function canHandBack(open: RelayLine | null): RelayVerdict {
  return open !== null && open.state === 'open' && open.role === 'holds' && open.kind === 'lend' ? { ok: true, closesHolding: false } : { ok: false, reason: 'not_lent' };
}

/**
 * Refaire le retour (F3D, C7) : une ligne rendue (`holds` + `lend`, fermée `handed_back`) dont le fichier n'a pas été écrit.
 * Fonction à part : `canHandBack` ne change pas (une ligne fermée y reste `not_lent`).
 */
export function canRedoReturn(line: { role: RelayLine['role']; kind: RelayLine['kind']; state: RelayLine['state']; closedReason: string | null; fileWritten: boolean } | null): boolean {
  return line !== null && line.state === 'closed' && line.role === 'holds' && line.kind === 'lend' && line.closedReason === 'handed_back' && !line.fileWritten;
}

/** Reprendre la main : seulement une ligne `gave` ouverte. */
export function canReclaim(open: RelayLine | null): RelayVerdict {
  return open !== null && open.state === 'open' && open.role === 'gave' ? { ok: true, closesHolding: false } : { ok: false, reason: 'not_given' };
}

/** Prolonger : la date de ce poste, d'une ligne ouverte qui en a une (prêt donné ou tenu). */
export function canExtend(open: RelayLine | null, hasDate: boolean): RelayVerdict {
  if (open === null || open.state !== 'open') return { ok: false, reason: 'not_given' };
  return open.kind === 'lend' && hasDate ? { ok: true, closesHolding: false } : { ok: false, reason: 'not_lent' };
}

/* ------------------------------------------------------------------ Motif ------------------------------------- */

export interface Profile {
  id: string;
  name: string;
}

const foldName = (s: string): string => displayText(s).toLowerCase();

/** Vrai si l'offre est adressée à ce poste : identifiant égal, ou nom égal à la casse et aux espaces près. */
export function isAddressedTo(offer: RelayOffer, profile: Profile): boolean {
  if (offer.kind !== 'give' || offer.to === null) return false;
  if (offer.to.id !== undefined && offer.to.id === profile.id) return true;
  const name = foldName(offer.to.name);
  return name !== '' && name === foldName(profile.name);
}

/**
 * Le motif est obligatoire sauf (a) une offre `give` adressée à ce poste, (b) une offre `return` qui répond à un relais ouvert
 * par ce poste (`inReplyTo` égal à l'`offer_id` d'une de ses lignes). Tout le reste est une reprise sans l'accord de l'ancien.
 */
export function motiveRequired(offer: RelayOffer | null, profile: Profile, ownOfferIds: ReadonlySet<string>): boolean {
  if (offer === null) return true;
  if (offer.kind === 'give' && isAddressedTo(offer, profile)) return false;
  if (offer.kind === 'return' && offer.inReplyTo !== null && ownOfferIds.has(offer.inReplyTo)) return false;
  return true;
}

export type TextVerdict<R extends string> = { ok: true; value: string } | { ok: false; reason: R };

/**
 * Motif : `MOTIVE_LENGTH`, texte propre (`isCleanText`), blancs coupés, sans caractère invisible ou trompeur (`hasInvisibleChar`, liste
 * unique ; emoji composés admis) ni forme d'UUID. Saisie au poste, jamais rejouée (`projectfile.take` et `projectfile.reclaim` sont
 * « station » dans `sync/recovery-fields.ts`).
 */
export function judgeMotive(input: unknown): TextVerdict<'motive_required' | 'motive_invalid'> {
  if (typeof input !== 'string' || input.trim() === '') return { ok: false, reason: 'motive_required' };
  const value = input.trim();
  const length = [...value].length;
  if (length < RELAY_LIMITS.motiveMin || length > RELAY_LIMITS.motiveMax) return { ok: false, reason: 'motive_invalid' };
  if (!isCleanText(value) || hasInvisibleChar(value) || UUID_ANYWHERE.test(value)) return { ok: false, reason: 'motive_invalid' };
  return { ok: true, value };
}

/** Nom du destinataire : nettoyé et coupé comme tout nom affiché ; refusé s'il a une forme d'UUID. Vide : don « à qui le reprendra ». */
export function judgeRecipient(input: unknown): { ok: true; value: string | null } | { ok: false; reason: 'recipient_invalid' } {
  if (input === undefined || input === null) return { ok: true, value: null };
  if (typeof input !== 'string') return { ok: false, reason: 'recipient_invalid' };
  if (UUID_ANYWHERE.test(input)) return { ok: false, reason: 'recipient_invalid' };
  const value = displayText(input);
  return { ok: true, value: value === '' ? null : value };
}

/* ------------------------------------------------------------------ Dates ------------------------------------- */

const DAY_MS = 86_400_000;
const dayNumber = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

/** Jour AAAA-MM-JJ de `date` plus `years` ans ; un 29 février sans équivalent donne le 28. */
function addYears(date: string, years: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  const out = new Date(Date.UTC(y + years, m - 1, Math.min(d, lastDay)));
  return out.toISOString().slice(0, 10);
}

/** Date de fin : jour réel, pas avant `today`, pas au-delà de 3 ans. `null` (don définitif) est valable. */
export function judgeUntil(until: unknown, today: string): { ok: true; value: string | null } | { ok: false; reason: 'date_invalid' } {
  if (until === null || until === undefined) return { ok: true, value: null };
  if (typeof until !== 'string' || !isRealDate(until) || !isRealDate(today)) return { ok: false, reason: 'date_invalid' };
  if (until < today || until > addYears(today, RELAY_LIMITS.maxYears)) return { ok: false, reason: 'date_invalid' };
  return { ok: true, value: until };
}

export type RelayDueState = 'none' | 'later' | 'upcoming' | 'today' | 'overdue';
/** D'où viennent les jours comptés pour un prêt : l'équipe du poste, le projet porté par le prêt, ou le départ (lundi à vendredi, rien de réglé). */
export type RelayDayOrigin = 'team' | 'project' | 'default';
/** Unité du compte : jours de travail, ou jours du calendrier (jours non lus, date hors de 2000 à 2999, jours restants au-delà de la borne). */
export type RelayCounted = 'workdays' | 'calendar';
/** Les jours de travail qui comptent pour un prêt (CAL-j) : le calendrier résolu par le serveur (jamais celui d'une personne) et son origine. */
export interface RelayDays {
  readonly calendar: WorkCalendar;
  readonly origin: RelayDayOrigin;
}
export interface RelayDue {
  state: RelayDueState;
  /** Écart en jours, toujours positif ou nul : jours restants (`upcoming`, `later`) ou de retard (`overdue`), en jours de travail quand `counted` vaut `workdays`. */
  days: number;
  /** Unité du compte ; absent quand aucun calendrier n'a été passé (compte d'avant, en jours du calendrier). Facultatif. */
  counted?: RelayCounted;
  /** La date de fin tombe un jour non travaillé (jamais déplacée) ; dit seulement pour un état qui n'est pas « en retard ». Interne : ne sort pas du serveur. */
  off?: boolean;
  /** Origine des jours comptés, pour la phrase. Interne : ne sort pas du serveur. */
  origin?: RelayDayOrigin;
}

/**
 * Échéance d'un prêt d'après le jour du poste qui lit. Affichée, jamais appliquée : rien ne change dans les données.
 *
 * Sans `days` : compte en jours du calendrier, comme avant. Avec `days` (CAL-j, D-136 Q4 (a)) : « en retard » commence toujours le lendemain de la date de fin
 * (comparaison de dates) ; le **retard** compte les jours de travail de ]date de fin, aujourd'hui] (aujourd'hui compris ; 0 tant qu'aucun n'est passé), sans borne de
 * durée de 2000 à 2999 ; les **jours restants** (jamais affichés) comptent les jours de travail de ]aujourd'hui, date de fin] jusqu'à 3 ans après aujourd'hui, au-delà
 * en jours du calendrier. `days` à `null` : jours non lus, tout en jours du calendrier. Une date hors de 2000 à 2999 ou un calendrier qui refuse : jours du calendrier
 * pour cette ligne, jamais une exception.
 */
export function relayDue(until: string | null, today: string, days?: RelayDays | null): RelayDue {
  if (until === null || !isRealDate(until) || !isRealDate(today)) return { state: 'none', days: 0 };
  const diff = dayNumber(until) - dayNumber(today);
  const byCalendar = (): RelayDue => {
    if (diff < 0) return { state: 'overdue', days: -diff };
    if (diff === 0) return { state: 'today', days: 0 };
    return { state: diff <= RELAY_LIMITS.soonDays ? 'upcoming' : 'later', days: diff };
  };
  if (days === undefined) return byCalendar();
  const inCalendar = (): RelayDue => ({ ...byCalendar(), counted: 'calendar' });
  if (days === null || until < MIN_DATE || until > MAX_DATE || today < MIN_DATE || today > MAX_DATE) return inCalendar();
  try {
    const { calendar, origin } = days;
    if (diff < 0) return { state: 'overdue', days: countWorkdays(calendar, addDays(until, 1), today), counted: 'workdays', origin };
    const off = !isWorkday(calendar, until);
    if (diff === 0) return { state: 'today', days: 0, counted: 'workdays', off, origin };
    if (until > addYears(today, RELAY_LIMITS.maxYears)) return { state: 'later', days: diff, counted: 'calendar', off, origin };
    const left = countWorkdays(calendar, addDays(today, 1), until);
    return { state: left <= RELAY_LIMITS.soonDays ? 'upcoming' : 'later', days: left, counted: 'workdays', off, origin };
  } catch {
    return inCalendar();
  }
}

/* ------------------------------------------------------------------ Noms de fichier ---------------------------- */

const tail = (relayId: string): string => (UUID_PATTERN.test(relayId) ? relayId.replace(/-/g, '').slice(-8) : '00000000');

/**
 * `AAAAMMJJ-<nom>-<8 signes du code de contrôle>-don-<8 signes du relais>.posprojet` (ou `-retour-`). Idempotent comme le nom
 * de F1A (même nom portable), toujours un nom listable. On prend la fin de l'identifiant du relais : le début est l'heure.
 */
export function relayFileName(kind: 'give' | 'return' | 'copy', name: string, createdAt: string, bodySha256: string, relayId: string): string {
  const word = kind === 'give' ? 'don' : kind === 'return' ? 'retour' : 'copie';
  const suffix = `-${word}-${tail(relayId)}${PROJECT_FILE_EXTENSION}`;
  const build = (n: string): string => projectFileName(n, createdAt, bodySha256).slice(0, -PROJECT_FILE_EXTENSION.length) + suffix;
  // Le nom d'un projet peut porter des marques de direction d'écriture : un nom ne se fait jamais passer pour un autre.
  const out = build(name.replace(DIRECTION_AND_C1, ''));
  return isListableName(out) ? out : build('projet');
}

/* ------------------------------------------------------------------ Dernier état commun ----------------------- */

export interface CanonicalTable {
  name: string;
  columns: readonly string[];
  rows: readonly (readonly (string | number | null)[])[];
}

/**
 * Forme canonique des lignes retenues d'un projet : tables triées par nom, lignes triées par leur forme canonique,
 * indépendante de l'ordre des clés d'un objet. Le backend en tire l'empreinte (SHA-256) de l'état commun (choix 4).
 */
export function canonicalRows(tables: readonly CanonicalTable[]): string {
  const sorted = [...tables]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((t) => ({ name: t.name, columns: [...t.columns], rows: t.rows.map((r) => canonicalJson([...r])).sort() }));
  return canonicalJson(sorted);
}

/* ------------------------------------------------------------------ Pendant votre absence ---------------------- */

export interface AbsenceEvent {
  id: string;
  at: string;
  actorName: string;
  /** Identifiant de l'auteur : deux homonymes restent deux personnes. */
  actorId?: string;
  entityKind: string;
  action: string;
  /** Motif d'une reprise sans accord, lu dans `changes` (jamais dans le résumé). */
  motive?: string;
  /** Reprise faite depuis le dossier du projet, peut-être par la personne qui le tenait déjà. */
  fromFolder?: boolean;
}

export const ABSENCE_CATEGORIES = ['created', 'modified', 'decision', 'meeting', 'comment', 'other'] as const;
export type AbsenceCategory = (typeof ABSENCE_CATEGORIES)[number];

export interface AbsencePerson {
  name: string;
  counts: Record<AbsenceCategory, number>;
}
export interface AbsenceDay {
  day: string;
  people: AbsencePerson[];
}
export interface AbsenceTrace {
  kind: 'received' | 'refreshed' | 'taken_over';
  day: string;
  personName: string;
  motive: string | null;
  fromFolder?: boolean;
}
export interface AbsenceSummary {
  total: number;
  days: AbsenceDay[];
  traces: AbsenceTrace[];
  /** Vrai si un événement est daté avant `since` (horloge en retard de l'autre poste). */
  inconsistentDates: boolean;
}

const TRACE_ACTIONS: Record<string, AbsenceTrace['kind']> = { received: 'received', refreshed: 'refreshed', relay_taken_over: 'taken_over' };

function categoryOf(kind: string, action: string): AbsenceCategory {
  if (kind === 'comment') return 'comment';
  if (kind === 'meeting' || kind === 'meeting_minutes') return 'meeting';
  if (action === 'milestone_decided' || kind === 'milestone_decision' || kind === 'decision') return 'decision';
  if (action === 'created') return 'created';
  if (action === 'updated' || action === 'transitioned' || action === 'reordered' || action === 'deleted' || action === 'restored' || action === 'renamed') return 'modified';
  return 'other';
}

const emptyCounts = (): Record<AbsenceCategory, number> => ({ created: 0, modified: 0, decision: 0, meeting: 0, comment: 0, other: 0 });

/**
 * Synthèse des événements du fichier absents d'ici (la différence d'**identifiants**, jamais les numéros locaux), regroupée
 * par jour puis par personne, comptée par catégories. Aucun texte saisi, aucun résumé d'événement : seuls les noms
 * (nettoyés par `displayText`) et, pour une reprise sans accord, le motif lu dans `changes` (nettoyé). `since` : date du
 * don ; un événement plus ancien signale « dates incohérentes ». Idempotente : même entrée, même sortie.
 */
export function summarizeAbsence(file: readonly AbsenceEvent[], localIds: ReadonlySet<string>, since: string | null): AbsenceSummary {
  const days = new Map<string, Map<string, AbsencePerson>>();
  const traces: AbsenceTrace[] = [];
  const seen = new Set<string>();
  let total = 0;
  let inconsistent = false;
  for (const e of file) {
    if (localIds.has(e.id) || seen.has(e.id)) continue;
    seen.add(e.id);
    const day = /^\d{4}-\d{2}-\d{2}/.test(e.at) ? localDay(e.at) : '0000-00-00';
    const who = displayText(e.actorName) || 'Une personne';
    if (since !== null && day < localDay(since)) inconsistent = true;
    const trace = Object.hasOwn(TRACE_ACTIONS, e.action) && (e.entityKind === 'project_file' || e.entityKind === 'project_relay') ? TRACE_ACTIONS[e.action] : undefined;
    if (trace) {
      const motive = trace === 'taken_over' && e.motive !== undefined ? displayText(e.motive) || null : null;
      traces.push({ kind: trace, day, personName: who, motive, ...(e.fromFolder ? { fromFolder: true } : {}) });
      continue;
    }
    total++;
    const byPerson = days.get(day) ?? new Map<string, AbsencePerson>();
    days.set(day, byPerson);
    const key = `${e.actorId ?? ''}|${who}`;
    const person = byPerson.get(key) ?? { name: who, counts: emptyCounts() };
    byPerson.set(key, person);
    person.counts[categoryOf(e.entityKind, e.action)]++;
  }
  return {
    total,
    days: [...days.keys()].sort().map((day) => ({ day, people: [...days.get(day)!.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) })),
    traces: traces.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)),
    inconsistentDates: inconsistent,
  };
}
