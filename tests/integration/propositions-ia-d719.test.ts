/** D-719 à D-721, contre un serveur simulé : ce qui part est l'aperçu, une seule fois ; rien n'est écrit ; la trace ne porte aucun contenu. */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { ProposeInput } from '../../src/core/contracts/api/assistantPropose';
import { hybride_1_0_0 as hybride } from '../../src/core/methods/library/hybride-1.0.0';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-cle-factice-D719-0001';
const ONLINE_HOST = 'ia-en-ligne.localhost';
const NEED = 'Ouvrir une salle ZXQ partagée, avec Mia Durand (mia@maison.example), pour 12 500 €.';
let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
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
  await app.call('methods.importDefinition', { definition: hybride });
  await app.call('people.add', { name: 'Mia Durand' });
  server.set({ mode: 'ok', delayMs: 0, reply: () => JSON.stringify({ titre: 'Salle partagée', elements: [{ id: 1, type: 'action', titre: 'Choisir avec Personne 1', etape: hybride.phases[0]!.key }] }) });
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
async function connect(assistants = ['administration'], online = true) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: online ? server.base.openai.replace('//127.0.0.1:', `//${ONLINE_HOST}:`) : server.base.openai, model: 'modele-simule-a', options: { allowInsecure: true } });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  await app.call('providers.test', { id: c.id });
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}
const planInput = (configId: string): ProposeInput => ({ kind: 'plan', configId, need: NEED, methodKey: hybride.key, methodVersion: hybride.version });
async function ask(input: ProposeInput) {
  const preview = await app.call('assistantPropose.preview', input);
  return { preview, result: await app.call('assistantPropose.propose', { ...input, fingerprint: preview.fingerprint }) };
}
const rows = () => app.requireSession().db.all<Record<string, unknown>>('SELECT * FROM provider_formula_runs ORDER BY rowid');
/** Tout ce que l'espace contient, traces d'envoi exceptées. */
const written = () => {
  const { db } = app.requireSession();
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name <> 'provider_formula_runs' ORDER BY name").map((t) => t.name);
  return JSON.stringify(tables.map((t) => [t, db.all(`SELECT * FROM "${t}"`)]));
};

