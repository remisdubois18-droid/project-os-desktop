/**
 * AP-T15 (UC-41) — réglage des données envoyées à l'IA, prouvé contre un serveur simulé local (aucun réseau extérieur,
 * aucune clé réelle). Par défaut aucune des trois classes ne part ; une classe cochée ne part qu'après l'accord de la
 * connexion ; l'aperçu dit ce qui est retiré et montre le corps exact ; le réglage et l'accord sont relus après la
 * réponse ; seul un administrateur règle ; en équipe le réglage est propre au poste (non répliqué).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { buildRules } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { matchesMethodPattern } from '../../src/core/contracts/capture';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-T15-QXZW-0042';
const LONG = 'Fond du dossier confidentiel 7741-LONG';
const PERSON = 'Mia Durand-PERS';
const AMOUNT = 918273;
const CHARGE = 424242;
const REPLY = JSON.stringify({ answer: 'Réponse de test : voir A-1.', sources: ['A-1'] });
const WS = { kind: 'workspace' } as const;

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
let directory: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, reply: () => REPLY });
});
afterAll(async () => {
  await server.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  server.set({ mode: 'ok', delayMs: 0, reply: () => REPLY });
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  directory = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory, name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));

async function connect(assistants: string[] = ['project'], base = server.base.openai) {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants });
}

async function seed() {
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Action alpha', fields: { description: LONG, responsable: PERSON, charge: CHARGE, echeance: '2026-12-05' } });
  const line = await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: AMOUNT, categorie: 'materiel' } });
  return { action, line };
}

const input = (configId: string, typeKeys: string[] = ['action', 'ligne_budgetaire']): AskInput & { assistant: 'project' } => ({
  configId,
  assistant: 'project',
  task: 'project.question',
  projectId,
  perimeter: { typeKeys },
  question: 'Où en est le projet ?',
});

async function askAll(configId: string) {
  const preview = await app.call('providers.askPreview', input(configId));
  const result = await app.call('providers.ask', { ...input(configId), fingerprint: preview.fingerprint });
  return { preview, result, body: chats().at(-1)!.body };
}

const rejected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string; details?: unknown };
  }
  throw new Error('Un refus était attendu.');
};

const db = () => app.requireSession().db;
const settingRows = () => db().all<{ classes: string; set_at: string }>('SELECT classes, set_at FROM provider_data_settings');
const accordRows = () => db().all<{ config_id: string; classes: string }>('SELECT config_id, classes FROM provider_data_consents');
const allowedOf = async () => (await app.call('assistantSettings.dataClasses', undefined)).classes.filter((c) => c.allowed).map((c) => c.key);

describe('par défaut : le minimum seul', () => {
  it('aucune classe cochée, aucune ligne écrite ; ni texte long, ni personne, ni montant dans le corps reçu', async () => {
    const c = await connect();
    await seed();
    const state = await app.call('assistantSettings.dataClasses', undefined);
    expect(state.classes.map((x) => [x.key, x.allowed])).toEqual([
      ['project.long-text', false],
      ['project.people', false],
      ['project.amounts', false],
    ]);
    expect(state.setAt).toBeNull();
    expect(state.stationOnly).toBe(false);
    expect(settingRows()).toEqual([]);
    const { preview, result, body } = await askAll(c.id);
    expect(result.run.outcome).toBe('answered');
    expect(body).toBe(preview.request.body);
    expect(body).toContain('Action alpha');
    expect(body).toContain('Serveurs');
    for (const secret of [LONG, PERSON, String(AMOUNT), String(CHARGE)]) expect(body, secret).not.toContain(secret);
    expect(preview.notices.join(' ')).toContain('Données retirées avant l’envoi');
    expect(preview.notices.join(' ')).toContain('textes longs (1), personnes (1), montants (1)');
    // Aucune requête reçue, de quelque nature, ne porte une donnée de classe.
    for (const r of server.requests) for (const secret of [LONG, PERSON, String(AMOUNT)]) expect(r.body).not.toContain(secret);
  });
});

describe('classe cochée et accord de la connexion', () => {
  it('« montants » coché : refus avant tout réseau tant que la connexion n’a pas l’accord ; montant présent après, le reste toujours absent', async () => {
    const c = await connect();
    await seed();
    const set = await app.call('assistantSettings.setDataClasses', { classes: ['project.amounts'] });
    expect(set.classes.filter((x) => x.allowed).map((x) => x.key)).toEqual(['project.amounts']);
    expect(set.accords).toMatchObject([{ configId: c.id, covered: [], missing: ['project.amounts'] }]);
    const before = server.requests.length;
    const refusedPreview = await rejected(app.call('providers.askPreview', input(c.id)));
    expect(refusedPreview.code).toBe('VALIDATION');
    expect(refusedPreview.message).toContain('montants');
    expect(refusedPreview.details).toMatchObject({ reason: 'consent', missing: ['project.amounts'] });
    expect((await rejected(app.call('providers.ask', { ...input(c.id), fingerprint: 'f'.repeat(64) }))).code).toBe('VALIDATION');
    expect(server.requests.length).toBe(before);

    const accepted = await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.amounts'], consent: true });
    expect(accepted.accords).toMatchObject([{ configId: c.id, covered: ['project.amounts'], missing: [] }]);
    const { preview, result, body } = await askAll(c.id);
    expect(result.run.outcome).toBe('answered');
    expect(body).toBe(preview.request.body);
    expect(body).toContain(`Montant prévu : ${AMOUNT} €`);
    for (const secret of [LONG, PERSON, String(CHARGE)]) expect(body, secret).not.toContain(secret);
    expect(preview.notices.join(' ')).toContain('Données ajoutées par le réglage de l’espace : montants (1)');
    expect(preview.notices.join(' ')).toContain('textes longs (1), personnes (1)');
  });

  it('les trois classes cochées et acceptées : elles partent ; la charge et la cotation, jamais', async () => {
    const c = await connect();
    await seed();
    await app.call('items.create', { projectId, typeKey: 'risque', title: 'Risque R', fields: { probabilite: 'probable' } });
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people', 'project.long-text', 'project.amounts'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.long-text', 'project.people', 'project.amounts'], consent: true });
    const preview = await app.call('providers.askPreview', input(c.id, ['action', 'ligne_budgetaire', 'risque']));
    const body = preview.request.body;
    for (const present of [LONG, PERSON, String(AMOUNT)]) expect(body, present).toContain(present);
    expect(body).not.toContain(String(CHARGE));
    expect(body).not.toContain('probable');
  });

  it('l’accord ne peut nommer qu’une classe cochée, sur une connexion activée qui nomme l’assistant Projet', async () => {
    const c = await connect();
    const other = await connect(['meeting-actions']);
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    expect((await rejected(app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.amounts'], consent: true }))).code).toBe('VALIDATION');
    expect((await rejected(app.call('assistantSettings.acceptDataClasses', { configId: other.id, classes: ['project.people'], consent: true }))).code).toBe('VALIDATION');
    expect((await rejected(app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: false as never }))).code).toBe('VALIDATION');
    expect((await rejected(app.call('assistantSettings.setDataClasses', { classes: ['project.tout'] as never }))).code).toBe('VALIDATION');
    expect(accordRows()).toEqual([]);
    const disabled = await app.call('providers.disable', { id: c.id, rev: c.rev });
    expect(disabled.enabled).toBe(false);
    expect((await rejected(app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true }))).code).toBe('VALIDATION');
  });

  it('décocher une classe la retire des accords ; la recocher redemande l’accord', async () => {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people', 'project.amounts'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people', 'project.amounts'], consent: true });
    await app.call('assistantSettings.setDataClasses', { classes: ['project.amounts'] });
    expect(JSON.parse(accordRows()[0]!.classes)).toEqual(['project.amounts']);
    const body = (await askAll(c.id)).body;
    expect(body).toContain(String(AMOUNT));
    expect(body).not.toContain(PERSON);
    const again = await app.call('assistantSettings.setDataClasses', { classes: ['project.people', 'project.amounts'] });
    expect(again.accords).toMatchObject([{ covered: ['project.amounts'], missing: ['project.people'] }]);
    const before = server.requests.length;
    expect((await rejected(app.call('providers.askPreview', input(c.id)))).code).toBe('VALIDATION');
    expect(server.requests.length).toBe(before);
  });

  it('accord général de la connexion renouvelé : l’accord par classe est à redonner', async () => {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    expect((await app.call('providers.askPreview', input(c.id))).request.body).toContain(PERSON);
    await new Promise((r) => setTimeout(r, 5));
    const renewed = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
    expect(renewed.consent!.at).not.toBe(c.consent!.at);
    const state = await app.call('assistantSettings.dataClasses', undefined);
    expect(state.accords).toMatchObject([{ configId: c.id, covered: [], missing: ['project.people'], by: null }]);
    const before = server.requests.length;
    expect((await rejected(app.call('providers.askPreview', input(c.id)))).code).toBe('VALIDATION');
    expect(server.requests.length).toBe(before);
  });

  it('les autres assistants ne sont pas concernés : l’Administration répond sans accord par classe', async () => {
    const c = await connect(['project', 'administration']);
    await app.call('assistantSettings.setDataClasses', { classes: ['project.amounts'] });
    const preview = await app.call('providers.askPreview', { configId: c.id, assistant: 'administration', task: 'admin.question', question: 'Quels états pour une action ?' });
    expect(preview.assistant.kind).toBe('administration');
  });
});

describe('relectures entre l’aperçu et la réponse', () => {
  it('réglage changé après l’aperçu : CONFLICT, rien n’est envoyé', async () => {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    const preview = await app.call('providers.askPreview', input(c.id));
    await app.call('assistantSettings.setDataClasses', { classes: [] });
    const before = server.requests.length;
    expect((await rejected(app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint }))).code).toBe('CONFLICT');
    expect(server.requests.length).toBe(before);
  });

  it('réglage retiré pendant l’envoi : la réponse n’est ni rendue ni gardée', async () => {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    const preview = await app.call('providers.askPreview', input(c.id));
    server.set({ mode: 'delay', delayMs: 400 });
    const sending = app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint });
    await new Promise((r) => setTimeout(r, 120));
    await app.call('assistantSettings.setDataClasses', { classes: [] });
    const result = await sending;
    expect(result.answer).toBeNull();
    expect(result.run.outcome).toBe('failed');
    expect(result.error ?? '').toContain('réglage des données envoyées');
    expect(db().all('SELECT id FROM provider_answers')).toEqual([]);
  });

  it('accord par classe retiré pendant l’envoi : la réponse n’est ni rendue ni gardée', async () => {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    const preview = await app.call('providers.askPreview', input(c.id));
    server.set({ mode: 'delay', delayMs: 400 });
    const sending = app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint });
    await new Promise((r) => setTimeout(r, 120));
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: [], consent: true });
    const result = await sending;
    expect(result.answer).toBeNull();
    expect(result.run.outcome).toBe('failed');
    expect(db().all('SELECT id FROM provider_answers')).toEqual([]);
  });
});

describe('enregistrement du réglage', () => {
  it('réglage identique : rien n’est écrit ; réglage retrouvé après réouverture de l’espace', async () => {
    const c = await connect();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    const [first] = settingRows();
    const events = db().get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    await new Promise((r) => setTimeout(r, 5));
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    expect(settingRows()).toEqual([first]);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(events);
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    expect(await allowedOf()).toEqual(['project.people']);
    expect((await app.call('assistantSettings.dataClasses', undefined)).accords).toMatchObject([{ configId: c.id, covered: ['project.people'] }]);
  });

  it('valeur enregistrée illisible ou inconnue : le plus strict s’applique', async () => {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    db().run(`UPDATE provider_data_settings SET classes = '{"project.people":true'`);
    expect(await allowedOf()).toEqual([]);
    expect((await app.call('providers.askPreview', input(c.id))).request.body).not.toContain(PERSON);
    db().run(`UPDATE provider_data_settings SET classes = '["*"]'`);
    expect(await allowedOf()).toEqual([]);
  });

  it('chaque changement est au journal, sans contenu de projet', async () => {
    await app.call('assistantSettings.setDataClasses', { classes: ['project.amounts'] });
    const rows = db().all<{ data: string; entity_kind: string }>(`SELECT data, entity_kind FROM events WHERE entity_id = 'data-classes'`);
    expect(rows.length).toBe(1);
    expect(rows[0]!.data).toContain('montants');
  });
});

describe('droits et équipe', () => {
  const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });

  async function team() {
    const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const acc = await app.call('access.createAccount', { name: 'Léa' });
    const role = await app.call('access.createRole', {
      name: 'Usage de l’IA',
      permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, cap('providers.askPreview'), cap('providers.ask')],
    });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return { owner, lea: acc };
  }

  it('un compte sans le droit d’administration ne règle rien et ne donne aucun accord ; il lit le réglage', async () => {
    const c = await connect();
    await seed();
    const { owner, lea } = await team();
    await app.call('access.selectAccount', { accountId: lea.id });
    expect((await rejected(app.call('assistantSettings.setDataClasses', { classes: ['project.people'] }))).code).toBe('FORBIDDEN');
    expect((await rejected(app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: [], consent: true }))).code).toBe('FORBIDDEN');
    expect(settingRows()).toEqual([]);
    const state = await app.call('assistantSettings.dataClasses', undefined);
    expect(state.classes.every((x) => !x.allowed)).toBe(true);
    expect(state.stationOnly).toBe(true);
    // Léa envoie : rien des trois classes.
    const { body } = await askAll(c.id);
    for (const secret of [LONG, PERSON, String(AMOUNT)]) expect(body).not.toContain(secret);
    // Le réglage de l'administrateur vaut pour tous les comptes de ce poste (aucun réglage par compte).
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    await app.call('access.selectAccount', { accountId: lea.id });
    expect(await allowedOf()).toEqual(['project.people']);
    expect((await askAll(c.id)).body).toContain(PERSON);
  });

  it('catalogue : lecture ouverte à toute portée (groupe « Espace et poste »), réglage et accord en administration (« Utilisation de l’IA »)', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    expect(rules.get('assistantSettings.dataClasses')).toMatchObject({ nature: 'read', group: 'workspace', anyScope: true });
    expect(rules.get('assistantSettings.setDataClasses')).toMatchObject({ nature: 'admin', group: 'providers' });
    expect(rules.get('assistantSettings.acceptDataClasses')).toMatchObject({ nature: 'admin', group: 'providers' });
  });

  it('sans réplication : tables propres au poste, méthodes jamais captées (un poste qui rejoint part du plus strict)', () => {
    const providers = BACKEND_MODULES.find((m) => m.id === 'providers')!;
    expect(providers.replication?.stationTables).toEqual(expect.arrayContaining(['provider_data_settings', 'provider_data_consents']));
    expect(providers.replication?.replicatedTables ?? []).toEqual([]);
    expect(providers.tableScopes).toBeUndefined();
    for (const m of Object.keys(API_MODULE_PARAMS.assistantSettings!)) expect(matchesMethodPattern(m, providers.replication?.uncapturedMethods ?? []), m).toBe(true);
  });
});
