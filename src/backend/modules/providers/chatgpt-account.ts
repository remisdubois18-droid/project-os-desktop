/**
 * Connexion avec le compte ChatGPT de la personne (D-430) : « Sign in with ChatGPT », usage de l'abonnement ouvert par
 * OpenAI aux logiciels libres installés sur le poste (https://developers.openai.com/siwc/token-sharing-open-source,
 * lu le 17/12/2026). Usage compté dans les limites de l'abonnement Plus ou Pro.
 *
 * - Code d'autorisation avec PKCE (module générique `connectors/oauth.ts`), retour sur `http://127.0.0.1:<port>/auth/callback`,
 *   navigateur du système ouvert par le processus principal (confirmation « Ouvrir <hôte> ? »).
 * - Inscription dynamique : premier passage avec `client_id=dynamic_agent_client`, l'identifiant attribué revient avec
 *   le code et est gardé avec les jetons ; un identifiant d'hôte opaque (`urn:uuid:…`) est tiré une fois par poste.
 * - Jeton d'identité contrôlé (signature RS256 par la clé publiée, émetteur, destinataire, échéance, `nonce`) et droit
 *   `chatgpt.tokens.use.direct` exigé : sans lui, rien n'est gardé.
 * - Jetons dans le coffre du poste seulement (jamais dans l'espace, une sauvegarde, l'historique ni un message), liés à
 *   l'origine de l'API ; renouvelés avant l'échéance, un seul renouvellement à la fois ; `invalid_grant` : à reconnecter.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { TransportError, boundedFetch, scrubSecrets } from '../../../core/providers/transport';
import { isLinkRefusal, linkCause } from '../../util/link-refusal';
import { outboundFetch } from '../../util/outbound';
import { appIsPackaged } from '../../app/packaged';
import { OAuthError, refreshTokens, revokeToken, startAuthorization, type OAuthProvider, type OAuthTokens, type PendingAuthorization } from '../connectors/oauth';
import { openAuthorization, type OAuthBrowser } from '../connectors/oauth-browser';
import { IdTokenError, verifyIdToken } from './id-token';

export const CHATGPT_PROVIDER_ID = 'chatgpt-account';
export const CHATGPT_CONNECTION_LABEL = 'ChatGPT (mon compte)';
/** Nom de l'application montré par OpenAI à la personne lors de l'inscription. */
export const CHATGPT_AGENT_NAME = 'Project OS';
export const CHATGPT_REGISTRATION = 'dynamic_agent_client';
export const CHATGPT_SCOPES = ['openid', 'profile', 'email', 'offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'] as const;
const PLAN_SCOPE = 'chatgpt.tokens.use.direct';
/** Place au coffre de l'identifiant d'hôte du poste (une par poste, toutes connexions confondues). */
export const CHATGPT_HOST_SLOT = 'providers/chatgpt-host';
/** Codes publiés par OpenAI pour un renouvellement refusé définitivement (en plus de `invalid_grant`). */
const RECONNECT_CODES = ['invalid_refresh_token', 'token_expired', 'refresh_token_expired', 'refresh_token_invalidated', 'refresh_token_reused'] as const;
const REFRESH_MARGIN_MS = 2 * 60_000;

export const CHATGPT_NOT_CONNECTED = 'Connectez votre compte ChatGPT (bouton « Continuer avec ChatGPT ») : rien n’a été envoyé.';
export const CHATGPT_RECONNECT = 'La connexion à votre compte ChatGPT a expiré ou a été retirée : reconnectez-vous (bouton « Continuer avec ChatGPT »). Rien n’a été envoyé.';

/** Retrait non confirmé par OpenAI : le poste a tout effacé, la personne peut finir dans ChatGPT. */
export const CHATGPT_REVOKE_UNCONFIRMED = 'Compte déconnecté de ce poste. OpenAI n’a pas confirmé le retrait de l’accès : vous pouvez retirer Project OS dans les réglages de ChatGPT.';

