/**
 * IA-REF (UC-41) — champ « référence » rempli par l'assistant : la liste jointe à la demande. Elle ne porte que les
 * éléments du type visé par le champ (`refType`), du même projet, non supprimés, sans l'élément lui-même, au plus 200,
 * les plus récemment modifiés d'abord ; elle vient du seul `items.list` du dispatcher (lectures du compte appelant).
 * Même moyen d'essai « en ligne » qu'IA-ANON (nom `*.localhost`, `fetch` remplacé).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { PosError } from '../../src/core/contracts/errors';
import type { Item } from '../../src/core/contracts/entities';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { FILL_LIST_HEADING } from '../../src/backend/modules/providers/contexts/fill';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-IAREF-0001';
const ONLINE_HOST = 'ia-en-ligne.localhost';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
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
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  taskId = (await app.call('items.create', { projectId, typeKey: 'tache', title: 'Écrire le courrier', fields: {} })).id;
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
const input = (configId: string, itemId = taskId) => ({ configId, itemId, fieldKey: 'histoire' });
const story = (title: string, project = projectId) => app.call('items.create', { projectId: project, typeKey: 'histoire', title, fields: {} });
const rejected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};
const textOf = (body: string) => (JSON.parse(body) as { messages: { role: string; content: string }[] }).messages.find((m) => m.role === 'user')!.content;
/** Lignes de la liste dans le texte qui part. */
const listOf = (body: string) => {
  const lines = textOf(body).split('\n');
  const at = lines.indexOf(FILL_LIST_HEADING);
  expect(at, 'titre fixe de la liste').toBeGreaterThan(-1);
  const out: string[] = [];
  for (const l of lines.slice(at + 1)) {
    if (!l.startsWith('- [')) break;
    out.push(l);
  }
  return out;
};

