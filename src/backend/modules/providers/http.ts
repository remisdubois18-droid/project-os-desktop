/**
 * Transport HTTP des fournisseurs : le transport borné unique du cœur (`core/providers/transport.ts`, CH-36), avec la
 * demande commune de la partie locale (`outboundFetch`) ; délai sur tout l'échange (corps compris), taille bornée, redirections jamais
 * suivies, erreurs classées et lisibles, jamais de secret dans un message. Appelé seulement sur action explicite.
 */
import { AssistantError, EVENT_STREAM, TransportError, boundedFetch, type HttpRequestSpec, type UploadRequestSpec } from '../../../core/providers';
import { isLinkRefusal, linkAdvice, linkCause } from '../../util/link-refusal';
import { outboundFetch } from '../../util/outbound';

/** Taille maximale d'une réponse lue (octets). */
export const PROVIDER_MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
/** Réponse au fur et à mesure (D-1395) : chaque mot arrive dans son propre message, bien plus lourd que lui. */
const STREAM_MAX_RESPONSE_BYTES = 32 * 1024 * 1024;
const mostFor = (spec: HttpRequestSpec | UploadRequestSpec): number => (spec.headers.accept?.startsWith(EVENT_STREAM) ? STREAM_MAX_RESPONSE_BYTES : PROVIDER_MAX_RESPONSE_BYTES);

/** Demande arrêtée par la personne pendant l'échange (D-582) : ce qui était déjà parti ne se reprend pas. */
export const REQUEST_STOPPED = 'Demande arrêtée par vous : la réponse n’est ni attendue ni gardée. Le texte déjà parti reste chez le service.';

export interface HttpResult {
  status: number;
  text: string;
}

/** `onChunk` : chaque morceau de la réponse dès son arrivée (D-1395) ; la réponse entière est rendue de la même façon. */
export async function sendHttp(spec: HttpRequestSpec | UploadRequestSpec, timeoutMs: number, maxBytes = mostFor(spec), signal?: AbortSignal, onChunk?: (chunk: Uint8Array) => void): Promise<HttpResult> {
  try {
    const decoder = new TextDecoder();
    const parts: string[] = [];
    const sink = (chunk: Uint8Array): void => {
      parts.push(decoder.decode(chunk, { stream: true }));
      onChunk?.(chunk);
    };
    const res = await boundedFetch(outboundFetch, onChunk ? { ...spec, sink } : spec, { timeoutMs, maxBytes, signal });
    return { status: res.status, text: onChunk ? parts.join('') + decoder.decode() : decoder.decode(res.body) };
  } catch (e) {
    if (!(e instanceof TransportError)) throw e;
    if (e.kind === 'cancelled') throw new AssistantError('cancelled', REQUEST_STOPPED);
    if (e.kind === 'timeout') throw new AssistantError('timeout', `Aucune réponse complète du fournisseur dans le délai de ${Math.round(timeoutMs / 1000)} s : rien n’a été créé. Réessayez, ou augmentez le délai dans le réglage.`);
    if (e.kind === 'too_large') throw new AssistantError('too_large', `Réponse du fournisseur trop volumineuse (plus de ${Math.round(maxBytes / 1024 / 1024)} Mo) : rien n’a été créé.`);
    // Réponse qui n'est pas du HTTP : le code du lecteur ne dit rien à la personne.
    if (e.code?.startsWith('HPE_')) throw new AssistantError('network', 'Réponse du fournisseur illisible : vérifiez l’adresse et la connexion réseau. Rien n’a été créé.');
    if (isLinkRefusal(e.code)) throw new AssistantError('network', `Fournisseur injoignable : ${linkCause(e.code)}.${linkAdvice(e.code)} Rien n’a été créé.`);
    throw new AssistantError('network', `Fournisseur injoignable${e.code ? ` (${e.code})` : ''} : vérifiez l’adresse et la connexion réseau. Rien n’a été créé.`);
  }
}