export interface ChatGptEndpoints {
  issuer: string;
  authorize: string;
  token: string;
  jwks: string;
  /** Description publiée du service de connexion : l'adresse de retrait d'un jeton y est lue (D-580). */
  discovery: string;
  /** Ressource demandée (API de l'abonnement). */
  resource: string;
  /** Seule adresse d'envoi d'une connexion par compte ChatGPT (jamais l'adresse gardée dans l'espace). */
  api: string;
}

const OPENAI: ChatGptEndpoints = {
  issuer: 'https://auth.openai.com',
  authorize: 'https://auth.openai.com/api/accounts/authorize',
  token: 'https://auth.openai.com/api/accounts/oauth/token',
  jwks: 'https://auth.openai.com/.well-known/jwks.json',
  discovery: 'https://auth.openai.com/.well-known/openid-configuration',
  resource: 'https://api.openai.com/v1',
  api: 'https://api.openai.com/v1',
};

let testEndpoints: ChatGptEndpoints | null = null;
/** Essais seulement : service de connexion simulé. */
export function setChatGptEndpointsForTests(e: ChatGptEndpoints | null): void {
  testEndpoints = e;
}

/**
 * Points du service de connexion ; hors application installée seulement, `POS_CHATGPT_AUTH_BASE` désigne un service de
 * connexion simulé et `POS_CHATGPT_API_BASE` l'API simulée.
 */
export function chatGptEndpoints(): ChatGptEndpoints {
  if (testEndpoints) return testEndpoints;
  const packaged = appIsPackaged();
  const base = !packaged ? process.env.POS_CHATGPT_AUTH_BASE : undefined;
  const api = (!packaged ? process.env.POS_CHATGPT_API_BASE : undefined) || OPENAI.api;
  if (!base) return { ...OPENAI, api };
  const b = base.replace(/\/+$/, '');
  return { issuer: b, authorize: `${b}/api/accounts/authorize`, token: `${b}/api/accounts/oauth/token`, jwks: `${b}/.well-known/jwks.json`, discovery: `${b}/.well-known/openid-configuration`, resource: OPENAI.resource, api };
}

export interface ChatGptRecord {
  v: 1;
  kind: 'chatgpt-account';
  /** Origine de l'API pour laquelle les jetons ont été obtenus : jamais envoyés ailleurs. */
  apiOrigin: string;
  clientId: string;
  sub: string;
  /** Adresse du compte, pour l'affichage seulement. */
  account: string;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string;
}

export type ChatGptRead = { state: 'absent' } | { state: 'ok'; record: ChatGptRecord } | { state: 'reconnect' };

function parseRecord(stored: string): ChatGptRecord | null {
  try {
    const r = JSON.parse(stored) as Partial<ChatGptRecord>;
    if (!r || r.v !== 1 || r.kind !== 'chatgpt-account') return null;
    if (typeof r.apiOrigin !== 'string' || typeof r.clientId !== 'string' || typeof r.accessToken !== 'string' || typeof r.expiresAt !== 'string' || typeof r.sub !== 'string') return null;
    return { v: 1, kind: 'chatgpt-account', apiOrigin: r.apiOrigin, clientId: r.clientId, sub: r.sub, account: typeof r.account === 'string' ? r.account : '', accessToken: r.accessToken, refreshToken: typeof r.refreshToken === 'string' ? r.refreshToken : null, expiresAt: r.expiresAt };
  } catch {
    return null;
  }
}

/** Lecture liée à l'origine de l'API (un coffre verrouillé lève son erreur dédiée). */
export function readChatGptRecord(stored: string | null, apiOrigin: string | null): ChatGptRead {
  if (stored === null) return { state: 'absent' };
  const r = parseRecord(stored);
  if (!r || !apiOrigin || r.apiOrigin !== apiOrigin) return { state: 'reconnect' };
  return { state: 'ok', record: r };
}

