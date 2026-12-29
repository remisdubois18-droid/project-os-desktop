/**
 * OAuth 2.0 pour une application de bureau, **générique** (chantier CONN-M365 ; reprise de la tranche CF5 de la fiche
 * `connecteurs-familles`, §2.7 — décision technique du moment A du 2026-11-18 : réutilisable par d'autres fournisseurs).
 * Aucune dépendance : `node:crypto`, `node:http`, `fetch`.
 *
 * - **Code d'autorisation avec PKCE S256** (RFC 8252, RFC 7636) ; client public : aucun secret d'application.
 * - **Adresse de retour sur la boucle locale** : écoute sur 127.0.0.1 seulement, port libre choisi par le système ;
 *   un seul passage ; `state` (aléa de 32 octets, comparé en temps constant), `Host` et chemin contrôlés ; échéance de
 *   5 minutes ; une requête qui ne correspond pas est refusée **sans consommer** la connexion.
 * - **Navigateur du système** : ce module ne l'ouvre jamais ; il rend l'adresse d'autorisation, que l'appelant montre,
 *   puis remet à `oauth-browser.ts` (interface injectée).
 * - **Jamais de secret dans un message** : ni code, ni vérificateur, ni jeton ; la description rendue par le
 *   fournisseur est bornée et masquée (`scrubSecrets`).
 * - **Adresses** : https, ou http sur la boucle locale seulement (essais) ; redirections jamais suivies.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { checkEndpoint } from '../../../core/providers/endpoint';
import { TransportError, boundedFetch, scrubSecrets } from '../../../core/providers/transport';
import { isLinkRefusal, linkCause } from '../../util/link-refusal';
import { outboundFetch } from '../../util/outbound';

export interface OAuthProvider {
  /** Identifiant court du fournisseur (messages). */
  id: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  /** Point de révocation (RFC 7009), si le fournisseur en déclare un. */
  revocationEndpoint?: string | null;
  /** Codes d'erreur propres au fournisseur qui valent `invalid_grant` : la personne doit se reconnecter. */
  reconnectCodes?: readonly string[];
  /** Identifiant d'application saisi par l'organisation (jamais fourni par le produit). */
  clientId: string;
  scopes: readonly string[];
  /**
   * Adresse de retour : hôte écrit dans `redirect_uri` (`localhost` ou `127.0.0.1`, selon ce que le fournisseur
   * accepte de déclarer) et chemin fixe (`''` : aucun). L'écoute est toujours sur 127.0.0.1.
   */
  redirect: { host: 'localhost' | '127.0.0.1'; path: string };
  /** Paramètres propres au fournisseur ajoutés à l'adresse d'autorisation (jamais un secret). */
  extraAuthParams?: Readonly<Record<string, string>>;
  /** `response_mode` envoyé (défaut `query`) ; `null` : aucun (fournisseur qui ne le déclare pas). */
  responseMode?: string | null;
  /** Paramètres ajoutés à l'échange du code et au renouvellement (ex. `resource`, D-430). */
  extraTokenParams?: Readonly<Record<string, string>>;
  /** Le renouvellement renvoie `scope` (défaut) ; `false` : il l'omet (compte ChatGPT, D-430). */
  refreshSendsScope?: boolean;
  /**
   * Inscription dynamique (D-430, « Sign in with ChatGPT ») : quand `clientId` vaut `placeholder`, le retour du
   * navigateur porte l'identifiant attribué (`client_id`), exigé, qui sert à l'échange du code et est rendu.
   */
  registration?: { placeholder: string };
}

export interface OAuthTokens {
  accessToken: string;
  /** `null` : le fournisseur n'en a pas rendu (pas de renouvellement possible). */
  refreshToken: string | null;
  /** Échéance du jeton d'accès (ISO). */
  expiresAt: string;
  /** Fin annoncée de la connexion entière (ISO), au-delà de laquelle rien ne se renouvelle ; absente si le fournisseur ne la dit pas. */
  endsAt?: string | null;
  scopes: string[];
  /** Vrai si le fournisseur a renvoyé `scope` ; sinon `scopes` reprend les droits demandés (D-430). */
  scopesReturned?: boolean;
  /** Jeton d'identité OpenID rendu par le fournisseur (à contrôler par l'appelant), sinon `null`. */
  idToken?: string | null;
  /** Identifiant d'application employé pour l'échange (attribué par l'inscription dynamique le cas échéant). */
  clientId?: string;
}

export type OAuthErrorKind = 'denied' | 'expired' | 'cancelled' | 'invalid_grant' | 'protocol' | 'network';

