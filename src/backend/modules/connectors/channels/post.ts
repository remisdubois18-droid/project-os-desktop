/**
 * Remise d'un message à l'adresse d'un webhook entrant (D-588). L'adresse est un secret : aucune erreur ne la cite, ni la réponse
 * du serveur, qui pourrait la recopier. Redirection jamais suivie, délai et taille bornés (`boundedFetch`).
 */
import { CHANNEL_TOOL_LABELS, type ChannelTool } from '../../../../core/connectors/channels/tools';
import { TransportError, boundedFetch } from '../../../../core/providers/transport';
import { isLinkRefusal, linkCause } from '../../../util/link-refusal';
import { outboundFetch } from '../../../util/outbound';

/**
 * `lasting` : l'outil refuse et refusera encore (adresse retirée, message rejeté) ; sinon, un nouvel essai peut réussir. `tries` : nouveaux essais
 * permis à un avis automatique, quand le message n'est sans doute pas publié sans que ce soit sûr (D-1488).
 */
export type PostOutcome = { outcome: 'sent' } | { outcome: 'failed'; error: string; lasting?: boolean } | { outcome: 'unknown'; error: string; tries?: number };

const LIMITS = { timeoutMs: 20_000, maxBytes: 256 * 1024 };
/** Échecs survenus avant que le corps ne parte : rien n'a pu être publié. */
const NEVER_LEFT = /^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT|.*CERT.*|.*SELF_SIGNED.*|UNABLE_TO_.*|ERR_TLS.*)$/;

/** Un message publié en double gêne peu ; au-delà, l'outil le publie peut-être à chaque fois. « Autre outil » : jamais, un doublon relancerait un traitement. */
const UNSURE_TRIES = 3;

/** Codes que Slack documente, dits en mots. */
const SLACK_CODES: Readonly<Record<string, string>> = {
  invalid_payload: 'message illisible pour Slack',
  no_text: 'message vide',
  no_service: 'webhook désactivé ou supprimé',
  no_service_id: 'webhook inconnu',
  no_active_hooks: 'webhook désactivé',
  no_team: 'organisation Slack inconnue',
  team_disabled: 'organisation Slack désactivée',
  invalid_token: 'webhook expiré ou révoqué',
  channel_not_found: 'canal introuvable',
  channel_is_archived: 'canal archivé',
  action_prohibited: 'publication interdite par un administrateur',
  posting_to_general_channel_denied: 'publication interdite dans ce canal',
};

function refusal(status: number): string {
  if (status === 401 || status === 403) return 'accès refusé : l’adresse n’est plus valable ou un administrateur l’a bloquée';
  if (status === 404 || status === 410) return 'webhook introuvable : il a été supprimé, ou l’adresse est incomplète';
  if (status === 408) return 'demande jugée trop lente';
  if (status === 413) return 'message trop long';
  if (status === 429) return 'trop de messages en peu de temps : réessayez dans une minute';
  if (status >= 300 && status < 400) return 'le serveur renvoie vers une autre adresse, jamais suivie : copiez de nouveau l’adresse';
  if (status >= 400 && status < 500) return 'message refusé';
  return 'panne du service';
}

export async function postToChannel(tool: ChannelTool, url: string, body: string): Promise<PostOutcome> {
  const name = CHANNEL_TOOL_LABELS[tool];
  let res;
  try {
    // Une liaison par message : gardée ouverte, elle peut être fermée par le service juste avant l'envoi suivant, qui aurait alors une issue inconnue.
    const headers = { 'content-type': 'application/json; charset=utf-8', accept: 'application/json, text/plain', connection: 'close' };
    res = await boundedFetch(outboundFetch, { method: 'POST', url, headers, body }, LIMITS);
  } catch (e) {
    const code = e instanceof TransportError ? e.code : null;
    if (isLinkRefusal(code)) return { outcome: 'failed', error: `${name} : ${linkCause(code)}. Rien n’a été envoyé.` };
    if (code !== null && NEVER_LEFT.test(code)) return { outcome: 'failed', error: `${name} n’a pas pu être joint (${code}). Rien n’a été envoyé.` };
    const why = e instanceof TransportError && e.kind === 'timeout' ? 'pas de réponse à temps' : 'réponse interrompue';
    return { outcome: 'unknown', error: `Issue inconnue : ${name}, ${why}. Le message a pu être publié : regardez le canal avant de recommencer.` };
  }
  const text = new TextDecoder().decode(res.body.slice(0, 4096)).trim();
  if (res.status < 200 || res.status > 299) {
    const slack = tool === 'slack' ? SLACK_CODES[text] : undefined;
    // Un outil générique peut avoir traité la demande, puis répondre par une redirection.
    if (tool === 'webhook' && res.status >= 300 && res.status < 400) return { outcome: 'unknown', error: `Issue inconnue : ${name} répond par une redirection (${res.status}), jamais suivie. Regardez dans l’outil si le message est arrivé.` };
    // Service qui se dit indisponible (503), ou qui n'a pas attendu la fin de la demande (408) : sans doute rien de publié.
    if (res.status === 503 || res.status === 408) {
      return { outcome: 'unknown', error: `Issue inconnue : ${name}, ${refusal(res.status)} (${res.status}). Le message n’a sans doute pas été publié : regardez le canal avant de recommencer.`, ...(tool === 'webhook' ? {} : { tries: UNSURE_TRIES }) };
    }
    // Panne du service (5xx) : le message a pu être pris avant.
    if (res.status >= 500) return { outcome: 'unknown', error: `Issue inconnue : ${name}, ${refusal(res.status)} (${res.status}). Regardez le canal avant de recommencer.` };
    return { outcome: 'failed', error: `${name} : ${slack ?? refusal(res.status)} (${res.status}). Rien n’a été publié.`, lasting: res.status !== 429 };
  }
  // Refus dit dans une réponse 200 : Teams (« Microsoft Teams endpoint returned HTTP error 429 »), Rocket.Chat (`success: false`).
  if (tool === 'teams' && /endpoint returned HTTP error/i.test(text)) {
    return { outcome: 'failed', error: `${name} : ${/\b429\b/.test(text) ? refusal(429) : refusal(400)}. Rien n’a été publié.`, lasting: !/\b429\b/.test(text) };
  }
  if (tool === 'rocketchat' && /"success"\s*:\s*false/.test(text)) return { outcome: 'failed', error: `${name} : ${refusal(400)}. Rien n’a été publié.`, lasting: true };
  return { outcome: 'sent' };
}
