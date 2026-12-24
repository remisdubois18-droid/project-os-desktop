/**
 * Renvoi vers l'outil (D-589) — une requête et son issue. Le texte de l'outil n'est jamais repris. Une **écriture** qui a pu
 * partir sans réponse sûre (délai, coupure, réponse trop grosse, erreur 5xx) est d'issue inconnue : elle n'est jamais rejouée
 * (`exchangeTyped` ne reprend que des lectures). Une redirection n'est jamais suivie.
 */
import type { RemoteConfig } from '../../../../core/contracts/api/connectors';
import type { RestSourceDescriptor } from '../../../../core/connectors/descriptor';
import { quotaOf } from '../../../../core/connectors/rate-limit';
import { requestUrl, type ToolRequest } from '../../../../core/connectors/writeback';
import { certificateCause } from '../../../util/certificate';
import { exchangeTyped } from '../remote';

/** Taille maximale d'une réponse : un enregistrement ou une liste de choix. */
const MAX_BYTES = 5 * 1024 * 1024;

export interface ToolAccess {
  tool: string;
  remote: RemoteConfig;
  secret: string | null;
  descriptor: RestSourceDescriptor;
}
export type ToolAnswer =
  | { kind: 'ok'; body: unknown }
  /** Refusé par l'outil : rien n'est enregistré par lui. `stop` : les requêtes suivantes seraient refusées aussi. */
  | { kind: 'refused'; cause: string; stop: boolean; status: number }
  /** Jamais partie. */
  | { kind: 'not_sent'; cause: string; stop: true }
  | { kind: 'unknown'; cause: string; stop: true };

function refusal(tool: string, status: number, write: boolean): { cause: string; stop: boolean } {
  const right = write ? 'ce changement n’est pas permis à la connexion' : 'cette lecture n’est pas permise à la connexion';
  if (status === 401) return { cause: `${tool} refuse le jeton (401) : vérifiez-le, avec les droits demandés pour le renvoi.`, stop: true };
  if (status === 403) return { cause: `${tool} refuse l’accès (403) : ${right}. Vérifiez le jeton et les accès donnés dans ${tool}.`, stop: false };
  if (status === 404 || status === 410) return { cause: `Introuvable dans ${tool} (${status}) : supprimé, déplacé, ou invisible pour ce compte.`, stop: false };
  if (status === 409 || status === 412) return { cause: `${tool} signale un changement fait entre-temps (${status}) : préparez de nouveau le renvoi.`, stop: false };
  if (status === 400 || status === 422) return { cause: `${tool} n’accepte pas cette valeur ou ce changement (${status}).`, stop: false };
  if (status >= 300 && status < 400) return { cause: `${tool} répond par une redirection (${status}), jamais suivie : l’enregistrement a pu être déplacé.`, stop: false };
  return { cause: `Réponse inattendue de ${tool} (${status}).`, stop: false };
}

export async function askTool(a: ToolAccess, r: ToolRequest): Promise<ToolAnswer> {
  const write = r.method !== 'GET';
  const url = requestUrl(a.remote.url, r);
  if (url === null) return { kind: 'not_sent', cause: 'Adresse refusée : un paramètre de la connexion est vide ou invalide.', stop: true };
  const headers = { accept: 'application/json', ...Object.fromEntries(Object.entries(a.descriptor.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])), ...(r.body === undefined ? {} : { 'content-type': r.contentType ?? 'application/json' }) };
  const got = await exchangeTyped(a.remote, a.secret, r.method, headers, r.body === undefined ? undefined : JSON.stringify(r.body), url, { maxBytes: MAX_BYTES, tokenHeader: a.descriptor.tokenHeader });
  if (!got.ok) {
    if (got.failure.kind === 'certificate') return { kind: 'not_sent', cause: `${a.tool} : ${certificateCause(got.failure.code)}. Voyez avec votre service informatique.`, stop: true };
    if (got.failure.sent === 'no') return { kind: 'not_sent', cause: got.failure.kind === 'refused-url' ? 'Adresse hors de l’outil configuré : rien n’est envoyé.' : `${a.tool} est injoignable : vérifiez l’adresse et le réseau.`, stop: true };
    const what = got.failure.kind === 'timeout' ? 'n’a pas répondu à temps' : got.failure.kind === 'too-large' ? 'a rendu une réponse trop grosse' : 'a coupé la connexion';
    return write ? { kind: 'unknown', cause: `${a.tool} ${what} : on ne sait pas si l’envoi est arrivé.`, stop: true } : { kind: 'not_sent', cause: `${a.tool} ${what}.`, stop: true };
  }
  const { status, body, headers: answered } = got.response;
  const quota = quotaOf(status, answered, Date.now());
  if (quota.limited) {
    const wait = quota.retryAfterMs ?? quota.resetMs;
    return { kind: 'not_sent', cause: `${a.tool} demande d’attendre avant de continuer${wait === null ? '' : ` (${Math.max(1, Math.ceil(wait / 1000))} s)`} : limite de requêtes atteinte.`, stop: true };
  }
  if (status >= 500) return write ? { kind: 'unknown', cause: `${a.tool} a répondu par une erreur (${status}) : on ne sait pas si l’envoi a été enregistré.`, stop: true } : { kind: 'refused', cause: `${a.tool} a répondu par une erreur (${status}).`, stop: true, status };
  if (status < 200 || status >= 300) return { kind: 'refused', status, ...refusal(a.tool, status, write) };
  if (status === 204 || body.length === 0) return { kind: 'ok', body: null };
  try {
    return { kind: 'ok', body: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)) as unknown };
  } catch {
    // Écriture acceptée, corps illisible : la relecture dira ce qui a été enregistré.
    return write ? { kind: 'ok', body: null } : { kind: 'refused', cause: `Réponse illisible de ${a.tool}.`, stop: true, status };
  }
}
