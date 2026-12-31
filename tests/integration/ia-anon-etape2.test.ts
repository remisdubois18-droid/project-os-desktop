/**
 * IA-ANON, étape 2 (UC-41) — paramètre « store: false » prouvé sur serveur simulé : transmis au seul service OpenAI,
 * pour une connexion en ligne (effet non vérifié, relance 1) ; l'aperçu dit ce que le corps porte ; une connexion de ce poste
 * garde son corps d'avant. Même moyen d'essai « en ligne » que l'étape 1 (nom `*.localhost` résolu par l'essai).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { RETENTION_NOT_SENT, RETENTION_REQUESTED } from '../../src/core/providers/retention';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-IAANON-0043';
const ONLINE_HOST = 'ia-en-ligne.localhost';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
const realFetch = globalThis.fetch;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: () => JSON.stringify({ answer: 'Rien à signaler.', sources: [] }) });
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => realFetch(typeof input === 'string' ? input.replace(`//${ONLINE_HOST}:`, '//127.0.0.1:') : input, init));
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await server.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Action alpha', fields: {} });
});
afterEach(() => env.cleanup());

const online = (base: string) => base.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);
const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));

async function connect(providerId: string, base: string, extra: Record<string, unknown> = {}) {
  let c = await app.call('providers.create', { providerId, baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true, ...extra } } as never);
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project', 'meeting-actions'] });
}

async function askAll(configId: string) {
  const input = { configId, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question: 'Où en est le projet ?' };
  const preview = await app.call('providers.askPreview', input);
  const result = await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint });
  return { preview, result, body: chats().at(-1)!.body };
}

describe('assistant « Projet »', () => {
  it('service OpenAI en ligne : « store: false » est dans le corps reçu, qui est celui de l’aperçu, et l’aperçu le dit sans rien promettre', async () => {
    const c = await connect('openai', online(server.base.openai));
    const { preview, result, body } = await askAll(c.id);
    expect(result.run.outcome).toBe('answered');
    expect(body).toBe(preview.request.body);
    expect((JSON.parse(body) as { store?: unknown }).store).toBe(false);
    expect(preview.notices).toContain(RETENTION_REQUESTED);
    expect(preview.notices.join(' ')).toContain('n’est pas une garantie');
  });

  it('même fournisseur à une adresse de ce poste : aucun paramètre de conservation, aucune mention', async () => {
    const c = await connect('openai', server.base.openai);
    const { preview, body } = await askAll(c.id);
    expect(body).toBe(preview.request.body);
    expect(Object.keys(JSON.parse(body) as object)).toEqual(['model', 'messages', 'max_completion_tokens', 'stream', 'stream_options']);
    expect(preview.notices).not.toContain(RETENTION_REQUESTED);
    expect(preview.notices).not.toContain(RETENTION_NOT_SENT);
  });

  it('Ollama saisi à une adresse hors du poste (même protocole) : aucun paramètre de conservation, et l’aperçu dit qu’aucune demande ne part', async () => {
    const c = await connect('ollama', online(server.base.openai));
    const { preview, body } = await askAll(c.id);
    expect(Object.keys(JSON.parse(body) as object)).toEqual(['model', 'messages', 'max_tokens', 'stream', 'stream_options']);
    expect(preview.notices).toContain(RETENTION_NOT_SENT);
  });

  it('Anthropic en ligne : corps sans paramètre de plus, l’aperçu dit qu’aucune demande ne part', async () => {
    const c = await connect('anthropic', online(server.base.anthropic));
    const { preview, body } = await askAll(c.id);
    expect(Object.keys(JSON.parse(body) as object).sort()).toEqual(['max_tokens', 'messages', 'model', 'system']);
    expect(preview.notices).toContain(RETENTION_NOT_SENT);
  });
});

describe('assistant « Réunion — actions »', () => {
  const input = (configId: string) => ({ configId, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Préparer le budget révisé avant vendredi.' });

  it('service OpenAI en ligne : « store: false » dans chaque corps, corps reçu = aperçu ; sur ce poste : jamais ce paramètre', async () => {
    const c = await connect('openai', online(server.base.openai));
    server.set({ reply: () => JSON.stringify({ actions: [{ title: 'Préparer le budget révisé', assignee: null, due: null, excerpt: null }] }) });
    const preview = await app.call('providers.preview', input(c.id));
    expect((JSON.parse(preview.request.body) as { store?: unknown }).store).toBe(false);
    const run = await app.call('providers.run', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(run.run.error ?? null).toBeNull();
    expect(chats().at(-1)!.body).toBe(preview.request.body);

    const local = await connect('openai', server.base.openai);
    const localPreview = await app.call('providers.preview', input(local.id));
    expect(Object.keys(JSON.parse(localPreview.request.body) as object)).toEqual(['model', 'messages', 'max_completion_tokens', 'stream', 'stream_options']);
  });
});