describe('liste jointe à la demande d’un champ « référence »', () => {
  it('seulement le type visé, le même projet, sans élément supprimé ni l’élément lui-même ; référence et titre, rien d’autre', async () => {
    const c = await connect(server.base.openai);
    const kept = await story('Refonte de la page d’accueil');
    const other = await story('Annuaire des agents');
    const gone = await story('Histoire supprimée ZQX');
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Action hors du type ZQA', fields: { description: 'Description jamais envoyée ZQD' } });
    await app.call('items.create', { projectId, typeKey: 'tache', title: 'Autre tâche ZQT', fields: {} });
    const elsewhere = (await app.call('projects.create', { name: 'Autre projet', methodKey: 'pret.hybride' })).id;
    await story('Histoire d’un autre projet ZQP', elsewhere);
    await app.call('items.update', { id: kept.id, rev: kept.rev, fields: { description: 'Description de l’histoire jamais envoyée ZQH' } });

    const preview = await app.call('assistantFill.preview', input(c.id));
    const list = listOf(preview.request.body);
    expect(list).toHaveLength(2);
    expect(list).toContain(`- [${kept.ref}] Refonte de la page d’accueil`);
    expect(list).toContain(`- [${other.ref}] Annuaire des agents`);
    const text = textOf(preview.request.body);
    for (const absent of ['ZQX', 'ZQA', 'ZQD', 'ZQT', 'ZQP', 'ZQH', kept.id, other.id]) expect(text, absent).not.toContain(absent);
    // La liste est entre les balises de données.
    const open = text.search(/<donnees-[0-9a-f]+>/);
    const close = text.search(/<\/donnees-[0-9a-f]+>/);
    expect(open).toBeGreaterThan(-1);
    expect(text.indexOf(FILL_LIST_HEADING)).toBeGreaterThan(open);
    expect(text.indexOf(FILL_LIST_HEADING)).toBeLessThan(close);
    expect(preview.notices.join('\n')).not.toContain('ne sont pas envoyés');
    expect(chats()).toHaveLength(0);
  });

  it('un champ « référence » d’un élément du type visé : l’élément lui-même ne part pas et ne peut pas se désigner', async () => {
    // Méthode copiée : une histoire désigne une autre histoire.
    const definition = structuredClone(hybride_1_0_0) as typeof hybride_1_0_0;
    (definition as { key: string }).key = 'essai.iaref';
    const type = definition.objectTypes.find((t) => t.key === 'histoire')!;
    (type.fields as unknown[]).push({ key: 'suite_de', label: 'Suite de', type: 'reference', refType: 'histoire' });
    await app.call('methods.importDefinition', { definition });
    const project = (await app.call('projects.create', { name: 'Carnet', methodKey: 'essai.iaref' })).id;
    const self = await story('Elle-même', project);
    const target = await story('Cible', project);
    const c = await connect(server.base.openai);
    const p = { configId: c.id, itemId: self.id, fieldKey: 'suite_de' };
    const preview = await app.call('assistantFill.preview', p);
    expect(listOf(preview.request.body)).toEqual([`- [${target.ref}] Cible`]);
    server.set({ mode: 'ok', delayMs: 0, reply: () => self.ref });
    const result = await app.call('assistantFill.fill', { ...p, fingerprint: preview.fingerprint });
    expect(result.item).toBeNull();
    expect(result.error).toContain('rien n’a été écrit');
    expect((await app.call('items.get', { id: self.id })).fields.suite_de ?? null).toBeNull();
  });

  it('201 éléments : 200 partent, les plus récemment modifiés d’abord, et l’aperçu dit qu’un élément ne part pas', async () => {
    const c = await connect(server.base.openai);
    const created: Item[] = [];
    for (let n = 1; n <= 201; n += 1) created.push(await story(`Histoire ${String(n).padStart(3, '0')}`));
    // Dates de modification posées par l'essai : la plus ancienne est la 150e ; la plus récente, la 7e.
    const db = app.requireSession().db;
    created.forEach((it, i) => db.run('UPDATE items SET updated_at = ? WHERE id = ?', `2026-11-${String(1 + (i % 9)).padStart(2, '0')}T10:${String(i % 60).padStart(2, '0')}:00.000Z`, it.id));
    db.run('UPDATE items SET updated_at = ? WHERE id = ?', '2020-01-01T00:00:00.000Z', created[149]!.id);
    db.run('UPDATE items SET updated_at = ? WHERE id = ?', '2027-01-01T00:00:00.000Z', created[6]!.id);
    const preview = await app.call('assistantFill.preview', input(c.id));
    const list = listOf(preview.request.body);
    expect(list).toHaveLength(200);
    expect(list[0]).toBe(`- [${created[6]!.ref}] Histoire 007`);
    expect(list.join('\n')).not.toContain('Histoire 150');
    expect(preview.notices).toContain('1 élément de ce type n’est pas envoyé : seuls les 200 plus récemment modifiés partent.');
    expect(preview.notices.join('\n')).toContain('200 éléments');
    // L'élément laissé de côté ne peut pas être désigné.
    server.set({ mode: 'ok', delayMs: 0, reply: () => created[149]!.ref });
    const result = await app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(result.item).toBeNull();
    expect((await app.call('items.get', { id: taskId })).fields.histoire ?? null).toBeNull();
    expect(preview.request.body.length).toBeLessThan(40000);
  }, 60000);

  it('aucun élément du type : refus clair avant tout envoi', async () => {
    const c = await connect();
    const refusal = await rejected(app.call('assistantFill.preview', input(c.id)));
    expect(refusal.code).toBe('VALIDATION');
    expect(refusal.message).toContain('Aucun élément');
    expect(refusal.message).toContain('rien n’a été envoyé');
    expect(chats()).toHaveLength(0);
  });
});

