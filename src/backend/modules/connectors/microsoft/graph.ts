/**
 * Appels à Microsoft Graph (chantier CONN-M365) : un échange borné (délai, taille), jamais de redirection suivie, jeton
 * envoyé **seulement** à une adresse sous la base de l'API du compte (même origine, chemin `/v1.0/`) — un lien de page
 * suivante rendu par le serveur vers une autre adresse est refusé avant l'envoi. Les messages d'erreur ne reprennent
 * que le code d'erreur de Graph et un début de message masqué (`scrubSecrets`).
 */
import { PosError } from '../../../../core/contracts/errors';
import { isLoopbackHost } from '../../../../core/providers/endpoint';
import { TransportError, boundedFetch, scrubSecrets, type BoundedResponse } from '../../../../core/providers/transport';
import { isLinkRefusal, linkCause } from '../../../util/link-refusal';
import { outboundFetch } from '../../../util/outbound';

export const GRAPH_TIMEOUT_MS = 30_000;
export const GRAPH_MAX_BYTES = 4 * 1024 * 1024;

export interface GraphRequest {
  /** `PUT` : dépôt d'un fichier OneDrive ou SharePoint (D-358) ; `PATCH`, `DELETE` : événement d'agenda (D-586). */
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Chemin relatif à la base (`me`, `me/events`…) ou adresse complète (page suivante). */
  target: string;
  headers?: Record<string, string>;
  /** Texte, ou octets d'un fichier déposé (D-358). */
  body?: string | Uint8Array;
  /** Transfert de fichier : délai `GRAPH_FILE_TIMEOUT_MS` au lieu de `GRAPH_TIMEOUT_MS` (D-358). */
  long?: boolean;
}

/** Adresse permise : même origine que la base et chemin sous elle (limite de segment) ; `null` sinon. */
export function graphUrl(base: string, target: string): string | null {
  let b: URL;
  let u: URL;
  try {
    b = new URL(base);
    u = new URL(target, b);
  } catch {
    return null;
  }
  if (u.origin !== b.origin || u.username || u.password) return null;
  if (!u.pathname.startsWith(b.pathname.endsWith('/') ? b.pathname : `${b.pathname}/`)) return null;
  return u.toString();
}

/** Ce qu'on sait de l'envoi quand l'échange échoue sans réponse : `no` seulement si rien n'a pu quitter le poste. */
const NOT_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH', 'EAI_AGAIN']);

export class GraphTransportFailure extends Error {
  constructor(
    message: string,
    readonly sent: 'no' | 'maybe',
  ) {
    super(message);
    this.name = 'GraphTransportFailure';
  }
}

export async function graphSend(base: string, accessToken: string, req: GraphRequest): Promise<BoundedResponse> {
  const url = graphUrl(base, req.target);
  if (!url) throw new PosError('CONFLICT', 'Microsoft Graph a rendu une adresse refusée (autre serveur ou hors de l’API) : le jeton n’y est jamais envoyé. Rien n’a été écrit.');
  try {
    return await boundedFetch(
      outboundFetch,
      { method: req.method, url, headers: { accept: 'application/json', ...(req.headers ?? {}), authorization: `Bearer ${accessToken}` }, ...(req.body !== undefined ? { body: req.body } : {}) },
      { timeoutMs: req.long ? GRAPH_FILE_TIMEOUT_MS : GRAPH_TIMEOUT_MS, maxBytes: GRAPH_MAX_BYTES },
    );
  } catch (e) {
    if (e instanceof TransportError) {
      if (isLinkRefusal(e.code)) throw new GraphTransportFailure(`Microsoft Graph : ${linkCause(e.code)}.`, 'no');
      const sent = e.kind === 'network' && e.code !== null && NOT_SENT.has(e.code) ? 'no' : 'maybe';
      throw new GraphTransportFailure(`Microsoft Graph n’a pas répondu : ${e.message}`, sent);
    }
    throw new GraphTransportFailure('Microsoft Graph n’a pas répondu.', 'maybe');
  }
}

