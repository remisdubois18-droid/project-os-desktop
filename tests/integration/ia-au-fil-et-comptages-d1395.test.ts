/**
 * D-1395 et D-1396, par l'API réelle du backend contre le serveur simulé : texte d'une réponse montré pendant qu'il arrive (une IA de
 * ce poste, et une IA hors du poste avec masquage), et comptages de Project OS joints à la question.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { DataClassKey } from '../../src/core/providers/data-classes';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';
import { setup as boardSetup, VIEW } from './t11-exec-montage';

const ONLINE_HOST = 'ia-en-ligne.localhost';
const ZOE = 'Zoé Vasseur-Lemaitre';
const OSCAR = 'Oscar Lemaitre';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
const realFetch = globalThis.fetch;

beforeAll(async () => {
  server = await startSimulatedAssistantServer();
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => realFetch(typeof input === 'string' ? input.replace(`//${ONLINE_HOST}:`, '//127.0.0.1:') : input, init));
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await server.close();
});
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
});
afterEach(() => {
  server.set({ halfway: undefined, broken: null, whole: false, reply: () => 'x' });
  env.cleanup();
});

async function connect(online: boolean, classes: DataClassKey[] = []) {
  const base = online ? server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`) : server.base.openai;
  const created = await app.call('providers.create', { providerId: 'ollama', baseUrl: base, model: 'modele-simule-a', ...(online ? { options: { allowInsecure: true } } : {}) });
  expect((await app.call('providers.test', { id: created.id })).ok).toBe(true);
  const { rev } = await app.call('providers.get', { id: created.id });
  const c = await app.call('providers.enable', { id: created.id, rev, consent: true, assistants: ['project', 'portfolio', 'meeting-summary'] });
  await app.call('assistantSettings.setDataClasses', { classes });
  if (classes.length) await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes, consent: true });
  expect(c.sendsOutside).toBe(online);
  return c;
}
const question = (configId: string, text = 'Combien ?') => ({ configId, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question: text });

/** Lance la question et s'arrête quand la moitié de la réponse est arrivée. */
async function halfway(configId: string) {
  let go!: () => void;
  const gate = new Promise<void>((r) => (go = r));
  let arrived!: () => void;
  const atHalf = new Promise<void>((r) => (arrived = r));
  server.set({ halfway: async () => (arrived(), gate) });
  const q = question(configId);
  const { fingerprint } = await app.call('providers.askPreview', q);
  const pending = app.call('providers.ask', { ...q, fingerprint });
  await atHalf;
  const read = async () => (await app.call('providers.askPartial', { configId, fingerprint })).text;
  const text = await vi.waitFor(async () => {
    const t = await read();
    expect(t).not.toBeNull();
    return t;
  });
  return { text, read, go, pending, fingerprint };
}

