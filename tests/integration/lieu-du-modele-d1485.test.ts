/** D-1485, par l'API réelle du backend contre le serveur simulé : un modèle joint sur ce poste, mais exécuté ailleurs, est un service en ligne. */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ONLINE_FORBIDDEN } from '../../src/core/providers/project-rules';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const MODEL = 'assistant-equipe';
const AWAY = 'https://ollama.com:443';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ models: [MODEL, 'autre'], reply: () => JSON.stringify({ answer: 'Une action.', sources: [] }) });
});
afterAll(() => server.close());
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer Zoé Vasseur-Lemaitre', fields: { responsable: 'Zoé Vasseur-Lemaitre' } });
});
afterEach(() => {
  server.set({ ollama: undefined, during: undefined, mimics: undefined });
  env.cleanup();
});

const get = (id: string) => app.call('providers.get', { id });
async function agree(id: string) {
  const { rev } = await get(id);
  const c = await app.call('providers.enable', { id, rev, consent: true, assistants: ['project'] });
  await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
  await app.call('assistantSettings.acceptDataClasses', { configId: id, classes: ['project.people'], consent: true });
  return c;
}
async function connect() {
  const { id } = await app.call('providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: MODEL });
  const test = await app.call('providers.test', { id });
  expect(test.ok).toBe(true);
  return { ...(await agree(id)), test };
}
async function ask(configId: string) {
  const q = { configId, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question: 'Combien ?' };
  const { fingerprint } = await app.call('providers.askPreview', q);
  return app.call('providers.ask', { ...q, fingerprint });
}
/** Questions et tests reçus par le modèle depuis `from`. */
const received = (from: number) => server.requests.slice(from).filter((r) => r.path.endsWith('/chat/completions')).map((r) => r.body);

describe('modèle exécuté ailleurs, quel que soit son nom', () => {
  it('dit au test : destination montrée, noms masqués, accord donné pour ce lieu', async () => {
    server.set({ ollama: { [MODEL]: AWAY } });
    const c = await connect();
    expect(c.test.steps).toContainEqual({ label: 'Lieu du modèle', ok: true, detail: expect.stringContaining('serveurs d’Ollama') });
    expect(c).toMatchObject({ sendsOutside: true, enabled: true, destination: expect.stringMatching(/^hors du poste : serveurs d’Ollama, par 127/), consent: { destination: expect.stringMatching(/^hors du poste/) } });
    const from = server.requests.length;
    expect((await ask(c.id)).run.outcome).toBe('answered');
    const body = received(from).join('');
    expect(body).toMatch(/Personne \d+/);
    expect(body).not.toContain('Vasseur');
  });

  it('un projet fermé aux IA en ligne lui est fermé', async () => {
    server.set({ ollama: { [MODEL]: AWAY } });
    const c = await connect();
    await app.call('assistantSettings.setProjectRules', { projectId, onlineForbidden: true, alwaysPreview: false, words: [] });
    await expect(ask(c.id)).rejects.toThrow(ONLINE_FORBIDDEN);
  });

  it('parti du poste après l’accord : rien n’est envoyé, connexion désactivée, puis un nouvel accord suffit', async () => {
    server.set({ ollama: { [MODEL]: null } });
    const c = await connect();
    expect(c).toMatchObject({ sendsOutside: false, destination: expect.stringMatching(/^ce poste/) });
    server.set({ ollama: { [MODEL]: AWAY } });
    const from = server.requests.length;
    const refused = await ask(c.id);
    expect(refused).toMatchObject({ run: { outcome: 'failed' }, error: expect.stringContaining('hors de ce poste (serveurs d’Ollama) : rien n’a été envoyé') });
    expect(received(from)).toEqual([]);
    const off = await get(c.id);
    expect(off).toMatchObject({ enabled: false, consent: null, sendsOutside: true, activationBlockers: [expect.stringContaining('test de connexion')] });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    expect((await agree(c.id)).enabled).toBe(true);
    expect((await ask(c.id)).run.outcome).toBe('answered');
    expect(received(from).join('')).not.toContain('Vasseur');
  });

  it('un nouveau test le remarque aussi, et retire l’accord', async () => {
    server.set({ ollama: { [MODEL]: null } });
    const c = await connect();
    server.set({ ollama: { [MODEL]: 'http://ia.exemple.test:8080' } });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    expect(await get(c.id)).toMatchObject({ enabled: false, consent: null, destination: expect.stringMatching(/^hors du poste : ia\.exemple\.test:8080, par 127/), lastTest: { current: true } });
  });

  it('connexion coupée pendant que le lieu est demandé : rien ne part', async () => {
    server.set({ ollama: { [MODEL]: null } });
    const c = await connect();
    const from = server.requests.length;
    server.set({ during: async (path) => void (path.endsWith('/api/show') && (await app.call('providers.disable', { id: c.id, rev: (await get(c.id)).rev }))) });
    expect((await ask(c.id)).error).toMatch(/rien n’a été envoyé/);
    expect(received(from)).toEqual([]);
  });

  it('accord sur les personnes retiré pendant que le lieu est demandé : rien ne part', async () => {
    server.set({ ollama: { [MODEL]: null } });
    const c = await connect();
    const from = server.requests.length;
    server.set({ during: async (path) => void (path.endsWith('/api/show') && (await app.call('assistantSettings.setDataClasses', { classes: [] }))) });
    expect((await ask(c.id)).error).toMatch(/rien n’a été envoyé/);
    expect(received(from)).toEqual([]);
  });

  it('parti du poste entre deux parties d’un compte rendu, vu par un test : la seconde partie ne part pas', async () => {
    server.set({ ollama: { [MODEL]: null } });
    const { id } = await app.call('providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: MODEL });
    await app.call('providers.test', { id });
    await app.call('providers.enable', { id, rev: (await get(id)).rev, consent: true });
    const input = { configId: id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Zoé Vasseur-Lemaitre relance le fournisseur avant lundi.\n\n'.repeat(1500) };
    const { fingerprint } = await app.call('providers.preview', input);
    const from = server.requests.length;
    let parts = 0;
    server.set({
      during: async (path) => {
        if (!path.endsWith('/chat/completions') || parts++ > 0) return;
        server.set({ ollama: { [MODEL]: AWAY } });
        await app.call('providers.test', { id });
      },
    });
    const r = await app.call('providers.run', { ...input, fingerprint });
    expect(r.run.error).toMatch(/rien n’a été envoyé/);
    expect(received(from).filter((b) => b.includes('Vasseur'))).toHaveLength(1);
  });

  it('l’écran ne peut ni l’effacer ni l’inventer ; un autre modèle repart de zéro', async () => {
    server.set({ ollama: { [MODEL]: AWAY, autre: null } });
    const c = await connect();
    const now = await get(c.id);
    const { runsAt, ...without } = now.options;
    expect(runsAt).toBe('ollama.com');
    const kept = await app.call('providers.update', { id: c.id, rev: now.rev, options: { ...without, costNote: 'Gratuit' } });
    expect(kept).toMatchObject({ enabled: true, sendsOutside: true });
    const moved = await app.call('providers.update', { id: c.id, rev: kept.rev, model: 'autre' });
    expect(moved.sendsOutside).toBe(false);
    const { id } = await app.call('providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: MODEL, options: { runsAt: 'exemple.test' } });
    expect((await get(id)).options.runsAt).toBeUndefined();
  });
});

describe('quand le lieu n’est pas dit', () => {
  it('Ollama sans fiche lisible, ou sans ce modèle : rien n’est envoyé', async () => {
    server.set({ ollama: { [MODEL]: null } });
    const c = await connect();
    const from = server.requests.length;
    server.set({ ollama: { [MODEL]: 'muet' } });
    expect((await ask(c.id)).error).toMatch(/ne dit pas où s’exécute/);
    server.set({ ollama: {} });
    expect((await ask(c.id)).error).toMatch(/ne connaît pas le modèle/);
    expect(received(from)).toEqual([]);
    expect((await get(c.id)).enabled).toBe(true);
  });

  it('un modèle du poste dont le nom finit par « cloud » reste traité comme en ligne, sans se contredire', async () => {
    server.set({ ollama: { 'equipe-cloud': null }, models: [MODEL, 'autre', 'equipe-cloud'] });
    const { id } = await app.call('providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: 'equipe-cloud' });
    const test = await app.call('providers.test', { id });
    expect(test).toMatchObject({ ok: true });
    expect(test.steps.map((s) => s.label)).not.toContain('Lieu du modèle');
    expect((await get(id)).sendsOutside).toBe(true);
  });

  it.each(['half', 'cuts'] as const)('un logiciel du poste qui imite Ollama à moitié (%s) fonctionne', async (mimics) => {
    server.set({ mimics });
    const c = await connect();
    expect(c.sendsOutside).toBe(false);
    expect((await ask(c.id)).run.outcome).toBe('answered');
  });

  it('un autre logiciel du poste garde la règle de l’adresse', async () => {
    const c = await connect();
    expect(c.sendsOutside).toBe(false);
    const from = server.requests.length;
    expect((await ask(c.id)).run.outcome).toBe('answered');
    expect(received(from).join('')).toContain('Vasseur');
  });
});
