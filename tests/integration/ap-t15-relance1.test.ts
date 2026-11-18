/**
 * AP-T15, relance 1 (relecture adverse du 2026-11-18) — sur serveur simulé local : I2 (la lecture du réglage est dans
 * le groupe de l'IA : un préréglage sans assistant ne la lit pas), I3 (la trace d'un envoi nomme les classes jointes),
 * M1 (réglage et accord relus juste avant l'envoi), M2 (ligne enregistrée avec une clé inconnue), M6 (seul le refus de
 * droit est avalé à la lecture des connexions).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { ACCESS_PRESETS } from '../../src/core/access';
import { buildRules } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { PosError } from '../../src/core/contracts/errors';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-T15-R1-0042';
const PERSON = 'Mia Durand-PERS';
const AMOUNT = 918273;
const REPLY = JSON.stringify({ answer: 'Réponse de test : voir A-1.', sources: ['A-1'] });
const WS = { kind: 'workspace' } as const;

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;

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
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
});
afterEach(() => env.cleanup());

async function connect() {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
}

async function seed() {
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Action alpha', fields: { responsable: PERSON, echeance: '2026-12-05' } });
  await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: AMOUNT, categorie: 'materiel' } });
}

const input = (configId: string): AskInput & { assistant: 'project' } => ({
  configId,
  assistant: 'project',
  task: 'project.question',
  projectId,
  perimeter: { typeKeys: ['action', 'ligne_budgetaire'] },
  question: 'Où en est le projet ?',
});

const rejected = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

const db = () => app.requireSession().db;
const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));
type Call = (method: string, params: unknown) => Promise<unknown>;

/** Exécute `during` une seule fois, juste après la première lecture d'éléments faite par l'envoi (entre la lecture du réglage et l'envoi). */
function interleave(during: (original: Call) => Promise<void>): () => void {
  const original = app.call.bind(app) as Call;
  let armed = true;
  (app as unknown as { call: Call }).call = async (method, params) => {
    const result = await original(method, params);
    if (armed && method === 'items.list') {
      armed = false;
      await during(original);
    }
    return result;
  };
  return () => {
    (app as unknown as { call: Call }).call = original;
  };
}

describe('M1 — réglage et accord relus juste avant l’envoi', () => {
  async function ready() {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    const preview = await app.call('providers.askPreview', input(c.id));
    expect(preview.request.body).toContain(PERSON);
    return { c, preview };
  }

  it('classe décochée entre la lecture du réglage et l’envoi : CONFLICT, aucune requête ne part', async () => {
    const { c, preview } = await ready();
    const before = server.requests.length;
    const restore = interleave((call) => call('assistantSettings.setDataClasses', { classes: [] }).then(() => undefined));
    const refused = await rejected(app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint }));
    restore();
    expect(refused.code).toBe('CONFLICT');
    expect(refused.message).toContain('rien n’a été envoyé');
    expect(server.requests.length).toBe(before);
    for (const r of chats().slice(before)) expect(r.body).not.toContain(PERSON);
  });

  it('accord par classe retiré dans le même intervalle : refus, aucune requête ne part', async () => {
    const { c, preview } = await ready();
    const before = server.requests.length;
    const restore = interleave((call) => call('assistantSettings.acceptDataClasses', { configId: c.id, classes: [], consent: true }).then(() => undefined));
    const refused = await rejected(app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint }));
    restore();
    expect(['CONFLICT', 'VALIDATION']).toContain(refused.code);
    expect(server.requests.length).toBe(before);
  });

  it('classe cochée en plus dans l’intervalle : l’aperçu n’est plus celui du réglage, CONFLICT, rien ne part', async () => {
    const { c, preview } = await ready();
    const before = server.requests.length;
    const restore = interleave((call) => call('assistantSettings.setDataClasses', { classes: ['project.people', 'project.amounts'] }).then(() => undefined));
    const refused = await rejected(app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint }));
    restore();
    expect(refused.code).toBe('CONFLICT');
    expect(server.requests.length).toBe(before);
  });

  it('sans changement dans l’intervalle : l’envoi part, corps de l’aperçu', async () => {
    const { c, preview } = await ready();
    const restore = interleave(() => Promise.resolve());
    const result = await app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint });
    restore();
    expect(result.run.outcome).toBe('answered');
    expect(chats().at(-1)!.body).toBe(preview.request.body);
  });
});

