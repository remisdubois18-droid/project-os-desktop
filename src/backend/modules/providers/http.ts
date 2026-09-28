/**
 * Transport HTTP des fournisseurs : un seul appel, délai maximal, taille de réponse bornée, redirections jamais
 * suivies (une clé ne part jamais vers une autre adresse), erreurs classées et lisibles, jamais de secret dans un
 * message. Appelé seulement sur action explicite de l'utilisateur (test, liste des modèles, envoi).
 */
import { AssistantError, type HttpRequestSpec } from '../../../core/providers';

/** Taille maximale d'une réponse lue (octets). */
export const PROVIDER_MAX_RESPONSE_BYTES = 4 * 1024 * 1024;

export interface HttpResult {
  status: number;
  text: string;
}

async function readCapped(res: Response, max: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      throw new AssistantError('too_large', `Réponse du fournisseur trop volumineuse (plus de ${Math.round(max / 1024 / 1024)} Mo) : rien n’a été créé.`);
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

export async function sendHttp(spec: HttpRequestSpec, timeoutMs: number, maxBytes = PROVIDER_MAX_RESPONSE_BYTES): Promise<HttpResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetch(spec.url, { method: spec.method, headers: spec.headers, body: spec.body, redirect: 'manual', signal: controller.signal });
    } catch (e) {
      if (controller.signal.aborted) throw new AssistantError('timeout', `Aucune réponse du fournisseur dans le délai de ${Math.round(timeoutMs / 1000)} s : rien n’a été créé. Réessayez, ou augmentez le délai dans le réglage.`);
      const cause = (e as { cause?: { code?: string } }).cause?.code;
      throw new AssistantError('network', `Fournisseur injoignable${cause ? ` (${cause})` : ''} : vérifiez l’adresse et la connexion réseau. Rien n’a été créé.`);
    }
    const text = await readCapped(res, maxBytes).catch((e: unknown) => {
      if (e instanceof AssistantError) throw e;
      if (controller.signal.aborted) throw new AssistantError('timeout', `Réponse du fournisseur interrompue par le délai de ${Math.round(timeoutMs / 1000)} s : rien n’a été créé.`);
      throw new AssistantError('network', 'Réponse du fournisseur interrompue : rien n’a été créé.');
    });
    return { status: res.status, text };
  } finally {
    clearTimeout(timer);
  }
}