describe('la liste envoyée est la seule garde de la lisibilité par le compte', () => {
  it('la liste vient du seul `items.list` du dispatcher : un élément absent de sa réponse n’est ni envoyé ni désignable', async () => {
    const c = await connect();
    const seen = await story('Histoire lisible');
    const hidden = await story('Histoire que le compte ne lit pas ZQV');
    const real = app.call.bind(app) as (m: string, p: unknown) => Promise<unknown>;
    const lists: unknown[] = [];
    vi.spyOn(app as unknown as { call: (m: string, p: unknown) => Promise<unknown> }, 'call').mockImplementation(async (method, params) => {
      const result = await real(method, params);
      if (method !== 'items.list') return result;
      lists.push(params);
      return (result as Item[]).filter((i) => i.id !== hidden.id);
    });
    const preview = await app.call('assistantFill.preview', input(c.id));
    expect(lists).toContainEqual({ projectId, typeKeys: ['histoire'] });
    expect(listOf(preview.request.body)).toEqual([`- [${seen.ref}] Histoire lisible`]);
    expect(preview.request.body).not.toContain('ZQV');
    expect(preview.request.body).not.toContain(`[${hidden.ref}]`);
    // L'élément existe, est du bon type et du même projet (le noyau l'accepterait) : seule la liste envoyée le refuse.
    server.set({ mode: 'ok', delayMs: 0, reply: () => hidden.ref });
    const result = await app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(chats()).toHaveLength(1);
    expect(chats()[0]!.body).not.toContain('ZQV');
    expect(result.item).toBeNull();
    expect(result.error).toContain('rien n’a été écrit');
    expect((await real('items.get', { id: taskId }) as Item).fields.histoire ?? null).toBeNull();
  });

  it('`items.list` refusé au compte : refus clair, aucun envoi', async () => {
    const c = await connect();
    await story('Histoire');
    const real = app.call.bind(app) as (m: string, p: unknown) => Promise<unknown>;
    vi.spyOn(app as unknown as { call: (m: string, p: unknown) => Promise<unknown> }, 'call').mockImplementation(async (method, params) => {
      if (method === 'items.list' && JSON.stringify((params as { typeKeys?: string[] }).typeKeys) === '["histoire"]') throw new PosError('FORBIDDEN', 'Lecture refusée.');
      return real(method, params);
    });
    const refusal = await rejected(app.call('assistantFill.preview', input(c.id)));
    expect(refusal.code).toBe('FORBIDDEN');
    expect(refusal.message).toContain('rien n’a été envoyé');
    expect(chats()).toHaveLength(0);
  });

  // Relance 1, point 1 : la garde de cohérence avant envoi ne rend plus une erreur interne.
  const withRef = (id: string, ref: string) => {
    const real = app.call.bind(app) as (m: string, p: unknown) => Promise<unknown>;
    vi.spyOn(app as unknown as { call: (m: string, p: unknown) => Promise<unknown> }, 'call').mockImplementation(async (method, params) => {
      const result = await real(method, params);
      return method === 'items.list' ? (result as Item[]).map((i) => (i.id === id ? { ...i, ref } : i)) : result;
    });
    return real;
  };
  const NFD = 'É-1';
  const NFC = 'É-1';

  it('référence en accents décomposés (NFD), connexion hors du poste : la liste part sous la référence composée (NFC) et la réponse est acceptée', async () => {
    const c = await connect();
    const target = await story('Histoire à désigner');
    const real = withRef(target.id, NFD);
    const preview = await app.call('assistantFill.preview', input(c.id));
    expect(listOf(preview.request.body)).toEqual([`- [${NFC}] Histoire à désigner`]);
    expect(preview.request.body).not.toContain(NFD);
    server.set({ mode: 'ok', delayMs: 0, reply: () => NFC });
    const result = await app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(result.error).toBeNull();
    expect(chats()).toHaveLength(1);
    expect(chats()[0]!.body).toBe(preview.request.body);
    expect(((await real('items.get', { id: taskId })) as Item).fields.histoire).toBe(target.id);
  });

  it('référence en NFD, connexion de ce poste : même référence composée ; une réponse écrite en NFD désigne le même élément', async () => {
    const c = await connect(server.base.openai);
    const target = await story('Histoire à désigner');
    const real = withRef(target.id, NFD);
    const preview = await app.call('assistantFill.preview', input(c.id));
    expect(listOf(preview.request.body)).toEqual([`- [${NFC}] Histoire à désigner`]);
    server.set({ mode: 'ok', delayMs: 0, reply: () => `[${NFD}]` });
    const result = await app.call('assistantFill.fill', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(result.error).toBeNull();
    expect(((await real('items.get', { id: taskId })) as Item).fields.histoire).toBe(target.id);
  });

  it('référence vide après neutralisation : refus `VALIDATION` qui dit que rien n’a été envoyé, jamais une erreur interne', async () => {
    for (const base of [online(), server.base.openai]) {
      vi.restoreAllMocks();
      const c = await connect(base);
      const target = await story('Histoire à la référence illisible');
      withRef(target.id, '[]');
      const refusal = await rejected(app.call('assistantFill.preview', input(c.id)));
      expect(refusal.code, base).toBe('VALIDATION');
      expect(refusal.message, base).toContain('rien n’a été envoyé');
      expect(refusal.message, base).not.toContain('Erreur interne');
    }
    expect(chats()).toHaveLength(0);
  });

  it('le service de remplissage ne lit aucune table d’éléments : il passe par le dispatcher', () => {
    const source = readFileSync(join(process.cwd(), 'src/backend/modules/providers/fill.ts'), 'utf8');
    expect(source).not.toMatch(/\b(FROM|JOIN|UPDATE|INTO)\s+items\b/i);
    expect(source).toContain("this.call('items.list'");
    for (const table of source.match(/\b(?:FROM|JOIN|UPDATE|INTO)\s+([a-z_]+)/gi) ?? []) expect(table.toLowerCase(), table).toMatch(/provider_fills$/);
  });
});