describe('réponse montrée pendant qu’elle arrive', () => {
  const answer = { answer: 'Une action reste ouverte : [A-1], à relancer cette semaine sans attendre la suite.', sources: ['A-1'] };
  beforeEach(async () => {
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer', fields: { responsable: ZOE } });
    server.set({ reply: () => JSON.stringify(answer) });
  });

  it('IA de ce poste : le début se lit, la réponse entière le remplace, puis plus rien n’est en cours', async () => {
    const c = await connect(false);
    const { text, go, pending, fingerprint } = await halfway(c.id);
    expect(text!.length).toBeGreaterThan(10);
    expect(answer.answer.startsWith(text!)).toBe(true);
    expect((await app.call('providers.askPartial', { configId: c.id, fingerprint: 'autre' })).text).toBeNull();
    go();
    expect((await pending).answer).toMatchObject({ text: answer.answer, sources: [{ ref: 'A-1', verified: true }] });
    expect((await app.call('providers.askPartial', { configId: c.id, fingerprint })).text).toBeNull();
    const sent = JSON.parse(server.requests.at(-1)!.body) as object;
    expect(sent).toMatchObject({ stream: true });
  });

  it('IA hors du poste : le texte en cours porte les vrais noms, jamais une étiquette', async () => {
    server.set({ reply: (text) => JSON.stringify({ answer: `${/Personne \d+/.exec(text)![0]} s’en occupe, et la suite de cette phrase est assez longue pour arriver après.`, sources: ['A-1'] }) });
    const c = await connect(true, ['project.people']);
    const { text, go, pending } = await halfway(c.id);
    expect(text).toContain(`${ZOE} s’en occupe`);
    go();
    expect((await pending).answer!.text).toContain(`${ZOE} s’en occupe`);
    for (const r of server.requests) expect(r.body).not.toContain('Vasseur');
  });

  it('accord retiré pendant l’envoi : le texte en cours disparaît aussitôt, rien n’est rendu ni gardé', async () => {
    const c = await connect(false);
    const { read, go, pending } = await halfway(c.id);
    const { rev } = await app.call('providers.get', { id: c.id });
    await app.call('providers.disable', { id: c.id, rev });
    expect(await read()).toBeNull();
    go();
    const r = await pending;
    expect(r.answer).toBeNull();
    expect(await app.call('providers.answers', {})).toEqual([]);
  });

  it('arrêt demandé : le texte en cours disparaît', async () => {
    const c = await connect(false);
    const { read, go, pending } = await halfway(c.id);
    await app.call('providers.cancelAsk', { configId: c.id });
    expect(await read()).toBeNull();
    go();
    expect((await pending).run.errorKind).toBe('cancelled');
  });

  it.each(['cut-off', 'error'] as const)('flux interrompu (%s) : échec dit, aucune réponse à moitié', async (broken) => {
    const c = await connect(false);
    server.set({ broken });
    const q = question(c.id);
    const { fingerprint } = await app.call('providers.askPreview', q);
    const r = await app.call('providers.ask', { ...q, fingerprint });
    expect(r).toMatchObject({ answer: null, run: { errorKind: 'invalid_response' } });
    expect(JSON.stringify(await app.call('providers.askRuns', {}))).not.toContain('Panne simulée');
  });

  it('serveur qui répond d’un bloc : rien à montrer avant la fin, puis la réponse', async () => {
    const c = await connect(false);
    server.set({ whole: true });
    const q = question(c.id);
    const { fingerprint } = await app.call('providers.askPreview', q);
    expect((await app.call('providers.ask', { ...q, fingerprint })).answer?.text).toBe(answer.answer);
  });
});

