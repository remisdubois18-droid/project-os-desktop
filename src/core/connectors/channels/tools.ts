/**
 * Canaux de discussion (D-588) : les outils, leurs bornes et le contrôle de l'adresse d'un webhook entrant. Fonctions pures.
 *
 * Documentation lue le 2026-12-24 :
 * - Teams : learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook et
 *   …/connectors-using (anciens connecteurs Office 365 arrêtés en mai 2026 ; flux « Workflows » ; 28 Ko ; 4 demandes par seconde) ;
 * - Slack : docs.slack.dev/messaging/sending-messages-using-incoming-webhooks (corps « ok », codes d'erreur) ;
 * - Mattermost : docs.mattermost.com/developers/integrate/webhooks/incoming (16 383 caractères, corps « ok ») ;
 * - Rocket.Chat : docs.rocket.chat/docs/integrations (`/hooks/<id>/<jeton>`) ; sa page ne donne pas de taille : borne du produit ;
 * - Google Chat : developers.google.com/workspace/chat/quickstart/webhooks et …/spaces.messages/create (32 000 octets) ;
 * - Discord : docs.discord.com/developers/resources/webhook (2 000 caractères, `allowed_mentions`, `wait`).
 *
 * L'adresse d'un webhook **est un secret** : qui l'a peut écrire dans le canal. Aucune phrase d'ici ne la cite.
 */
import { isLoopbackHost } from '../../providers/endpoint';

export const CHANNEL_TOOLS = ['teams', 'slack', 'mattermost', 'rocketchat', 'googlechat', 'discord', 'webhook'] as const;
export type ChannelTool = (typeof CHANNEL_TOOLS)[number];

export const CHANNEL_TOOL_LABELS: Readonly<Record<ChannelTool, string>> = {
  teams: 'Microsoft Teams',
  slack: 'Slack',
  mattermost: 'Mattermost',
  rocketchat: 'Rocket.Chat',
  googlechat: 'Google Chat',
  discord: 'Discord',
  webhook: 'Autre outil (webhook)',
};

/** Où trouver l'adresse, dit à l'écran sous le champ. */
export const CHANNEL_ADDRESS_HELP: Readonly<Record<ChannelTool, string>> = {
  teams: 'Dans Teams : le canal, « Flux de travail », modèle qui publie dans un canal à la réception d’un webhook. Copiez l’adresse donnée à la fin.',
  slack: 'Dans Slack : votre application, « Incoming Webhooks », une adresse par canal.',
  mattermost: 'Dans Mattermost : « Intégrations », « Webhooks entrants », une adresse par canal.',
  rocketchat: 'Dans Rocket.Chat : « Administration », « Intégrations », « Entrant ». Un administrateur la crée.',
  googlechat: 'Dans Google Chat : la conversation du groupe, « Applications et intégrations », « Webhooks ». Compte professionnel nécessaire.',
  discord: 'Dans Discord : les réglages du salon, « Intégrations », « Webhooks ».',
  webhook: 'Dans votre outil d’enchaînement de tâches (Power Automate, n8n, Make…) : créez un déclencheur « webhook » qui reçoit du JSON, puis copiez son adresse.',
};

/** Taille au plus d'un message : octets du corps envoyé, ou caractères du texte. */
export const CHANNEL_LIMITS: Readonly<Record<ChannelTool, { bytes?: number; chars?: number }>> = {
  teams: { bytes: 28 * 1024 },
  slack: { chars: 12_000 },
  mattermost: { chars: 16_383 },
  rocketchat: { chars: 5_000 },
  googlechat: { bytes: 32_000 },
  discord: { chars: 2_000 },
  webhook: { bytes: 512 * 1024 },
};

export type ChannelAddress = { ok: true; url: string; host: string } | { ok: false; problem: string };

const no = (problem: string): ChannelAddress => ({ ok: false, problem: `${problem} Rien n’a été enregistré ni envoyé.` });
/** Serveurs d'un outil de la liste : son message a une forme propre. */
const CHAT_HOSTS: ReadonlyMap<string, ChannelTool> = new Map([['hooks.slack.com', 'slack'], ['hooks.slack-gov.com', 'slack'], ['chat.googleapis.com', 'googlechat'], ['discord.com', 'discord'], ['discordapp.com', 'discord']]);
const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/** Contrôle de l'adresse saisie : https (ou boucle locale), forme de l'outil choisi. Le refus ne répète jamais l'adresse. */
export function checkChannelAddress(tool: ChannelTool, raw: string): ChannelAddress {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return no('Adresse illisible : copiez l’adresse entière donnée par l’outil, avec « https:// ».');
  }
  const local = isLoopbackHost(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return no('L’adresse doit commencer par « https:// ».');
  if (u.username || u.password) return no('L’adresse ne doit pas contenir d’identifiant ni de mot de passe avant le nom du serveur.');
  u.hash = '';
  const host = u.hostname.toLowerCase();
  const path = u.pathname;
  const other = (what: string) => no(`Cette adresse n’est pas celle d’un webhook ${CHANNEL_TOOL_LABELS[tool]} (${what}).`);
  if (tool === 'teams') {
    if (under(host, 'webhook.office.com') || under(host, 'outlook.office.com') || under(host, 'outlook.office365.com')) {
      return no('Cette adresse vient d’un ancien connecteur Teams, arrêté par Microsoft en mai 2026. Créez un flux « Workflows » dans le canal et copiez sa nouvelle adresse.');
    }
    // Microsoft n'écrit pas la liste des serveurs d'un flux : seules les adresses d'un autre outil sont écartées.
    if (['hooks.slack.com', 'hooks.slack-gov.com', 'chat.googleapis.com', 'discord.com', 'discordapp.com'].includes(host)) return other('elle vient d’un autre outil');
  } else if (tool === 'slack') {
    if (!local && host !== 'hooks.slack.com' && host !== 'hooks.slack-gov.com') return other('« hooks.slack.com » attendu');
  } else if (tool === 'googlechat') {
    if (!local && host !== 'chat.googleapis.com') return other('« chat.googleapis.com » attendu');
    if (!/^\/v1\/spaces\/[^/]+\/messages$/.test(path) || !u.searchParams.get('key') || !u.searchParams.get('token')) return other('adresse incomplète : la clé et le jeton en font partie');
  } else if (tool === 'discord') {
    if (!local && !['discord.com', 'discordapp.com', 'canary.discord.com', 'ptb.discord.com'].includes(host)) return other('« discord.com » attendu');
    if (!/^\/api\/(v\d+\/)?webhooks\/[^/]+\/[^/]+$/.test(path)) return other('adresse incomplète');
    // Sans « wait », Discord ne dit pas si le message a été publié.
    u.searchParams.set('wait', 'true');
  } else if (tool === 'webhook') {
    const known = CHAT_HOSTS.get(host);
    if (known) return no(`Cette adresse vient de ${CHANNEL_TOOL_LABELS[known]} : choisissez cet outil dans la liste.`);
  } else if (!/\/hooks\/[^/]+/.test(path)) return other('« /hooks/ » attendu dans l’adresse');
  if ((path === '/' || path === '') && !(tool === 'webhook' && u.search)) return other('adresse incomplète');
  return { ok: true, url: u.toString(), host: u.host };
}
