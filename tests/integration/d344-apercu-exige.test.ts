/**
 * D-344 (US-050, constat SEC-08 de l'audit) — un envoi à une IA n'est accepté qu'après un aperçu fait par ce poste,
 * une seule fois, et masque tout ce qui ne reste pas sur le poste (une IA « locale » d'un autre poste du réseau
 * comprise). API réelle contre le serveur d'assistant simulé.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-D344-cle-factice-0001';
/** Adresse d'un autre poste du réseau (IA « locale » d'un collègue, liaison http acceptée par la case explicite). */
const LAN_HOST = '192.168.1.20';
const REPLY = JSON.stringify({ actions: [{ title: 'Relancer Personne 1', assignee: null, due: null, excerpt: null }] });
const realFetch = globalThis.fetch;

let server: SimulatedAssistantServer;
let env: TestEnv;
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: () => REPLY });
  // Transport de l'essai : l'adresse du réseau local est servie par le serveur simulé ; le produit n'en sait rien.
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => realFetch(typeof input === 'string' ? input.replace(`//${LAN_HOST}:`, '//127.0.0.1:') : input, init));
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await server.close();
});
afterEach(() => env?.cleanup());

const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions'));

async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: string }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: string };
    return { code: x.code, message: x.message ?? '' };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

async function setup(base: string): Promise<{ app: BackendApp; input: { configId: string; projectId: string; assistant: 'meeting-actions'; targetTypeKey: string; text: string } }> {
  env = testEnv();
  const app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  await app.call('people.add', { name: 'Martin Jean' });
  const d = PROVIDER_CATALOG.find((x) => x.capability === 'assistant' && x.protocol === 'openai')!;
  let c = await app.call('providers.create', { providerId: d.id, baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
  return { app, input: { configId: c.id, projectId, assistant: 'meeting-actions', targetTypeKey: 'action', text: 'Martin Jean, agent du service RH. Martin relancera M. Dupont le 12 janvier.' } };
}

describe('D-344 — aperçu exigé avant l’envoi (providers.run)', () => {
  it('un aperçu sert une fois : l’empreinte rejouée est refusée, rien ne part', async () => {
    const { app, input } = await setup(server.base.openai);
    const { fingerprint } = await app.call('providers.preview', input);
    const before = chats().length;
    const ok = await app.call('providers.run', { ...input, fingerprint });
    expect(ok.run.outcome).toBe('proposed');
    expect(chats().length).toBe(before + 1);
    // Aperçu déjà confirmé : rejouer l'empreinte, pourtant recalculée à l'identique, est refusé.
    expect(await failure(app.call('providers.run', { ...input, fingerprint }))).toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Aucun aperçu en cours/) });
    expect(chats().length).toBe(before + 1);
  });

  it('un envoi refusé (texte changé) ne consomme pas l’aperçu', async () => {
    const { app, input } = await setup(server.base.openai);
    const { fingerprint } = await app.call('providers.preview', input);
    expect(await failure(app.call('providers.run', { ...input, text: `${input.text} (modifié)`, fingerprint }))).toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/ont changé depuis l’aperçu/) });
    expect((await app.call('providers.run', { ...input, fingerprint })).run.outcome).toBe('proposed');
  });

  it('empreinte jamais rendue par un aperçu : refusée', async () => {
    const { app, input } = await setup(server.base.openai);
    const before = chats().length;
    expect(await failure(app.call('providers.run', { ...input, fingerprint: 'f'.repeat(64) }))).toMatchObject({ code: 'CONFLICT' });
    expect(chats().length).toBe(before);
  });
});

describe('D-344 — IA d’un autre poste du réseau : masquée comme un service en ligne', () => {
  it('adresse 192.168.x : « hors du poste », noms masqués dans l’aperçu et dans ce qui part', async () => {
    const { app, input } = await setup(`http://${LAN_HOST}:${new URL(server.base.openai).port}${new URL(server.base.openai).pathname}`);
    const preview = await app.call('providers.preview', input);
    expect(preview.config.sendsOutside).toBe(true);
    expect(preview.config.destination).toMatch(/hors du poste/);
    const before = chats().length;
    await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    const sent = chats().slice(before).map((r) => r.body).join('\n');
    expect(sent).toContain('Personne 1');
    for (const secret of ['Martin', 'Jean', 'Dupont']) expect(sent, secret).not.toContain(secret);
  });

  it('IA de ce poste (127.0.0.1) : rien ne quitte le poste, rien n’est masqué', async () => {
    const { app, input } = await setup(server.base.openai);
    const preview = await app.call('providers.preview', input);
    expect(preview.config.sendsOutside).toBe(false);
    expect(preview.request.body).toContain('Martin Jean');
  });
});
