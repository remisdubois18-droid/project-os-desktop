/**
 * Compte Google de ce poste (D-587, UC-39) : création, connexion, jetons, échanges avec les API. Calqué sur le compte
 * Microsoft 365 (`microsoft/service.ts`), dont il reprend les règles :
 *
 * - identifiant d'application et code secret saisis par l'organisation, jamais fournis par le produit ;
 * - OAuth 2.0 avec PKCE, navigateur du système, retour sur `http://127.0.0.1:<port>` (`oauth.ts`) ;
 * - jetons au coffre du poste seulement, liés à l'application et aux origines ; le compte est marqué « à reconnecter »
 *   **avant** un renouvellement et la marque n'est levée qu'une fois le nouveau jeton rangé ;
 * - le compte ne sert qu'à la personne qui l'a relié (`owner_id`).
 *
 * Propre à Google : la personne peut décocher un usage sur la page de consentement, donc les portées **accordées** sont
 * gardées avec les jetons et relues avant chaque usage ; la déconnexion demande aussi à Google d'annuler l'accès.
 *
 * `access_type=offline` et `prompt=consent` : la page des applications de bureau (lue le 2026-12-24) dit qu'un jeton de
 * renouvellement est toujours rendu et ne les demande pas ; la page des applications web, même point d'autorisation, ne le
 * rend qu'avec `offline` et à la première autorisation. Les deux sont envoyés pour qu'une reconnexion le rende toujours.
 */
import { googleConfigProblems, googleMissing, googleScopes, googleUsesOf, type GoogleUses } from '../../../../core/connectors/google/config';
import type { ConnectorRemoteTest, M365State } from '../../../../core/contracts/api/connectors';
import type { GoogleAccount, GoogleDisconnected } from '../../../../core/contracts/api/connectors-google';
import { PosError, errorMessages } from '../../../../core/contracts/errors';
import { newId } from '../../../../core/domain/ids';
import { originOf } from '../../../../core/providers/endpoint';
import { bindSecret, rawSecret, readBoundSecret } from '../../../../core/providers/secret-binding';
import { scrubSecrets, type BoundedResponse } from '../../../../core/providers/transport';
import { isVaultLockedError, type SecretStore } from '../../../app/secrets';
import { parseJson } from '../../../util/json';
import type { WorkspaceSession } from '../../../workspace/session';
import { requireRev } from '../../core/errors';
import { agendasOf, sameGoogleAccess } from '../account-uses';
import { OAuthError, refreshTokens, revokeToken, startAuthorization, type OAuthProvider, type OAuthTokens, type PendingAuthorization } from '../oauth';
import { openAuthorization, type OAuthBrowser } from '../oauth-browser';
import { oauthSecretsOf, readOAuthRecord, writeOAuthRecord, type OAuthRecord } from '../oauth-store';
import { googleEndpoints, googleProblem, googleSend, type GoogleRequest } from './api';

/** Vie du compte : genre d'historique propre au poste, sans projet. */
export const GOOGLE_ENTITY = 'google_account';
const REFRESH_MARGIN_MS = 120_000;
const NOT_CONNECTED = 'Ce compte Google n’est pas connecté sur ce poste : connectez-le depuis « Connecteurs ». Rien n’a été lu ni envoyé.';
const RECONNECT = 'Reconnexion nécessaire : la connexion de ce compte Google n’est plus valable sur ce poste. Reconnectez-le depuis « Connecteurs ». Rien n’a été lu ni envoyé.';

const tokenKey = (id: string) => `connectors/google-${id}`;
const appSecretKey = (id: string) => `connectors/google-app-${id}`;

/** Ce qu'un geste exige du compte. */
export type GoogleNeed = 'agenda-read' | 'agenda-write' | 'drive';

export interface GoogleRow {
  id: string;
  label: string;
  client_id: string;
  uses: string;
  username: string | null;
  auth_state: 'reconnect' | null;
  owner_id: string;
  rev: number;
  created_at: string;
  created_by: string;
  archived_at: string | null;
}