/** Jetons d'une valeur du coffre (seulement pour les masquer dans un message), sinon `null` si ce n'est pas un compte. */
export function chatGptSecretsOf(stored: string | null): string[] | null {
  const r = stored === null ? null : parseRecord(stored);
  return r ? [r.accessToken, ...(r.refreshToken ? [r.refreshToken] : [])] : null;
}

/**
 * Accès étroit au coffre, fourni par le service des connexions (seul détenteur du coffre) : la valeur du compte d'une
 * connexion et l'identifiant d'hôte du poste, rien d'autre.
 */
export interface AccountVault {
  usable(): boolean;
  /** Valeur gardée pour la connexion, `null` si aucune ; lève si le coffre est verrouillé. */
  read(configId: string): string | null;
  write(configId: string, value: string): void;
  /** Vrai si une valeur était gardée. */
  remove(configId: string): boolean;
  readHost(): string | null;
  writeHost(value: string): void;
  /** Vrai si l'erreur dit que le coffre est verrouillé (à faire remonter telle quelle). */
  isLocked(e: unknown): boolean;
}

export interface ChatGptPending {
  authorizationUrl: string;
  expiresAt: string;
  opened: boolean;
}

interface Pending {
  flow: PendingAuthorization;
  nonce: string;
  opened: boolean;
}

/** Connexions ChatGPT d'un espace ouvert (mémoire de la session pour les connexions en cours). */
export class ChatGptAccounts {
  private readonly pending = new Map<string, Pending>();
  private readonly lastError = new Map<string, string>();
  private readonly refreshing = new Map<string, Promise<ChatGptRecord>>();

  constructor(
    private readonly vault: AccountVault,
    private readonly nowMs: () => number,
    private readonly browser: OAuthBrowser | null,
    /** Appelé après l'écriture des jetons (trace dans l'espace, avis de changement). */
    private readonly onConnected: (configId: string, account: string) => void,
  ) {}

  /** Identifiant d'hôte opaque, tiré une fois par poste et gardé au coffre. */
  private hostId(): string {
    const known = this.vault.readHost();
    if (known && /^urn:uuid:[0-9a-f-]{36}$/.test(known)) return known;
    const id = `urn:uuid:${randomUUID()}`;
    this.vault.writeHost(id);
    return id;
  }

  private provider(clientId: string, extra: Record<string, string>): OAuthProvider {
    const e = chatGptEndpoints();
    return {
      id: 'chatgpt',
      authorizationEndpoint: e.authorize,
      tokenEndpoint: e.token,
      revocationEndpoint: null,
      reconnectCodes: RECONNECT_CODES,
      clientId,
      scopes: CHATGPT_SCOPES,
      redirect: { host: '127.0.0.1', path: '/auth/callback' },
      responseMode: null,
      extraAuthParams: { resource: e.resource, ...extra },
      extraTokenParams: { resource: e.resource },
      refreshSendsScope: false,
      registration: { placeholder: CHATGPT_REGISTRATION },
    };
  }

  pendingOf(configId: string): ChatGptPending | null {
    const p = this.pending.get(configId);
    return p ? { authorizationUrl: p.flow.url, expiresAt: p.flow.expiresAt, opened: p.opened } : null;
  }

  lastErrorOf(configId: string): string | null {
    return this.lastError.get(configId) ?? null;
  }

  /** Compte connecté (adresse), sans jamais rendre un jeton ; `null` si aucun. */
  accountOf(configId: string, apiOrigin: string | null): string | null {
    try {
      const read = readChatGptRecord(this.vault.read(configId), apiOrigin);
      return read.state === 'ok' ? read.record.account || 'compte ChatGPT' : null;
    } catch {
      return null;
    }
  }