describe('proposition d’une IA', () => {
  it('le corps envoyé est celui de l’aperçu ; la description est masquée, la réponse retraduite ; rien n’est écrit', async () => {
    const c = await connect();
    const before = written();
    const { preview, result } = await ask(planInput(c.id));
    expect(chats()).toHaveLength(1);
    expect(chats()[0]!.body).toBe(preview.request.body);
    for (const secret of ['Mia', 'Durand', 'maison.example', '12 500']) expect(preview.request.body, secret).not.toContain(secret);
    expect(preview.request.body).toContain('ZXQ');
    expect(result.error).toBeNull();
    expect(result.proposed).toMatchObject({ kind: 'plan', title: 'Salle partagée', content: { items: [{ title: 'Choisir avec Mia Durand' }] } });
    expect(written()).toBe(before);
  });

  it('un aperçu vaut pour un envoi et pour cette demande exacte', async () => {
    const c = await connect();
    const input = planInput(c.id);
    const { fingerprint } = await app.call('assistantPropose.preview', input);
    await expect(app.call('assistantPropose.propose', { ...input, need: `${NEED} Et plus.`, fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('assistantPropose.propose', { ...input, fingerprint });
    await expect(app.call('assistantPropose.propose', { ...input, fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('assistantPropose.propose', { ...input, fingerprint: 'f'.repeat(64) })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(chats()).toHaveLength(1);
  });

  it('sans l’accord « Administration », avec un brouillon ou un champ de trop : refus, rien ne part', async () => {
    const other = await connect(['project']);
    await expect(app.call('assistantPropose.preview', planInput(other.id))).rejects.toMatchObject({ code: 'VALIDATION' });
    const c = await connect();
    const draft = await app.call('methods.createDraft', { from: { key: hybride.key, version: hybride.version }, key: 'org.brouillon', version: '0.1.0', name: 'Brouillon' });
    await expect(app.call('assistantPropose.preview', { ...planInput(c.id), methodKey: draft.key, methodVersion: draft.version } as ProposeInput)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Choisissez une méthode publiée.' });
    await expect(app.call('assistantPropose.preview', { ...planInput(c.id), methodKey: 'org.absente' } as ProposeInput)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('assistantPropose.preview', { ...planInput(c.id), projectId: 'p' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(chats()).toHaveLength(0);
  });

  it('étiquette que ce poste n’a pas posée : refusée, en ligne comme sur ce poste', async () => {
    server.set({ reply: () => JSON.stringify({ elements: [{ id: 1, texte: 'Voir Personne 7' }] }) });
    for (const online of [true, false]) {
      const c = await connect(['administration'], online);
      const { result } = await ask({ kind: 'diagram', configId: c.id, need: NEED, diagram: 'mindmap' });
      expect(result.proposed).toBeNull();
      expect(result.error).toContain('« Personne 7 »');
    }
  });

  it('réponse hostile : illisible, dite et tracée ; les mots de la méthode, annoncés tels quels', async () => {
    const c = await connect();
    const hostiles = [`{"elements":${'['.repeat(100_000)}${']'.repeat(100_000)}}`, JSON.stringify({ elements: [], x: 'a'.repeat(500_000) })];
    for (const hostile of hostiles) {
      server.set({ reply: () => hostile });
      const { preview, result } = await ask(planInput(c.id));
      expect(preview.notices).toContain('Les mots de la méthode partent tels quels : vérifiez qu’ils ne nomment personne.');
      expect(result).toMatchObject({ proposed: null, error: expect.stringContaining('n’a pas pu être lue') });
    }
    expect(rows().map((r) => r['outcome'])).toEqual(['unreadable', 'unreadable']);
    expect(chats()).toHaveLength(2);
  });

  it('schéma et méthode : lus dans leur forme ; réponse coupée dite', async () => {
    const c = await connect(['administration'], false);
    server.set({ reply: () => JSON.stringify({ titre: 'Idées', elements: [{ id: 1, texte: 'Centre' }, { id: 2, texte: 'Branche', dans: 1 }] }) });
    const drawn = await ask({ kind: 'diagram', configId: c.id, need: NEED, diagram: 'mindmap' });
    expect(drawn.result.proposed).toMatchObject({ kind: 'diagram', content: { kind: 'mindmap', nodes: [{ label: 'Centre' }, { parent: 'n1' }] } });
    // Une IA de ce poste reçoit la description telle quelle.
    expect(drawn.preview.request.body).toContain('Mia Durand');
    server.set({ reply: () => JSON.stringify({ nom: 'M', etapes: [{ nom: 'Un' }] }) });
    expect((await ask({ kind: 'method', configId: c.id, need: NEED })).result.proposed).toMatchObject({ kind: 'method', answers: { name: 'M', stepsText: 'Un' } });
    server.set({ reply: () => '{"nom":"M","etapes":[{"nom":"Un' });
    expect((await ask({ kind: 'method', configId: c.id, need: NEED })).result).toMatchObject({ proposed: null, error: expect.stringContaining('coupée') });
  });

  it('arrêt demandé, puis panne : dits et tracés sans contenu ; la liste des formules ne les montre pas', async () => {
    const c = await connect();
    await ask(planInput(c.id));
    server.set({ mode: 'delay', delayMs: 3000 });
    const input = planInput(c.id);
    const { fingerprint } = await app.call('assistantPropose.preview', input);
    const pending = app.call('assistantPropose.propose', { ...input, fingerprint });
    await vi.waitFor(() => expect(chats()).toHaveLength(2));
    expect(await app.call('assistantPropose.cancel', { configId: c.id })).toEqual({ cancelled: true });
    expect(await pending).toMatchObject({ proposed: null, error: expect.stringContaining('arrêtée') });
    expect(await app.call('assistantPropose.cancel', { configId: c.id })).toEqual({ cancelled: false });
    server.set({ mode: 'server-error', delayMs: 0 });
    expect((await ask(input)).result.error).toContain('a échoué');

    expect((await app.call('assistantPropose.runs', undefined)).map((r) => [r.kind, r.outcome, r.errorKind])).toEqual([['plan', 'failed', expect.any(String)], ['plan', 'failed', 'cancelled'], ['plan', 'proposed', null]]);
    expect(await app.call('assistantFill.formulaRuns', {})).toEqual([]);
    for (const content of ['ZXQ', 'Mia', 'salle', 'Choisir']) expect(JSON.stringify(rows()), content).not.toContain(content);
  });

  it('le plan rendu crée un vrai modèle, tel quel', async () => {
    const c = await connect();
    const { result } = await ask(planInput(c.id));
    if (result.proposed?.kind !== 'plan') throw new Error('Un plan était attendu.');
    const kept = await app.call('projecttemplate.create', { title: result.proposed.title, content: result.proposed.content });
    expect((await app.call('projecttemplate.read', { id: kept.id })).content).toEqual(result.proposed.content);
  });

  it('automatisme, formulaire, rapport (D-1014 à D-1016) : masqués, relus, tracés ; rien n’est écrit, et chacun s’enregistre tel quel', async () => {
    const c = await connect();
    const project = await app.call('projects.create', { name: 'Chantier Hélianthe', methodKey: hybride.key, methodVersion: hybride.version });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Titre confidentiel QXW' });
    const before = written();
    const reply = (r: object) => server.set({ reply: () => JSON.stringify(r) });

    reply({ nom: 'Relance', type: 'action', quand: { quoi: 'echeance', jours: '1' }, si: [{ quoi: 'personne', champ: 'responsable', personne: 'Personne 1' }], alors: [{ quoi: 'rappel', texte: 'En retard : {titre}' }] });
    const flow = await ask({ kind: 'flow', configId: c.id, need: NEED, projectId: project.id });
    for (const secret of ['Durand', '12 500', 'QXW', 'Hélianthe']) expect(flow.preview.request.body, secret).not.toContain(secret);
    expect(flow.preview.request.body).toBe(chats()[0]!.body);
    if (flow.result.proposed?.kind !== 'flow') throw new Error('Un automatisme était attendu.');
    expect(flow.result.proposed).toMatchObject({ isReady: true, spec: { only: [{ name: 'Mia Durand' }] } });

    reply({ titre: 'Signaler', cree: 'risque', questions: [{ question: 'Que voyez-vous ?', va_dans: 'intitule' }] });
    const form = await ask({ kind: 'form', configId: c.id, need: NEED, projectId: project.id });
    if (form.result.proposed?.kind !== 'form') throw new Error('Un formulaire était attendu.');
    const request = await ask({ kind: 'form', configId: c.id, need: NEED, projectId: null });
    expect(request.result.proposed).toMatchObject({ kind: 'form', definition: { target: { kind: 'request' } } });

    reply({ titre: 'Suivi', encarts: [{ montre: 'nombre', sur: 'items', mesures: ['late'] }] });
    const report = await ask({ kind: 'report', configId: c.id, need: NEED });
    expect(report.preview.request.body).not.toContain('Hélianthe');
    if (report.result.proposed?.kind !== 'report') throw new Error('Un rapport était attendu.');

    expect(written()).toBe(before);
    expect((await app.call('assistantPropose.runs', undefined)).map((r) => r.kind)).toEqual(['report', 'form', 'form', 'flow']);

    await app.call('flow.preview', { projectId: project.id, spec: flow.result.proposed.spec });
    expect((await app.call('flow.save', { projectId: project.id, name: flow.result.proposed.name, spec: flow.result.proposed.spec, enabled: false })).flows).toMatchObject([{ enabled: false, problem: null }]);
    await app.call('form.save', { projectId: project.id, definition: form.result.proposed.definition });
    await app.call('portfolio.saveReport', { name: report.result.proposed.title, definition: { includeClosed: false, currency: '€', filters: [], widgets: report.result.proposed.widgets } });
  });

  it('projet interdit aux IA en ligne, ou mot masqué dans la méthode : rien ne part', async () => {
    const c = await connect();
    const project = await app.call('projects.create', { name: 'Secret', methodKey: hybride.key, methodVersion: hybride.version });
    const rules = { projectId: project.id, onlineForbidden: false, alwaysPreview: false };
    await app.call('assistantSettings.setProjectRules', { ...rules, words: ['Carnet'] });
    await expect(app.call('assistantPropose.preview', { kind: 'flow', configId: c.id, need: NEED, projectId: project.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('assistantSettings.setProjectRules', { ...rules, onlineForbidden: true, words: [] });
    for (const kind of ['flow', 'form'] as const) await expect(app.call('assistantPropose.preview', { kind, configId: c.id, need: NEED, projectId: project.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(chats()).toHaveLength(0);
  });

  it('équipe : un formulaire ne propose que ce que la personne peut créer', async () => {
    const c = await connect();
    const project = await app.call('projects.create', { name: 'Partagé', methodKey: hybride.key, methodVersion: hybride.version });
    const sent = async () => (await app.call('assistantPropose.preview', { kind: 'form', configId: c.id, need: NEED, projectId: project.id })).request.body;
    expect(await sent()).toContain('Élément risque =');
    Object.assign(app.requireSession(), { teamRightsOf: () => ({ owner: false, rights: { taches: 'edit', risques: 'read' } }) });
    const body = await sent();
    expect(body).toContain('Élément action =');
    expect(body).not.toContain('Élément risque =');
  });
});
