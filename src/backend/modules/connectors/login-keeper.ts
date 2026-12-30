/**
 * Connexion par la page d'un service, dans le navigateur (D-588, D-585) : ce que partagent la messagerie d'un projet
 * (`mail/login.ts`) et un outil lu par son API (`tool-login.ts`). Autorisation (`oauth.ts`, PKCE), jetons au coffre du poste
 * (`oauth-store.ts`), renouvellement.
 *
 * - Les jetons ne sont rendus que pour l'application et les adresses pour lesquelles ils ont été obtenus.
 * - Un renouvellement refusé (accord retiré, mot de passe changé) efface les jetons : la personne se reconnecte.
 */
import type { LoginState, PendingLogin } from '../../../core/contracts/api/connectors-login';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { isVaultLockedError, type SecretStore } from '../../app/secrets';
import { OAuthError, refreshTokens, revokeToken, startAuthorization, type OAuthProvider, type OAuthTokens, type PendingAuthorization } from './oauth';
import { openAuthorization, type OAuthBrowser } from './oauth-browser';
import { oauthSecretsOf, readOAuthRecord, writeOAuthRecord, type OAuthBinding, type OAuthRecord } from './oauth-store';

/** Marge avant l'échéance du jeton : un échange ne commence pas avec un jeton qui expire. */
const MARGIN_MS = 120_000;

/**
 * `T` : compte ou connexion à relier, avec son identifiant. Chaque usage dit ses clés de coffre, son service de connexion,
 * à quoi les jetons sont liés, et ses phrases.
 */
export abstract class LoginKeeper<T extends { id: string }> {
  protected readonly pending = new Map<string, { flow: PendingAuthorization; opened: boolean }>();
  protected readonly lastError = new Map<string, string>();
  private readonly refreshing = new Map<string, Promise<OAuthRecord>>();

  constructor(
    protected readonly secrets: SecretStore,
    private readonly now: () => number,
    /** Appelé quand l'état a changé hors d'une demande (retour du navigateur). */
    private readonly changed: (id: string, connected: boolean) => void,
  ) {}

  /** Clé des jetons au coffre. */
  protected abstract tokenKey(id: string): string;
  protected abstract provider(t: T): OAuthProvider;
  protected abstract binding(t: T): OAuthBinding;
  protected abstract accountName(t: T): string;
  /** Phrase dite quand rien n'est relié. */
  protected abstract readonly notConnected: string;
  /** Droits demandés et non accordés : phrase à dire, sinon `null`. */
  protected abstract missingRight(t: T, tokens: OAuthTokens): string | null;

  private read(t: T): OAuthRecord | null {
    const r = readOAuthRecord(this.secrets, this.tokenKey(t.id), this.binding(t));
    return r.state === 'ok' ? r.record : null;
  }

  /** Connexion ouverte dans le navigateur, telle que l'écran la montre. */
  protected pendingOf(id: string): PendingLogin | null {
    const p = this.pending.get(id);
    return p ? { authorizationUrl: p.flow.url, expiresAt: p.flow.expiresAt, opened: p.opened } : null;
  }

  stateOf(t: T): LoginState {
    if (this.pending.has(t.id)) return 'pending';
    try {
      return this.read(t) ? 'connected' : 'disconnected';
    } catch (e) {
      return isVaultLockedError(e) ? 'locked' : 'disconnected';
    }
  }

  /** Fin annoncée de la connexion ; `null` : inconnue, ou coffre fermé. */
  endOf(t: T): string | null {
    try {
      return this.read(t)?.endsAt ?? null;
    } catch {
      return null;
    }
  }

  /** Secrets à masquer dans un message. */
  secretsOf(id: string): string[] {
    try {
      return oauthSecretsOf(this.secrets.get(this.tokenKey(id)));
    } catch {
      return [];
    }
  }

  async connect(t: T, browser: OAuthBrowser | null): Promise<void> {
    if (!this.secrets.available()) {
      throw new PosError('UNSUPPORTED', 'Le coffre à mots de passe de ce poste n’est pas utilisable : la connexion n’est pas ouverte, car les jetons ne sont jamais conservés en clair.', { vaultMissing: true });
    }
    // Un coffre verrouillé lève ici son erreur dédiée, avant d'ouvrir quoi que ce soit.
    const provider = this.provider(t);
    this.cancel(t.id);
    this.lastError.delete(t.id);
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
    entry.opened = await openAuthorization(flow.url, [new URL(provider.authorizationEndpoint).host], browser);
  }

  private fail(id: string, entry: object, e: unknown): void {
    if (this.pending.get(id) !== entry) return;
    this.pending.delete(id);
    if (!(e instanceof OAuthError && e.kind === 'cancelled')) this.lastError.set(id, e instanceof OAuthError ? e.message : 'La connexion n’a pas abouti.');
    this.tell(id, false);
  }

