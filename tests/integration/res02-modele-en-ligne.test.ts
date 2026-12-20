/**
 * Audit du 18/12/2026, RES-02 (chantier S4) — une IA dite « locale » qui relaie en ligne. Connecté à un compte, Ollama
 * liste dans son serveur de ce poste des modèles calculés en ligne (`gpt-oss:120b-cloud`, `gemma4:cloud`) et y relaie la
 * demande. Le serveur simulé joue ce serveur local (adresse 127.0.0.1) et liste un modèle de ce poste et deux modèles
 * « cloud ». Attendu : un modèle « cloud » est traité comme une connexion hors du poste — destination dite hors du
 * poste, masquage des noms, montants et coordonnées avant l'envoi (aperçu et corps reçu), mention à l'accord ; le
 * modèle de ce poste garde le comportement d'avant (rien de masqué, « ce poste »).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const LOCAL_MODEL = 'llama3.2';
const CLOUD_MODELS = ['gpt-oss:120b-cloud', 'gemma4:cloud'];
const PERSON = 'Mia Durand-Vasseur';
const OTHER = 'Octave Lemaitre';
const EMAIL = 'octave@mairie.example';
const SPOKEN = `Bonjour à tous. ${PERSON} enverra le compte rendu à ${EMAIL} avant le 5 octobre. ${OTHER} prépare le budget révisé de 12 500 €, à rappeler au 04 70 02 55 00.`;
const SECRETS = [PERSON, 'Durand', OTHER, 'Lemaitre', EMAIL, '12 500', '04 70 02 55 00'];

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;

beforeAll(async () => {
  // Ollama n'exige pas de clé : le serveur simulé non plus.
  server = await startSimulatedAssistantServer({ key: null, models: [LOCAL_MODEL, ...CLOUD_MODELS] });
});
afterAll(async () => {
  await server.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ actions: [] }) });
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('people.add', { name: PERSON });
  await app.call('people.add', { name: OTHER });
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
const input = (configId: string) => ({ configId, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: SPOKEN });

/** Connexion Ollama sur le serveur de « ce poste » (127.0.0.1), modèle choisi dans la liste lue, testée puis activée. */
async function ollama(model: string) {
  let c = await app.call('providers.create', { providerId: 'ollama', baseUrl: server.base.openai });
  expect(c.model).toBeNull();
  const listed = await app.call('providers.test', { id: c.id });
  c = await app.call('providers.get', { id: c.id });
  expect(listed.steps.find((s) => s.label === 'Liste des modèles')?.ok).toBe(true);
  expect((c.options.models ?? []).map((m) => m.id)).toEqual(expect.arrayContaining([LOCAL_MODEL, ...CLOUD_MODELS]));
  c = await app.call('providers.update', { id: c.id, rev: c.rev, model });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return c;
}

