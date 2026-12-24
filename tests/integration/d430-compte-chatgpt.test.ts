/**
 * D-430 — compte ChatGPT de la personne, par l'API réelle du backend, contre le service de connexion simulé et le serveur
 * simulé de l'API Responses (aucun compte réel, aucun réseau extérieur ; la compatibilité avec le vrai service d'OpenAI
 * n'est PAS vérifiée ici).
 *
 * Vérifie : navigateur ouvert par l'application, inscription dynamique puis identifiant attribué réutilisé, PKCE,
 * ressource et droit d'usage de l'abonnement ; jeton d'identité contrôlé (signature, `nonce`) — rien n'est gardé sinon ;
 * jetons au coffre seulement, jamais dans l'espace ni dans un message ; liste des modèles filtrée ; demande en flux avec
 * `store: false` ; renouvellement après un refus 401, sans `scope` ; déconnexion.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { CHATGPT_REVOKE_UNCONFIRMED, setChatGptEndpointsForTests } from '../../src/backend/modules/providers/chatgpt-account';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { startSimulatedSiwc, type SimulatedSiwc } from '../fixtures/d430/simulated-siwc';

let siwc: SimulatedSiwc;
let api: SimulatedAssistantServer;
let env: TestEnv;
let app: BackendApp;
let secrets: MemorySecretStore;
let projectId: string;
let wsDir: string;
let opened: string[];

beforeAll(async () => {
  siwc = await startSimulatedSiwc();
  api = await startSimulatedAssistantServer({ key: null, accountModels: true });
  setChatGptEndpointsForTests({ issuer: siwc.base, authorize: `${siwc.base}/api/accounts/authorize`, token: `${siwc.base}/api/accounts/oauth/token`, jwks: `${siwc.base}/.well-known/jwks.json`, discovery: `${siwc.base}/.well-known/openid-configuration`, resource: 'https://api.openai.com/v1', api: api.base.openai });
});
afterAll(async () => {
  setChatGptEndpointsForTests(null);
  await siwc.close();
  await api.close();
});

beforeEach(async () => {
  siwc.set({ grantPlan: true, forgeIdToken: false, wrongNonce: false, omitScope: false, refreshDelayMs: 0, failRevoke: false });
  siwc.revocations.length = 0;
  opened = [];
  env = testEnv();
  secrets = new MemorySecretStore();
  app = env.makeApp({ secrets });
  app.registerHandlers(
    {
      'shell.openExternal': (p: unknown) => {
        opened.push((p as { url: string }).url);
        return Promise.resolve({ opened: true });
      },
    },
    { override: true },
  );
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  // Adresse de l'API remplacée par le serveur simulé (la connexion par compte reprend la connexion existante).
  await app.call('providers.create', { providerId: 'chatgpt-account', label: 'ChatGPT (mon compte)', baseUrl: api.base.openai });
});
afterEach(() => env.cleanup());

async function waitFor(done: (c: ProviderConfig) => boolean): Promise<ProviderConfig> {
  for (let i = 0; i < 300; i++) {
    const c = (await app.call('providers.list', {})).find((x) => x.providerId === 'chatgpt-account')!;
    if (done(c)) return c;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('attente dépassée');
}

async function connect(): Promise<ProviderConfig> {
  const c = await app.call('providers.connectChatGpt', undefined);
  expect(c.account?.pending?.opened).toBe(true);
  expect(opened.at(-1)).toBe(c.account!.pending!.authorizationUrl);
  expect((await siwc.approve(c.account!.pending!.authorizationUrl)).status).toBe(200);
  return waitFor((x) => !x.account?.pending);
}

/** Tout fichier de l'espace (base comprise) : aucun jeton ne doit s'y trouver. */
function spaceText(): string {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(readFileSync(p).toString('latin1'));
    }
  };
  walk(wsDir);
  return out.join('\n');
}

