/**
 * IA-ANON, relance 2 (UC-41, UC-32) — corrections de la relecture de suivi, prouvées contre un serveur simulé « en ligne »
 * (même moyen d'essai que `ia-anon-etape1` : nom `*.localhost` résolu par le transport de l'essai).
 *
 * 1. Nom seul : jamais retraduit par le nom entier ; assistant « Administration » : seule la question est masquée ;
 *    citation d'une réunion : positions et empreinte sur le texte d'origine.
 * 3. Options d'une liste masquées comme le reste ; la réponse doit désigner exactement une option.
 * 4. Forme voisine d'une étiquette : refusée, jamais écrite.
 * 5. Champ « personne » : une seule personne de la liste ou un compte.
 * 6. Montant retraduit accepté par un champ de nombre.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-IAANON-R2';
const ONLINE_HOST = 'ia-en-ligne.localhost';
const JEAN = 'Jean Martin';
const MIA = 'Mia Durand-Vasseur';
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
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('people.add', { name: JEAN });
  await app.call('people.add', { name: MIA });
  itemId = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Appeler Mme Martin (Sophie, RH) pour le devis de 12 500 euros', fields: { description: BEFORE, responsable: MIA } })).id;
});
afterEach(() => env.cleanup());

const online = () => server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);
const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
const userText = (body: string) => (JSON.parse(body) as { messages: { role: string; content: string }[] }).messages.find((m) => m.role === 'user')!.content;
const reply = (text: string | ((sent: string) => string)) => server.set({ mode: 'ok', delayMs: 0, reply: typeof text === 'string' ? () => text : text });
async function connect(base = online(), assistants = ['project', 'administration', 'meeting-actions']) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}
async function fillOnce(configId: string, fieldKey: string, instruction = 'Remplis ce champ.') {
  const input = { configId, itemId, fieldKey, instruction };
  const preview = await app.call('assistantFill.preview', input);
  const result = await app.call('assistantFill.fill', { ...input, fingerprint: preview.fingerprint });
  return { preview, result, text: userText(preview.request.body) };
}
const field = async (key: string) => (await app.call('items.get', { id: itemId })).fields[key] ?? null;
const marks = () => app.call('assistantFill.marks', { projectId, itemId });

describe('1 — nom seul : jamais retraduit par le nom entier', () => {
  it('« Mme Martin (Sophie, RH) » avec « Jean Martin » connu : le nom ne part pas, et la réponse rend « Mme Martin », pas « Mme Jean Martin »', async () => {
    const c = await connect();
    reply('Rappeler Mme Personne 1 avant vendredi.');
    const { text, result } = await fillOnce(c.id, 'description');
    expect(text).not.toContain('Martin');
    expect(text).toContain('Appeler Mme Personne 1 (Sophie, RH)');
    expect(result.error).toBeNull();
    expect(await field('description')).toBe('Rappeler Mme Martin avant vendredi.');
  });

  it('champ « personne » : l’étiquette d’un nom seul ne désigne personne — refusée, le champ garde sa valeur', async () => {
    const c = await connect();
    reply('Personne 1');
    const { result } = await fillOnce(c.id, 'responsable');
    expect(result.item).toBeNull();
    expect(result.error).toContain('rien n’a été écrit');
    expect(await field('responsable')).toBe(MIA);
    expect(JSON.stringify(await app.call('history.list', { entityId: itemId }))).not.toContain(JEAN);
  });
});

describe('1 — assistant « Administration » : seule la question est masquée', () => {
  const QUESTION = `Faut-il un champ pour ${MIA} dans le type Action de la méthode Hybride ?`;
  const admin = (configId: string) => ({ configId, assistant: 'administration' as const, task: 'admin.question' as const, question: QUESTION });
  const beforeQuestion = (body: string) => userText(body).split('\nQuestion : ')[0]!.replace(/donnees-[0-9a-f]+/g, 'donnees-X');

  it('une personne « Hybride Action » n’altère ni les clés ni les libellés de la méthode ; la question, elle, part masquée', async () => {
    await app.call('people.add', { name: 'Hybride Action' });
    const local = await connect(server.base.openai);
    const plain = await app.call('providers.askPreview', admin(local.id) as never);
    const c = await connect();
    reply(JSON.stringify({ answer: 'Oui pour Personne 1.', sources: [] }));
    const preview = await app.call('providers.askPreview', admin(c.id) as never);
    const result = await app.call('providers.ask', { ...admin(c.id), fingerprint: preview.fingerprint } as never);
    const body = chats().at(-1)!.body;
    expect(body).toBe(preview.request.body);
    // Paquet de méthode identique à celui d'une connexion de ce poste : aucune étiquette avant la question.
    expect(beforeQuestion(body)).toBe(beforeQuestion(plain.request.body));
    expect(beforeQuestion(body)).toContain('"key":"action","label":"Action"');
    const question = userText(body).split('\nQuestion : ')[1]!;
    // Relance 3 : le nom de famille seul est le dernier mot du nom (« Action ») ; « Hybride » seul reste, la consigne
    // reste lisible pour l'IA (la relance 2 masquait chaque mot de quatre lettres ou plus).
    for (const secret of [MIA, 'Durand', 'Action']) expect(question, secret).not.toContain(secret);
    expect(question).toContain('de la méthode Hybride ?');
    expect(JSON.stringify(result)).toContain(`Oui pour ${MIA}.`);
  });
});

describe('1 — « Réunion — actions » : citation sur le texte d’origine', () => {
  const SPOKEN = `Bonjour à tous. DURAND-VASSEUR Mia enverra le compte rendu avant le 5 octobre. ${JEAN} prépare le budget.`;
  const input = (configId: string) => ({ configId, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: SPOKEN });

  it('positions, empreinte et passage cité sont ceux du texte d’origine, pas du texte retraduit', async () => {
    const c = await connect();
    reply(() => JSON.stringify({ actions: [{ title: 'Envoyer le compte rendu', assignee: 'Personne 1', due: null, excerpt: 'Personne 1 enverra le compte rendu' }] }));
    const preview = await app.call('providers.preview', input(c.id));
    expect(userText(preview.request.body)).toContain('Personne 1 enverra le compte rendu');
    const run = await app.call('providers.run', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(run.proposals).toHaveLength(1);
    const cited = 'DURAND-VASSEUR Mia enverra le compte rendu';
    const start = SPOKEN.indexOf(cited);
    const excerpt = run.proposals[0]!.sourceExcerpt!;
    expect(excerpt).toContain(`caractères ${start} à ${start + cited.length}`);
    expect(excerpt).toContain(`SHA-256 ${createHash('sha256').update(SPOKEN).digest('hex')}`);
    expect(excerpt).toContain(`« ${cited} »`);
    // Le responsable, lui, porte le nom de la personne.
    expect(JSON.stringify(run.proposals[0]!.payload)).toContain(MIA);
  });
});

describe('3 — options d’une liste : masquées comme le reste', () => {
  it('une option qui porte un nom connu part sous étiquette (l’aperçu le montre) ; la réponse retraduite doit être exactement une option', async () => {
    await app.call('people.add', { name: 'Haute' });
    const c = await connect();
    const first = await app.call('assistantFill.preview', { configId: c.id, itemId, fieldKey: 'priorite' });
    const sent = userText(first.request.body);
    const masked = /- Basse\n- Normale\n- (Personne \d+)/.exec(sent);
    expect(masked, sent).not.toBeNull();
    expect(sent).not.toContain('Haute');
    // Le libellé du champ et la consigne du type restent de la structure.
    expect(sent).toContain('« Priorité »');
    reply(masked![1]!);
    const { result } = await fillOnce(c.id, 'priorite');
    expect(result.error).toBeNull();
    expect(await field('priorite')).toBe('haute');
  });

  it('une réponse qui ne désigne pas exactement une option est refusée sans écriture', async () => {
    await app.call('people.add', { name: 'Haute' });
    const c = await connect();
    const first = await app.call('assistantFill.preview', { configId: c.id, itemId, fieldKey: 'priorite' });
    const label = /- (Personne \d+)/.exec(userText(first.request.body))![1]!;
    const initial = await field('priorite');
    for (const bad of [`${label} et Basse`, `${label}.`, 'Personne 99', 'Mme Personne 1']) {
      reply(bad);
      const { result } = await fillOnce(c.id, 'priorite');
      expect(result.item, bad).toBeNull();
      expect(result.error, bad).toContain('rien n’a été écrit');
    }
    expect(await field('priorite')).toBe(initial);
    expect(await marks()).toEqual([]);
  });
});

describe('4 — forme voisine d’une étiquette : refusée avant conversion, jamais écrite', () => {
  it.each([['personne 1'], ['PERSONNE 1'], ['Personne n°1'], ['Montant a']])('« %s » dans la réponse : refus, le champ garde sa valeur', async (written) => {
    const c = await connect();
    reply(`Pour la suite, voir ${written}.`);
    const { result } = await fillOnce(c.id, 'description');
    expect(result.item).toBeNull();
    expect(result.error).toContain(`« ${written} »`);
    expect(result.error).toContain('rien n’a été écrit');
    expect(await field('description')).toBe(BEFORE);
    expect(await marks()).toEqual([]);
    expect(JSON.stringify(await app.call('history.list', { entityId: itemId }))).not.toContain(written);
  });

  it('connexion de ce poste : même refus', async () => {
    const c = await connect(server.base.openai);
    reply('À voir avec personne 1.');
    const { result } = await fillOnce(c.id, 'description');
    expect(result.error).toContain('« personne 1 »');
    expect(await field('description')).toBe(BEFORE);
  });
});

describe('5 — champ « personne » : une personne de la liste ou un compte, une seule', () => {
  it('en ligne : l’étiquette d’une personne entière est écrite sous son nom ; deux personnes sur une ligne : refus', async () => {
    const item = await app.call('items.get', { id: itemId });
    await app.call('items.update', { id: itemId, rev: item.rev, title: `Point entre ${JEAN} et ${MIA}` });
    const c = await connect();
    reply('Personne 1 et Personne 2');
    const two = await fillOnce(c.id, 'responsable');
    expect(two.text).toContain('Point entre Personne 1 et Personne 2');
    expect(two.result.item).toBeNull();
    expect(two.result.error).toContain('rien n’a été écrit');
    expect(await field('responsable')).toBe(MIA);
    reply('Personne 1');
    const one = await fillOnce(c.id, 'responsable');
    expect(one.result.error).toBeNull();
    expect(await field('responsable')).toBe(JEAN);
  });

  it('connexion de ce poste : un nom hors de la liste, ou deux noms, sont refusés ; un nom de la liste est écrit', async () => {
    const c = await connect(server.base.openai);
    for (const bad of ['Sophie Inconnue', `${JEAN}, ${MIA}`, 'Martin']) {
      reply(bad);
      const { result } = await fillOnce(c.id, 'responsable');
      expect(result.item, bad).toBeNull();
      expect(result.error, bad).toContain('rien n’a été écrit');
    }
    expect(await field('responsable')).toBe(MIA);
    reply(JEAN);
    expect((await fillOnce(c.id, 'responsable')).result.error).toBeNull();
    expect(await field('responsable')).toBe(JEAN);
  });
});

describe('6 — un montant retraduit convient à un champ de nombre', () => {
  it('« Montant A » retraduit « 12 500 euros » est écrit 12500 ; « 12 k€ » rendu tel quel par une IA de ce poste : 12000', async () => {
    const c = await connect();
    reply('Montant A');
    const { text, result } = await fillOnce(c.id, 'charge');
    expect(text).toContain('devis de Montant A');
    expect(result.error).toBeNull();
    expect(await field('charge')).toBe(12500);
    const local = await connect(server.base.openai);
    reply('12 k€');
    expect((await fillOnce(local.id, 'charge')).result.error).toBeNull();
    expect(await field('charge')).toBe(12000);
  });
});