  /** Ouvre la connexion : écoute locale, adresse d'autorisation, navigateur du système. */
  async connect(configId: string, apiOrigin: string): Promise<ChatGptPending> {
    if (!this.vault.usable()) {
      throw new PosError('UNSUPPORTED', 'Le coffre à mots de passe de ce poste n’est pas utilisable : la connexion n’est pas ouverte, car les jetons ne sont jamais conservés en clair.', { vaultMissing: true });
    }
    let previous: ChatGptRead = { state: 'absent' };
    try {
      previous = readChatGptRecord(this.vault.read(configId), apiOrigin);
    } catch (e) {
      if (this.vault.isLocked(e)) throw e;
    }
    const hostId = this.hostId();
    const nonce = randomBytes(24).toString('base64url');
    // Reconnexion du même compte : identifiant attribué réutilisé ; sinon nouvelle inscription.
    const clientId = previous.state === 'ok' ? previous.record.clientId : CHATGPT_REGISTRATION;
    const extra: Record<string, string> = { ext_agent_host_id: hostId, nonce, ...(clientId === CHATGPT_REGISTRATION ? { agent_name_hint: CHATGPT_AGENT_NAME } : {}), ...(previous.state === 'ok' && previous.record.account ? { login_hint: previous.record.account } : {}) };
    const provider = this.provider(clientId, extra);
    this.pending.get(configId)?.flow.cancel();
    this.pending.delete(configId);
    this.lastError.delete(configId);
    let flow: PendingAuthorization;
    try {
      flow = await startAuthorization(provider, { now: this.nowMs });
    } catch (e) {
      throw new PosError('VALIDATION', errorMessages(e).join(' '));
    }
    this.pending.get(configId)?.flow.cancel();
    const entry: Pending = { flow, nonce, opened: false };
    this.pending.set(configId, entry);
    void flow.done.then(
      (tokens) => this.complete(configId, entry, tokens, apiOrigin),
      (e: unknown) => this.fail(configId, entry, e),
    );
    entry.opened = await openAuthorization(flow.url, [new URL(provider.authorizationEndpoint).host], this.browser);
    return this.pendingOf(configId)!;
  }

  cancel(configId: string): void {
    this.pending.get(configId)?.flow.cancel();
    this.pending.delete(configId);
  }

  /** Déconnexion : connexion en cours abandonnée, renouvellement oublié (il ne réécrira rien, `stillHolds`). */
  forget(configId: string): void {
    this.cancel(configId);
    this.refreshing.delete(configId);
    this.lastError.delete(configId);
  }

  /**
   * Déconnexion complète (D-580) : jetons effacés du poste **d'abord**, puis retrait demandé à OpenAI. Sans confirmation,
   * la personne est prévenue ; rien ne revient jamais au coffre. Rend vrai si un compte était gardé.
   */
  async disconnect(configId: string, onRemoved?: () => void): Promise<boolean> {
    let read: ChatGptRead = { state: 'absent' };
    try {
      const stored = this.vault.read(configId);
      const record = stored === null ? null : parseRecord(stored);
      if (record) read = { state: 'ok', record };
    } catch {
      /* coffre illisible : effacement tenté quand même, sans retrait chez OpenAI */
    }
    this.forget(configId);
    const removed = this.vault.remove(configId);
    if (removed) onRemoved?.();
    if (read.state !== 'ok') return removed;
    const { clientId, accessToken, refreshToken } = read.record;
    await this.discard(configId, clientId, accessToken, refreshToken);
    return removed;
  }

  /** Retrait de jetons que le poste ne garde pas ; sans confirmation, la personne est prévenue. */
  private async discard(configId: string, clientId: string, accessToken: string, refreshToken: string | null): Promise<void> {
    const revoked = await this.revoke(clientId, refreshToken ?? accessToken, refreshToken !== null);
    // Une connexion refaite pendant le retrait n'affiche pas l'avis de l'ancienne ; une cause déjà dite n'est pas remplacée.
    if (!revoked && !this.pending.has(configId) && !this.lastError.has(configId) && this.accountMissing(configId)) this.lastError.set(configId, CHATGPT_REVOKE_UNCONFIRMED);
  }

  private accountMissing(configId: string): boolean {
    try {
      return this.vault.read(configId) === null;
    } catch {
      return false;
    }
  }

