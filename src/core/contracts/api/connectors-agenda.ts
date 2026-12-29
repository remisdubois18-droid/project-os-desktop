/**
 * CONTRAT « agenda dans les deux sens » (D-586, UC-39) : méthodes `connectors.agenda…`, réunies dans `connectors.ts`.
 *
 * - une connexion relie **un projet** à **un agenda** (CalDAV, Outlook) ; elle est propre au poste ; le mot de passe est au
 *   coffre du poste, jamais rendu ;
 * - `agendaAnalyse` lit les deux côtés sans rien écrire ; `agendaApply` exige l'empreinte de l'analyse montrée et l'accord ;
 * - chaque événement est une unité : l'issue de chacun est rendue, un échec n'annule pas les autres.
 */
import { z } from 'zod';
import { AGENDA_DECISIONS, AGENDA_RESOLUTIONS, type AgendaRow } from '../../connectors/agenda/plan';
import { AGENDA_PROVIDERS, type AgendaCalendar, type AgendaProvider } from '../../connectors/agenda/port';
import { idSchema, revSchema } from './common';

export const AGENDA_MAX_DAYS = 366;
export const AGENDA_BACK_DEFAULT = 7;
export const AGENDA_AHEAD_DEFAULT = 90;

export const agendaServerSchema = z.strictObject({
  /** Adresse du serveur, ou de l'agenda lui-même. */
  url: z.string().trim().min(1).max(2000),
  auth: z.enum(['none', 'basic', 'bearer']),
  username: z.string().trim().max(200).optional(),
  allowInsecure: z.boolean().optional(),
});
export type AgendaServer = z.infer<typeof agendaServerSchema>;

const secret = z.string().min(4, 'Le mot de passe fait moins de 4 caractères : il ne pourrait pas être masqué dans les messages du serveur.').max(4000);
const source = {
  provider: z.enum(AGENDA_PROVIDERS),
  /** Compte du poste (Outlook, Google). */
  accountId: idSchema.optional(),
  /** Serveur saisi (CalDAV). */
  server: agendaServerSchema.optional(),
  secret: secret.optional(),
};
const settings = {
  include: z.strictObject({ actions: z.boolean(), meetings: z.boolean(), milestones: z.boolean() }),
  /** Proposer les événements de l'agenda que le projet ne connaît pas. */
  proposeNew: z.boolean(),
  /** Période lue, en jours avant et après aujourd'hui ; 366 en tout au plus. */
  backDays: z.number().int().min(0).max(AGENDA_MAX_DAYS),
  aheadDays: z.number().int().min(1).max(AGENDA_MAX_DAYS),
};

export const agendaChoicesSchema = z.strictObject({
  rows: z.record(z.string().max(2500), z.enum(AGENDA_DECISIONS)).optional(),
  conflicts: z.record(z.string().max(2500), z.enum(AGENDA_RESOLUTIONS)).optional(),
});

export const connectorsAgendaParams = {
  'connectors.agendaConnections': z.strictObject({ projectId: idSchema.optional() }).optional(),
  /** Agendas ouverts à la personne sur ce compte ou ce serveur. Rien n'est enregistré. */
  'connectors.agendaCalendars': z.strictObject(source),
  'connectors.agendaCreate': z.strictObject({ ...source, ...settings, projectId: idSchema, label: z.string().trim().min(1).max(200), calendarId: z.string().min(1).max(2000) }),
  /** `accountId` : autre compte du même service. Gardé seulement si ce compte voit le même agenda ; les liens restent. */
  'connectors.agendaUpdate': z.strictObject({ id: idSchema, rev: revSchema, label: z.string().trim().min(1).max(200), accountId: idSchema.optional(), ...settings }),
  'connectors.agendaSetSecret': z.strictObject({ id: idSchema, secret }),
  /** Retrait : plus aucun échange ; objets, événements et traces gardés, mot de passe effacé du coffre. */
  'connectors.agendaArchive': z.strictObject({ id: idSchema, rev: revSchema }),
  'connectors.agendaAnalyse': z.strictObject({ id: idSchema }),
  'connectors.agendaApply': z.strictObject({ id: idSchema, fingerprint: z.string().min(1).max(128), choices: agendaChoicesSchema, consent: z.literal(true) }),
  /** Avancement de la mise à jour en cours ; `null` : aucune. */
  'connectors.agendaProgress': z.strictObject({ id: idSchema }),
  /** Arrêt demandé : l'échange commencé se termine, les suivants ne partent pas. */
  'connectors.agendaStop': z.strictObject({ id: idSchema }),
  'connectors.agendaRuns': z.strictObject({ id: idSchema }),
} as const;