export function graphJson(res: BoundedResponse): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(res.body));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Erreur lisible d'une réponse de Graph hors 2xx : code d'erreur et début du message, masqués ; conseil selon le statut. */
export function graphProblem(res: BoundedResponse, what: string, secrets: readonly string[]): PosError {
  const error = (graphJson(res).error ?? {}) as Record<string, unknown>;
  const code = typeof error.code === 'string' ? scrubSecrets(error.code.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 80), secrets) : '';
  const detail = typeof error.message === 'string' ? scrubSecrets(error.message.replace(/[\r\n\t]+/g, ' ').slice(0, 300), secrets, { keyLike: true }).trim() : '';
  const tail = `${code ? ` (${code})` : ''}${detail ? ` : ${detail}` : ''}`;
  if (res.status === 403) return new PosError('FORBIDDEN', `${what} : Microsoft Graph a refusé${tail}. Une permission manque peut-être à l’application déclarée par le service informatique, ou le consentement n’a pas été accordé.`);
  if (res.status === 404) return new PosError('NOT_FOUND', `${what} : introuvable dans Microsoft Graph${tail}.`);
  if (res.status === 429) {
    const after = Number(res.headers.get('retry-after'));
    return new PosError('CONFLICT', `${what} : Microsoft Graph limite les demandes${Number.isFinite(after) && after > 0 ? ` ; réessayez dans ${Math.ceil(after)} s` : ' ; réessayez plus tard'}${tail}.`);
  }
  return new PosError('CONFLICT', `${what} : réponse ${res.status} de Microsoft Graph${tail}.`);
}

/** Délai d'un transfert de fichier (dépôt ou reprise, D-358) : plus long qu'un échange ordinaire. */
export const GRAPH_FILE_TIMEOUT_MS = 300_000;

/**
 * Lecture d'un fichier par son adresse de téléchargement **pré-autorisée** rendue par Graph
 * (`@microsoft.graph.downloadUrl`, D-358) : adresse courte durée, sur un autre hôte que Graph (SharePoint), qui porte
 * elle-même l'autorisation. Le jeton du compte n'y est **jamais** envoyé ; https seulement (http sur la boucle locale :
 * essais), sans identifiant, aucune redirection suivie ; taille et délai bornés. L'adresse n'est jamais rendue ni
 * écrite : un message d'erreur ne cite que l'hôte.
 */
export async function downloadPreauthorized(url: string, maxBytes: number): Promise<Uint8Array> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new PosError('CONFLICT', 'Microsoft 365 a rendu une adresse de téléchargement illisible. Rien n’a été écrit.');
  }
  if (u.username || u.password || !(u.protocol === 'https:' || (u.protocol === 'http:' && isLoopbackHost(u.hostname)))) {
    throw new PosError('CONFLICT', `Microsoft 365 a rendu une adresse de téléchargement refusée (${u.protocol}//${u.host}) : rien n’a été lu ni écrit.`);
  }
  let res: BoundedResponse;
  try {
    res = await boundedFetch(outboundFetch, { method: 'GET', url: u.toString(), headers: { accept: '*/*' } }, { timeoutMs: GRAPH_FILE_TIMEOUT_MS, maxBytes });
  } catch (e) {
    const why = !(e instanceof TransportError) ? 'pas de réponse' : isLinkRefusal(e.code) ? linkCause(e.code) : scrubSecrets(e.message, [url]);
    throw new PosError('CONFLICT', `Le fichier n’a pas pu être lu depuis ${u.host} : ${why}. Rien n’a été écrit.`);
  }
  if (res.status !== 200) throw new PosError('CONFLICT', `Le fichier n’a pas pu être lu depuis ${u.host} (réponse ${res.status}). Rien n’a été écrit.`);
  return res.body;
}