  /** Retrait du jeton chez OpenAI ; l'adresse vient de sa description publiée, sur la même origine seulement. */
  private async revoke(clientId: string, token: string, isRefresh: boolean): Promise<boolean> {
    try {
      const e = chatGptEndpoints();
      const doc = (await fetchJson(e.discovery)) as { revocation_endpoint?: unknown } | null;
      const url = doc?.revocation_endpoint;
      if (typeof url !== 'string' || new URL(url).origin !== new URL(e.issuer).origin) return false;
      return await revokeToken({ ...this.provider(clientId, {}), revocationEndpoint: url }, token, isRefresh ? 'refresh_token' : undefined);
    } catch {
      return false;
    }
  }

  private fail(configId: string, entry: Pending, e: unknown): void {
    if (this.pending.get(configId) !== entry) return;
    this.pending.delete(configId);
    if (e instanceof OAuthError && e.kind === 'cancelled') return;
    this.lastError.set(configId, e instanceof OAuthError ? e.message : 'La connexion n’a pas abouti.');
  }

  private async complete(configId: string, entry: Pending, tokens: OAuthTokens, apiOrigin: string): Promise<void> {
    // Jetons reçus mais non gardés (connexion abandonnée, droit absent, identité refusée) : retirés aussi chez OpenAI, sauf si
    // un compte est encore connecté ici, dont l'accès pourrait être retiré avec eux.
    const drop = () => {
      if (tokens.clientId && this.accountMissing(configId)) void this.discard(configId, tokens.clientId, tokens.accessToken, tokens.refreshToken);
    };
    if (this.pending.get(configId) !== entry) return drop();
    const tokenTexts = [tokens.accessToken, tokens.refreshToken ?? '', tokens.idToken ?? ''];
    try {
      if (tokens.scopesReturned !== true || !tokens.scopes.includes(PLAN_SCOPE)) {
        throw new PosError('VALIDATION', 'Votre compte ChatGPT n’a pas accordé l’usage de l’abonnement à Project OS (offre Plus ou Pro attendue) : rien n’a été gardé. Recommencez en acceptant, ou utilisez une clé API OpenAI.');
      }
      if (!tokens.idToken || !tokens.clientId) throw new PosError('VALIDATION', 'Réponse incomplète du service de connexion (jeton d’identité absent) : rien n’a été gardé.');
      const e = chatGptEndpoints();
      const jwks = await fetchJson(e.jwks);
      const claims = verifyIdToken(tokens.idToken, { jwks, issuer: e.issuer, audience: tokens.clientId, nonce: entry.nonce, nowMs: this.nowMs() });
      if (this.pending.get(configId) !== entry) return drop();
      const record: ChatGptRecord = { v: 1, kind: 'chatgpt-account', apiOrigin, clientId: tokens.clientId, sub: claims.sub, account: claims.email ?? '', accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, expiresAt: tokens.expiresAt };
      this.refreshing.delete(configId);
      this.vault.write(configId, JSON.stringify(record));
      this.pending.delete(configId);
      try {
        this.onConnected(configId, record.account);
      } catch (err) {
        // L'espace n'a pas pris la connexion : les jetons ne restent pas au coffre.
        this.vault.remove(configId);
        throw err;
      }
    } catch (e) {
      if (this.pending.get(configId) === entry) this.pending.delete(configId);
      const msg = e instanceof IdTokenError ? `Connexion refusée : ${e.message} Rien n’a été gardé.` : errorMessages(e).join(' ');
      this.lastError.set(configId, scrubSecrets(msg.slice(0, 500), tokenTexts) || 'La connexion n’a pas abouti.');
      drop();
    }
  }

