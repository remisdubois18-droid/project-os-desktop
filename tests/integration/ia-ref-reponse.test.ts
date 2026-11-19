/**
 * IA-REF (UC-41) — champ « référence » : la réponse de l'assistant est vérifiée avant toute écriture (une référence de
 * la liste envoyée, du bon type), le champ rempli est marqué et annulable, une liste changée depuis l'aperçu refuse
 * l'envoi, et l'accord « Projet » de la connexion suffit. Même moyen d'essai « en ligne » qu'IA-ANON.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { Item } from '../../src/core/contracts/entities';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-IAREF-0003';
const ONLINE_HOST = 'ia-en-ligne.localhost';
const PERSON = 'Mia Durand-Vasseur';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
let taskId: string;
let h1: Item;
let h2: Item;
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
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('people.add', { name: PERSON });
  taskId = (await app.call('items.create', { projectId, typeKey: 'tache', title: 'Écrire le courrier', fields: {} })).id;
  h1 = await app.call('items.create', { projectId, typeKey: 'histoire', title: `Atelier avec ${PERSON}`, fields: {} });
  h2 = await app.call('items.create', { projectId, typeKey: 'histoire', title: 'Annuaire des agents', fields: {} });
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Action d’un autre type', fields: {} });
  reply('H-2');
});
afterEach(() => env.cleanup());

const reply = (text: string) => server.set({ mode: 'ok', delayMs: 0, reply: () => text });
const online = () => server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);
const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
async function connect(base = online(), assistants = ['project']) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}
const input = (configId: string) => ({ configId, itemId: taskId, fieldKey: 'histoire' });
async function fillOnce(configId: string) {
  const preview = await app.call('assistantFill.preview', input(configId));
  const result = await app.call('assistantFill.fill', { ...input(configId), fingerprint: preview.fingerprint });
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
const field = async () => (await app.call('items.get', { id: taskId })).fields.histoire ?? null;
const fills = () => db().all<{ outcome: string; error_kind: string | null }>('SELECT outcome, error_kind FROM provider_fills ORDER BY rowid');

describe('réponse vérifiée', () => {
  it('« H-2 » ou « [H-2] », seule sur une ligne : l’identifiant de l’élément est écrit par une écriture ordinaire, marquée', async () => {
    const c = await connect();
    for (const text of ['H-2', '[H-1]', ' \nH-2\n']) {
      reply(text);
      const { result } = await fillOnce(c.id);
      expect(result.error, text).toBeNull();
      expect(await field(), text).toBe(text.includes('H-1') ? h1.id : h2.id);
    }
    const changes = (await app.call('history.list', { entityId: taskId })).flatMap((e) => e.changes).filter((x) => x.field === 'fields.histoire');
    expect(changes).toHaveLength(3);
    expect(changes).toContainEqual({ field: 'fields.histoire', before: h2.id, after: h1.id });
    const marks = await app.call('assistantFill.marks', { projectId, itemId: taskId });
    expect(marks).toHaveLength(3);
    expect(marks[0]).toMatchObject({ fieldKey: 'histoire', fieldLabel: 'Élément du carnet', undoneAt: null, undoable: true });
  });

  it('refusées sans écriture, avec une trace d’échec sans contenu : hors liste, autre type, titre, deux références, étiquette, forme voisine, vide', async () => {
    const c = await connect();
    const action = (await app.call('items.list', { projectId, typeKeys: ['action'] }))[0]!;
    const cases: [string, string][] = [
      ['H-99', 'invalid_response'],
      [action.ref, 'invalid_response'],
      ['Annuaire des agents', 'invalid_response'],
      ['H-1 H-2', 'invalid_response'],
      ['H-1\nH-2', 'invalid_response'],
      ['h-2', 'invalid_response'],
      [h2.id, 'invalid_response'],
      // Étiquette que ce poste a posée (le nom du titre de H-1) : retraduite en un nom, qui n'est pas une référence.
      ['Personne 1', 'invalid_response'],
      ['Personne 9', 'unknown_label'],
      ['personne 1', 'unknown_label'],
      ['H-2 (Personne 9)', 'unknown_label'],
      ['', 'invalid_response'],
    ];
    for (const [text, kind] of cases) {
      reply(text);
      const { result } = await fillOnce(c.id);
      expect(result.item, text).toBeNull();
      expect(result.mark, text).toBeNull();
      expect(result.error, text).toContain('rien n’a été écrit');
      expect(fills().at(-1), text).toEqual({ outcome: 'failed', error_kind: kind });
    }
    expect(await field()).toBeNull();
    expect(await app.call('assistantFill.marks', { projectId, itemId: taskId })).toEqual([]);
    expect((await app.call('history.list', { entityId: taskId })).flatMap((e) => e.changes).filter((x) => x.field === 'fields.histoire')).toEqual([]);
    // Traces d'échec sans contenu : ni la réponse, ni un titre, ni une référence.
    const stored = JSON.stringify(db().all('SELECT * FROM provider_fills'));
    for (const value of ['H-99', 'Annuaire', 'Personne 9', 'H-1', PERSON]) expect(stored, value).not.toContain(value);
    expect(fills()).toHaveLength(cases.length);
  });

  it('le refus dit pourquoi : la réponse n’est pas la référence d’un élément de la liste envoyée', async () => {
    const c = await connect();
    reply('H-99');
    const { result } = await fillOnce(c.id);
    expect(result.error).toContain('« Élément du carnet »');
    expect(result.error).toContain('la réponse n’est pas la référence d’un élément de la liste envoyée');
  });

  it('connexion de ce poste : même contrôle ; une étiquette rendue est refusée (question 24, refus en vigueur)', async () => {
    const c = await connect(server.base.openai);
    reply('Personne 1');
    expect((await fillOnce(c.id)).result.error).toContain('Personne 1');
    reply('H-99');
    expect((await fillOnce(c.id)).result.item).toBeNull();
    expect(await field()).toBeNull();
    reply('[H-2]');
    expect((await fillOnce(c.id)).result.error).toBeNull();
    expect(await field()).toBe(h2.id);
  });
});

describe('marque et annulation', () => {
  it('« Annuler » rend la valeur d’avant par une écriture ordinaire, visible à l’historique', async () => {
    const task = await app.call('items.get', { id: taskId });
    await app.call('items.update', { id: taskId, rev: task.rev, fields: { histoire: h1.id } });
    const c = await connect();
    const { result } = await fillOnce(c.id);
    expect(await field()).toBe(h2.id);
    const undone = await app.call('assistantFill.undo', { id: result.mark!.id, itemId: taskId });
    expect(undone.item.fields.histoire).toBe(h1.id);
    expect(undone.mark.undoneAt).toEqual(expect.any(String));
    const changes = (await app.call('history.list', { entityId: taskId })).flatMap((e) => e.changes).filter((x) => x.field === 'fields.histoire');
    expect(changes).toContainEqual({ field: 'fields.histoire', before: h1.id, after: h2.id });
    expect(changes).toContainEqual({ field: 'fields.histoire', before: h2.id, after: h1.id });
  });

  it('un champ vide avant le remplissage redevient vide', async () => {
    const c = await connect();
    const { result } = await fillOnce(c.id);
    const undone = await app.call('assistantFill.undo', { id: result.mark!.id, itemId: taskId });
    expect(undone.item.fields.histoire ?? null).toBeNull();
  });

  it('un champ changé depuis n’est pas écrasé : `CONFLICT`, la valeur de la personne reste', async () => {
    const c = await connect();
    const { result } = await fillOnce(c.id);
    await app.call('items.update', { id: taskId, rev: result.item!.rev, fields: { histoire: h1.id } });
    const refusal = await rejected(app.call('assistantFill.undo', { id: result.mark!.id, itemId: taskId }));
    expect(refusal.code).toBe('CONFLICT');
    expect(refusal.message).toContain('modifié depuis');
    expect(await field()).toBe(h1.id);
    expect((await app.call('assistantFill.marks', { projectId, itemId: taskId }))[0]).toMatchObject({ undoneAt: null, undoable: false });
  });

  it('piège : l’élément désigné avant a été supprimé depuis — l’annulation est refusée clairement, rien n’est écrit', async () => {
    const task = await app.call('items.get', { id: taskId });
    await app.call('items.update', { id: taskId, rev: task.rev, fields: { histoire: h1.id } });
    const c = await connect();
    const { result } = await fillOnce(c.id);
    expect(await field()).toBe(h2.id);
    const gone = await app.call('items.get', { id: h1.id });
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    const before = (await app.call('history.list', { entityId: taskId })).length;
    const refusal = await rejected(app.call('assistantFill.undo', { id: result.mark!.id, itemId: taskId }));
    expect(refusal.code).toBe('VALIDATION');
    expect(refusal.message.length).toBeGreaterThan(10);
    expect(await field()).toBe(h2.id);
    expect((await app.call('history.list', { entityId: taskId })).length).toBe(before);
    expect((await app.call('assistantFill.marks', { projectId, itemId: taskId }))[0]).toMatchObject({ undoneAt: null });
  });
});

describe('liste changée entre l’aperçu et l’envoi', () => {
  const changes: [string, () => Promise<unknown>][] = [
    ['élément ajouté', () => app.call('items.create', { projectId, typeKey: 'histoire', title: 'Histoire ajoutée', fields: {} })],
    ['élément renommé', async () => app.call('items.update', { id: h2.id, rev: (await app.call('items.get', { id: h2.id })).rev, title: 'Annuaire renommé' })],
    // Relance 1, point 2 : l'ordre d'envoi suit la date de modification ; un élément modifié (autre chose que son titre) remonte en tête.
    ['élément modifié (autre champ que le titre), qui remonte dans l’ordre d’envoi', async () => app.call('items.update', { id: h1.id, rev: (await app.call('items.get', { id: h1.id })).rev, fields: { description: 'Description ajoutée' } })],
    ['élément supprimé', async () => app.call('items.delete', { id: h1.id, rev: (await app.call('items.get', { id: h1.id })).rev })],
  ];
  for (const [name, change] of changes) {
    it(`${name} : \`CONFLICT\`, rien n’est envoyé ni écrit`, async () => {
      const c = await connect();
      const preview = await app.call('assistantFill.preview', input(c.id));
      await change();
      const refusal = await rejected(app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint }));
      expect(refusal.code).toBe('CONFLICT');
      expect(chats()).toHaveLength(0);
      expect(await field()).toBeNull();
      expect(fills()).toEqual([]);
    });
  }

  it('élément modifié sans que le texte à envoyer change (il était déjà le plus récemment modifié : ordre gardé) : l’envoi part, et c’est le corps de l’aperçu', async () => {
    const c = await connect();
    // Date posée par l'essai : h2 est déjà en tête ; sa modification ne change ni l'ordre ni une ligne de la liste.
    db().run('UPDATE items SET updated_at = ? WHERE id = ?', '2020-01-01T00:00:00.000Z', h1.id);
    const preview = await app.call('assistantFill.preview', input(c.id));
    await app.call('items.update', { id: h2.id, rev: (await app.call('items.get', { id: h2.id })).rev, fields: { description: 'Description ajoutée' } });
    const result = await app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(result.error).toBeNull();
    expect(chats()).toHaveLength(1);
    expect(chats()[0]!.body).toBe(preview.request.body);
  });

  it('témoin : liste inchangée, l’envoi part et le corps reçu est celui de l’aperçu', async () => {
    const c = await connect();
    const { preview, result } = await fillOnce(c.id);
    expect(result.error).toBeNull();
    expect(chats()).toHaveLength(1);
    expect(chats()[0]!.body).toBe(preview.request.body);
  });
});

describe('accord', () => {
  it('l’accord « Projet » de la connexion suffit : aucune case de plus', async () => {
    const c = await connect(online(), ['project']);
    expect((await fillOnce(c.id)).result.error).toBeNull();
    expect(await field()).toBe(h2.id);
  });

  it('sans l’accord « Projet » : refus avant toute lecture, aperçu comme envoi', async () => {
    const c = await connect(online(), ['administration', 'meeting-actions']);
    const real = app.call.bind(app) as (m: string, p: unknown) => Promise<unknown>;
    const reads: string[] = [];
    vi.spyOn(app as unknown as { call: (m: string, p: unknown) => Promise<unknown> }, 'call').mockImplementation(async (method, params) => {
      if (/^(items|projects|people|history)\./.test(method)) reads.push(method);
      return real(method, params);
    });
    try {
      for (const attempt of [app.call('assistantFill.preview', input(c.id)), app.call('assistantFill.fill', { ...input(c.id), fingerprint: 'f'.repeat(64) })]) {
        const refusal = await rejected(attempt);
        expect(refusal.code).toBe('VALIDATION');
      }
      expect(reads).toEqual([]);
    } finally {
      vi.restoreAllMocks();
    }
    expect(chats()).toHaveLength(0);
    expect(await field()).toBeNull();
  });

  it('espace d’équipe : le remplissage d’un champ « référence » reste refusé (D4 d’IA-ANON)', async () => {
    const c = await connect();
    await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const refusal = await rejected(app.call('assistantFill.preview', input(c.id)));
    expect(refusal.code).toBe('VALIDATION');
    expect(refusal.message).toContain('espace individuel');
    expect(chats()).toHaveLength(0);
  });
});