export class OAuthError extends Error {
  constructor(
    readonly kind: OAuthErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'OAuthError';
  }
}

export interface OAuthDeps {
  /** Durée de l'attente du retour, en millisecondes (défaut : 5 minutes). */
  timeoutMs?: number;
  now?: () => number;
}

export const OAUTH_WAIT_MS = 5 * 60_000;
const TOKEN_TIMEOUT_MS = 30_000;
const TOKEN_MAX_BYTES = 256 * 1024;

const b64url = (b: Buffer) => b.toString('base64url');

/** Vérificateur PKCE (43 caractères, 256 bits d'aléa) et son défi S256. */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = b64url(randomBytes(32));
  return { verifier, challenge: b64url(createHash('sha256').update(verifier).digest()) };
}

/** Adresse d'autorisation complète (aucun secret : le vérificateur n'y figure jamais). */
export function authorizationUrl(p: OAuthProvider, x: { redirectUri: string; state: string; challenge: string }): string {
  const u = new URL(p.authorizationEndpoint);
  const params: Record<string, string> = {
    client_id: p.clientId,
    response_type: 'code',
    redirect_uri: x.redirectUri,
    ...(p.responseMode === null ? {} : { response_mode: p.responseMode ?? 'query' }),
    scope: p.scopes.join(' '),
    state: x.state,
    code_challenge: x.challenge,
    code_challenge_method: 'S256',
    ...(p.extraAuthParams ?? {}),
  };
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

/** https, ou http sur la boucle locale ; jamais d'identifiant dans l'adresse. */
function assertEndpoint(url: string, what: string): void {
  const c = checkEndpoint(url, false);
  if (!c.ok) throw new OAuthError('protocol', `${what} refusé avant tout envoi : ${c.problems.join(' ')}`);
}

/** Code d'erreur OAuth rendu par le fournisseur, réduit à des caractères sûrs. */
const safeCode = (v: unknown, secrets: readonly string[] = []) => (typeof v === 'string' ? scrubSecrets(v.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 60), secrets) : '');
/** Description rendue par le fournisseur : une ligne, bornée, sans rien qui ressemble à une clé ni aucun secret connu. */
function safeDescription(v: unknown, secrets: readonly string[]): string {
  if (typeof v !== 'string') return '';
  return scrubSecrets(v.replace(/[\r\n\t]+/g, ' ').slice(0, 300), secrets, { keyLike: true }).trim();
}

async function tokenRequest(p: OAuthProvider, form: Record<string, string>, secrets: readonly string[], now: () => number): Promise<OAuthTokens & { rotated: boolean }> {
  assertEndpoint(p.tokenEndpoint, 'Point de jetons');
  // Les paramètres propres au fournisseur ne remplacent jamais ceux du protocole (grant_type, client_id, code_verifier…).
  form = { ...(p.extraTokenParams ?? {}), ...form };
  // Un service peut répéter le secret de l'application dans son refus : masqué comme les autres.
  if (form.client_secret) secrets = [...secrets, form.client_secret];
  let res;
  try {
    res = await boundedFetch(
      outboundFetch,
      { method: 'POST', url: p.tokenEndpoint, headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: new URLSearchParams(form).toString() },
      { timeoutMs: TOKEN_TIMEOUT_MS, maxBytes: TOKEN_MAX_BYTES },
    );
  } catch (e) {
    if (e instanceof TransportError && isLinkRefusal(e.code)) throw new OAuthError('network', `Service de connexion : ${linkCause(e.code)}.`);
    if (e instanceof TransportError) throw new OAuthError('network', `Le service de connexion n’a pas répondu : ${e.message}`);
    throw new OAuthError('network', 'Le service de connexion n’a pas répondu.');
  }
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(res.body));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  } catch {
    body = {};
  }
  if (res.status < 200 || res.status > 299) {
    // Certains services rendent `error: { code }` au lieu du code seul.
    const nested = body.error && typeof body.error === 'object' ? (body.error as { code?: unknown }).code : body.error;
    const code = safeCode(nested, secrets) || `réponse ${res.status}`;
    const description = safeDescription(body.error_description, secrets);
    throw new OAuthError(code === 'invalid_grant' || p.reconnectCodes?.includes(code) ? 'invalid_grant' : 'protocol', `Le service de connexion a refusé la demande (${code})${description ? ` : ${description}` : ''}.`);
  }
  const access = body.access_token;
  const type = body.token_type;
  const expires = Number(body.expires_in);
  if (typeof access !== 'string' || access.length < 8 || typeof type !== 'string' || type.toLowerCase() !== 'bearer' || !Number.isFinite(expires) || expires <= 0) {
    throw new OAuthError('protocol', 'Réponse inattendue du service de connexion (jeton d’accès de type « Bearer » et durée attendus) : rien n’a été conservé.');
  }
  const refresh = typeof body.refresh_token === 'string' && body.refresh_token.length >= 8 ? body.refresh_token : null;
  const scopesReturned = typeof body.scope === 'string' && !!body.scope.trim();
  const granted = scopesReturned ? (body.scope as string).trim().split(/\s+/).slice(0, 100) : [...p.scopes];
  const ends = Number(body.refresh_token_expires_in);
  // Dix ans : au-delà, ce n'est pas une fin.
  const endsAt = Number.isFinite(ends) && ends > 0 && ends < 10 * 366 * 86_400 ? new Date(now() + ends * 1000).toISOString() : null;
  const idToken = typeof body.id_token === 'string' && body.id_token.length >= 8 ? body.id_token : null;
  return { accessToken: access, refreshToken: refresh, expiresAt: new Date(now() + Math.min(expires, 24 * 3600) * 1000).toISOString(), endsAt, scopes: granted, scopesReturned, rotated: refresh !== null, idToken, clientId: form.client_id ?? p.clientId };
}

