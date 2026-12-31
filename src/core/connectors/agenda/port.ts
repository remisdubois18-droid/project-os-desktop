/**
 * Agenda dans les deux sens (D-586, UC-39) : ce qu'un service d'agenda offre au moteur, sans dire lequel. Un port par
 * service (CalDAV, Outlook par Graph, Google Agenda) ; le moteur compare, montre et applique, le port seul parle au réseau.
 *
 * Règles communes à tous les ports :
 * - **lecture complète ou refus** : une page manquante est une erreur, jamais une liste plus courte ; un seul événement illisible
 *   est **nommé** à qui le demande (`unread`, D-850), jamais passé sous silence ;
 * - **écriture conditionnelle** : `update` et `remove` exigent la révision lue (`etag`) ; l'événement changé entre-temps
 *   rend `AgendaConflictError`, il n'est jamais écrasé ;
 * - **issue inconnue** : une écriture coupée sans réponse rend `AgendaUnknownOutcomeError` ; elle n'est jamais renvoyée seule ;
 * - un événement écrit par Project OS porte sa clé (`ownKey`), gardée par le service lui-même, qui permet de le retrouver ;
 * - un événement privé ou confidentiel est rendu avec `private: true` et **sans** titre, description ni lieu ;
 * - aucun message d'erreur ne porte un jeton, un mot de passe ni le corps d'une réponse.
 */
import { PosError } from '../../contracts/errors';
import { formatDateFr } from '../../domain/dates';

export const AGENDA_PROVIDERS = ['caldav', 'microsoft', 'google'] as const;
export type AgendaProvider = (typeof AGENDA_PROVIDERS)[number];

/** Moment d'un événement : jour civil (journée entière) ou heure civile dans un fuseau IANA. */
export type AgendaMoment = { date: string } | { dateTime: string; timeZone: string };

/** Contenu écrit dans l'agenda. Journée entière : `end.date` est exclusive (lendemain du dernier jour), comme en iCalendar. */
export interface AgendaDraft {
  /** Clé stable de l'objet de Project OS (`<id>@project-os`). */
  ownKey: string;
  title: string;
  description: string;
  location: string;
  /** `dateTime` : `AAAA-MM-JJTHH:MM`. */
  start: AgendaMoment;
  end: AgendaMoment;
}

/** Événement lu. */
export interface AgendaEvent extends Omit<AgendaDraft, 'ownKey'> {
  /** Identifiant dans le service (adresse de ressource CalDAV, identifiant Graph ou Google). */
  id: string;
  /** Identifiant iCalendar. */
  uid: string;
  /** Révision du service, exigée pour écrire ; `null` : ce service n'en donne pas, l'événement ne se modifie pas. */
  etag: string | null;
  /** Clé de Project OS si l'événement vient de lui, sinon `null`. */
  ownKey: string | null;
  cancelled: boolean;
  private: boolean;
  /** Série ou occurrence d'une série : lue, jamais modifiée par Project OS. */
  recurring: boolean;
}

/** Événement qui existe dans l'agenda, mais que Project OS ne sait pas lire : jamais pris pour un événement supprimé. */
export interface AgendaUnread {
  id: string;
  ownKey: string | null;
  /** Vide : sans titre, ou événement privé (`private`). */
  title: string;
  private: boolean;
  /** Jour écrit dans l'événement ; `null` : illisible aussi. */
  date: string | null;
  /** Phrase entière. */
  reason: string;
}

export interface AgendaCalendar {
  id: string;
  label: string;
  writable: boolean;
}

export interface AgendaWritten {
  id: string;
  uid: string;
  etag: string | null;
}

export interface AgendaPort {
  readonly provider: AgendaProvider;
  /** Agendas ouverts à la personne. */
  calendars(): Promise<AgendaCalendar[]>;
  /**
   * Événements qui touchent `[from, to[` (jours civils `AAAA-MM-JJ`). `unread` reçoit chaque événement illisible, et les autres
   * sont rendus ; sans lui, un événement illisible refuse la lecture.
   */
  list(p: { calendarId: string; from: string; to: string; unread?: (e: AgendaUnread) => void }): Promise<AgendaEvent[]>;
  /** Un événement par son identifiant ; `null` : il n'existe plus ; illisible : `AgendaUnreadError`. */
  get(p: { calendarId: string; id: string }): Promise<AgendaEvent | null>;
  /** Un événement qui porte déjà cette clé, même hors de la période lue, rend `AgendaExistsError` : jamais de doublon. */
  create(p: { calendarId: string; draft: AgendaDraft }): Promise<AgendaWritten>;
  update(p: { calendarId: string; id: string; etag: string; draft: AgendaDraft }): Promise<AgendaWritten>;
  remove(p: { calendarId: string; id: string; etag: string }): Promise<void>;
}

export const UNREAD_DATES = 'Ses dates ne se lisent pas.';
/** Événement sans identifiant : aucun lien ne peut le reconnaître, il est nommé quand même. */
export const UNREAD_NO_ID = 'Il n’a pas d’identifiant.';

/** L'événement existe, mais ne se lit pas : ni supprimé, ni modifié. */
export class AgendaUnreadError extends PosError {
  constructor(readonly event: AgendaUnread) {
    super('CONFLICT', `Un événement de l’agenda${event.date ? `, le ${formatDateFr(event.date)},` : ''} ne se lit pas. ${event.reason} Rien n’a été modifié.`);
    this.name = 'AgendaUnreadError';
  }
}

/**
 * Lecture refusée par l'agenda lui-même (D-1486) : supprimé, fermé, trop plein. Elle parle de la connexion, quel que soit son code, à la
 * différence d'un refus de Project OS (autre profil, coffre, saisie).
 */
export class AgendaRefusedError extends PosError {
  static of(e: PosError): AgendaRefusedError {
    return new AgendaRefusedError(e.code, e.message, e.details);
  }
}

/** L'événement a changé, ou a disparu, depuis sa lecture : rien n'a été écrit. */
export class AgendaConflictError extends Error {
  constructor(message = 'L’événement a changé dans l’agenda depuis sa lecture. Rien n’a été écrit.') {
    super(message);
    this.name = 'AgendaConflictError';
  }
}

/** L'agenda a déjà l'événement de cet objet : rien n'a été écrit, il reste à le relier. */
export class AgendaExistsError extends AgendaConflictError {
  constructor(readonly event: AgendaEvent) {
    super('Cet événement était déjà dans l’agenda : il est de nouveau relié, sans rien y changer. Cliquez sur « Comparer » pour voir les différences.');
    this.name = 'AgendaExistsError';
  }
}

/** Écriture partie sans réponse : elle a peut-être abouti. */
export class AgendaUnknownOutcomeError extends Error {
  constructor(message = 'L’agenda n’a pas répondu : l’événement a peut-être été écrit. Cliquez sur « Comparer » pour le savoir.') {
    super(message);
    this.name = 'AgendaUnknownOutcomeError';
  }
}
