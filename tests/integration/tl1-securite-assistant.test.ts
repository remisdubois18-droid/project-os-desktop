/**
 * TL1, suite de sécurité (2) : le paquet de contexte envoyé à un assistant IA (UC-41) ne cite ni les dates ni le responsable
 * d'une carte du Tableau libre 1.2.0 que le compte ne lit pas (`DATE_ROLES` lit `date` : l'échéance de ce tableau en fait
 * partie, constat 6 de la fiche). Un type n'est envoyé que si le compte en lit CHAQUE carte ; sinon il est nommé « non lisible
 * en entier » et rien n'en part. Contre un serveur d'assistant simulé local (aucun réseau extérieur, aucune clé réelle).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-TL1S-QXZW-0042';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
const ASK_CAPS = ['providers.askPreview', 'providers.ask', 'providers.askRuns'].map((m) => cap(m));
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };
const REPLY = JSON.stringify({ answer: 'Réponse de test.', sources: [], proposals: [] });

/** Ce qui ne doit jamais partir vers le fournisseur pour un compte qui ne lit pas la carte. */
const SECRETS = ['SECRET-CARTE-A', 'SECRET-CARTE-B', '2031-04-17', '2031-05-02', '2031-06-09', 'Responsable-Secret-B', 'Responsable-Secret-C'];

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
});
afterEach(() => env.cleanup());

const chats = () => server.requests.filter((r) => r.method === 'POST' && !r.body.includes('Test de connexion'));

async function connect() {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a', options: {} });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['project'] });
}

/** Tableau 1.0.0 → migré en 1.2.0, trois cartes datées : A (Mia), B (Responsable-Secret-B), C (Responsable-Secret-C). */
async function board() {
  const p = await app.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board', methodVersion: '1.0.0' });
  const mk = (title: string) => app.call('items.create', { projectId: p.id, typeKey: 'carte', title });
  const [a, b, c] = [await mk('SECRET-CARTE-A'), await mk('SECRET-CARTE-B'), await mk('Carte C')];
  const { project } = await app.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.2.0' });
  expect(project.methodVersion).toBe('1.2.0');
  const set = (i: typeof a, fields: Record<string, string>) => app.call('items.update', { id: i.id, rev: i.rev, fields });
  await set(a, { responsable: 'Mia', debut: '2031-04-17', echeance: '2031-05-02' });
  await set(b, { responsable: 'Responsable-Secret-B', echeance: '2031-06-09' });
  await set(c, { responsable: 'Responsable-Secret-C', debut: '2031-04-17' });
  projectId = p.id;
  return { a, b, c };
}

const input = (configId: string): AskInput & { assistant: 'project' } => ({ configId, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys: ['carte'] }, question: 'Quelles cartes arrivent à échéance ?' });

async function team() {
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return acc;
  };
  const as = (accountId: string) => app.call('access.selectAccount', { accountId });
  return { owner, member, as };
}

/** Aperçu puis envoi ; rend tout ce qu'un tiers pourrait lire : aperçu, réponse, corps reçu par le fournisseur, traces. */
async function askAs(configId: string) {
  const preview = await app.call('providers.askPreview', input(configId));
  const result = await app.call('providers.ask', { ...input(configId), fingerprint: preview.fingerprint });
  const runs = await app.call('providers.askRuns', { projectId });
  // `everything` ne doit contenir que les requêtes de cette demande : l'appelant remet `server.requests` à zéro au besoin.
  return { preview, result, received: chats().at(-1)?.body ?? '', everything: JSON.stringify({ preview, result, runs, received: chats().map((r) => r.body) }) };
}

const leaked = (text: string) => SECRETS.filter((s) => text.includes(s));

describe('contexte envoyé à l’assistant : ce qu’un compte limité ne lit pas ne part pas', () => {
  it('contrôle positif : un compte qui lit tout reçoit les titres et les dates (le test sait voir une fuite)', async () => {
    const cfg = await connect();
    await board();
    const { received } = await askAs(cfg.id);
    expect(received).toContain('SECRET-CARTE-A');
    expect(received).toContain('2031-05-02');
    expect(received).toContain('2031-06-09');
  });

  it('Mia (lecture « @moi », ne liste pas) : aucun titre, aucune date, aucun responsable ; type nommé « non lisible en entier »', async () => {
    const cfg = await connect();
    await board();
    const { member, as } = await team();
    const mia = await member('Mia', [cap('projects.get'), ...ASK_CAPS, { grant: READ, scope: WS, rule: MINE }]);
    await as(mia.id);
    const { preview, everything } = await askAs(cfg.id);
    expect(preview.sent).toEqual([]);
    expect(preview.notSent).toEqual([{ label: 'Carte', reason: 'unreadable', count: null }]);
    expect(leaked(everything)).toEqual([]);
  }, 60_000);

  it('Lou (peut LISTER les cartes mais ne lit que « @moi ») : la liste réussit, rien n’en part — chemin le plus exposé', async () => {
    const cfg = await connect();
    await board();
    const { member, as } = await team();
    const lou = await member('Mia', [cap('projects.get'), cap('items.list'), ...ASK_CAPS, { grant: READ, scope: WS, rule: MINE }]);
    await as(lou.id);
    const { preview, everything } = await askAs(cfg.id);
    expect(preview.sent).toEqual([]);
    expect(preview.notSent).toEqual([{ label: 'Carte', reason: 'unreadable', count: null }]);
    expect(leaked(everything)).toEqual([]);
  }, 60_000);

  it('Odile (lit UNE carte par permission d’objet, liste le projet) : ni les dates ni le responsable des autres cartes, ni les siennes', async () => {
    const cfg = await connect();
    const { a } = await board();
    const { member, as } = await team();
    const odile = await member('Odile', [cap('projects.get'), cap('items.list'), ...ASK_CAPS, { grant: READ, scope: { kind: 'object', objectId: a.id } }]);
    await as(odile.id);
    const { preview, everything } = await askAs(cfg.id);
    expect(preview.sent).toEqual([]);
    expect(leaked(everything)).toEqual([]);
  }, 60_000);

  it('Théo (lit toutes les cartes de CE type) : reçoit les dates ; le même compte limité à un autre type n’en reçoit aucune', async () => {
    const cfg = await connect();
    await board();
    const { member, as } = await team();
    const theo = await member('Théo', [cap('projects.get'), cap('items.list'), ...ASK_CAPS, { grant: READ, scope: { kind: 'type', typeKey: 'carte' } }]);
    await as(theo.id);
    const { preview, received } = await askAs(cfg.id);
    expect(preview.sent).toEqual([{ label: 'Carte', count: 3 }]);
    expect(received).toContain('2031-05-02');
    const autre = await member('Aude', [cap('projects.get'), cap('items.list'), ...ASK_CAPS, { grant: READ, scope: { kind: 'type', typeKey: 'decision' } }]);
    await as(autre.id);
    server.requests.length = 0; // la requête de Théo contient légitimement ces dates
    const { everything } = await askAs(cfg.id);
    expect(leaked(everything)).toEqual([]);
  }, 60_000);
});
