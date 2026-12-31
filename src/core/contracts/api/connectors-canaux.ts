/**
 * Contrat des canaux de discussion (D-588), réuni dans `connectors.ts` : envoyer un message d'un projet dans un canal de Teams,
 * Slack, Mattermost, Rocket.Chat, Google Chat ou Discord, par l'adresse d'un webhook entrant.
 *
 * - L'adresse est un secret : reçue, gardée au coffre du poste, jamais rendue (seul le nom du serveur l'est). Un canal est
 *   propre au poste.
 * - Un message envoyé à la main ne part qu'après l'aperçu exact (`channelPreview`) et l'accord (`channelSend`, empreinte de l'aperçu).
 * - Avis automatiques (D-1350) : coupés d'office. L'accord (`channelAutoStart`) vaut pour un canal, une adresse, des types et des
 *   changements nommés, montrés avec un exemple (`channelAutoPreview`) ; il se retire à tout moment (`channelAutoStop`).
 * - La trace garde qui, quand, quoi (nature et élément), l'issue et une empreinte ; jamais le texte.
 *
 * Seconde partie : suites de la messagerie du projet (`connectors.mail…`) : connexion par compte Google ou Microsoft, dossier lu,
 * pièces jointes reçues, invitations en cours et réponses des invités.
 */
import { z } from 'zod';
import type { LoginState, PendingLogin } from './connectors-login';
import { AUTO_EVENTS, type AutoSpec } from '../../connectors/channels/auto';
import { CHANNEL_TOOLS, type ChannelTool } from '../../connectors/channels/tools';
import type { GuestReply } from '../../connectors/mail/invited';
import { MAIL_LOGIN_PROVIDERS, type MailLoginProvider } from '../../connectors/mail/login';
import type { MailAccount } from './connectors';
import { idSchema, revSchema } from './common';

export const CHANNEL_TEXT_MAX = 12_000;

export const channelContentSchema = z.discriminatedUnion('kind', [
  /** Point d'avancement du projet du canal, aux valeurs du jour : blocages, retards, prochains jalons. */
  z.strictObject({ kind: z.literal('progress') }),
  /** Version **publiée** du compte rendu d'une réunion du projet : résumé, décisions, actions. */
  z.strictObject({ kind: z.literal('minutes'), meetingId: idSchema, version: z.number().int().min(1), minutesId: idSchema.optional() }),
  /** Un élément du projet : référence, titre, statut, échéance, responsable. */
  z.strictObject({ kind: z.literal('item'), itemId: idSchema }),
  z.strictObject({ kind: z.literal('text'), text: z.string().trim().min(1, 'Écrivez le texte à envoyer.').max(CHANNEL_TEXT_MAX) }),
]);
export type ChannelContent = z.infer<typeof channelContentSchema>;
/** `auto` : avis automatique, seulement dans la trace. */
export type ChannelContentKind = ChannelContent['kind'] | 'auto';

const unique = (list: readonly string[]) => new Set(list).size === list.length;
export const autoSpecSchema = z.strictObject({
  types: z.array(z.string().min(1).max(200)).min(1, 'Choisissez au moins un type d’élément.').max(200).refine(unique, 'Un type est cité deux fois.'),
  events: z.array(z.enum(AUTO_EVENTS)).min(1, 'Choisissez au moins un changement.').refine(unique, 'Un changement est cité deux fois.'),
});

const address = z.string().trim().min(1, 'L’adresse est obligatoire.').max(4000);

/** Connexion par compte, à la création d'une messagerie ; l'identifiant d'application est saisi par l'organisation. */
export const mailLoginSchema = z.strictObject({
  provider: z.enum(MAIL_LOGIN_PROVIDERS),
  clientId: z.string().trim().min(1, 'L’identifiant d’application est obligatoire.').max(200),
  tenant: z.string().trim().max(120).optional(),
  /** Service de connexion simulé, sur ce poste seulement (essais). */
  authority: z.string().trim().max(200).optional(),
});

const messageKey = z.string().min(3).max(200);