export interface PendingAuthorization {
  /** Adresse à ouvrir dans le navigateur du système. */
  url: string;
  redirectUri: string;
  expiresAt: string;
  /** Jetons obtenus, ou `OAuthError` (refus, échéance, annulation, échange refusé). */
  done: Promise<OAuthTokens>;
  cancel(): void;
}

const PAGE = (title: string, text: string) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1><p>${text}</p></body></html>`;

function reply(res: ServerResponse, status: number, title: string, text: string): void {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'content-security-policy': "default-src 'none'",
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    connection: 'close',
  });
  res.end(PAGE(title, text));
}

function sameText(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')];
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Ouvre l'écoute locale et prépare l'adresse d'autorisation. Rien n'est envoyé au fournisseur ici : la première
 * requête est celle du navigateur de la personne.
 */
export async function startAuthorization(p: OAuthProvider, deps: OAuthDeps = {}): Promise<PendingAuthorization> {
  assertEndpoint(p.authorizationEndpoint, 'Point d’autorisation');
  assertEndpoint(p.tokenEndpoint, 'Point de jetons');
  const now = deps.now ?? Date.now;
  const waitMs = deps.timeoutMs ?? OAUTH_WAIT_MS;
  const { verifier, challenge } = pkcePair();
  const state = b64url(randomBytes(32));
  const path = p.redirect.path || '/';
  const server: Server = createServer();
  // Limite connue (relance 1 de CONN-M365) : écoute sur `127.0.0.1` seulement, pas sur `::1`. Un navigateur qui ne joindrait
  // `localhost` que par `::1` reçoit « connexion refusée » (rien ne fuit ; la connexion échoit et se recommence). Une seconde
  // écoute sur `::1` au même port n'est pas écrite ici : elle n'a pas pu être essayée (pas d'IPv6 sur le poste d'essai).
  const port = await new Promise<number>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
  }).catch(() => {
    throw new OAuthError('protocol', 'Impossible d’ouvrir l’adresse de retour locale sur ce poste.');
  });
  // L'écoute ne retient jamais le processus.
  server.unref();
  const redirectUri = `http://${p.redirect.host}:${port}${p.redirect.path}`;
  const hosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);

  let settled = false;
  let consumed = false;
  let resolveDone!: (t: OAuthTokens) => void;
  let rejectDone!: (e: OAuthError) => void;
  const done = new Promise<OAuthTokens>((resolve, reject) => {
    resolveDone = resolve;
    rejectDone = reject;
  });
  const close = () => {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
  };
  const finish = (result: OAuthTokens | OAuthError) => {
    if (settled) return;
    settled = true;
    // Laisse partir la page de retour avant de fermer l'écoute.
    setImmediate(close);
    if (result instanceof OAuthError) rejectDone(result);
    else resolveDone(result);
  };
  const timer = setTimeout(() => finish(new OAuthError('expired', 'La connexion n’a pas été terminée dans le délai de 5 minutes : recommencez.')), waitMs);
  timer.unref();

  server.on('request', (req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      let u: URL;
      try {
        u = new URL(req.url ?? '/', 'http://x');
      } catch {
        return reply(res, 400, 'Demande refusée', 'Adresse illisible.');
      }
      if (!hosts.has(String(req.headers.host ?? '').toLowerCase())) return reply(res, 400, 'Demande refusée', 'Cette adresse ne répond qu’au navigateur de ce poste.');
      if (u.pathname !== path) return reply(res, 404, 'Introuvable', 'Rien à cette adresse.');
      if (req.method !== 'GET') return reply(res, 405, 'Demande refusée', 'Méthode refusée.');
      if (consumed || settled) return reply(res, 410, 'Connexion déjà traitée', 'Cette connexion a déjà été traitée : retournez dans Project OS.');
      if (!sameText(u.searchParams.get('state') ?? '', state)) return reply(res, 400, 'Demande refusée', 'Cette réponse ne correspond pas à la connexion en cours.');
      // Un seul passage : toute autre requête est désormais refusée.
      consumed = true;
      const failed = (e: OAuthError) => {
        reply(res, 200, 'La connexion n’a pas abouti', 'Retournez dans Project OS : la cause y est indiquée. Vous pouvez fermer cette fenêtre.');
        finish(e);
      };
      const error = u.searchParams.get('error');
      const code = u.searchParams.get('code');
      if (error || !code) {
        const description = safeDescription(u.searchParams.get('error_description'), [verifier, state]);
        return failed(new OAuthError(error ? 'denied' : 'protocol', error ? `La connexion a été refusée (${safeCode(error, [verifier, state])})${description ? ` : ${description}` : ''}.` : 'Réponse sans code d’autorisation.'));
      }
      // Inscription dynamique : l'identifiant attribué revient avec le code ; sans lui, l'inscription n'a pas abouti.
      let clientId = p.clientId;
      if (p.registration && p.clientId === p.registration.placeholder) {
        const issued = (u.searchParams.get('client_id') ?? '').trim();
        if (!/^[A-Za-z0-9_.:-]{4,200}$/.test(issued) || issued === p.registration.placeholder) return failed(new OAuthError('protocol', 'Inscription de Project OS non terminée par le service de connexion (identifiant d’application absent) : recommencez.'));
        clientId = issued;
      }
      try {
        const t = await tokenRequest({ ...p, clientId }, { grant_type: 'authorization_code', client_id: clientId, code, redirect_uri: redirectUri, code_verifier: verifier }, [code, verifier, state], now);
        reply(res, 200, 'Connexion réussie', 'Retournez dans Project OS. Vous pouvez fermer cette fenêtre.');
        finish({ accessToken: t.accessToken, refreshToken: t.refreshToken, expiresAt: t.expiresAt, endsAt: t.endsAt ?? null, scopes: t.scopes, scopesReturned: t.scopesReturned, idToken: t.idToken ?? null, clientId });
      } catch (e) {
        failed(e instanceof OAuthError ? e : new OAuthError('protocol', 'Échange du code refusé.'));
      }
    })().catch(() => res.destroy());
  });

  return {
    url: authorizationUrl(p, { redirectUri, state, challenge }),
    redirectUri,
    expiresAt: new Date(now() + waitMs).toISOString(),
    done,
    cancel: () => finish(new OAuthError('cancelled', 'Connexion annulée.')),
  };
}