interface Pending {
  flow: PendingAuthorization;
  opened: boolean;
}

/** Adresse du compte lue dans le jeton d'identité, reçu directement du service de jetons ; refus s'il vise une autre application. */
function emailOf(idToken: string | null | undefined, clientId: string): string | null {
  const claims = parseJson<Record<string, unknown>>(Buffer.from(idToken?.split('.')[1] ?? '', 'base64url').toString('utf8'), {});
  if (!idToken || claims.aud !== clientId) throw new PosError('CONFLICT', 'Google n’a pas confirmé quel compte est connecté : recommencez la connexion.');
  return typeof claims.email === 'string' && claims.email.trim() ? claims.email.trim().slice(0, 320) : null;
}

export class GoogleAccountService {
  private readonly pending = new Map<string, Pending>();
  private readonly lastError = new Map<string, string>();
  /** Jetons gardés en mémoire seulement, quand le coffre a refusé leur écriture après un renouvellement. */
  private readonly memory = new Map<string, OAuthRecord>();
  private readonly refreshing = new Map<string, Promise<OAuthRecord>>();
  /** Avancée par une déconnexion, un retrait ou une connexion : un renouvellement parti avant n'écrit plus rien. */
  private readonly generation = new Map<string, number>();

  constructor(
    protected readonly s: WorkspaceSession,
    protected readonly secrets: SecretStore,
  ) {}

  /* ------------------------------------------------------------------------------------------ Comptes */

  private row(id: string): GoogleRow {
    const r = this.s.db.get<GoogleRow>('SELECT * FROM connector_google_accounts WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', 'Compte Google introuvable.');
    return r;
  }

