/**
 * Transport HTTP borné, **unique** pour les fournisseurs d'assistants et les connecteurs réseau (WebDAV) — revue du
 * moment C du 2026-09-28, NOUVEAU-C-M-1 et CH-36. Le cœur n'appelle aucune entrée-sortie globale : la fonction
 * `fetch` est fournie par le module backend appelant (injection), ce fichier ne fait que borner l'échange.
 *
 * - un seul délai couvre **tout** l'échange : connexion, en-têtes **et corps** (un corps qui arrive trop lentement est
 *   interrompu) ;
 * - taille du corps bornée (lecture interrompue au-delà) ;
 * - redirections jamais suivies (`redirect: 'manual'`) : un secret ne part jamais vers une autre adresse ;
 * - erreurs classées (`network`, `timeout`, `too_large`) ; chaque module en tire son message.
 *
 * Ajout du lot transport-flux (REP-20261009-2100, comportement inchangé pour les appelants existants) : un corps
 * peut être envoyé en flux (`bodyStream` + `bodyLength`, `duplex: 'half'`) et une réponse reçue en flux (`sink`
 * appelée par morceau) — rien n'est jamais accumulé en mémoire sur ces chemins.
 */

export type TransportErrorKind = 'network' | 'timeout' | 'too_large' | 'cancelled';

export class TransportError extends Error {
  constructor(
    readonly kind: TransportErrorKind,
    message: string,
    /** Code système de la cause réseau, s'il est connu (ex. `ECONNREFUSED`). */
    readonly code: string | null = null,
  ) {
    super(message);
    this.name = 'TransportError';
  }
}

export interface BoundedRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string | Uint8Array | null | undefined;
  /**
   * Corps en flux (ajout du lot transport-flux, REP-20261009-2100) : octets lus morceau par morceau, jamais
   * accumulés ; envoyé avec `duplex: 'half'` et l'en-tête `content-length` de `bodyLength` quand elle est donnée.
   * Exclusif avec `body`.
   */
  bodyStream?: ReadableStream<Uint8Array>;
  /** Longueur annoncée du corps en flux (`content-length`). */
  bodyLength?: number;
  /**
   * Destination de la réponse en flux (même lot) : chaque morceau est remis à la fonction aussitôt lu — rien
   * n'est accumulé, `body` du résultat est alors vide ; la borne `maxBytes` reste appliquée.
   */
  sink?: (chunk: Uint8Array) => void | Promise<void>;
}

export interface BoundedResponse {
  status: number;
  headers: { get(name: string): string | null };
  body: Uint8Array;
}

export interface BoundedLimits {
  /** Délai de tout l'échange (en-têtes et corps), en millisecondes. */
  timeoutMs: number;
  /** Taille maximale du corps de la réponse, en octets. */
  maxBytes: number;
  /** Arrêt demandé par la personne (D-582) : l'échange est coupé tout de suite, erreur `cancelled`. */
  signal?: AbortSignal | undefined;
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string | Uint8Array | ReadableStream<Uint8Array>; redirect: 'manual'; signal: AbortSignal; timeoutMs?: number; duplex?: 'half' }) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  body: { getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }>; cancel(): Promise<void> } } | null;
}>;

