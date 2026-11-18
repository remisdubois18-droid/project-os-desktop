/**
 * IA-ANON, étape 3 (UC-41) — remplissage annulable d'un champ par l'assistant, prouvé contre un serveur simulé :
 * le champ est écrit tout de suite par une écriture ordinaire (`items.update`, visible à l'historique), marqué « rempli
 * par l'assistant » dans une table du poste **sans aucune valeur**, annulable ; un champ changé depuis n'est pas écrasé ;
 * aucune réponse n'est gardée. Même moyen d'essai « en ligne » que l'étape 1.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-IAANON-0045';
const ONLINE_HOST = 'ia-en-ligne.localhost';
const PERSON = 'Mia Durand-Vasseur';
const BEFORE = 'Ancienne description à remplacer';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
let itemId: string;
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
  server.set({ mode: 'ok', delayMs: 0, reply: () => 'Personne 1 relance le prestataire et confirme la date.' });
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('people.add', { name: PERSON });
  itemId = (await app.call('items.create', { projectId, typeKey: 'action', title: `Relancer le prestataire avec ${PERSON}`, fields: { description: BEFORE, responsable: PERSON } })).id;
});
afterEach(() => env.cleanup());

const online = () => server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);
const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
async function connect(base = online(), assistants = ['project']) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}
const input = (configId: string, fieldKey = 'description') => ({ configId, itemId, fieldKey, instruction: 'Rédige une description courte.' });
async function fillOnce(configId: string, fieldKey = 'description') {
  const preview = await app.call('assistantFill.preview', input(configId, fieldKey));
  const result = await app.call('assistantFill.fill', { ...input(configId, fieldKey), fingerprint: preview.fingerprint });
  return { preview, result };
}
const rejected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};
const db = () => app.requireSession().db;
const FILLED = `${PERSON} relance le prestataire et confirme la date.`;

describe('remplir un champ', () => {
  it('aperçu : texte exact masqué pour une connexion en ligne ; rien n’est écrit ni envoyé avant la confirmation', async () => {
    const c = await connect();
    const preview = await app.call('assistantFill.preview', input(c.id));
    expect(preview.field).toMatchObject({ key: 'description' });
    expect(preview.config.sendsOutside).toBe(true);
    for (const secret of [PERSON, 'Durand']) expect(preview.request.body).not.toContain(secret);
    expect(preview.request.body).toContain('Relancer le prestataire avec Personne 1');
    expect(preview.request.body).toContain('Rédige une description courte.');
    expect(preview.notices.join(' ')).toContain('remplacé par des étiquettes');
    expect(chats()).toHaveLength(0);
    expect((await app.call('items.get', { id: itemId })).fields.description).toBe(BEFORE);
  });

  it('remplit tout de suite : écriture ordinaire visible à l’historique, marque sans valeur, réponse retraduite, corps reçu = aperçu', async () => {
    const c = await connect();
    const { preview, result } = await fillOnce(c.id);
    expect(result.error).toBeNull();
    expect(chats().at(-1)!.body).toBe(preview.request.body);
    expect(result.item!.fields.description).toBe(FILLED);
    expect((await app.call('items.get', { id: itemId })).fields.description).toBe(FILLED);
    // Écriture ordinaire : un événement « modifié » de l'élément, avec la valeur d'avant et celle d'après.
    const events = await app.call('history.list', { entityId: itemId });
    const change = events.flatMap((e) => e.changes).find((x) => x.field === 'fields.description');
    expect(change).toMatchObject({ before: BEFORE, after: FILLED });
    // Marque « rempli par l'assistant » : champ, élément, connexion, tailles ; aucune valeur, ni d'avant, ni d'après.
    const marks = await app.call('assistantFill.marks', { projectId, itemId });
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ itemId, fieldKey: 'description', fieldLabel: expect.any(String), undoneAt: null, undoable: true });
    const stored = JSON.stringify(db().all('SELECT * FROM provider_fills'));
    for (const value of [BEFORE, FILLED, PERSON, 'Personne 1', 'relance']) expect(stored, value).not.toContain(value);
  });

  it('l’IA ne garde rien : aucune réponse gardée pour ce geste', async () => {
    const c = await connect();
    await fillOnce(c.id);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_answers')!.n).toBe(0);
    expect(await app.call('providers.answers', { projectId })).toEqual([]);
  });

  it('seulement un texte court ou long : un champ « personne », une date ou un champ inconnu sont refusés avant tout envoi', async () => {
    const c = await connect();
    for (const key of ['responsable', 'echeance', 'inexistant']) {
      const refusal = await rejected(app.call('assistantFill.preview', input(c.id, key)));
      expect(refusal.code, key).toBe('VALIDATION');
    }
    expect(chats()).toHaveLength(0);
  });

  it('sans accord de la connexion pour l’assistant Projet : refus avant tout envoi', async () => {
    const c = await connect(online(), ['meeting-actions']);
    expect((await rejected(app.call('assistantFill.preview', input(c.id)))).code).toBe('VALIDATION');
    expect(chats()).toHaveLength(0);
  });

  it('élément modifié depuis l’aperçu : rien n’est envoyé ni écrit', async () => {
    const c = await connect();
    const preview = await app.call('assistantFill.preview', input(c.id));
    const item = await app.call('items.get', { id: itemId });
    await app.call('items.update', { id: itemId, rev: item.rev, fields: { description: 'Saisie de la personne' } });
    expect((await rejected(app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint }))).code).toBe('CONFLICT');
    expect(chats()).toHaveLength(0);
    expect((await app.call('items.get', { id: itemId })).fields.description).toBe('Saisie de la personne');
  });

  it('échec du service : rien n’est écrit dans le champ, l’échec est tracé sans contenu', async () => {
    const c = await connect();
    const preview = await app.call('assistantFill.preview', input(c.id));
    server.set({ mode: 'server-error' });
    const result = await app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(result.error).toEqual(expect.any(String));
    expect(result.item).toBeNull();
    expect((await app.call('items.get', { id: itemId })).fields.description).toBe(BEFORE);
    expect(await app.call('assistantFill.marks', { projectId, itemId })).toEqual([]);
    expect(db().all<{ outcome: string }>('SELECT outcome FROM provider_fills').map((r) => r.outcome)).toEqual(['failed']);
  });
});

describe('annuler', () => {
  it('rend la valeur d’avant par une écriture ordinaire, visible à l’historique ; la marque est dite annulée', async () => {
    const c = await connect();
    const { result } = await fillOnce(c.id);
    const undone = await app.call('assistantFill.undo', { id: result.mark!.id, itemId });
    expect(undone.item.fields.description).toBe(BEFORE);
    expect(undone.mark.undoneAt).toEqual(expect.any(String));
    const changes = (await app.call('history.list', { entityId: itemId })).flatMap((e) => e.changes).filter((x) => x.field === 'fields.description');
    expect(changes).toHaveLength(2);
    expect(changes).toContainEqual({ field: 'fields.description', before: FILLED, after: BEFORE });
    // Une marque annulée ne s'annule pas deux fois.
    expect((await rejected(app.call('assistantFill.undo', { id: result.mark!.id, itemId }))).code).toBe('CONFLICT');
  });

  it('un champ changé depuis n’est pas écrasé : refus clair, la valeur de la personne reste', async () => {
    const c = await connect();
    const { result } = await fillOnce(c.id);
    await app.call('items.update', { id: itemId, rev: result.item!.rev, fields: { description: 'Corrigé à la main' } });
    const refusal = await rejected(app.call('assistantFill.undo', { id: result.mark!.id, itemId }));
    expect(refusal.code).toBe('CONFLICT');
    expect(refusal.message).toContain('modifié depuis');
    expect((await app.call('items.get', { id: itemId })).fields.description).toBe('Corrigé à la main');
    const marks = await app.call('assistantFill.marks', { projectId, itemId });
    expect(marks[0]).toMatchObject({ undoneAt: null, undoable: false });
  });

  it('un autre champ changé depuis : l’annulation reste possible et ne touche que le champ rempli', async () => {
    const c = await connect();
    const { result } = await fillOnce(c.id);
    await app.call('items.update', { id: itemId, rev: result.item!.rev, fields: { echeance: '2026-12-24' } });
    const undone = await app.call('assistantFill.undo', { id: result.mark!.id, itemId });
    expect(undone.item.fields.description).toBe(BEFORE);
    expect(undone.item.fields.echeance).toBe('2026-12-24');
  });

  it('un champ vide avant le remplissage redevient vide', async () => {
    const empty = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Sans description', fields: {} })).id;
    const c = await connect();
    const p = { configId: c.id, itemId: empty, fieldKey: 'description' };
    const preview = await app.call('assistantFill.preview', p);
    const result = await app.call('assistantFill.fill', { ...p, fingerprint: preview.fingerprint });
    const undone = await app.call('assistantFill.undo', { id: result.mark!.id, itemId: empty });
    expect(undone.item.fields.description ?? null).toBeNull();
  });
});

describe('espace d’équipe : pas de remplissage dans cette version', () => {
  it('aperçu, remplissage et annulation refusés avec un message clair ; rien n’est envoyé ni écrit', async () => {
    const c = await connect();
    const { result } = await fillOnce(c.id);
    const sent = chats().length;
    await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    for (const attempt of [app.call('assistantFill.preview', input(c.id)), app.call('assistantFill.fill', { ...input(c.id), fingerprint: 'f'.repeat(64) }), app.call('assistantFill.undo', { id: result.mark!.id, itemId })]) {
      const refusal = await rejected(attempt);
      expect(refusal.code).toBe('VALIDATION');
      expect(refusal.message).toContain('espace individuel');
    }
    expect(chats().length).toBe(sent);
    expect((await app.call('items.get', { id: itemId })).fields.description).toBe(FILLED);
  });
});