  private active(id: string): GoogleRow {
    const r = this.row(id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce compte Google est retiré.');
    return r;
  }

  usesOf(r: Pick<GoogleRow, 'uses'>): GoogleUses {
    return googleUsesOf(parseJson<Record<string, unknown>>(r.uses, {}));
  }

  /** Code secret de l'application, lié à cet identifiant et au service de jetons. */
  private appSecret(r: GoogleRow): string | null {
    return readBoundSecret(this.secrets.get(appSecretKey(r.id)), originOf(googleEndpoints().token), r.client_id).secret;
  }

  private providerOf(r: GoogleRow): OAuthProvider {
    const e = googleEndpoints();
    const secret = this.appSecret(r);
    return {
      id: 'google',
      authorizationEndpoint: e.authorization,
      tokenEndpoint: e.token,
      revocationEndpoint: e.revocation,
      clientId: r.client_id,
      scopes: googleScopes(this.usesOf(r)),
      redirect: { host: '127.0.0.1', path: '' },
      responseMode: null,
      extraAuthParams: { access_type: 'offline', prompt: 'consent select_account' },
      ...(secret ? { extraTokenParams: { client_secret: secret } } : {}),
      // La demande de renouvellement documentée ne porte pas `scope`.
      refreshSendsScope: false,
    };
  }

  private bindingOf(r: GoogleRow) {
    const e = googleEndpoints();
    return { apiOrigin: originOf(e.api) ?? '', tokenOrigin: originOf(e.token) ?? '', clientId: r.client_id };
  }

  private toAccount(r: GoogleRow): GoogleAccount {
    const mine = r.owner_id === this.s.actor.id;
    // L'adresse d'autorisation porte le `state` de la connexion : rendue au seul profil qui l'a ouverte.
    const p = mine ? this.pending.get(r.id) : undefined;
    const uses = this.usesOf(r);
    let state: M365State = 'disconnected';
    let record: OAuthRecord | null = this.memory.get(r.id) ?? null;
    let hasClientSecret = false;
    try {
      hasClientSecret = this.appSecret(r) !== null;
      const read = readOAuthRecord(this.secrets, tokenKey(r.id), this.bindingOf(r));
      if (read.state === 'ok') record ??= read.record;
      state = r.archived_at || read.state === 'absent' ? 'disconnected' : read.state === 'ok' ? 'connected' : 'reconnect';
    } catch (e) {
      state = isVaultLockedError(e) ? 'locked' : 'reconnect';
    }
    // La marque posée le temps d'un renouvellement n'est pas un état à montrer : seul un échec l'annonce.
    if (r.auth_state === 'reconnect' && !r.archived_at && !this.refreshing.has(r.id)) state = 'reconnect';
    if (this.pending.has(r.id)) state = 'pending';
    return {
      id: r.id,
      label: r.label,
      clientId: r.client_id,
      hasClientSecret,
      uses,
      scopes: googleScopes(uses),
      state,
      mine,
      username: r.username,
      // Sans jeton ici, rien n'est annulé chez Google au retrait : seules les liaisons de ce compte s'arrêtent.
      usedBy: [...agendasOf(this.s.db, 'google', r.id), ...(mine && state !== 'disconnected' ? sameGoogleAccess(this.s.db, r) : [])],
      missing: state === 'connected' && record ? googleMissing(uses, record.scopes).map((x) => x.purpose) : [],
      pending: p ? { authorizationUrl: p.flow.url, redirectUri: p.flow.redirectUri, expiresAt: p.flow.expiresAt, opened: p.opened } : null,
      lastError: this.lastError.get(r.id) ?? null,
      endsAt: state === 'connected' ? (record?.endsAt ?? null) : null,
      rev: Number(r.rev),
      createdAt: r.created_at,
      createdBy: r.created_by,
      archivedAt: r.archived_at,
    };
  }

  /** Vie du compte : le résumé ne porte que son libellé. */
  private record(r: GoogleRow, action: string, summary: string): void {
    this.s.record({ projectId: null, entityKind: GOOGLE_ENTITY, entityId: r.id, action, data: { ref: 'Google', title: r.label, summary } });
  }

  list(p: { includeArchived?: boolean | undefined } = {}): GoogleAccount[] {
    return this.s.db
      .all<GoogleRow>('SELECT * FROM connector_google_accounts ORDER BY created_at, id')
      .filter((r) => p.includeArchived || !r.archived_at)
      .map((r) => this.toAccount(r));
  }

  create(p: { label: string; clientId: string; clientSecret?: string | undefined; uses: GoogleUses }): GoogleAccount {
    const issues = googleConfigProblems(p);
    if (issues.length) throw new PosError('VALIDATION', 'Le compte Google est incomplet ou invalide.', issues.map((message) => ({ message })));
    const id = newId();
    // Coffre d'abord : s'il refuse, aucun compte n'est créé.
    if (p.clientSecret) this.writeAppSecret(id, p.clientId, p.clientSecret);
    try {
      this.s.tx(() => {
        const now = this.s.now();
        const who = this.s.actor.name;
        this.s.db.run(
          'INSERT INTO connector_google_accounts (id, label, client_id, uses, owner_id, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
          id, p.label, p.clientId, JSON.stringify(googleUsesOf(p.uses)), this.s.actor.id, now, who, now, who,
        );
        this.record(this.row(id), 'created', `Compte Google « ${p.label} » créé sur ce poste : non connecté, rien n’a été lu ni envoyé`);
      });
    } catch (e) {
      if (p.clientSecret) this.secrets.delete(appSecretKey(id));
      throw e;
    }
    return this.toAccount(this.row(id));
  }

  private writeAppSecret(id: string, clientId: string, clientSecret: string): void {
    if (!this.secrets.available()) throw new PosError('UNSUPPORTED', 'Le coffre à mots de passe de ce poste n’est pas utilisable : le code secret n’est pas conservé en clair. Rien n’a été enregistré.', { vaultMissing: true });
    this.secrets.set(appSecretKey(id), bindSecret(clientSecret, originOf(googleEndpoints().token) ?? '', clientId));
  }

  setSecret(p: { id: string; clientSecret: string }): GoogleAccount {
    const r = this.active(p.id);
    this.assertMine(r);
    this.writeAppSecret(r.id, r.client_id, p.clientSecret);
    this.s.tx(() => this.record(r, 'secret_set', `Code secret de l’application remplacé pour le compte Google « ${r.label} » (gardé au coffre du poste)`));
    return this.toAccount(this.row(r.id));
  }

  /** Efface les jetons de ce poste et ferme une connexion en attente ; rend le jeton à annuler chez Google. */
  private forget(id: string): string | null {
    this.bump(id);
    this.pending.get(id)?.flow.cancel();
    this.pending.delete(id);
    let token = this.memory.get(id)?.refreshToken ?? null;
    try {
      const r = this.row(id);
      const read = readOAuthRecord(this.secrets, tokenKey(id), this.bindingOf(r));
      if (!token && read.state === 'ok' && r.owner_id === this.s.actor.id) token = read.record.refreshToken ?? read.record.accessToken;
    } catch (e) {
      if (isVaultLockedError(e)) throw e;
    }
    this.secrets.delete(tokenKey(id));
    this.memory.delete(id);
    this.refreshing.delete(id);
    this.lastError.delete(id);
    return token;
  }

  private bump(id: string): void {
    this.generation.set(id, (this.generation.get(id) ?? 0) + 1);
  }

  dispose(): void {
    for (const [id, p] of this.pending) {
      this.bump(id);
      p.flow.cancel();
    }
    this.pending.clear();
    this.memory.clear();
    this.refreshing.clear();
  }

  async disconnect(p: { id: string }): Promise<GoogleDisconnected> {
    const r = this.row(p.id);
    const provider = { ...this.providerOf(r) };
    const token = this.forget(r.id);
    this.s.tx(() => {
      this.s.db.run('UPDATE connector_google_accounts SET auth_state = NULL, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, r.id);
      this.record(r, 'secret_cleared', `Compte Google « ${r.label} » déconnecté : jetons effacés du coffre du poste`);
    });
    const account = this.toAccount(this.row(r.id));
    // Effacement local fait et inscrit : l'annulation chez Google ne peut plus l'empêcher.
    return { ...account, revoked: token ? await revokeToken(provider, token) : null };
  }

  async archive(p: { id: string; rev: number }): Promise<GoogleAccount> {
    const before = this.row(p.id);
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce compte Google est déjà retiré.');
      this.s.db.run('UPDATE connector_google_accounts SET archived_at = ?, auth_state = NULL, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.now(), this.s.actor.name, r.id);
      this.record(r, 'archived', `Compte Google « ${r.label} » retiré (ses jetons ne servent plus)`);
    });
    try {
      const provider = this.providerOf(before);
      const token = this.forget(p.id);
      this.secrets.delete(appSecretKey(p.id));
      if (token) await revokeToken(provider, token);
    } catch {
      this.lastError.set(p.id, 'Les jetons de ce compte n’ont pas pu être effacés du coffre du poste (coffre verrouillé ou illisible) : déverrouillez-le, puis « Déconnecter » ce compte retiré.');
    }
    return this.toAccount(this.row(p.id));
  }

  private assertMine(r: GoogleRow): void {
    if (r.owner_id !== this.s.actor.id) throw new PosError('FORBIDDEN', `Ce compte Google a été relié sous un autre profil (${r.created_by}). Retirez-le, puis reliez-le à nouveau. Rien n’a été lu ni envoyé.`);
  }

  /* ---------------------------------------------------------------------------------------- Connexion */

  async connect(p: { id: string }, browser: OAuthBrowser | null): Promise<GoogleAccount> {
    const r = this.active(p.id);
    this.assertMine(r);
    if (!this.secrets.available()) throw new PosError('UNSUPPORTED', 'Le coffre à mots de passe de ce poste n’est pas utilisable : la connexion n’est pas ouverte, car les jetons ne sont jamais conservés en clair.', { vaultMissing: true });
    // Un coffre verrouillé lève ici son erreur dédiée, avant d'ouvrir quoi que ce soit.
    const provider = this.providerOf(r);
    this.pending.get(r.id)?.flow.cancel();
    this.pending.delete(r.id);
    this.lastError.delete(r.id);
    let flow: PendingAuthorization;
    try {
      flow = await startAuthorization(provider, { now: () => Date.parse(this.s.clockNow()) });
    } catch (e) {
      throw new PosError('VALIDATION', errorMessages(e).join(' '));
    }
    // Une autre demande a pu ouvrir sa connexion pendant l'attente : seule la dernière reste.
    this.pending.get(r.id)?.flow.cancel();
    const entry: Pending = { flow, opened: false };
    this.pending.set(r.id, entry);
    const who = this.s.actor.name;
    void flow.done.then(
      (tokens) => this.completeConnect(r.id, entry, tokens, who),
      (e: unknown) => {
        if (this.pending.get(r.id) !== entry) return;
        this.pending.delete(r.id);
        if (e instanceof OAuthError && e.kind === 'cancelled') return;
        this.lastError.set(r.id, e instanceof OAuthError ? scrubSecrets(e.message, this.secretsOf(r.id)) : 'La connexion n’a pas abouti.');
      },
    );
    entry.opened = await openAuthorization(flow.url, [new URL(provider.authorizationEndpoint).host], browser);
    return this.toAccount(this.row(r.id));
  }

  private completeConnect(id: string, entry: Pending, tokens: OAuthTokens, who: string): void {
    if (this.pending.get(id) !== entry) return;
    try {
      const r = this.active(id);
      const username = emailOf(tokens.idToken, r.client_id);
      if (!tokens.refreshToken) throw new PosError('CONFLICT', 'Google n’a pas rendu de quoi rester connecté : recommencez la connexion.');
      this.bump(id);
      this.refreshing.delete(id);
      this.memory.delete(id);
      writeOAuthRecord(this.secrets, tokenKey(id), { v: 2, kind: 'oauth2', ...this.bindingOf(r), account: username ?? '', refreshToken: tokens.refreshToken, accessToken: tokens.accessToken, expiresAt: tokens.expiresAt, ...(tokens.endsAt ? { endsAt: tokens.endsAt } : {}), scopes: tokens.scopes });
      try {
        this.s.tx(() => {
          this.s.db.run('UPDATE connector_google_accounts SET username = ?, auth_state = NULL, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', username, this.s.now(), who, id);
          this.record(r, 'secret_set', `Compte Google « ${r.label} » connecté : jetons gardés dans le coffre du poste, jamais dans l’Espace de travail`);
        });
      } catch (e) {
        this.secrets.delete(tokenKey(id));
        throw e;
      }
    } catch (e) {
      this.lastError.set(id, scrubSecrets(errorMessages(e).join(' ').slice(0, 500), [tokens.accessToken, tokens.refreshToken ?? '', ...this.secretsOf(id)]) || 'La connexion n’a pas abouti.');
    } finally {
      this.pending.delete(id);
    }
  }

  /* ------------------------------------------------------------------------------------------- Jetons */

  private markReconnect(id: string): boolean {
    try {
      this.s.tx(() => this.s.db.run("UPDATE connector_google_accounts SET auth_state = 'reconnect', updated_at = ? WHERE id = ? AND auth_state IS NULL", this.s.now(), id));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Reconnexion devenue nécessaire : les listes ouvertes se relisent (avis sans ligne au Journal). `markReconnect` reste muet, car il
   * marque aussi le compte le temps de chaque renouvellement.
   */
  private announceReconnect(id: string): void {
    try {
      this.s.tx(() => this.s.notify({ entityKind: GOOGLE_ENTITY, entityId: id, projectId: null, action: 'updated' }));
    } catch {
      /* espace fermé ou illisible : l'écran relira l'état à sa prochaine ouverture */
    }
  }

  private clearReconnect(id: string): void {
    this.s.tx(() => this.s.db.run('UPDATE connector_google_accounts SET auth_state = NULL, updated_at = ? WHERE id = ?', this.s.now(), id));
  }

  private stored(r: GoogleRow): OAuthRecord {
    this.assertMine(r);
    const inMemory = this.memory.get(r.id);
    if (inMemory) return inMemory;
    if (r.auth_state === 'reconnect') throw new PosError('VALIDATION', RECONNECT);
    const read = readOAuthRecord(this.secrets, tokenKey(r.id), this.bindingOf(r));
    if (read.state === 'absent') throw new PosError('VALIDATION', NOT_CONNECTED);
    if (read.state === 'reconnect') throw new PosError('VALIDATION', RECONNECT);
    return read.record;
  }

  /** Compte connecté, à soi, avec l'usage coché **et** accordé chez Google ; sinon refus net avant tout réseau. */
  async using(id: string, need: GoogleNeed): Promise<GoogleRow> {
    // Un renouvellement en cours marque le compte « à reconnecter » le temps de l'échange : on attend sa fin.
    await this.refreshing.get(id)?.catch(() => undefined);
    const r = this.active(id);
    const { scopes } = this.stored(r);
    const uses = this.usesOf(r);
    const chosen = need === 'drive' ? uses.drive !== 'none' : need === 'agenda-write' ? uses.agenda === 'write' : uses.agenda !== 'none';
    if (!chosen) throw new PosError('VALIDATION', `Ce compte Google n’a pas été créé pour ${need === 'drive' ? 'les documents Drive' : need === 'agenda-write' ? 'écrire dans l’agenda' : 'l’agenda'} : ajoutez un compte avec cet usage. Rien n’a été lu ni envoyé.`);
    const missing = googleMissing(need === 'drive' ? { agenda: 'none', drive: uses.drive } : { agenda: uses.agenda, drive: 'none' }, scopes);
    if (missing.length) throw new PosError('VALIDATION', `Vous n’avez pas accordé à Project OS, sur la page de Google : ${missing.map((m) => m.purpose).join(' ; ')}. Reconnectez le compte et cochez cette case. Rien n’a été lu ni envoyé.`);
    return r;
  }

  private async renew(r: GoogleRow, current: OAuthRecord): Promise<OAuthRecord> {
    const provider = this.providerOf(r);
    if (!current.refreshToken) {
      this.markReconnect(r.id);
      this.announceReconnect(r.id);
      throw new PosError('VALIDATION', RECONNECT);
    }
    const generation = this.generation.get(r.id) ?? 0;
    const superseded = () => (this.generation.get(r.id) ?? 0) !== generation;
    if (!this.markReconnect(r.id)) throw new PosError('CONFLICT', 'L’Espace de travail n’a pas pu être écrit : la connexion Google n’est pas renouvelée. Rien n’a été lu ni envoyé.');
    let tokens: OAuthTokens;
    try {
      tokens = await refreshTokens(provider, current.refreshToken, { now: () => Date.parse(this.s.clockNow()) });
    } catch (e) {
      if (superseded()) throw new PosError('VALIDATION', NOT_CONNECTED);
      if (e instanceof OAuthError && e.kind === 'invalid_grant') {
        this.memory.delete(r.id);
        this.announceReconnect(r.id);
        throw new PosError('VALIDATION', RECONNECT);
      }
      // Demande non aboutie : le jeton en place reste valable.
      if (!this.memory.has(r.id)) {
        try {
          this.clearReconnect(r.id);
        } catch {
          this.announceReconnect(r.id); // la marque reste : reconnexion
        }
      }
      throw new PosError('CONFLICT', `${scrubSecrets(errorMessages(e).join(' '), this.secretsOf(r.id, [current.accessToken, current.refreshToken]))} Rien n’a été lu ni envoyé.`);
    }
    if (superseded()) throw new PosError('VALIDATION', NOT_CONNECTED);
    // Portées accordées : celles de la connexion ; `oauth.ts` rendrait celles demandées si la réponse les omettait.
    const next: OAuthRecord = { ...current, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, expiresAt: tokens.expiresAt, ...(tokens.endsAt ? { endsAt: tokens.endsAt } : {}) };
    try {
      writeOAuthRecord(this.secrets, tokenKey(r.id), next);
      this.clearReconnect(r.id);
      this.memory.delete(r.id);
    } catch {
      this.memory.set(r.id, next);
      this.announceReconnect(r.id);
    }
    return next;
  }

  /** Jeton d'accès en vigueur ; `stale` : jeton que Google vient de refuser. Des appels simultanés partagent un renouvellement. */
  private async token(id: string, stale: string | null = null): Promise<OAuthRecord> {
    const running = this.refreshing.get(id);
    if (running) return running;
    const r = this.active(id);
    const current = this.stored(r);
    const fresh = Date.parse(current.expiresAt) - Date.parse(this.s.clockNow()) > REFRESH_MARGIN_MS;
    if (stale === null ? fresh : current.accessToken !== stale) return current;
    const renewal: Promise<OAuthRecord> = this.renew(r, current).finally(() => {
      if (this.refreshing.get(id) === renewal) this.refreshing.delete(id);
    });
    this.refreshing.set(id, renewal);
    return renewal;
  }

  /** Secrets à masquer dans tout message né d'un échange de ce compte. */
  secretsOf(id: string, extra: readonly string[] = []): string[] {
    const out = [...extra];
    try {
      out.push(...oauthSecretsOf(this.secrets.get(tokenKey(id))), rawSecret(this.secrets.get(appSecretKey(id))) ?? '');
    } catch {
      /* coffre illisible : rien à masquer de plus */
    }
    const m = this.memory.get(id);
    return [...out, m?.accessToken ?? '', m?.refreshToken ?? ''].filter((x) => x.length >= 4);
  }

  /** Un échange au nom du compte ; un 401 déclenche un seul renouvellement et une seule reprise. */
  async request(id: string, req: GoogleRequest): Promise<BoundedResponse> {
    const { api } = googleEndpoints();
    const rec = await this.token(id);
    let res = await googleSend(api, rec.accessToken, req);
    if (res.status === 401) {
      res = await googleSend(api, (await this.token(id, rec.accessToken)).accessToken, req);
      if (res.status === 401) {
        this.memory.delete(id);
        this.markReconnect(id);
        this.announceReconnect(id);
        throw new PosError('VALIDATION', RECONNECT);
      }
    }
    return res;
  }

  problem(id: string, res: BoundedResponse, what: string): PosError {
    return googleProblem(res, what, this.secretsOf(id));
  }

  async test(id: string): Promise<ConnectorRemoteTest> {
    const at = this.s.now();
    const steps: ConnectorRemoteTest['steps'] = [];
    let label = 'Connexion';
    try {
      const uses = this.usesOf(this.active(id));
      const rec = await this.token(id);
      steps.push({ label, ok: true, detail: `Accès valable jusqu’à ${rec.expiresAt.slice(11, 16)} UTC, renouvelé au besoin.` });
      const checks: [string, 'agenda-read' | 'drive', string][] = [
        ...(uses.agenda !== 'none' ? ([['Agenda', 'agenda-read', '/calendar/v3/users/me/calendarList?maxResults=1']] as [string, 'agenda-read', string][]) : []),
        ...(uses.drive !== 'none' ? ([['Drive', 'drive', '/drive/v3/about?fields=user(displayName)']] as [string, 'drive', string][]) : []),
      ];
      for (const [name, need, target] of checks) {
        label = name;
        await this.using(id, need);
        const res = await this.request(id, { method: 'GET', target });
        if (res.status !== 200) throw this.problem(id, res, `Lecture de ${name}`);
        steps.push({ label, ok: true, detail: 'Google a répondu. Rien n’a été écrit.' });
      }
    } catch (e) {
      if (isVaultLockedError(e)) throw e;
      steps.push({ label, ok: false, detail: scrubSecrets(errorMessages(e).join(' '), this.secretsOf(id)) });
    }
    const failed = steps.find((x) => !x.ok);
    return { ok: !failed, at, steps, error: failed?.detail ?? null };
  }
}

/** Le service de la session : un seul par espace ouvert, partagé par l'agenda et les documents. */
export const googleAccounts = (s: WorkspaceSession, secrets: SecretStore): GoogleAccountService => s.service('connectors.google', (x) => new GoogleAccountService(x, secrets));