export async function boundedFetch(fetchFn: FetchLike, req: BoundedRequest, limits: BoundedLimits): Promise<BoundedResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), limits.timeoutMs);
  const stop = () => controller.abort();
  if (limits.signal?.aborted) stop();
  limits.signal?.addEventListener('abort', stop, { once: true });
  const timeout = () => limits.signal?.aborted ? new TransportError('cancelled', 'Échange arrêté.') : new TransportError('timeout', `Aucune réponse complète dans le délai de ${Math.round(limits.timeoutMs / 1000)} s.`);
  try {
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      const headers = { ...req.headers };
      if (req.bodyStream !== undefined && req.bodyLength !== undefined && !Object.keys(headers).some((k) => k.toLowerCase() === 'content-length')) {
        headers['content-length'] = String(req.bodyLength);
      }
      res = await fetchFn(req.url, {
        method: req.method,
        headers,
        ...(req.body !== undefined && req.body !== null ? { body: req.body } : {}),
        ...(req.bodyStream !== undefined ? { body: req.bodyStream, duplex: 'half' as const } : {}),
        redirect: 'manual',
        signal: controller.signal,
        timeoutMs: limits.timeoutMs,
      });
    } catch (e) {
      const code = (e as { cause?: { code?: unknown } }).cause?.code;
      // Délai écoulé pendant la recherche du proxy (D-652, `util/proxy.ts`) : la demande n'est pas partie, l'appelant doit le savoir.
      const neverSent = typeof code === 'string' && code.startsWith('POS_PROXY_') && !limits.signal?.aborted;
      if (controller.signal.aborted && !neverSent) throw timeout();
      throw new TransportError('network', 'Serveur injoignable.', typeof code === 'string' ? code : null);
    }
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (reader) {
      for (;;) {
        let step: { done: boolean; value?: Uint8Array };
        try {
          step = await reader.read();
        } catch {
          if (controller.signal.aborted) throw timeout();
          throw new TransportError('network', 'Réponse interrompue.');
        }
        if (step.done) break;
        const value = step.value ?? new Uint8Array();
        total += value.byteLength;
        if (total > limits.maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw new TransportError('too_large', `Réponse trop volumineuse (plus de ${Math.round(limits.maxBytes / 1024 / 1024)} Mo).`);
        }
        if (req.sink) {
          try {
            await req.sink(value);
          } catch (e) {
            await reader.cancel().catch(() => undefined);
            throw e;
          }
        } else chunks.push(value);
      }
    }
    // Réponse remise à `sink` morceau par morceau : rien n'a été accumulé — jamais un tampon de la taille
    // du contenu alloué pour un corps vide (`Uint8Array(total)` peserait le contenu entier).
    const body = new Uint8Array(req.sink ? 0 : total);
    let at = 0;
    for (const c of chunks) {
      body.set(c, at);
      at += c.byteLength;
    }
    return { status: res.status, headers: res.headers, body };
  } finally {
    clearTimeout(timer);
    limits.signal?.removeEventListener('abort', stop);
  }
}

/**
 * Retire d'un message conservé (erreur, étape de test, historique) toute occurrence d'un secret **et tout fragment
 * reconnaissable** (revue du moment C, C3) : un fournisseur peut renvoyer une clé tronquée (« sk-abc…xyz »). Toujours
 * masqués : le secret entier ; tout mot qui contient un fragment de 6 caractères ou plus du secret ; tout mot masqué
 * par des « * », « … » ou « ... » qui en contient un fragment de 3 caractères. `keyLike` (texte venu d'un fournisseur) : tout mot
 * qui ressemble à une clé (20 caractères alphanumériques ou plus, ou suite masquée) est aussi retiré, sauf s'il est
 * exactement un mot permis (`allow` : nom d'un modèle). Un mot permis qui porte un secret connu reste masqué.
 */
export function scrubSecrets(text: string, secrets: readonly (string | null | undefined)[], opts: { keyLike?: boolean; allow?: readonly string[] } = {}): string {
  const known = secrets.filter((s): s is string => typeof s === 'string' && s.length >= 4);
  let out = text;
  for (const s of known) out = out.split(s).join('••••');
  const hasFragment = (word: string, size: number) => {
    for (const s of known) for (let i = 0; i + size <= word.length; i++) if (s.includes(word.slice(i, i + size))) return true;
    return false;
  };
  return out.replace(/[A-Za-z0-9_\-.:+/=*…]{3,}/g, (word) => {
    const masked = /\*{2,}|…|\.{2,}/.test(word);
    // Mot masqué « à l'allure de clé » : il contient aussi un tiret, un souligné ou un chiffre (« sk-...WxYz »), pas des
    // points de suspension d'une phrase (« Réessayez... »).
    const allowed = !masked && !!opts.allow?.some((a) => a === word || a === word.replace(/[.:]+$/, ''));
    if (opts.keyLike && !allowed && (/[A-Za-z0-9_-]{20,}/.test(word) || (masked && /[-_0-9]/.test(word) && /[A-Za-z0-9]{2,}/.test(word)))) return '••••';
    const parts = word.split(/[*…]+|\.{2,}/);
    if (parts.some((p) => hasFragment(p, 6))) return '••••';
    if (masked && parts.some((p) => hasFragment(p, 3))) return '••••';
    return word;
  });
}
