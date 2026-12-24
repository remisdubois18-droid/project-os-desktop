/**
 * Connexion d'une messagerie de projet par un compte Google ou Microsoft (D-588) : autorisation dans le navigateur (`oauth.ts`,
 * PKCE), jetons au coffre du poste (`oauth-store.ts`), renouvellement. Les droits et les adresses sont dans
 * `core/connectors/mail/login.ts`.
 *
 * - L'espace garde le fournisseur, l'identifiant d'application et l'annuaire ; jamais un jeton, ni le secret de l'application.
 * - Les jetons sont liés à l'application, au service de connexion et aux serveurs de messagerie : lus pour d'autres, ils ne
 *   sont jamais rendus.
 * - Un renouvellement refusé (accord retiré, mot de passe changé) efface les jetons : la personne se reconnecte.
 */
import { mailLoginEndpoints, mailLoginScopes, type MailLogin } from '../../../../core/connectors/mail/login';
import type { MailLoginState, MailLoginSummary } from '../../../../core/contracts/api/connectors-canaux';
import { PosError, errorMessages } from '../../../../core/contracts/errors';
import { isVaultLockedError, type SecretStore } from '../../../app/secrets';
import { OAuthError, refreshTokens, revokeToken, startAuthorization, type OAuthProvider, type OAuthTokens, type PendingAuthorization } from '../oauth';
import { openAuthorization, type OAuthBrowser } from '../oauth-browser';
import { oauthSecretsOf, readOAuthRecord, writeOAuthRecord, type OAuthRecord } from '../oauth-store';

/** Compte à connecter, tel que la messagerie le lit dans sa ligne. */
export interface LoginTarget {
  id: string;
  login: MailLogin;
  /** Serveurs et identifiant auxquels les jetons sont liés. */
  origin: string;
  username: string;
  uses: { imap: boolean; smtp: boolean };
}

const NOT_CONNECTED = 'Cette messagerie n’est pas connectée : « Se connecter » dans « Connecteurs ». Rien n’a été lu ni envoyé.';
/** Marge avant l'échéance du jeton : un envoi ne commence pas avec un jeton qui expire. */
const MARGIN_MS = 120_000;
const tokenKey = (id: string) => `connectors/mail-${id}`;
const appKey = (id: string) => `connectors/mail-${id}-app`;

export class MailLogins {
  private readonly pending = new Map<string, { flow: PendingAuthorization; opened: boolean }>();
  private readonly lastError = new Map<string, string>();
  private readonly refreshing = new Map<string, Promise<OAuthRecord>>();

  constructor(
    private readonly secrets: SecretStore,
    private readonly browser: OAuthBrowser | null,
    private readonly now: () => number,
    /** Appelé quand l'état a changé hors d'une demande (retour du navigateur). */
    private readonly changed: (id: string, connected: boolean) => void,
  ) {}

  private provider(t: LoginTarget): OAuthProvider {
    const e = mailLoginEndpoints(t.login);
    const secret = this.appSecret(t.id);
    return {
      id: t.login.provider,
      authorizationEndpoint: e.authorization,
      tokenEndpoint: e.token,
      revocationEndpoint: e.revocation,
      clientId: t.login.clientId,
      scopes: mailLoginScopes(t.login.provider, t.uses),
      // Microsoft : `http://localhost` (port libre). Google : `http://127.0.0.1` pour une application de bureau.
      redirect: { host: t.login.provider === 'google' ? '127.0.0.1' : 'localhost', path: '' },
      ...(t.login.provider === 'microsoft' ? { extraAuthParams: { prompt: 'select_account' } } : { responseMode: null }),
      ...(secret ? { extraTokenParams: { client_secret: secret } } : {}),
    };
  }

  private appSecret(id: string): string | null {
    try {
      return this.secrets.get(appKey(id));
    } catch (e) {
      if (isVaultLockedError(e)) throw e;
      return null;
    }
  }

  private binding(t: LoginTarget) {
    return { apiOrigin: `${t.origin}|${t.username}`, tokenOrigin: new URL(mailLoginEndpoints(t.login).token).origin, clientId: t.login.clientId };
  }

  private read(t: LoginTarget): OAuthRecord | null {
    const r = readOAuthRecord(this.secrets, tokenKey(t.id), this.binding(t));
    return r.state === 'ok' ? r.record : null;
  }

  stateOf(t: LoginTarget): MailLoginState {
    if (this.pending.has(t.id)) return 'pending';
    try {
      return this.read(t) ? 'connected' : 'disconnected';
    } catch (e) {
      return isVaultLockedError(e) ? 'locked' : 'disconnected';
    }
  }

  summary(t: LoginTarget): MailLoginSummary {
    const p = this.pending.get(t.id);
    return {
      provider: t.login.provider,
      clientId: t.login.clientId,
      tenant: t.login.tenant,
      state: this.stateOf(t),
      pending: p ? { authorizationUrl: p.flow.url, expiresAt: p.flow.expiresAt, opened: p.opened } : null,
      lastError: this.lastError.get(t.id) ?? null,
    };
  }

  /** Secrets à masquer dans un message. */
  secretsOf(id: string): string[] {
    try {
      const app = this.secrets.get(appKey(id));
      return [...oauthSecretsOf(this.secrets.get(tokenKey(id))), ...(app ? [app] : [])];
    } catch {
      return [];
    }
  }