/**
 * Renouvellement. Le jeton de rafraîchissement rendu remplace l'ancien (rotation) ; s'il n'y en a pas, l'ancien reste
 * valable (RFC 6749 §6). `invalid_grant` : reconnexion nécessaire.
 */
export async function refreshTokens(p: OAuthProvider, refreshToken: string, deps: OAuthDeps = {}): Promise<OAuthTokens> {
  const t = await tokenRequest(p, { grant_type: 'refresh_token', client_id: p.clientId, refresh_token: refreshToken, ...(p.refreshSendsScope === false ? {} : { scope: p.scopes.join(' ') }) }, [refreshToken], deps.now ?? Date.now);
  return { accessToken: t.accessToken, refreshToken: t.refreshToken ?? refreshToken, expiresAt: t.expiresAt, endsAt: t.endsAt ?? null, scopes: t.scopes, idToken: t.idToken ?? null, clientId: p.clientId };
}

/** Révocation (RFC 7009) : `false` si le fournisseur n'en déclare pas ; un échec n'empêche jamais l'effacement local. */
export async function revokeToken(p: OAuthProvider, token: string, hint?: 'refresh_token'): Promise<boolean> {
  if (!p.revocationEndpoint) return false;
  assertEndpoint(p.revocationEndpoint, 'Point de révocation');
  try {
    const res = await boundedFetch(
      outboundFetch,
      { method: 'POST', url: p.revocationEndpoint, headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token, ...(hint ? { token_type_hint: hint } : {}), client_id: p.clientId }).toString() },
      { timeoutMs: TOKEN_TIMEOUT_MS, maxBytes: TOKEN_MAX_BYTES },
    );
    return res.status >= 200 && res.status <= 299;
  } catch {
    return false;
  }
}
