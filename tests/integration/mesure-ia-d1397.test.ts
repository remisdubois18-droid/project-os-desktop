/** D-1397, par l'API réelle du backend contre le serveur simulé : mesure d'une IA de ce poste, et modèle d'Ollama exécuté sur ses serveurs. */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { DataClassKey } from '../../src/core/providers/data-classes';
import { MEASURE_LOCAL_ONLY } from '../../src/backend/modules/providers/measure';
import { ASK_IN_FLIGHT } from '../../src/backend/modules/providers/ask-service';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const MODEL = 'modele-simule-a';
const ZOE = 'Zoé Vasseur-Lemaitre';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ models: [MODEL, 'essai:cloud'] });
});
afterAll(() => server.close());
beforeEach(async () => {
  server.set({ reply: () => 'La liste compte des actions à faire.' });
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte confidentielle', methodKey: 'builtin.simple' })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le fournisseur secret', fields: { responsable: ZOE } });
});
afterEach(() => {
  server.set({ halfway: undefined, broken: null, whole: false, cut: false, loaded: undefined, reply: () => 'La liste compte des actions à faire.' });
  env.cleanup();
});

async function connect(model = MODEL, classes: DataClassKey[] = []) {
  const created = await app.call('providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model });
  expect((await app.call('providers.test', { id: created.id })).ok).toBe(true);
  const { rev } = await app.call('providers.get', { id: created.id });
  const c = await app.call('providers.enable', { id: created.id, rev, consent: true, assistants: ['project'] });
  await app.call('assistantSettings.setDataClasses', { classes });
  if (classes.length) await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes, consent: true });
  return c;
}
/** Demandes de réponse reçues par le serveur depuis `from`. */
const asked = (from: number) => server.requests.slice(from).filter((r) => r.method === 'POST');
const slowly = () => server.set({ halfway: () => new Promise((r) => setTimeout(r, 40)) });

describe('mesurer une IA de ce poste', () => {
  it('rend ses vitesses, son contexte et le temps pour le projet ; rien du projet n’est envoyé, rien n’est gardé', async () => {
    const c = await connect();
    slowly();
    server.set({ loaded: { [MODEL]: 4096 }, cut: true, reply: () => 'La liste compte des actions à faire et des actions terminées.' });
    const from = server.requests.length;
    const events = () => app.currentSession!.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const before = events();
    const m = await app.call('providers.measure', { configId: c.id, projectId });
    expect(m).toMatchObject({ model: MODEL, context: 4096, speed: { thinks: false }, project: { fits: expect.any(Boolean) } });
    expect(m.speed.readPerSecond).toBeGreaterThan(0);
    // 34 jetons annoncés, avec 40 ms d'attente au milieu ; sur une machine occupée, le premier morceau peut être vu en retard. Sans la durée, ce serait 33 000.
    expect(m.speed.writePerSecond).toBeLessThan(33 / 0.01);
    expect(m.project!.chars).toBeGreaterThan(500);
    expect(m.project!.totalSeconds).toBeGreaterThan(m.project!.firstSeconds);
    const sent = asked(from);
    expect(sent).toHaveLength(2);
    expect(sent.map((r) => r.body).join('')).not.toMatch(/Refonte|secret|Vasseur/);
    expect(events()).toBe(before);
    expect(await app.call('providers.askRuns', {})).toEqual([]);
  });

  it('la taille est celle d’une vraie question, masquage et classes comprises', async () => {
    const c = await connect(MODEL, ['project.people']);
    slowly();
    const typeKeys = (await app.call('projects.get', { id: projectId })).method.definition.objectTypes.map((t) => t.key);
    const { size } = await app.call('providers.askPreview', { configId: c.id, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys }, question: 'Où en est ce projet ?' });
    // `size` compte aussi l'habillage de la demande (modèle, échappements).
    const { chars } = (await app.call('providers.measure', { configId: c.id, projectId })).project!;
    expect(size - chars).toBeGreaterThan(0);
    expect(size - chars).toBeLessThan(size * 0.1);
  });

  it('sans projet, ou sans accord pour les questions : vitesses seules', async () => {
    const c = await connect();
    slowly();
    expect((await app.call('providers.measure', { configId: c.id })).project).toBeNull();
    const { rev } = await app.call('providers.get', { id: c.id });
    const off = await app.call('providers.disable', { id: c.id, rev });
    await app.call('providers.enable', { id: c.id, rev: off.rev, consent: true, assistants: ['administration'] });
    const m = await app.call('providers.measure', { configId: c.id, projectId });
    expect(m).toMatchObject({ project: null, context: null, speed: { readPerSecond: expect.any(Number) } });
  });

  it('une demande à la fois, et « Arrêter » l’arrête', async () => {
    const c = await connect();
    let arrived!: () => void;
    const started = new Promise<void>((r) => (arrived = r));
    let go!: () => void;
    server.set({ halfway: () => (arrived(), new Promise<void>((r) => (go = r))) });
    const pending = app.call('providers.measure', { configId: c.id, projectId });
    const stopped = expect(pending).rejects.toMatchObject({ code: 'CANCELLED' });
    await started;
    await expect(app.call('providers.measure', { configId: c.id, projectId })).rejects.toThrow(ASK_IN_FLIGHT);
    await app.call('providers.cancelAsk', { configId: c.id });
    await stopped;
    go();
    slowly();
    expect((await app.call('providers.measure', { configId: c.id, projectId })).model).toBe(MODEL);
  });

  it('un logiciel qui répond d’un bloc ne se mesure pas : dit clairement', async () => {
    const c = await connect();
    server.set({ whole: true });
    await expect(app.call('providers.measure', { configId: c.id, projectId })).rejects.toThrow(/n’a pas répondu au fur et à mesure/);
  });

  it('mémoire du poste : un nombre entier de Go', async () => {
    const { gigabytes } = await app.call('providers.stationMemory');
    expect(Number.isInteger(gigabytes) && gigabytes > 0).toBe(true);
  });
});