export const connectorsCanauxParams = {
  'connectors.channels': z.strictObject({ projectId: idSchema.optional(), includeArchived: z.boolean().optional() }).optional(),
  'connectors.channelCreate': z.strictObject({ projectId: idSchema, label: z.string().trim().min(1, 'Le nom est obligatoire.').max(120), tool: z.enum(CHANNEL_TOOLS), address }),
  'connectors.channelSetAddress': z.strictObject({ id: idSchema, address }),
  'connectors.channelArchive': z.strictObject({ id: idSchema, rev: revSchema }),
  /** Aperçu exact ; rien n'est envoyé. */
  'connectors.channelPreview': z.strictObject({ id: idSchema, content: channelContentSchema }),
  'connectors.channelSend': z.strictObject({ id: idSchema, content: channelContentSchema, fingerprint: z.string().min(1).max(128), consent: z.literal(true) }),
  /** Trace des envois d'un canal, du plus récent au plus ancien (100 au plus). */
  'connectors.channelSends': z.strictObject({ id: idSchema }),
  /** Avis automatiques : ce qui partirait, avec un exemple inventé ; rien n'est envoyé ni activé. */
  'connectors.channelAutoPreview': z.strictObject({ id: idSchema, spec: autoSpecSchema }),
  /** Active les avis, ou remplace leur réglage ; `fingerprint` : celle de l'exemple montré. */
  'connectors.channelAutoStart': z.strictObject({ id: idSchema, spec: autoSpecSchema, fingerprint: z.string().min(1).max(128), consent: z.literal(true) }),
  /** Arrête les avis ; ce qui attendait n'est pas envoyé. */
  'connectors.channelAutoStop': z.strictObject({ id: idSchema }),
  /** Envoie tout de suite ce qui attend, sans attendre la fin du délai. */
  'connectors.channelAutoFlush': z.strictObject({ id: idSchema }),

  /** Ouvre la page de connexion du fournisseur. `appSecret` : seulement si le fournisseur en a donné un ; gardé au coffre. */
  'connectors.mailConnect': z.strictObject({ id: idSchema, appSecret: z.string().trim().min(4).max(500).optional() }),
  'connectors.mailDisconnect': z.strictObject({ id: idSchema }),
  /** Dossiers de la boîte (lecture seule). */
  'connectors.mailFolders': z.strictObject({ id: idSchema }),
  /** Change le dossier lu, après l'avoir ouvert en lecture seule. */
  'connectors.mailSetFolder': z.strictObject({ id: idSchema, rev: revSchema, mailbox: z.string().min(1).max(200) }),
  /** Pièces jointes d'un message, sans les télécharger. */
  'connectors.mailFiles': z.strictObject({ id: idSchema, key: messageKey }),
  /** Reprend une pièce comme document du projet, à la demande de la personne ; la boîte n'est pas modifiée. */
  'connectors.mailFileImport': z.strictObject({ id: idSchema, key: messageKey, part: z.string().regex(/^\d{1,4}(\.\d{1,4}){0,19}$/), typeKey: z.string().min(1).max(200), title: z.string().trim().min(1).max(500) }),
  /** Invitation en cours pour une réunion, d'après la trace des envois ; aucune boîte n'est lue. */
  'connectors.mailInvitation': z.strictObject({ id: idSchema, meetingId: idSchema }),
  /** Réponses des invités lues dans la boîte du projet (lecture seule) ; rien n'est écrit. */
  'connectors.mailReplies': z.strictObject({ id: idSchema, meetingId: idSchema }),
} as const;

/** Avis automatiques d'un canal. */
export interface ChannelAuto {
  active: boolean;
  spec: AutoSpec;
  /** Dernière activation. */
  since: string;
  /** Personne qui a donné l'accord ; ses gestes seuls sont annoncés. */
  by: string;
  mine: boolean;
  /** Pourquoi Project OS les a arrêtés lui-même ; `null` : en marche, ou arrêtés par la personne. */
  stopped: string | null;
  /** Éléments changés, pas encore annoncés. */
  waiting: number;
  /** Dernier envoi manqué ou d'issue inconnue ; `again` : il sera refait. */
  problem: { text: string; again: boolean } | null;
  /** Éléments partis sans réponse sûre de l'outil, tant que la personne n'a pas dit « J'ai vu » (`connectors.healthSeen`). */
  unsure: number;
  /** Noms des types suivis. */
  typeLabels: string[];
}