  private complete(t: T, entry: object, tokens: OAuthTokens): void {
    if (this.pending.get(t.id) !== entry) return;
    // Droit décoché par la personne sur la page de connexion (Google le permet) : dit, rien n'est gardé.
    const missing = this.missingRight(t, tokens);
    if (missing) return this.fail(t.id, entry, new OAuthError('denied', missing));
    try {
      this.store(t, tokens);
    } catch (e) {
      return this.fail(t.id, entry, new OAuthError('protocol', isVaultLockedError(e) ? 'Le coffre à mots de passe est verrouillé : déverrouillez-le, puis reconnectez-vous.' : 'Les jetons n’ont pas pu être gardés dans le coffre du poste.'));
    }
    this.pending.delete(t.id);
    if (this.tell(t.id, true)) return;
    // Compte ou connexion retiré pendant l'attente : ses jetons ne restent pas.
    try {
      this.secrets.delete(this.tokenKey(t.id));
    } catch {
      /* coffre verrouillé : ces jetons ne sont rendus à personne, leur compte n'existe plus */
    }
  }

  /** Vrai si l'annonce a abouti. Le retour du navigateur arrive hors de toute demande : personne n'attraperait l'erreur. */
  private tell(id: string, connected: boolean): boolean {
    try {
      this.changed(id, connected);
      return true;
    } catch {
      return false;
    }
  }

  /** `before` : jetons renouvelés ; une fin déjà annoncée reste vraie quand le renouvellement ne la redit pas. */
  private store(t: T, tokens: OAuthTokens, before?: OAuthRecord): OAuthRecord {
    const endsAt = tokens.endsAt ?? before?.endsAt;
    const record: OAuthRecord = { v: 2, kind: 'oauth2', ...this.binding(t), account: this.accountName(t), refreshToken: tokens.refreshToken, accessToken: tokens.accessToken, expiresAt: tokens.expiresAt, ...(endsAt ? { endsAt } : {}), scopes: tokens.scopes };
    writeOAuthRecord(this.secrets, this.tokenKey(t.id), record);
    return record;
  }

  cancel(id: string): void {
    const p = this.pending.get(id);
    this.pending.delete(id);
    p?.flow.cancel();
  }

  /** Jetons effacés du poste, et retirés chez le fournisseur s'il le permet (un échec n'empêche pas l'effacement). */
  async disconnect(t: T): Promise<void> {
    this.cancel(t.id);
    this.lastError.delete(t.id);
    const record = this.read(t);
    let provider: OAuthProvider | null = null;
    try {
      provider = this.provider(t);
    } catch {
      /* secret d'application à ressaisir : l'effacement du poste a lieu quand même, sans retrait chez le fournisseur */
    }
    this.secrets.delete(this.tokenKey(t.id));
    if (record && provider) await revokeToken(provider, record.refreshToken ?? record.accessToken);
  }

  /** Effacement local seulement (compte retiré). */
  forget(id: string): void {
    this.cancel(id);
    this.secrets.delete(this.tokenKey(id));
  }

  /** Jeton d'accès utilisable, renouvelé s'il expire. Une seule demande de renouvellement à la fois par compte. */
  async accessToken(t: T): Promise<string> {
    const record = this.read(t);
    if (!record) throw new PosError('VALIDATION', this.notConnected);
    if (Date.parse(record.expiresAt) - MARGIN_MS > this.now()) return record.accessToken;
    return this.renewOnce(t, record);
  }

  /** Jeton que le service refuse avant son échéance (accord retiré, service remis en état) : un autre, ou une reconnexion à faire. */
  async renewAccess(t: T, refused: string): Promise<string> {
    const record = this.read(t);
    if (!record) throw new PosError('VALIDATION', this.notConnected);
    // Une autre lecture l'a déjà remplacé.
    return record.accessToken === refused ? this.renewOnce(t, record) : record.accessToken;
  }

  private async renewOnce(t: T, record: OAuthRecord): Promise<string> {
    let running = this.refreshing.get(t.id);
    if (!running) {
      running = this.renew(t, record).finally(() => this.refreshing.delete(t.id));
      this.refreshing.set(t.id, running);
    }
    return (await running).accessToken;
  }

  private async renew(t: T, record: OAuthRecord): Promise<OAuthRecord> {
    /** Déconnecté ou reconnecté pendant l'attente : la réponse d'avant n'écrit rien. */
    const current = () => this.read(t)?.accessToken === record.accessToken;
    if (!record.refreshToken) {
      this.secrets.delete(this.tokenKey(t.id));
      throw new PosError('VALIDATION', this.notConnected);
    }
    let tokens: OAuthTokens;
    try {
      tokens = await refreshTokens(this.provider(t), record.refreshToken, { now: this.now });
    } catch (e) {
      if (e instanceof OAuthError && e.kind === 'invalid_grant') {
        if (current()) this.secrets.delete(this.tokenKey(t.id));
        this.lastError.set(t.id, 'Le fournisseur a mis fin à la connexion : reconnectez-vous.');
        throw new PosError('VALIDATION', this.notConnected);
      }
      throw new PosError('CONFLICT', `${errorMessages(e).join(' ')} Rien n’a été lu ni envoyé.`);
    }
    if (!current()) throw new PosError('VALIDATION', this.notConnected);
    return this.store(t, tokens, record);
  }

  dispose(): void {
    for (const id of [...this.pending.keys()]) this.cancel(id);
  }
}
