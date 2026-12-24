/** D-613 : « Plusieurs personnes » rempli par l'assistant. Les noms partent masqués ; seules des personnes connues sont écrites. */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';
import { methodeTotaux } from '../fixtures/totaux';

const KEY = 'sk-cle-factice-D613-0001';
const ONLINE_HOST = 'ia-en-ligne.localhost';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let taskId: string;
const realFetch = globalThis.fetch;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => realFetch(typeof input === 'string' ? input.replace(`//${ONLINE_HOST}:`, '//127.0.0.1:') : input, init));
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await server.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  server.set({ mode: 'ok', delayMs: 0, reply: () => 'H-1' });
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const def = methodeTotaux();
  const definition: MethodDefinition = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'participants', label: 'Participants', type: 'people' as const }] } : t)) };
  await app.call('methods.importDefinition', { definition });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'essai.totaux' })).id;
  taskId = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Atelier', fields: { participants: ['Alex Durand'] } })).id;
});
afterEach(() => {
  vi.restoreAllMocks();
  env.cleanup();
});

const online = () => server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);
const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
async function connect(base = online()) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
}
const input = (configId: string) => ({ configId, itemId: taskId, fieldKey: 'participants', instruction: 'Ajoute Sam Petit.' });

describe('champ à plusieurs personnes rempli par l’assistant', () => {
  it('les noms partent sous une étiquette, et la réponse les retrouve', async () => {
    await app.call('people.add', { name: 'Sam Petit' });
    const c = await connect();
    const preview = await app.call('assistantFill.preview', input(c.id));
    expect(preview.request.body).not.toMatch(/Durand|Petit/);
    const labels = [...new Set(preview.request.body.match(/Personne \d+/g))].slice(0, 2);
    expect(labels).toHaveLength(2);
    server.set({ reply: () => labels.join('\n') });
    const r = await app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(r.error).toBeNull();
    expect([...(r.item!.fields.participants as string[])].sort()).toEqual(['Alex Durand', 'Sam Petit']);
    expect(chats().at(-1)!.body).not.toMatch(/Durand|Petit/);
  });

  it('un nom inconnu : rien n’est écrit, aucune fiche n’est inscrite', async () => {
    const c = await connect();
    const preview = await app.call('assistantFill.preview', input(c.id));
    server.set({ reply: () => 'Alex Durand\nInconnu Total' });
    const r = await app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(r.error).toContain('ne désigne pas une personne connue');
    expect((await app.call('items.get', { id: taskId })).fields.participants).toEqual(['Alex Durand']);
    expect((await app.call('people.list')).people.map((p) => p.name)).toEqual(['Alex Durand']);
  });
});