export interface AgendaConnection {
  id: string;
  projectId: string;
  projectName: string;
  label: string;
  provider: AgendaProvider;
  accountId: string | null;
  /** Compte de ce poste ; `null` pour un serveur saisi. */
  account: { label: string; removed: boolean } | null;
  server: AgendaServer | null;
  calendarLabel: string;
  include: z.infer<typeof settings.include>;
  proposeNew: boolean;
  backDays: number;
  aheadDays: number;
  /** Serveur saisi avec mot de passe : `missing` s'il manque au coffre ou ne vaut plus pour cette adresse. */
  secret: 'none' | 'ok' | 'missing' | 'locked';
  linked: number;
  lastRun: { at: string; by: string; counts: AgendaRunCounts } | null;
  rev: number;
  createdAt: string;
  createdBy: string;
}

export interface AgendaAnalysis {
  connection: AgendaConnection;
  /** Période lue ; `to` exclue. */
  from: string;
  to: string;
  timeZone: string;
  /** Agenda ouvert en écriture. */
  writable: boolean;
  rows: AgendaRow[];
  unchanged: number;
  otherProjects: number;
  /** Événements présents dans l'agenda, laissés de côté parce qu'illisibles (D-850). */
  unread: { title: string; date: string | null; reason: string }[];
  /** Le projet ne peut pas être modifié (clôturé, archivé…). */
  problem: string | null;
  fingerprint: string;
}

export const AGENDA_OUTCOMES = ['done', 'changed', 'unknown', 'failed'] as const;
/** `changed` : l'événement a changé depuis sa lecture, rien n'a été écrit ; `unknown` : l'agenda n'a pas répondu. */
export type AgendaOutcome = (typeof AGENDA_OUTCOMES)[number];
/** `left` : changements non commencés, la personne ayant arrêté la mise à jour ; absent sinon. */
export type AgendaRunCounts = Record<AgendaOutcome, number> & { left?: number };

export interface AgendaProgress {
  done: number;
  total: number;
  stopping: boolean;
}

export interface AgendaRunLine {
  /** Objet du projet, s'il y en a un ; son titre est relu à l'affichage, jamais gardé dans la trace. */
  itemId: string | null;
  ref: string | null;
  title: string | null;
  what: string;
  date: string;
  outcome: AgendaOutcome;
  message: string | null;
}

export interface AgendaRun {
  id: string;
  at: string;
  by: string;
  counts: AgendaRunCounts;
  lines: AgendaRunLine[];
}

export interface ConnectorsAgendaResults {
  'connectors.agendaConnections': AgendaConnection[];
  'connectors.agendaCalendars': AgendaCalendar[];
  'connectors.agendaCreate': AgendaConnection;
  'connectors.agendaUpdate': AgendaConnection;
  'connectors.agendaSetSecret': AgendaConnection;
  'connectors.agendaArchive': { id: string };
  'connectors.agendaAnalyse': AgendaAnalysis;
  'connectors.agendaApply': AgendaRun;
  'connectors.agendaProgress': AgendaProgress | null;
  'connectors.agendaStop': { stopping: boolean };
  'connectors.agendaRuns': AgendaRun[];
}
