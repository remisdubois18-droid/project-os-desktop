/**
 * Appels aux API Google Agenda et Drive (D-587) : un échange borné, jamais de redirection suivie, jeton envoyé **seulement**
 * à l'origine prévue et sous l'un des trois chemins employés. Un message d'erreur ne reprend que le motif rendu par Google et
 * un début de texte masqué.
 *
 * Documentation lue le 2026-12-24 : https://developers.google.com/workspace/drive/api/guides/manage-uploads (envoi
 * « resumable » : `Location` désigne la suite) et https://developers.google.com/workspace/calendar/api/guides/version-resources
 * (`If-Match`, 412).
 */
import { GOOGLE_ENDPOINTS, type GoogleEndpoints } from '../../../../core/connectors/google/config';
import { PosError } from '../../../../core/contracts/errors';
import { TransportError, boundedFetch, scrubSecrets, type BoundedResponse } from '../../../../core/providers/transport';
import { appIsPackaged } from '../../../app/packaged';
import { isLinkRefusal, linkCause } from '../../../util/link-refusal';
import { outboundFetch } from '../../../util/outbound';

const TIMEOUT_MS = 30_000;
const FILE_TIMEOUT_MS = 300_000;
const MAX_BYTES = 8 * 1024 * 1024;
const ROOTS = ['/calendar/v3/', '/drive/v3/', '/upload/drive/v3/'];
const NOT_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH', 'EAI_AGAIN']);

/**
 * Points de Google ; hors application installée seulement, `POS_GOOGLE_AUTH_BASE` et `POS_GOOGLE_API_BASE` désignent un
 * Google simulé (essais).
 */
export function googleEndpoints(): GoogleEndpoints {
  if (appIsPackaged()) return GOOGLE_ENDPOINTS;
  const auth = process.env.POS_GOOGLE_AUTH_BASE?.replace(/\/+$/, '');
  const api = process.env.POS_GOOGLE_API_BASE?.replace(/\/+$/, '');
  return {
    ...GOOGLE_ENDPOINTS,
    ...(auth ? { authorization: `${auth}/o/oauth2/v2/auth`, token: `${auth}/token`, revocation: `${auth}/revoke` } : {}),
    ...(api ? { api } : {}),
  };
}

export interface GoogleRequest {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Chemin (`/calendar/v3/…`) ou adresse complète rendue par Google. */
  target: string;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  /** Transfert de fichier : délai plus long. */
  long?: boolean;
  maxBytes?: number;
}

/** Échange sans réponse complète. `sent: 'no'` seulement si rien n'a pu quitter le poste. */
export class GoogleTransportFailure extends PosError {
  constructor(
    message: string,
    readonly sent: 'no' | 'maybe',
  ) {
    super('CONFLICT', message);
    this.name = 'GoogleTransportFailure';
  }
}

export async function googleSend(api: string, accessToken: string, req: GoogleRequest): Promise<BoundedResponse> {
  let url: URL | null = null;
  try {
    url = new URL(req.target, api);
  } catch {
    url = null;
  }
  if (!url || url.origin !== new URL(api).origin || url.username || url.password || !ROOTS.some((r) => url.pathname.startsWith(r))) {
    throw new PosError('CONFLICT', 'Google a rendu une adresse refusée (autre serveur ou hors de l’API) : le jeton n’y est jamais envoyé.');
  }
  try {
    return await boundedFetch(
      outboundFetch,
      { method: req.method, url: url.toString(), headers: { accept: 'application/json', ...(req.headers ?? {}), authorization: `Bearer ${accessToken}` }, ...(req.body !== undefined ? { body: req.body } : {}) },
      { timeoutMs: req.long ? FILE_TIMEOUT_MS : TIMEOUT_MS, maxBytes: req.maxBytes ?? MAX_BYTES },
    );
  } catch (e) {
    const code = e instanceof TransportError && e.kind === 'network' ? e.code : null;
    if (isLinkRefusal(code)) throw new GoogleTransportFailure(`Google : ${linkCause(code)}.`, 'no');
    throw new GoogleTransportFailure(`Google n’a pas répondu${e instanceof TransportError ? ` : ${e.message}` : '.'}`, code !== null && NOT_SENT.has(code) ? 'no' : 'maybe');
  }
}

export function googleJson(res: BoundedResponse): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(res.body));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Erreur lisible d'une réponse de Google hors 2xx. */
export function googleProblem(res: BoundedResponse, what: string, secrets: readonly string[]): PosError {
  const error = (googleJson(res).error ?? {}) as Record<string, unknown>;
  const first = (Array.isArray(error.errors) ? (error.errors[0] ?? {}) : {}) as Record<string, unknown>;
  const reason = typeof first.reason === 'string' ? scrubSecrets(first.reason.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 80), secrets) : '';
  const detail = typeof error.message === 'string' ? scrubSecrets(error.message.replace(/[\r\n\t]+/g, ' ').slice(0, 300), secrets, { keyLike: true }).trim() : '';
  const tail = `${reason ? ` (${reason})` : ''}${detail ? ` : ${detail.replace(/\.$/, '')}` : ''}`;
  if (res.status === 429 || /RateLimitExceeded|quotaExceeded/i.test(reason)) return new PosError('CONFLICT', `${what} : Google limite les demandes, réessayez plus tard${tail}.`);
  if (reason === 'accessNotConfigured') return new PosError('FORBIDDEN', `${what} : cette API n’est pas activée dans le projet Google de votre organisation${tail}. Demandez-le à son administrateur.`);
  if (res.status === 403) return new PosError('FORBIDDEN', `${what} : Google a refusé${tail}. Un droit manque, ou l’administrateur de votre organisation n’a pas approuvé l’application.`);
  if (res.status === 404 || res.status === 410) return new PosError('NOT_FOUND', `${what} : introuvable chez Google${tail}.`);
  return new PosError('CONFLICT', `${what} : réponse ${res.status} de Google${tail}.`);
}
