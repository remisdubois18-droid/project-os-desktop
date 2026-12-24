/**
 * Contrat des canaux de discussion (D-588), réuni dans `connectors.ts` : envoyer un message d'un projet dans un canal de Teams,
 * Slack, Mattermost, Rocket.Chat, Google Chat ou Discord, par l'adresse d'un webhook entrant.
 *
 * - L'adresse est un secret : reçue, gardée au coffre du poste, jamais rendue (seul le nom du serveur l'est). Un canal est
 *   propre au poste.
 * - Rien ne part sans l'aperçu exact (`channelPreview`) et l'accord (`channelSend`, empreinte de l'aperçu). Aucun envoi automatique.
 * - La trace garde qui, quand, quoi (nature et élément), l'issue et une empreinte ; jamais le texte.
 */
import { z } from 'zod';
import { CHANNEL_TOOLS, type ChannelTool } from '../../connectors/channels/tools';
import { idSchema, revSchema } from './common';

export const CHANNEL_TEXT_MAX = 12_000;

export const channelContentSchema = z.discriminatedUnion('kind', [
  /** Point d'avancement du projet du canal, aux valeurs du jour : blocages, retards, prochains jalons. */
  z.strictObject({ kind: z.literal('progress') }),
  /** Version **publiée** du compte rendu d'une réunion du projet : résumé, décisions, actions. */
  z.strictObject({ kind: z.literal('minutes'), meetingId: idSchema, version: z.number().int().min(1) }),
  /** Un élément du projet : référence, titre, statut, échéance, responsable. */
  z.strictObject({ kind: z.literal('item'), itemId: idSchema }),
  z.strictObject({ kind: z.literal('text'), text: z.string().trim().min(1, 'Écrivez le texte à envoyer.').max(CHANNEL_TEXT_MAX) }),
]);
export type ChannelContent = z.infer<typeof channelContentSchema>;
export type ChannelContentKind = ChannelContent['kind'];

const address = z.string().trim().min(1, 'L’adresse est obligatoire.').max(4000);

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
} as const;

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

export interface ConnectorsCanauxResults {
  'connectors.channels': ChannelSummary[];
  'connectors.channelCreate': ChannelSummary;
  'connectors.channelSetAddress': ChannelSummary;
  'connectors.channelArchive': ChannelSummary;
  'connectors.channelPreview': ChannelPreview;
  'connectors.channelSend': ChannelSend;
  'connectors.channelSends': ChannelSend[];
}