export interface ChannelAutoPreview {
  channelId: string;
  label: string;
  tool: ChannelTool;
  host: string;
  information: string[];
  readable: string;
  body: string;
  fingerprint: string;
}

export interface ChannelSummary {
  id: string;
  projectId: string;
  projectName: string;
  label: string;
  tool: ChannelTool;
  /** Une adresse utilisable est au coffre de ce poste. */
  ready: boolean;
  /** Nom du serveur (jamais l'adresse) ; `null` si elle manque ou si le coffre est verrouillé. */
  host: string | null;
  rev: number;
  createdAt: string;
  createdBy: string;
  archivedAt: string | null;
  /** `null` : jamais activés. */
  auto: ChannelAuto | null;
}

export interface ChannelPreview {
  channelId: string;
  label: string;
  tool: ChannelTool;
  host: string;
  /** Le message tel qu'il se lit. */
  readable: string;
  /** Corps exact remis à l'outil (JSON), sans l'adresse. */
  body: string;
  size: number;
  /** Lignes laissées de côté pour tenir dans la taille permise par l'outil. */
  omitted: number;
  fingerprint: string;
}

export interface ChannelSend {
  id: string;
  channelId: string;
  at: string;
  by: string;
  kind: ChannelContentKind;
  itemId: string | null;
  size: number;
  /** `unknown` : le message est parti, sans réponse lisible ; il a pu être publié. */
  outcome: 'sent' | 'failed' | 'unknown';
  error: string | null;
}

export type MailLoginState = LoginState;

export interface MailLoginSummary {
  provider: MailLoginProvider;
  clientId: string;
  tenant: string | null;
  state: MailLoginState;
  pending: PendingLogin | null;
  lastError: string | null;
  /** Fin annoncée de la connexion ; `null` ou absente : inconnue. */
  endsAt?: string | null;
}

export interface MailFile {
  part: string;
  fileName: string;
  contentType: string;
  /** Taille approchée, annoncée par le serveur. */
  size: number;
  /** Raison qui empêche de la reprendre, ou `null`. */
  refusal: string | null;
  /** Document du projet déjà créé avec cette pièce. */
  documentId: string | null;
}

export interface MailInvitation {
  invited: string[];
  /** Encore invitées, mais absentes de la dernière invitation : à prévenir par une annulation. */
  dropped: string[];
  /** Encore dans `invited`, mais leur annulation a une issue inconnue : elle a pu être remise, et se renvoie. */
  uncertain: string[];
  /** Dossier où lire les réponses ; `null` : messagerie sans boîte à lire. */
  mailbox: string | null;
  subject: string | null;
  sentAt: string | null;
}

export interface MailReplies {
  readAt: string;
  mailbox: string;
  replies: GuestReply[];
  /** Vrai : la boîte a plus de messages que la borne ; une réponse ancienne peut manquer. */
  truncated: boolean;
}

export interface ConnectorsCanauxResults {
  'connectors.mailConnect': MailAccount;
  'connectors.mailDisconnect': MailAccount;
  'connectors.mailFolders': { path: string; selectable: boolean }[];
  'connectors.mailSetFolder': MailAccount;
  'connectors.mailFiles': MailFile[];
  'connectors.mailFileImport': { documentId: string; ref: string };
  'connectors.mailInvitation': MailInvitation;
  'connectors.mailReplies': MailReplies;
  'connectors.channels': ChannelSummary[];
  'connectors.channelCreate': ChannelSummary;
  'connectors.channelSetAddress': ChannelSummary;
  'connectors.channelArchive': ChannelSummary;
  'connectors.channelPreview': ChannelPreview;
  'connectors.channelSend': ChannelSend;
  'connectors.channelSends': ChannelSend[];
  'connectors.channelAutoPreview': ChannelAutoPreview;
  'connectors.channelAutoStart': ChannelSummary;
  'connectors.channelAutoStop': ChannelSummary;
  'connectors.channelAutoFlush': ChannelSummary;
}
