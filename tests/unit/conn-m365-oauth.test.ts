/**
 * Chantier CONN-M365 — OAuth 2.0 générique pour application de bureau (`oauth*.ts`, reprise de la tranche CF5) contre le
 * faux fournisseur d'identité : code d'autorisation avec PKCE S256, adresse de retour sur la boucle locale (un seul
 * passage, `state` et `Host` contrôlés, échéance), échange, renouvellement avec rotation, révocation (RFC 7009), coffre
 * lié à l'application et aux origines, ouverture du navigateur derrière une interface injectée et bornée à un hôte.
 */
import { createHash } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { OAuthError, authorizationUrl, pkcePair, refreshTokens, revokeToken, startAuthorization, type OAuthProvider, type PendingAuthorization } from '../../src/backend/modules/connectors/oauth';
import { openAuthorization, setOAuthBrowser } from '../../src/backend/modules/connectors/oauth-browser';
import { oauthSecretsOf, readOAuthRecord, writeOAuthRecord, type OAuthRecord } from '../../src/backend/modules/connectors/oauth-store';
import { rawGet, startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

let sim: SimulatedM365;
let provider: OAuthProvider;
const open: PendingAuthorization[] = [];
beforeAll(async () => {
  sim = await startSimulatedM365();
  provider = {
    id: 'essai',
    authorizationEndpoint: `${sim.authority}/${sim.tenant}/oauth2/v2.0/authorize`,
    tokenEndpoint: `${sim.authority}/${sim.tenant}/oauth2/v2.0/token`,
    revocationEndpoint: `${sim.authority}/revoke`,
    clientId: sim.clientId,
    scopes: ['offline_access', 'User.Read'],
    redirect: { host: 'localhost', path: '' },
    extraAuthParams: { prompt: 'select_account' },
  };
});
afterAll(() => sim.close());
afterEach(() => {
  for (const p of open.splice(0)) p.cancel();
  sim.reset();
  setOAuthBrowser(null);
});
const start = async (opts: { timeoutMs?: number } = {}) => {
  const p = await startAuthorization(provider, opts);
  p.done.catch(() => undefined);
  open.push(p);
  return p;
};

describe('OAuth : PKCE et adresse d’autorisation', () => {
  it('vérificateur aléatoire de 43 caractères au moins, défi S256 ; adresse complète sans secret', () => {
    const a = pkcePair();
    const b = pkcePair();
    expect(a.verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(a.verifier).not.toBe(b.verifier);
    expect(a.challenge).toBe(createHash('sha256').update(a.verifier).digest('base64url'));
    const u = new URL(authorizationUrl(provider, { redirectUri: 'http://localhost:5000', state: 'etat', challenge: a.challenge }));
    expect(Object.fromEntries(u.searchParams)).toEqual({
      client_id: sim.clientId,
      response_type: 'code',
      redirect_uri: 'http://localhost:5000',
      response_mode: 'query',
      scope: 'offline_access User.Read',
      state: 'etat',
      code_challenge: a.challenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    expect(u.toString()).not.toContain(a.verifier);
  });
});

describe('OAuth : retour sur la boucle locale', () => {
  it('parcours complet : code échangé avec le vérificateur, jetons rendus, écoute fermée après un passage', async () => {
    const p = await start();
    expect(p.redirectUri).toMatch(/^http:\/\/localhost:\d+$/);
    expect(Date.parse(p.expiresAt) - Date.now()).toBeGreaterThan(4 * 60_000);
    const page = await sim.approve(p.url);
    expect(page.status).toBe(200);
    expect(page.text).toMatch(/Connexion réussie/);
    const tokens = await p.done;
    expect(tokens).toMatchObject({ accessToken: sim.issued[0], refreshToken: sim.issued[1], scopes: ['offline_access', 'User.Read'] });
    expect(Date.parse(tokens.expiresAt)).toBeGreaterThan(Date.now() + 3000_000);
    const exchange = sim.idpLog.find((l) => l.method === 'POST')!;
    expect(exchange.params).toMatchObject({ grant_type: 'authorization_code', client_id: sim.clientId, redirect_uri: p.redirectUri });
    expect(exchange.params.code_verifier).toMatch(/^[A-Za-z0-9_-]{43,}$/);
    expect(exchange.params).not.toHaveProperty('client_secret');
    // La page de retour ne reprend ni le code ni un jeton ; l'écoute est fermée (un seul passage).
    for (const secret of [...sim.issued, new URL(page.location).searchParams.get('code')!]) expect(page.text).not.toContain(secret);
    await expect(rawGet(page.location)).rejects.toThrow();
  });

  it('`state` différent, autre `Host`, autre chemin, autre méthode : refusés sans consommer la connexion', async () => {
    const p = await start();
    const port = new URL(p.redirectUri).port;
    const tampered = await sim.approve(p.url, { tamperState: true });
    expect(tampered.status).toBe(400);
    // Même avec le bon `state`, un autre `Host` (page d'un autre site qui viserait la boucle locale) est refusé sans rien consommer.
    const state = new URL(p.url).searchParams.get('state')!;
    expect((await rawGet(`http://127.0.0.1:${port}/?error=access_denied&state=${state}`, 'attaquant.exemple.test')).status).toBe(400);
    expect((await rawGet(`http://127.0.0.1:${port}/?error=access_denied&state=${state}`, `localhost:${Number(port) + 1}`)).status).toBe(400);
    expect((await rawGet(`http://127.0.0.1:${port}/autre?error=access_denied&state=${state}`)).status).toBe(404);
    expect((await rawGet(`http://127.0.0.1:${port}/autre?code=x&state=y`)).status).toBe(404);
    expect((await fetch(`http://127.0.0.1:${port}/`, { method: 'POST' })).status).toBe(405);
    // Cible que l'analyseur d'adresses refuse : réponse 400, jamais une exception non gérée.
    expect((await rawGet(`http://127.0.0.1:${port}/`, undefined, '//')).status).toBe(400);
    expect(sim.idpLog.filter((l) => l.method === 'POST')).toHaveLength(0);
    // La vraie réponse passe encore.
    expect((await sim.approve(p.url)).status).toBe(200);
    await expect(p.done).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  it('refus de la personne, échéance, annulation : connexion close, cause lisible, aucun échange', async () => {
    const denied = await start();
    const page = await sim.approve(denied.url, { deny: true });
    expect(page.status).toBe(200);
    expect(page.text).toMatch(/n’a pas abouti/);
    await expect(denied.done).rejects.toMatchObject({ kind: 'denied', message: expect.stringMatching(/access_denied/) });
    const late = await start({ timeoutMs: 40 });
    await expect(late.done).rejects.toMatchObject({ kind: 'expired' });
    await expect(rawGet(`${late.redirectUri}/?code=x&state=y`)).rejects.toThrow();
    const cancelled = await start();
    cancelled.cancel();
    await expect(cancelled.done).rejects.toMatchObject({ kind: 'cancelled' });
    expect(sim.idpLog.filter((l) => l.method === 'POST')).toHaveLength(0);
  });

  it('échange refusé ou réponse mal formée : erreur sans le code ni un jeton', async () => {
    const p = await start();
    sim.options.tokenError = { status: 400, body: { error: 'invalid_grant', error_description: 'AADSTS70008: code expiré' } };
    const page = await sim.approve(p.url);
    expect(page.text).toMatch(/n’a pas abouti/);
    const e = await p.done.catch((x: unknown) => x);
    expect(e).toBeInstanceOf(OAuthError);
    expect(e).toMatchObject({ kind: 'invalid_grant', message: expect.stringMatching(/invalid_grant.*AADSTS70008/) });
    expect((e as Error).message).not.toContain(new URL(page.location).searchParams.get('code')!);
    const q = await start();
    sim.options.tokenError = { status: 200, body: { token_type: 'Bearer', expires_in: 3600 } };
    await sim.approve(q.url);
    await expect(q.done).rejects.toMatchObject({ kind: 'protocol' });
    const r = await start();
    sim.options.tokenError = { status: 200, body: { token_type: 'mac', access_token: 'jeton-inattendu-123456', expires_in: 3600 } };
    await sim.approve(r.url);
    const pe = await r.done.catch((x: unknown) => x as Error);
    expect(pe).toMatchObject({ kind: 'protocol' });
    expect((pe as Error).message).not.toContain('jeton-inattendu-123456');
  });
});

describe('OAuth : renouvellement et révocation', () => {
  it('renouvellement avec rotation ; jeton refusé → `invalid_grant` sans le jeton dans le message', async () => {
    const p = await start();
    await sim.approve(p.url);
    const first = await p.done;
    const second = await refreshTokens(provider, first.refreshToken!);
    expect(second.accessToken).not.toBe(first.accessToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(sim.idpLog.at(-1)!.params).toMatchObject({ grant_type: 'refresh_token', refresh_token: first.refreshToken, client_id: sim.clientId, scope: 'offline_access User.Read' });
    const e = await refreshTokens(provider, first.refreshToken!).catch((x: unknown) => x as OAuthError);
    expect(e).toMatchObject({ kind: 'invalid_grant' });
    expect((e as Error).message).not.toContain(first.refreshToken!);
    // Sans nouveau jeton de rafraîchissement dans la réponse : l'ancien reste valable (RFC 6749 §6).
    sim.options.omitRefresh = true;
    expect((await refreshTokens(provider, second.refreshToken!)).refreshToken).toBe(second.refreshToken);
  });

  it('révocation (RFC 7009) seulement si le fournisseur la déclare ; serveur injoignable : erreur réseau classée', async () => {
    expect(await revokeToken(provider, 'rafraichi-a-revoquer-000000')).toBe(true);
    expect(sim.revoked).toEqual(['rafraichi-a-revoquer-000000']);
    expect(await revokeToken({ ...provider, revocationEndpoint: null }, 'x')).toBe(false);
    await expect(refreshTokens({ ...provider, tokenEndpoint: 'http://127.0.0.1:1/token' }, 'jeton-jamais-vu-000000')).rejects.toMatchObject({ kind: 'network' });
  });

  it('un point de jetons en http hors du poste est refusé avant tout envoi', async () => {
    await expect(refreshTokens({ ...provider, tokenEndpoint: 'http://idp.exemple.test/token' }, 'jeton-jamais-envoye-0000')).rejects.toMatchObject({ kind: 'protocol', message: expect.stringMatching(/non chiffrée/) });
    await expect(startAuthorization({ ...provider, authorizationEndpoint: 'http://idp.exemple.test/authorize' })).rejects.toMatchObject({ kind: 'protocol' });
  });
});

describe('OAuth : coffre lié à l’application et aux origines', () => {
  const record: OAuthRecord = { v: 2, kind: 'oauth2', apiOrigin: 'https://graph.microsoft.com', tokenOrigin: 'https://login.microsoftonline.com', clientId: 'app-1', account: 'a@exemple.test', refreshToken: 'rafraichi-0001-secret', accessToken: 'acces-0001-secret', expiresAt: '2026-11-18T10:00:00.000Z', scopes: ['User.Read'] };
  const expectOk = { apiOrigin: record.apiOrigin, tokenOrigin: record.tokenOrigin, clientId: record.clientId };

  it('lu seulement pour la même application et les mêmes origines ; sinon reconnexion, jamais de jeton rendu', () => {
    const store = new MemorySecretStore();
    expect(readOAuthRecord(store, 'connectors/m365-a', expectOk)).toEqual({ state: 'absent' });
    writeOAuthRecord(store, 'connectors/m365-a', record);
    expect(readOAuthRecord(store, 'connectors/m365-a', expectOk)).toEqual({ state: 'ok', record });
    for (const other of [{ ...expectOk, clientId: 'app-2' }, { ...expectOk, apiOrigin: 'https://graph.exemple.test' }, { ...expectOk, tokenOrigin: 'https://login.exemple.test' }]) {
      const r = readOAuthRecord(store, 'connectors/m365-a', other);
      expect(r.state).toBe('reconnect');
      expect(JSON.stringify(r)).not.toMatch(/secret/);
    }
    store.set('connectors/m365-b', 'pas du json');
    expect(readOAuthRecord(store, 'connectors/m365-b', expectOk).state).toBe('reconnect');
    // Un secret v1 (mot de passe lié) n'est jamais pris pour des jetons.
    store.set('connectors/m365-c', JSON.stringify({ v: 1, origin: record.apiOrigin, username: '', secret: 'mot-de-passe' }));
    expect(readOAuthRecord(store, 'connectors/m365-c', expectOk).state).toBe('reconnect');
    expect(oauthSecretsOf(store.get('connectors/m365-a'))).toEqual(['acces-0001-secret', 'rafraichi-0001-secret']);
    expect(oauthSecretsOf(null)).toEqual([]);
  });

  it('sans chiffrement disponible, rien n’est écrit', () => {
    const store = new MemorySecretStore(false);
    expect(() => writeOAuthRecord(store, 'connectors/m365-a', record)).toThrow(/jamais en clair/);
    expect(store.keys()).toEqual([]);
  });
});

describe('OAuth : ouverture du navigateur (interface injectée)', () => {
  it('sans interface : rien n’est ouvert ; avec : seulement une adresse https (ou locale) de l’hôte permis, sans identifiant', async () => {
    const url = 'https://login.microsoftonline.com/t/oauth2/v2.0/authorize?client_id=x';
    expect(await openAuthorization(url, ['login.microsoftonline.com'])).toBe(false);
    const opened: string[] = [];
    setOAuthBrowser({ open: async (u) => void opened.push(u) });
    expect(await openAuthorization(url, ['login.microsoftonline.com'])).toBe(true);
    expect(await openAuthorization('https://login.microsoftonline.com.attaquant.test/x', ['login.microsoftonline.com'])).toBe(false);
    expect(await openAuthorization('http://login.microsoftonline.com/x', ['login.microsoftonline.com'])).toBe(false);
    expect(await openAuthorization('https://moi:mdp@login.microsoftonline.com/x', ['login.microsoftonline.com'])).toBe(false);
    expect(await openAuthorization('file:///C:/Windows/System32/calc.exe', ['login.microsoftonline.com'])).toBe(false);
    expect(await openAuthorization('javascript:alert(1)', ['login.microsoftonline.com'])).toBe(false);
    expect(opened).toEqual([url]);
    // Une interface qui échoue n'interrompt rien : l'adresse reste à copier.
    setOAuthBrowser({ open: async () => { throw new Error('pas de navigateur'); } });
    expect(await openAuthorization(url, ['login.microsoftonline.com'])).toBe(false);
  });
});
