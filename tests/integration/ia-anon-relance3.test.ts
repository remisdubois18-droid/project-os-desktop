/**
 * IA-ANON, relance 3 (UC-41) — corrections de la relecture de suivi de la relance 2, prouvées contre un serveur simulé
 * (« en ligne » par le même moyen d'essai que `ia-anon-etape1` : nom `*.localhost` résolu par le transport de l'essai).
 *
 * I1. Une réponse en français ordinaire (liste numérotée, « Montant : 1 200 », adresse IP) remplit un texte long, pour
 *     une connexion de ce poste comme pour une connexion en ligne ; une forme voisine réelle reste refusée.
 * I2. Compte « Chef Projet » : la clé technique « chef_projet » d'une question ne revient jamais « Chef Projet ».
 * M6. Deux options d'une liste parties sous la même étiquette : refus sans écriture, jamais la première option.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-IAANON-R3';
const ONLINE_HOST = 'ia-en-ligne.localhost';
const JEAN = 'Jean Martin';
const BEFORE = 'Ancienne description à remplacer';
const ORDINARY = [
  'À faire :',
  '1. Réserver une salle pour 3 personnes.',
  '2. Relancer le fournisseur.',
  'Montant : 1 200',
  'personnes : 12',
  'Le serveur répond à l’adresse 192.168.1.10 ; reporter le montant 2025.',
].join('\n');

/** Méthode d'essai : la liste « Priorité » porte deux écritures de la même personne. */
const methodWithTwins = () => {
  const def = structuredClone(hybride_1_0_0) as typeof hybride_1_0_0;
  (def as { key: string }).key = 'essai.jumelles';
  for (const type of def.objectTypes) {
    for (const f of type.fields) {
      if (f.key !== 'priorite' || !f.options) continue;
      f.options[1]!.label = JEAN;
      f.options[2]!.label = 'MARTIN Jean';
    }
  }
  return def;
};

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
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('people.add', { name: JEAN });
  itemId = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer la réunion', fields: { description: BEFORE } })).id;
});
afterEach(() => env.cleanup());

const online = () => server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);
const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
const userText = (body: string) => (JSON.parse(body) as { messages: { role: string; content: string }[] }).messages.find((m) => m.role === 'user')!.content;
const reply = (text: string) => server.set({ mode: 'ok', delayMs: 0, reply: () => text });
async function connect(base = online(), assistants = ['project', 'administration']) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}
async function fillOnce(configId: string, target: string, fieldKey: string) {
  const input = { configId, itemId: target, fieldKey, instruction: 'Remplis ce champ.' };
  const preview = await app.call('assistantFill.preview', input);
  const result = await app.call('assistantFill.fill', { ...input, fingerprint: preview.fingerprint });
  return { preview, result, text: userText(preview.request.body) };
}
const field = async (id: string, key: string) => (await app.call('items.get', { id })).fields[key] ?? null;

describe('I1 — une réponse en français ordinaire remplit un texte long', () => {
  it.each([
    ['connexion de ce poste', () => server.base.openai],
    ['connexion en ligne', online],
  ])('%s : liste numérotée, « Montant : 1 200 », pluriel, adresse IP — le champ est écrit tel quel', async (_name, base) => {
    const c = await connect(base());
    reply(ORDINARY);
    const { result } = await fillOnce(c.id, itemId, 'description');
    expect(result.error).toBeNull();
    expect(await field(itemId, 'description')).toBe(ORDINARY);
  });

  it.each([['personne 1'], ['Personne n°1'], ['Montant : A']])('la forme voisine réelle « %s » reste refusée, le champ garde sa valeur', async (near) => {
    const c = await connect();
    reply(`Voir ${near} pour la suite.`);
    const { result } = await fillOnce(c.id, itemId, 'description');
    expect(result.item).toBeNull();
    expect(result.error).toContain(near);
    expect(await field(itemId, 'description')).toBe(BEFORE);
  });
});

describe('I2 — clé technique d’une question à l’assistant « Administration »', () => {
  it('compte « Chef Projet » : « chef_projet » ne revient jamais « Chef Projet » dans la réponse', async () => {
    await app.call('people.add', { name: 'Chef Projet' });
    const c = await connect();
    const input = { configId: c.id, assistant: 'administration' as const, task: 'admin.question' as const, question: 'À quoi sert la clé chef_projet ?' };
    const preview = await app.call('providers.askPreview', input as never);
    const question = userText(preview.request.body).split('\nQuestion : ')[1]!;
    // La réponse simulée recopie la clé telle qu'elle est partie.
    const key = /clé (.+) \?/.exec(question)![1]!;
    reply(JSON.stringify({ answer: `La clé ${key} désigne le rôle du pilote.`, sources: [] }));
    const result = await app.call('providers.ask', { ...input, fingerprint: preview.fingerprint } as never);
    expect(userText(chats().at(-1)!.body)).toContain(`clé ${key} ?`);
    expect(JSON.stringify(result)).toContain('La clé chef_projet désigne');
    expect(JSON.stringify(result)).not.toContain('Chef Projet');
  });
});

describe('M6 — deux options parties sous la même étiquette', () => {
  it('« Jean Martin » et « MARTIN Jean » : la réponse qui recopie l’étiquette est refusée, rien n’est écrit', async () => {
    await app.call('methods.importDefinition', { definition: methodWithTwins() });
    const twins = (await app.call('projects.create', { name: 'Jumelles', methodKey: 'essai.jumelles' })).id;
    const target = (await app.call('items.create', { projectId: twins, typeKey: 'action', title: 'Choisir', fields: {} })).id;
    const initial = await field(target, 'priorite');
    const c = await connect();
    const first = await app.call('assistantFill.preview', { configId: c.id, itemId: target, fieldKey: 'priorite', instruction: 'Remplis ce champ.' });
    const sent = userText(first.request.body);
    const twin = /- Basse\n- (Personne \d+)\n- \1(?:\n|$)/.exec(sent);
    expect(twin, sent).not.toBeNull();
    reply(twin![1]!);
    const { result } = await fillOnce(c.id, target, 'priorite');
    expect(result.item).toBeNull();
    expect(result.error).toContain('deux options de la liste sont parties sous la même étiquette');
    expect(result.error).toContain('rien n’a été écrit');
    expect(await field(target, 'priorite')).toBe(initial);
    expect(await app.call('assistantFill.marks', { projectId: twins, itemId: target })).toEqual([]);
    // Une option sans jumelle de la même liste reste désignée.
    reply('Basse');
    const ok = await fillOnce(c.id, target, 'priorite');
    expect(ok.result.error).toBeNull();
    expect(await field(target, 'priorite')).toBe('basse');
  });
});