describe('modèle d’Ollama exécuté sur ses serveurs', () => {
  const question = (configId: string) => ({ configId, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question: 'Combien ?' });

  it('traité comme un service en ligne : destination dite, noms masqués, pas de mesure', async () => {
    const c = await connect('essai:cloud', ['project.people']);
    expect(c).toMatchObject({ sendsOutside: true, destination: expect.stringMatching(/^hors du poste : serveurs d’Ollama, par 127\.0\.0\.1/) });
    await expect(app.call('providers.measure', { configId: c.id, projectId })).rejects.toThrow(MEASURE_LOCAL_ONLY);
    const q = question(c.id);
    const from = server.requests.length;
    server.set({ reply: () => JSON.stringify({ answer: 'Une action.', sources: [] }) });
    const p = await app.call('providers.askPreview', q);
    await app.call('providers.ask', { ...q, fingerprint: p.fingerprint });
    const body = asked(from).map((r) => r.body).join('');
    expect(body).toMatch(/Personne \d+/);
    expect(body).not.toContain('Vasseur');
  });

  it('un accord donné quand la connexion se disait « ce poste » ne vaut plus : rien ne part', async () => {
    const c = await connect('essai:cloud');
    const db = app.currentSession!.db;
    const row = db.get<{ consent: string }>('SELECT consent FROM provider_configs WHERE id = ?', c.id)!;
    db.run('UPDATE provider_configs SET consent = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(row.consent), destination: 'ce poste (127.0.0.1:11434)' }), c.id);
    const from = server.requests.length;
    const q = question(c.id);
    await expect(app.call('providers.askPreview', q).then((p) => app.call('providers.ask', { ...q, fingerprint: p.fingerprint }))).rejects.toThrow(/serveurs d’Ollama, pas sur ce poste/);
    expect(asked(from)).toEqual([]);
    // Accord redonné : la destination est dite, et la question part.
    const { rev } = await app.call('providers.get', { id: c.id });
    const off = await app.call('providers.disable', { id: c.id, rev });
    await app.call('providers.enable', { id: c.id, rev: off.rev, consent: true, assistants: ['project'] });
    const p = await app.call('providers.askPreview', q);
    await app.call('providers.ask', { ...q, fingerprint: p.fingerprint });
    expect(asked(from).length).toBeGreaterThan(0);
  });
});