describe('I3 — la trace d’un envoi nomme les classes jointes', () => {
  const summaries = () => db().all<{ data: string }>(`SELECT data FROM events WHERE entity_kind = 'provider_run' ORDER BY rowid`).map((r) => (JSON.parse(r.data) as { summary: string }).summary);

  it('échec d’un envoi avec « personnes » : le résumé d’historique dit que des personnes étaient jointes, sans aucune valeur', async () => {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    const preview = await app.call('providers.askPreview', input(c.id));
    server.set({ mode: 'server-error' });
    const result = await app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(result.run.outcome).toBe('failed');
    const last = summaries().at(-1)!;
    expect(last).toContain('données du réglage jointes à l’envoi : personnes');
    expect(last).not.toContain(PERSON);
  });

  it('échec d’un envoi au minimum : le résumé le dit', async () => {
    const c = await connect();
    await seed();
    const preview = await app.call('providers.askPreview', input(c.id));
    server.set({ mode: 'server-error' });
    await app.call('providers.ask', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(summaries().at(-1)!).toContain('aucune donnée du réglage jointe à l’envoi');
  });
});

describe('M2 — ligne enregistrée avec une clé inconnue', () => {
  it('réglage « clé inconnue + personnes » : aucune classe ne part ; l’enregistrer de nouveau rend la ligne lisible', async () => {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    db().run(`UPDATE provider_data_settings SET classes = '["project.plus-tard","project.people"]'`);
    const state = await app.call('assistantSettings.dataClasses', undefined);
    expect(state.classes.filter((x) => x.allowed)).toEqual([]);
    expect((await app.call('providers.askPreview', input(c.id))).request.body).not.toContain(PERSON);
    await app.call('assistantSettings.setDataClasses', { classes: [] });
    expect(db().get<{ classes: string }>('SELECT classes FROM provider_data_settings')!.classes).toBe('[]');
  });

  it('accord « clé inconnue + personnes » : il ne couvre rien, la demande est refusée avant tout réseau', async () => {
    const c = await connect();
    await seed();
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    db().run(`UPDATE provider_data_consents SET classes = '["project.plus-tard","project.people"]'`);
    const before = server.requests.length;
    expect((await rejected(app.call('providers.askPreview', input(c.id)))).code).toBe('VALIDATION');
    expect(server.requests.length).toBe(before);
  });
});

describe('I2 — la lecture du réglage est dans le groupe de l’IA', () => {
  const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });

  async function accountWith(name: string, permissions: AccessPermission[]) {
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return acc;
  }

  it('catalogue : lecture dans « Utilisation de l’IA », comme le réglage et l’accord (administration)', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    expect(rules.get('assistantSettings.dataClasses')).toMatchObject({ nature: 'read', group: 'providers' });
    expect(rules.get('assistantSettings.setDataClasses')).toMatchObject({ nature: 'admin', group: 'providers' });
    expect(rules.get('assistantSettings.acceptDataClasses')).toMatchObject({ nature: 'admin', group: 'providers' });
  });

  it('un compte au préréglage « Observateur » (sans assistant) ne lit ni le réglage ni le nom de qui l’a fait', async () => {
    await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    const observateur = await accountWith('Léa', [...ACCESS_PRESETS.find((p) => p.key === 'observateur')!.permissions]);
    await app.call('access.selectAccount', { accountId: observateur.id });
    const refused = await rejected(app.call('assistantSettings.dataClasses', undefined));
    expect(refused.code).toBe('FORBIDDEN');
    expect(refused.message).not.toContain('Camille');
  });

  it('M6 — un compte qui lit le réglage sans lire les connexions voit le réglage, aucun accord listé', async () => {
    const c = await connect();
    await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    await app.call('assistantSettings.setDataClasses', { classes: ['project.people'] });
    await app.call('assistantSettings.acceptDataClasses', { configId: c.id, classes: ['project.people'], consent: true });
    const noe = await accountWith('Noé', [cap('assistantSettings.dataClasses')]);
    await app.call('access.selectAccount', { accountId: noe.id });
    const state = await app.call('assistantSettings.dataClasses', undefined);
    expect(state.classes.filter((x) => x.allowed).map((x) => x.key)).toEqual(['project.people']);
    expect(state.accords).toEqual([]);
  });

  it('M6 — une autre erreur que le refus de droit n’est pas avalée : la lecture échoue', async () => {
    await connect();
    const original = app.checkAccess.bind(app) as (method: string, params?: unknown) => Promise<void>;
    (app as unknown as { checkAccess: typeof original }).checkAccess = (method, params) =>
      method === 'providers.list' ? Promise.reject(new PosError('INTERNAL', 'Panne simulée du contrôle d’accès.')) : original(method, params);
    const failed = await rejected(app.call('assistantSettings.dataClasses', undefined));
    expect(failed.code).toBe('INTERNAL');
  });
});