  async connect(t: LoginTarget, appSecret: string | undefined): Promise<void> {
    if (!this.secrets.available()) {
      throw new PosError('UNSUPPORTED', 'Le coffre à mots de passe de ce poste n’est pas utilisable : la connexion n’est pas ouverte, car les jetons ne sont jamais conservés en clair.', { vaultMissing: true });
    }
    // Coffre verrouillé : dit avant d'ouvrir le navigateur.
    if (appSecret) this.secrets.set(appKey(t.id), appSecret);
    else this.appSecret(t.id);
    this.cancel(t.id);
    this.lastError.delete(t.id);
    const provider = this.provider(t);
    let flow: PendingAuthorization;
    try {
      flow = await startAuthorization(provider, { now: this.now });
    } catch (e) {
      throw new PosError('VALIDATION', errorMessages(e).join(' '));
    }
    this.cancel(t.id);
    const entry = { flow, opened: false };
    this.pending.set(t.id, entry);
    void flow.done.then(
      (tokens) => this.complete(t, entry, tokens),
      (e: unknown) => this.fail(t.id, entry, e),
    );
    entry.opened = await openAuthorization(flow.url, [new URL(provider.authorizationEndpoint).host], this.browser);
  }

  private fail(id: string, entry: object, e: unknown): void {
    if (this.pending.get(id) !== entry) return;
    this.pending.delete(id);
    if (!(e instanceof OAuthError && e.kind === 'cancelled')) this.lastError.set(id, e instanceof OAuthError ? e.message : 'La connexion n’a pas abouti.');
    this.changed(id, false);
  }

  private complete(t: LoginTarget, entry: object, tokens: OAuthTokens): void {
    if (this.pending.get(t.id) !== entry) return;
    // Droit décoché par la personne sur la page de connexion (Google le permet) : dit, rien n'est gardé.
    const missing = mailLoginScopes(t.login.provider, t.uses).filter((s) => s !== 'offline_access' && !tokens.scopes.some((g) => g.toLowerCase() === s.toLowerCase()));
    if (tokens.scopesReturned && missing.length) return this.fail(t.id, entry, new OAuthError('denied', 'Le droit de lire et d’envoyer le courrier n’a pas été accordé : recommencez et acceptez-le.'));
    try {
      this.store(t, tokens);
    } catch (e) {
      return this.fail(t.id, entry, new OAuthError('protocol', isVaultLockedError(e) ? 'Le coffre à mots de passe est verrouillé : déverrouillez-le, puis reconnectez-vous.' : 'Les jetons n’ont pas pu être gardés dans le coffre du poste.'));
    }
    this.pending.delete(t.id);
    this.changed(t.id, true);
  }

  private store(t: LoginTarget, tokens: OAuthTokens): OAuthRecord {
    const record: OAuthRecord = { v: 2, kind: 'oauth2', ...this.binding(t), account: t.username, refreshToken: tokens.refreshToken, accessToken: tokens.accessToken, expiresAt: tokens.expiresAt, scopes: tokens.scopes };
    writeOAuthRecord(this.secrets, tokenKey(t.id), record);
    return record;
  }

  cancel(id: string): void {
    const p = this.pending.get(id);
    this.pending.delete(id);
    p?.flow.cancel();
  }

  /** Jetons effacés du poste, et retirés chez le fournisseur s'il le permet (un échec n'empêche pas l'effacement). */
  async disconnect(t: LoginTarget): Promise<void> {
    this.cancel(t.id);
    this.lastError.delete(t.id);
    const record = this.read(t);
    const provider = this.provider(t);
    this.secrets.delete(tokenKey(t.id));
    if (record) await revokeToken(provider, record.refreshToken ?? record.accessToken);
  }

  /** Effacement local seulement (compte retiré). */
  forget(id: string): void {
    this.cancel(id);
    this.secrets.delete(tokenKey(id));
    this.secrets.delete(appKey(id));
  }

  /** Jeton d'accès utilisable, renouvelé s'il expire. Une seule demande de renouvellement à la fois par compte. */
  async accessToken(t: LoginTarget): Promise<string> {
    const record = this.read(t);
    if (!record) throw new PosError('VALIDATION', NOT_CONNECTED);
    if (Date.parse(record.expiresAt) - MARGIN_MS > this.now()) return record.accessToken;
    let running = this.refreshing.get(t.id);
    if (!running) {
      running = this.renew(t, record).finally(() => this.refreshing.delete(t.id));
      this.refreshing.set(t.id, running);
    }
    return (await running).accessToken;
  }

  private async renew(t: LoginTarget, record: OAuthRecord): Promise<OAuthRecord> {
    /** Déconnecté ou reconnecté pendant l'attente : la réponse d'avant n'écrit rien. */
    const current = () => this.read(t)?.accessToken === record.accessToken;
    if (!record.refreshToken) {
      this.secrets.delete(tokenKey(t.id));
      throw new PosError('VALIDATION', NOT_CONNECTED);
    }
    let tokens: OAuthTokens;
    try {
      tokens = await refreshTokens(this.provider(t), record.refreshToken, { now: this.now });
    } catch (e) {
      if (e instanceof OAuthError && e.kind === 'invalid_grant') {
        if (current()) this.secrets.delete(tokenKey(t.id));
        this.lastError.set(t.id, 'Le fournisseur a mis fin à la connexion : reconnectez-vous.');
        throw new PosError('VALIDATION', NOT_CONNECTED);
      }
      throw new PosError('CONFLICT', `${errorMessages(e).join(' ')} Rien n’a été lu ni envoyé.`);
    }
    if (!current()) throw new PosError('VALIDATION', NOT_CONNECTED);
    return this.store(t, tokens);
  }

  dispose(): void {
    for (const id of [...this.pending.keys()]) this.cancel(id);
  }
}
