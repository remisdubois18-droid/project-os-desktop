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
import { aiTextsOf } from '../../src/backend/workspace/ai-mark';
import { FILL_CUT, FILL_CUT_REFUSED } from '../../src/backend/modules/providers/fill';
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
  server.set({ mode: 'ok', cut: false, delayMs: 0, reply: () => 'Personne 1 relance le prestataire et confirme la date.' });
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

  it('réponse coupée : un texte est gardé et signalé, une autre valeur n’est pas écrite (D-848)', async () => {
    const c = await connect();
    server.set({ cut: true });
    expect((await fillOnce(c.id)).result).toMatchObject({ error: null, warning: FILL_CUT });
    server.set({ reply: () => '2027' });
    const avant = (await app.call('items.get', { id: itemId })).fields.charge;
    expect((await fillOnce(c.id, 'charge')).result).toMatchObject({ item: null, error: FILL_CUT_REFUSED });
    expect((await app.call('items.get', { id: itemId })).fields.charge).toBe(avant);
  });

  it('l’IA ne garde rien : aucune réponse gardée pour ce geste', async () => {
    const c = await connect();
    await fillOnce(c.id);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_answers')!.n).toBe(0);
    expect(await app.call('providers.answers', { projectId })).toEqual([]);
  });

  it('tous les champs non calculés (décision du 2026-11-18) : « personne », date, nombre et liste ont un aperçu ; un champ inconnu est refusé', async () => {
    const c = await connect();
    for (const key of ['responsable', 'echeance', 'charge', 'priorite']) {
      const preview = await app.call('assistantFill.preview', input(c.id, key));
      expect(preview.field.key, key).toBe(key);
    }
    expect((await rejected(app.call('assistantFill.preview', input(c.id, 'inexistant')))).code).toBe('VALIDATION');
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

describe('texte reconnu dans les fichiers produits (D-1249)', () => {
  it('le texte écrit par l’assistant est connu, jusqu’à son annulation ; un nom de personne ne l’est jamais', async () => {
    const texts = () => aiTextsOf(app.requireSession()).all();
    const c = await connect();
    expect(texts()).toEqual([]);
    const { result } = await fillOnce(c.id);
    expect(texts()).toEqual([FILLED]);
    server.set({ reply: () => 'Personne 1' });
    expect((await fillOnce(c.id, 'responsable')).result.error).toBeNull();
    expect(texts()).toEqual([FILLED]);
    await app.call('assistantFill.undo', { id: result.mark!.id, itemId });
    expect(texts()).toEqual([]);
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
    server.set({ mode: 'ok', delayMs: 0, reply: () => 'Texte proposé pour un champ vide.' });
    const preview = await app.call('assistantFill.preview', p);
    const result = await app.call('assistantFill.fill', { ...p, fingerprint: preview.fingerprint });
    const undone = await app.call('assistantFill.undo', { id: result.mark!.id, itemId: empty });
    expect(undone.item.fields.description ?? null).toBeNull();
  });
});

describe('tous les champs, « personne » compris (relance 1)', () => {
  const OTHER = 'Octave Lemaitre';
  const reply = (text: string) => server.set({ mode: 'ok', delayMs: 0, reply: () => text });
  const marksOf = () => app.call('assistantFill.marks', { projectId, itemId });
  const field = async (key: string) => (await app.call('items.get', { id: itemId })).fields[key] ?? null;

  it('« personne » en ligne : aucun nom dans le corps, le vrai nom est écrit, la marque est posée, « Annuler » rend la valeur d’avant', async () => {
    await app.call('people.add', { name: OTHER });
    const item = await app.call('items.get', { id: itemId });
    await app.call('items.update', { id: itemId, rev: item.rev, title: `Relancer le prestataire avec ${OTHER}` });
    const c = await connect();
    // Étiquettes dans l'ordre du texte qui part : le nom du titre d'abord, puis la valeur actuelle du champ.
    reply('Personne 1');
    const { preview, result } = await fillOnce(c.id, 'responsable');
    const body = chats().at(-1)!.body;
    expect(body).toBe(preview.request.body);
    for (const secret of [PERSON, 'Durand', OTHER, 'Lemaitre']) expect(body, secret).not.toContain(secret);
    // Valeur actuelle (non textuelle au sens du champ) jointe et masquée ; consigne du type dans le texte.
    expect(body).toContain('avec Personne 1');
    expect(body).toContain('Valeur actuelle du champ : Personne 2');
    expect(body).toContain('le nom d’une seule personne');
    expect(result.error).toBeNull();
    expect(await field('responsable')).toBe(OTHER);
    const marks = await marksOf();
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ fieldKey: 'responsable', undoable: true });
    const stored = JSON.stringify(db().all('SELECT * FROM provider_fills'));
    for (const value of [PERSON, OTHER, 'Personne 1']) expect(stored, value).not.toContain(value);
    const undone = await app.call('assistantFill.undo', { id: result.mark!.id, itemId });
    expect(undone.item.fields.responsable).toBe(PERSON);
  });

  it('« Personne 9 », étiquette que ce poste n’a pas posée : refusée, dite à l’écran, jamais écrite', async () => {
    const c = await connect();
    reply('Personne 9');
    const { result } = await fillOnce(c.id, 'responsable');
    expect(result.item).toBeNull();
    expect(result.error).toContain('Personne 9');
    expect(result.error).toContain('rien n’a été écrit');
    expect(await field('responsable')).toBe(PERSON);
    expect(await marksOf()).toEqual([]);
    expect(JSON.stringify(await app.call('history.list', { entityId: itemId }))).not.toContain('Personne 9');
  });

  it('étiquette inconnue dans un texte long : même refus, rien n’est écrit', async () => {
    const c = await connect();
    reply('Personne 1 voit cela avec Personne 7 et Montant Q.');
    const { result } = await fillOnce(c.id, 'description');
    expect(result.error).toContain('Personne 7');
    expect(result.error).toContain('Montant Q');
    expect(await field('description')).toBe(BEFORE);
  });

  it('nombre : écrit comme un nombre ; réponse qui n’est pas un nombre : refusée sans écriture', async () => {
    const c = await connect();
    reply('2,5');
    expect((await fillOnce(c.id, 'charge')).result.error).toBeNull();
    expect(await field('charge')).toBe(2.5);
    reply('environ trois jours');
    const { result } = await fillOnce(c.id, 'charge');
    expect(result.item).toBeNull();
    expect(result.error).toContain('rien n’a été écrit');
    expect(await field('charge')).toBe(2.5);
    reply('-4');
    expect((await fillOnce(c.id, 'charge')).result.item).toBeNull();
    expect(await field('charge')).toBe(2.5);
    expect(await marksOf()).toHaveLength(1);
  });

  it('date : écrite au format AAAA-MM-JJ ; date invalide ou autre forme : refusée sans écriture', async () => {
    const c = await connect();
    reply('2026-12-24');
    expect((await fillOnce(c.id, 'echeance')).result.error).toBeNull();
    expect(await field('echeance')).toBe('2026-12-24');
    for (const bad of ['2026-02-30', '24/12/2026', 'le 24 décembre']) {
      reply(bad);
      const { result } = await fillOnce(c.id, 'echeance');
      expect(result.item, bad).toBeNull();
      expect(result.error, bad).toContain('rien n’a été écrit');
    }
    expect(await field('echeance')).toBe('2026-12-24');
  });

  it('liste : seule l’option exacte est écrite (sa clé) ; les options partent sans être masquées ; autre réponse refusée', async () => {
    const c = await connect();
    reply('Haute');
    const { preview, result } = await fillOnce(c.id, 'priorite');
    for (const option of ['Basse', 'Normale', 'Haute']) expect(preview.request.body).toContain(option);
    expect(result.error).toBeNull();
    expect(await field('priorite')).toBe('haute');
    for (const bad of ['haute priorité', 'Urgente', 'Haute.']) {
      reply(bad);
      expect((await fillOnce(c.id, 'priorite')).result.item, bad).toBeNull();
    }
    expect(await field('priorite')).toBe('haute');
  });

  it('le libellé du champ n’est jamais masqué ; une option qui porte le nom d’une personne connue part sous étiquette (relance 2)', async () => {
    await app.call('people.add', { name: 'Haute' });
    await app.call('people.add', { name: 'Priorité' });
    const c = await connect();
    // Décision de l'orchestrateur (relance 2) : les options sont masquées comme le reste ; l'essai figeait l'inverse.
    reply('Personne 1');
    const { preview, result } = await fillOnce(c.id, 'priorite');
    const text = (JSON.parse(preview.request.body) as { messages: { role: string; content: string }[] }).messages.find((m) => m.role === 'user')!.content;
    expect(text).toContain('« Priorité »');
    expect(text).toContain('- Basse\n- Normale\n- Personne 1');
    expect(text).not.toContain('Haute');
    expect(result.error).toBeNull();
    expect(await field('priorite')).toBe('haute');
  });

  it('champ calculé : toujours refusé avant tout envoi', async () => {
    const c = await connect();
    const risk = (await app.call('items.create', { projectId, typeKey: 'risque', title: 'Retard du prestataire', fields: { probabilite: 'possible', impact: 'fort' } })).id;
    const computed = await rejected(app.call('assistantFill.preview', { configId: c.id, itemId: risk, fieldKey: 'criticite' }));
    expect(computed.code).toBe('VALIDATION');
    expect(computed.message).toContain('calculé');
    expect(chats()).toHaveLength(0);
  });

  it('connexion de ce poste : rien n’est masqué, le nom rendu est écrit tel quel ; une étiquette rendue est refusée', async () => {
    const c = await connect(server.base.openai);
    reply(PERSON);
    const { preview, result } = await fillOnce(c.id, 'responsable');
    expect(preview.request.body).toContain(PERSON);
    expect(result.error).toBeNull();
    reply('Personne 1');
    expect((await fillOnce(c.id, 'responsable')).result.error).toContain('Personne 1');
    expect(await field('responsable')).toBe(PERSON);
  });
});