describe('compte ChatGPT (D-430)', () => {
  it('connexion, modèles, demande en flux, renouvellement après 401, déconnexion', async () => {
    let c = await connect();
    expect(c.account?.lastError ?? null).toBeNull();
    expect(c.hasKey).toBe(true);
    expect(c.account?.name).toBe('camille@example.test');
    // Première inscription : `dynamic_agent_client`, nom de l'application, identifiant d'hôte opaque.
    expect(siwc.lastAuthorize?.get('client_id')).toBe('dynamic_agent_client');
    expect(siwc.lastAuthorize?.get('agent_name_hint')).toBe('Project OS');
    expect(siwc.lastAuthorize?.has('response_mode')).toBe(false);
    const hostId = siwc.lastAuthorize?.get('ext_agent_host_id');
    // Jetons : au coffre seulement.
    const stored = secrets.get(`providers/${c.id}`)!;
    expect(stored).toContain(siwc.accessToken());
    expect(spaceText()).not.toContain('jeton-acces');
    expect(spaceText()).not.toContain('jeton-renouvellement');

    // Test : modèles lus (entrée masquée écartée), aucun modèle supposé.
    api.set({ key: siwc.accessToken() });
    const first = await app.call('providers.test', { id: c.id });
    expect(first.models).toEqual(['modele-simule-a', 'modele-simule-b']);
    expect(first.ok).toBe(false);
    c = await app.call('providers.update', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, model: 'modele-simule-a' });
    const t = await app.call('providers.test', { id: c.id });
    expect(t.ok, t.error ?? '').toBe(true);
    c = await app.call('providers.get', { id: c.id });
    expect(c.activationBlockers).toEqual([]);
    c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });

    // Demande réelle : API Responses, `store: false`, `stream: true`, sans `max_output_tokens`.
    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Réunion du lundi : Alice envoie le compte rendu.' };
    const preview = await app.call('providers.preview', input);
    expect(preview.request.url).toBe(`${api.base.openai}/responses`);
    expect(preview.request.headers.authorization).toBe('••••');
    const body = JSON.parse(preview.request.body) as Record<string, unknown>;
    expect(body).toMatchObject({ model: 'modele-simule-a', store: false, stream: true });
    expect(body).not.toHaveProperty('max_output_tokens');
    let r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    expect(r.run.outcome, r.run.error ?? '').toBe('proposed');
    expect(api.requests.at(-1)!.path).toBe('/openai/v1/responses');
    expect(api.requests.at(-1)!.headers.authorization).toBe(`Bearer ${siwc.accessToken()}`);

    // Jeton refusé (401) : un seul renouvellement, sans `scope`, puis reprise ; le nouveau jeton remplace l'ancien au coffre.
    const before = siwc.accessToken();
    api.set({ key: 'jeton-futur' });
    const tokenCalls = siwc.tokenRequests.length;
    const p2 = await app.call('providers.preview', input);
    // Le serveur simulé n'admettra que le jeton rendu par le renouvellement.
    api.set({ key: `jeton-acces-${Number(before.split('-').at(-1)) + 1}` });
    r = await app.call('providers.run', { ...input, fingerprint: p2.fingerprint });
    expect(r.run.outcome, r.run.error ?? '').toBe('proposed');
    const refreshReq = siwc.tokenRequests.at(-1)!;
    expect(siwc.tokenRequests.length).toBe(tokenCalls + 1);
    expect(refreshReq.get('grant_type')).toBe('refresh_token');
    expect(refreshReq.has('scope')).toBe(false);
    expect(refreshReq.get('resource')).toBe('https://api.openai.com/v1');
    expect(secrets.get(`providers/${c.id}`)).toContain(siwc.accessToken());
    expect(spaceText()).not.toContain('jeton-acces');

    // Reconnexion : identifiant attribué réutilisé, même hôte.
    await connect();
    expect(siwc.lastAuthorize?.get('client_id')).toBe(siwc.issuedClientId);
    expect(siwc.lastAuthorize?.has('agent_name_hint')).toBe(false);
    expect(siwc.lastAuthorize?.get('ext_agent_host_id')).toBe(hostId);

    // Déconnexion : jetons effacés du coffre ; l'envoi est alors refusé avant le réseau.
    c = await app.call('providers.disable', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev });
    c = await app.call('providers.clearKey', { id: c.id });
    expect(c.hasKey).toBe(false);
    expect(secrets.get(`providers/${c.id}`)).toBeNull();
    expect(c.activationBlockers.join(' ')).toContain('Connectez votre compte');
    // L'accès est aussi retiré chez OpenAI, par le jeton de renouvellement.
    expect(siwc.revocations).toHaveLength(1);
    expect(siwc.revocations[0]!.get('token')).toMatch(/^jeton-renouvellement-/);
    expect(siwc.revocations[0]!.get('token_type_hint')).toBe('refresh_token');
    expect(c.account?.lastError ?? null).toBeNull();
  });

  it('modèle proposé tout seul après la connexion, puis essayé (D-581)', async () => {
    const c = await connect();
    api.set({ key: siwc.accessToken() });
    const r = await app.call('providers.chooseModel', { id: c.id });
    expect(r.config.model).toBe('modele-simule-a');
    expect(r.test.ok, r.test.error ?? '').toBe(true);
    expect(r.config.enabled).toBe(false);
  });

  it('retrait non confirmé par OpenAI : le poste a tout effacé et la personne est prévenue (D-580)', async () => {
    const c = await connect();
    siwc.set({ failRevoke: true });
    const after = await app.call('providers.clearKey', { id: c.id });
    expect(secrets.get(`providers/${c.id}`)).toBeNull();
    expect(after.hasKey).toBe(false);
    expect(after.account?.lastError).toBe(CHATGPT_REVOKE_UNCONFIRMED);
  });

  it('jeton d’identité falsifié, autre « nonce » ou droit d’usage refusé : rien n’est gardé, la cause est dite', async () => {
    for (const [o, said] of [
      [{ forgeIdToken: true }, 'Signature du jeton d’identité refusée'],
      [{ wrongNonce: true }, 'autre connexion'],
      [{ grantPlan: false }, 'n’a pas accordé l’usage de l’abonnement'],
      // Réponse muette sur les droits : jamais lue comme un accord.
      [{ omitScope: true }, 'n’a pas accordé l’usage de l’abonnement'],
    ] as const) {
      siwc.set({ grantPlan: true, forgeIdToken: false, wrongNonce: false, omitScope: false, ...o });
      const c = await connect();
      expect(c.hasKey).toBe(false);
      expect(c.account?.lastError).toContain(said);
      expect(c.account?.lastError).not.toContain('jeton-acces');
      const id = c.id;
      expect(secrets.get(`providers/${id}`)).toBeNull();
    }
  });

  it('adresse fixée : ni changement d’adresse, ni envoi des jetons ailleurs que l’API du compte', async () => {
    let c = await connect();
    c = await app.call('providers.update', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, model: 'modele-simule-a' });
    await expect(app.call('providers.update', { id: c.id, rev: c.rev, baseUrl: 'https://autre.example.test/v1' })).rejects.toThrow('est fixée');
    await expect(app.call('providers.create', { providerId: 'chatgpt-account', label: 'Autre', baseUrl: 'https://autre.example.test/v1' })).rejects.toThrow('est fixée');
    // Adresse gardée qui ne correspond plus à l'API du compte (espace venu d'ailleurs) : rien n'est envoyé ni ouvert.
    const before = api.requests.length;
    setChatGptEndpointsForTests({ issuer: siwc.base, authorize: `${siwc.base}/api/accounts/authorize`, token: `${siwc.base}/api/accounts/oauth/token`, jwks: `${siwc.base}/.well-known/jwks.json`, discovery: `${siwc.base}/.well-known/openid-configuration`, resource: 'https://api.openai.com/v1', api: 'https://autre.example.test/v1' });
    try {
      const t = await app.call('providers.test', { id: c.id });
      expect(t.ok).toBe(false);
      expect(t.error).toContain('a été modifiée');
      await expect(app.call('providers.connectChatGpt', undefined)).rejects.toThrow('a été modifiée');
    } finally {
      setChatGptEndpointsForTests({ issuer: siwc.base, authorize: `${siwc.base}/api/accounts/authorize`, token: `${siwc.base}/api/accounts/oauth/token`, jwks: `${siwc.base}/.well-known/jwks.json`, discovery: `${siwc.base}/.well-known/openid-configuration`, resource: 'https://api.openai.com/v1', api: api.base.openai });
    }
    expect(api.requests.length).toBe(before);
  });

  it('déconnexion pendant un renouvellement : les jetons ne reviennent pas au coffre', async () => {
    let c = await connect();
    api.set({ key: siwc.accessToken() });
    c = await app.call('providers.update', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, model: 'modele-simule-a' });
    // Jeton refusé (401) : renouvellement lent, déconnexion pendant l'attente.
    api.set({ key: 'jeton-futur' });
    siwc.set({ refreshDelayMs: 300 });
    const pending = app.call('providers.test', { id: c.id });
    await new Promise((r) => setTimeout(r, 100));
    await app.call('providers.clearKey', { id: c.id });
    const t = await pending;
    expect(t.ok).toBe(false);
    expect(secrets.get(`providers/${c.id}`)).toBeNull();
    // Le jeton rendu trop tard est retiré chez OpenAI, comme l'ancien.
    await expect.poll(() => siwc.revocations.length).toBe(2);
    expect(siwc.revocations[0]!.get('token')).not.toBe(siwc.revocations[1]!.get('token'));
  });

  it('une clé saisie est refusée pour une connexion par compte', async () => {
    const c = (await app.call('providers.list', {})).find((x) => x.providerId === 'chatgpt-account')!;
    await expect(app.call('providers.setKey', { id: c.id, key: 'sk-cle-saisie' })).rejects.toThrow('jamais par une clé saisie');
  });
});