describe('comptages joints à la question', () => {
  /** 15 actions à Zoé dont 5 terminées et 3 en retard, 2 à Oscar, 1 à personne. */
  async function fill() {
    for (let i = 0; i < 15; i++) {
      const it = await app.call('items.create', { projectId, typeKey: 'action', title: `Action ${i}`, fields: { responsable: ZOE, ...(i >= 12 ? { echeance: '2020-01-02' } : {}) } });
      if (i < 5) {
        const { rev } = await app.call('items.transition', { id: it.id, rev: it.rev, to: 'en_cours' });
        await app.call('items.transition', { id: it.id, rev, to: 'terminee' });
      }
    }
    for (let i = 0; i < 2; i++) await app.call('items.create', { projectId, typeKey: 'action', title: `Suite ${i}`, fields: { responsable: OSCAR } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Sans personne' });
  }
  const textOf = (body: string) => (JSON.parse(body) as { messages: { content: string }[] }).messages.at(-1)!.content;
  const lines = (text: string) => text.split('\n').filter((l) => l.startsWith('[TOTAL-'));

  it('IA de ce poste : les bons nombres, par état et par personne ; un comptage cité est une source vérifiée', async () => {
    await fill();
    server.set({ reply: () => JSON.stringify({ answer: 'Zoé a 15 actions [TOTAL-2].', sources: ['TOTAL-2'] }) });
    const c = await connect(false, ['project.people']);
    const q = question(c.id, 'Combien d’actions sont confiées à Zoé ?');
    const p = await app.call('providers.askPreview', q);
    const [byState, byPerson, ...rest] = lines(textOf(p.request.body));
    expect(rest).toEqual([]);
    expect(byState).toBe('[TOTAL-1] Action | total 18, non terminés 13, en retard 3 | 13 à l’état : À faire | 5 à l’état : Terminée |');
    expect(byPerson).toBe(`[TOTAL-2] Action, champ « Responsable » | total 15, non terminés 10, en retard 3 pour : ${ZOE} | total 2, non terminés 2, en retard 0 pour : ${OSCAR} | total 1, non terminés 1, en retard 0 sans personne |`);
    expect(p.notices.join(' ')).toContain('par personne');
    const r = await app.call('providers.ask', { ...q, fingerprint: p.fingerprint });
    expect(r.answer!.sources).toEqual([{ ref: 'TOTAL-2', verified: true, itemId: null, label: 'Comptage fait par Project OS (Action, champ « Responsable »)' }]);
    expect(r.warnings).toEqual([]);
  });

  it('classe « Personnes » non cochée : aucun nom, ni aucun comptage par personne', async () => {
    await fill();
    const c = await connect(false);
    const p = await app.call('providers.askPreview', question(c.id));
    expect(lines(textOf(p.request.body))).toHaveLength(1);
    expect(p.request.body).not.toContain('Zoé');
    expect(p.notices.join(' ')).not.toContain('par personne');
  });

  it('IA hors du poste : les nombres partent, les noms sont masqués', async () => {
    await fill();
    const c = await connect(true, ['project.people']);
    const [byState, byPerson] = lines(textOf((await app.call('providers.askPreview', question(c.id))).request.body));
    expect(byState).toContain('| total 18, non terminés 13, en retard 3 |');
    expect(byPerson).toMatch(/\| total 15, non terminés 10, en retard 3 pour : Personne \d+ \| total 2, non terminés 2, en retard 0 pour : Personne \d+ \| total 1, non terminés 1, en retard 0 sans personne \|$/);
  });

  it('case « Terminé » cochée sur le tableau (type sans statut) : plus ouverte ni en retard, dans la ligne comme dans le compte', async () => {
    env.cleanup();
    const w = await boardSetup(2);
    ({ env, app, projectId } = w);
    const done = w.items[0]!;
    for (const it of w.items) await app.call('items.update', { id: it.id, rev: it.rev, fields: { echeance: '2020-01-02' } });
    await app.call('board.setDone', { itemId: done.id, done: true });
    const c = await connect(false);
    const text = textOf((await app.call('providers.askPreview', { ...question(c.id), perimeter: { typeKeys: [done.typeKey] } })).request.body);
    expect(text.split('\n').find((l) => l.startsWith(`[${done.ref}]`))).toMatch(/\| terminé sur le tableau$/);
    expect(text.split('\n').filter((l) => l.endsWith('| en retard'))).toHaveLength(1);
    expect(lines(text)[0]).toContain('| total 2, non terminés 1, en retard 1 |');
  });

  it('carte archivée ou « Terminé » (type sans statut) : jamais en retard, pour un projet comme pour tous ; un retard non suivi n’est pas dit zéro', async () => {
    env.cleanup();
    const w = await boardSetup(4);
    ({ env, app, projectId } = w);
    for (const it of w.items) await app.call('items.update', { id: it.id, rev: it.rev, fields: { echeance: '2020-01-02' } });
    const [done, shelved, both, open] = w.items as [Item, Item, Item, Item];
    await app.call('board.setDone', { itemId: done.id, done: true });
    await app.call('board.setDone', { itemId: both.id, done: true });
    await app.call('board.archiveCards', { projectId, viewKey: VIEW, itemIds: [shelved.id, both.id] });
    const c = await connect(false);
    const text = textOf((await app.call('providers.askPreview', { ...question(c.id), perimeter: { typeKeys: [done.typeKey] } })).request.body);
    expect(lines(text)[0]).toContain('| total 4, non terminés 1, en retard 1 |');
    expect(text.split('\n').find((l) => l.startsWith(`[${shelved.ref}]`))).toMatch(/\| archivé sur le tableau$/);
    expect(text.split('\n').filter((l) => l.endsWith('| en retard'))).toHaveLength(1);

    const all = textOf((await app.call('providers.askPreview', { configId: c.id, assistant: 'portfolio', task: 'portfolio.question', question: `Où en est « ${done.title} » et « ${open.title} » ?` })).request.body);
    const found = (it: Item) => all.split('\n').find((l) => l.startsWith('[T-') && l.includes(`| ${it.ref} |`));
    expect(found(done)).toMatch(/\| terminé sur le tableau$/);
    expect(found(done)).not.toContain('en retard');
    expect(found(open)).toMatch(/\| en retard$/);
    expect(lines(all)[0]).toContain('| éléments en retard : non suivi |');
  });

  it('tous les projets : les sommes, sans recompter', async () => {
    await fill();
    const other = (await app.call('projects.create', { name: 'Déménagement', methodKey: 'builtin.simple' })).id;
    await app.call('items.create', { projectId: other, typeKey: 'action', title: 'Vieille action', fields: { echeance: '2020-01-02' } });
    const c = await connect(true);
    const p = await app.call('providers.askPreview', { configId: c.id, assistant: 'portfolio', task: 'portfolio.question', question: 'Combien d’éléments sont en retard ?' });
    expect(lines(textOf(p.request.body))[0]).toMatch(/^\[TOTAL-1\] Tous les projets en cours \| projets en cours : 2 \| éléments en retard : 4 \| projets avec au moins un retard : 2 \| /);
  });
});