  /**
   * Jeton d'accès en vigueur pour un envoi ; renouvelé s'il échoit dans les 2 minutes, ou si `stale` (jeton que l'API
   * vient de refuser) est encore celui du coffre. Des appels simultanés partagent le même renouvellement.
   */
  async accessToken(configId: string, apiOrigin: string | null, stale: string | null = null): Promise<string> {
    const running = this.refreshing.get(configId);
    if (running) return (await running).accessToken;
    const read = readChatGptRecord(this.vault.read(configId), apiOrigin);
    if (read.state === 'absent') throw new PosError('VALIDATION', CHATGPT_NOT_CONNECTED);
    if (read.state === 'reconnect') throw new PosError('VALIDATION', CHATGPT_RECONNECT);
    const current = read.record;
    const fresh = Date.parse(current.expiresAt) - this.nowMs() > REFRESH_MARGIN_MS;
    if (stale === null ? fresh : current.accessToken !== stale) return current.accessToken;
    const renewal = this.renew(configId, current).finally(() => {
      if (this.refreshing.get(configId) === renewal) this.refreshing.delete(configId);
    });
    this.refreshing.set(configId, renewal);
    return (await renewal).accessToken;
  }

  /** Vrai si le coffre garde encore exactement `current` (ni déconnexion ni nouvelle connexion entre-temps). */
  private stillHolds(configId: string, current: ChatGptRecord): boolean {
    const now = readChatGptRecord(this.vault.read(configId), current.apiOrigin);
    return now.state === 'ok' && now.record.accessToken === current.accessToken && now.record.refreshToken === current.refreshToken;
  }

  private async renew(configId: string, current: ChatGptRecord): Promise<ChatGptRecord> {
    if (!current.refreshToken) {
      if (this.stillHolds(configId, current)) this.vault.remove(configId);
      throw new PosError('VALIDATION', CHATGPT_RECONNECT);
    }
    let t: OAuthTokens;
    try {
      t = await refreshTokens(this.provider(current.clientId, {}), current.refreshToken, { now: this.nowMs });
    } catch (e) {
      if (e instanceof OAuthError && e.kind === 'invalid_grant') {
        // Seulement si le coffre garde encore ce compte : une connexion faite entre-temps n'est jamais effacée.
        if (this.stillHolds(configId, current)) this.vault.remove(configId);
        throw new PosError('VALIDATION', CHATGPT_RECONNECT);
      }
      throw new PosError('CONFLICT', `${scrubSecrets(errorMessages(e).join(' '), [current.accessToken, current.refreshToken])} Rien n’a été envoyé.`);
    }
    const next: ChatGptRecord = { ...current, accessToken: t.accessToken, refreshToken: t.refreshToken, expiresAt: t.expiresAt };
    // Déconnexion ou nouvelle connexion pendant le renouvellement : rien n'est réécrit, la demande n'est pas envoyée.
    if (!this.stillHolds(configId, current)) {
      if (this.accountMissing(configId)) void this.discard(configId, current.clientId, t.accessToken, t.refreshToken);
      throw new PosError('VALIDATION', CHATGPT_NOT_CONNECTED);
    }
    // Rotation : le nouveau jeton est écrit au coffre avant d'être utilisé.
    this.vault.write(configId, JSON.stringify(next));
    return next;
  }
}

async function fetchJson(url: string): Promise<unknown> {
  try {
    const res = await boundedFetch(outboundFetch, { method: 'GET', url, headers: { accept: 'application/json' } }, { timeoutMs: 30_000, maxBytes: 256 * 1024 });
    if (res.status !== 200) throw new PosError('VALIDATION', `Clés de signature d’OpenAI illisibles (réponse ${res.status}) : rien n’a été gardé.`);
    return JSON.parse(new TextDecoder().decode(res.body)) as unknown;
  } catch (e) {
    if (e instanceof PosError) throw e;
    if (e instanceof TransportError) throw new PosError('VALIDATION', `Clés de signature d’OpenAI injoignables (${isLinkRefusal(e.code) ? linkCause(e.code) : e.message}) : rien n’a été gardé.`);
    throw new PosError('VALIDATION', 'Clés de signature d’OpenAI illisibles : rien n’a été gardé.');
  }
}
