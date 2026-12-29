/**
 * Connexion d'une messagerie de projet par un compte Google ou Microsoft (D-588), sur le circuit commun de
 * `login-keeper.ts`. Les droits et les adresses sont dans `core/connectors/mail/login.ts`.
 *
 * - L'espace garde le fournisseur, l'identifiant d'application et l'annuaire ; jamais un jeton, ni le secret de l'application.
 * - Les jetons sont liés à l'application, au service de connexion et aux serveurs de messagerie : lus pour d'autres, ils ne
 *   sont jamais rendus.
 */
import { PosError } from '../../../../core/contracts/errors';
import { mailLoginEndpoints, mailLoginScopes, type MailLogin } from '../../../../core/connectors/mail/login';
import { bindSecret, rawSecret, readBoundSecret, SECRET_OTHER_ADDRESS } from '../../../../core/providers/secret-binding';
import type { MailLoginSummary } from '../../../../core/contracts/api/connectors-canaux';
import { isVaultLockedError } from '../../../app/secrets';
import { LoginKeeper } from '../login-keeper';
import type { OAuthProvider, OAuthTokens } from '../oauth';
import type { OAuthBrowser } from '../oauth-browser';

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
const appKey = (id: string) => `connectors/mail-${id}-app`;
const appOrigin = (t: LoginTarget) => new URL(mailLoginEndpoints(t.login).token).origin;

export class MailLogins extends LoginKeeper<LoginTarget> {
  protected readonly notConnected = NOT_CONNECTED;
  protected tokenKey = (id: string) => `connectors/mail-${id}`;
  protected accountName = (t: LoginTarget) => t.username;

  protected provider(t: LoginTarget): OAuthProvider {
    const e = mailLoginEndpoints(t.login);
    const secret = this.appSecret(t);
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

  /** Secret de l'application, rendu seulement pour le service et l'application pour lesquels il a été saisi (D-651). */
  private appSecret(t: LoginTarget): string | null {
    let stored: string | null;
    try {
      stored = this.secrets.get(appKey(t.id));
    } catch (e) {
      if (isVaultLockedError(e)) throw e;
      return null;
    }
    const app = readBoundSecret(stored, appOrigin(t), t.login.clientId);
    if (app.state === 'other-address') throw new PosError('VALIDATION', SECRET_OTHER_ADDRESS);
    return app.secret;
  }

  protected binding(t: LoginTarget) {
    return { apiOrigin: `${t.origin}|${t.username}`, tokenOrigin: appOrigin(t), clientId: t.login.clientId };
  }

  /** Droit décoché par la personne sur la page de connexion (Google le permet). */
  protected missingRight(t: LoginTarget, tokens: OAuthTokens): string | null {
    const missing = mailLoginScopes(t.login.provider, t.uses).filter((s) => s !== 'offline_access' && !tokens.scopes.some((g) => g.toLowerCase() === s.toLowerCase()));
    return tokens.scopesReturned && missing.length ? 'Le droit de lire et d’envoyer le courrier n’a pas été accordé : recommencez et acceptez-le.' : null;
  }

  summary(t: LoginTarget): MailLoginSummary {
    return {
      provider: t.login.provider,
      clientId: t.login.clientId,
      tenant: t.login.tenant,
      state: this.stateOf(t),
      pending: this.pendingOf(t.id),
      lastError: this.lastError.get(t.id) ?? null,
      endsAt: this.endOf(t),
    };
  }

  override secretsOf(id: string): string[] {
    try {
      const app = rawSecret(this.secrets.get(appKey(id)));
      return [...super.secretsOf(id), ...(app ? [app] : [])];
    } catch {
      return super.secretsOf(id);
    }
  }

  override async connect(t: LoginTarget, browser: OAuthBrowser | null, appSecret?: string): Promise<void> {
    if (appSecret && this.secrets.available()) this.secrets.set(appKey(t.id), bindSecret(appSecret, appOrigin(t), t.login.clientId));
    await super.connect(t, browser);
  }

  override forget(id: string): void {
    super.forget(id);
    this.secrets.delete(appKey(id));
  }
}