describe('RES-02 — modèle en ligne servi par Ollama sur ce poste', () => {
  it.each(CLOUD_MODELS)('« %s » : destination hors du poste, accord qui le dit, texte masqué dans l’aperçu et dans le corps reçu', async (model) => {
    const ready = await ollama(model);
    expect(ready.sendsOutside).toBe(true);
    expect(ready.destination).toBe(`hors du poste : modèle en ligne, transmis par le programme de ce poste (${new URL(server.base.openai).host})`);
    const c = await app.call('providers.enable', { id: ready.id, rev: ready.rev, consent: true, assistants: ['meeting-actions'] });
    expect(c.consent?.destination).toMatch(/^hors du poste : modèle en ligne/);
    const preview = await app.call('providers.preview', input(c.id));
    expect(preview.config.sendsOutside).toBe(true);
    expect(preview.config.destination).toMatch(/^hors du poste : modèle en ligne/);
    for (const secret of SECRETS) expect(preview.request.body, secret).not.toContain(secret);
    expect(preview.request.body).toContain('Personne 1 enverra le compte rendu à Courriel 1');
    expect(preview.dataSent.join(' ')).toContain('remplacé par des étiquettes');
    const run = await app.call('providers.run', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(run.run.error ?? null).toBeNull();
    expect(chats()).toHaveLength(1);
    expect(chats()[0]!.body).toBe(preview.request.body);
    expect(JSON.parse(chats()[0]!.body).model).toBe(model);
    for (const secret of SECRETS) expect(chats()[0]!.body, secret).not.toContain(secret);
  });

  it('témoin : un modèle de ce poste garde « ce poste » et part sans masquage (comportement d’avant)', async () => {
    const ready = await ollama(LOCAL_MODEL);
    expect(ready.sendsOutside).toBe(false);
    expect(ready.destination).toBe(`ce poste (${new URL(server.base.openai).host})`);
    const c = await app.call('providers.enable', { id: ready.id, rev: ready.rev, consent: true, assistants: ['meeting-actions'] });
    const preview = await app.call('providers.preview', input(c.id));
    expect(preview.config.sendsOutside).toBe(false);
    expect(preview.request.body).toContain(PERSON);
    expect(preview.dataSent.join(' ')).not.toContain('remplacé par des étiquettes');
  });

  it('passer d’un modèle de ce poste à un modèle en ligne désactive la connexion et efface l’accord donné pour « ce poste »', async () => {
    const ready = await ollama(LOCAL_MODEL);
    const enabled = await app.call('providers.enable', { id: ready.id, rev: ready.rev, consent: true, assistants: ['meeting-actions'] });
    expect(enabled.enabled).toBe(true);
    const moved = await app.call('providers.update', { id: enabled.id, rev: enabled.rev, model: CLOUD_MODELS[0]! });
    expect(moved.enabled).toBe(false);
    expect(moved.consent).toBeNull();
    expect(moved.sendsOutside).toBe(true);
    await expect(app.call('providers.preview', input(moved.id))).rejects.toThrow(/n’est pas activée/);
    expect(chats()).toHaveLength(0);
  });

  it('accord ancien donné pour « ce poste » sur un modèle en ligne : connexion tenue pour désactivée, envoi refusé, nouvel accord possible', async () => {
    const ready = await ollama(CLOUD_MODELS[0]!);
    const enabled = await app.call('providers.enable', { id: ready.id, rev: ready.rev, consent: true, assistants: ['meeting-actions', 'project'] });
    // État laissé par une version d'avant la correction : accord enregistré avec la destination « ce poste ».
    const db = app.requireSession().db;
    const old = { ...enabled.consent!, destination: `ce poste (${new URL(server.base.openai).host})` };
    db.run('UPDATE provider_configs SET consent = ? WHERE id = ?', JSON.stringify(old), enabled.id);
    const stale = await app.call('providers.get', { id: enabled.id });
    expect(stale.enabled).toBe(false);
    expect(stale.consent).toBeNull();
    await expect(app.call('providers.preview', input(stale.id))).rejects.toThrow(/redonnez votre accord/);
    // Chemin des envois partagés (remplissage d'un champ, registre des envois) : refusé aussi, rien n'est parti.
    const taskId = (await app.call('items.create', { projectId, typeKey: 'tache', title: 'Écrire le courrier', fields: {} })).id;
    await app.call('items.create', { projectId, typeKey: 'histoire', title: `Atelier avec ${PERSON}`, fields: {} });
    await expect(app.call('assistantFill.preview', { configId: stale.id, itemId: taskId, fieldKey: 'histoire' })).rejects.toThrow(/redonnez votre accord/);
    expect(chats()).toHaveLength(0);
    // Nouvel accord : il porte la destination actuelle, et l'envoi part masqué.
    const again = await app.call('providers.enable', { id: stale.id, rev: stale.rev, consent: true, assistants: ['meeting-actions', 'project'] });
    expect(again.enabled).toBe(true);
    expect(again.consent?.destination).toMatch(/^hors du poste : modèle en ligne/);
    server.set({ reply: () => 'H-1' });
    const fill = await app.call('assistantFill.preview', { configId: again.id, itemId: taskId, fieldKey: 'histoire' });
    expect(fill.config.sendsOutside).toBe(true);
    expect(fill.request.body).not.toContain(PERSON);
    expect(fill.request.body).not.toContain('Durand');
  });

  it('la vérification complète d’un modèle en ligne ne le dit pas « IA de ce poste »', async () => {
    server.set({ reply: () => 'OK' });
    const ready = await ollama(CLOUD_MODELS[1]!);
    const v = await app.call('providers.verify', { id: ready.id });
    expect(v.onStation).toBe(false);
  });
});
