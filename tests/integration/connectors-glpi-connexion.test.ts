/**
 * D-585 (UC-39) : tickets d'un projet GLPI 11 après connexion sur la page de GLPI, par l'API réelle du backend, contre un
 * GLPI simulé local. Aucun GLPI réel. Vérifie : retour du navigateur, lecture en deux temps, renouvellement, accord retiré,
 * refus, https exigé, secrets au coffre seulement, effacement.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { ConnectorSummary } from '../../src/core/contracts/api/connectors';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { testEnv, type TestEnv } from '../helpers/backend';
import { GLPI_CLIENT, GLPI_CLIENT_SECRET, startSimulatedGlpi11, type Glpi11Ticket, type SimulatedGlpi11 } from '../helpers/simulated/rest-profiles/glpi11';

let glpi: SimulatedGlpi11;
let env: TestEnv;
let app: BackendApp;
let secrets: MemorySecretStore;
let projectId: string;
let now: number;

beforeAll(async () => {
  glpi = await startSimulatedGlpi11();
});
afterAll(() => glpi.close());
beforeEach(async () => {
  glpi.reset();
  now = Date.parse('2026-12-10T08:00:00Z');
  env = testEnv();
  secrets = new MemorySecretStore();
  app = env.makeApp({ secrets, clock: () => new Date(now) });
  app.registerHandlers({ 'shell.openExternal': () => Promise.resolve({ opened: true }) }, { override: true });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Déploiement Wi-Fi', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const tickets = (n: number, from = 1): Glpi11Ticket[] => Array.from({ length: n }, (_, i) => ({ id: from + i, name: `Ticket ${from + i}`, status: 2, projects: [12] }));
const request = (over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({
    projectId, label: 'Tickets GLPI', typeKey: 'action', kind: 'rest', url: glpi.url, auth: 'oauth2', username: GLPI_CLIENT, allowInsecure: false,
    source: { descriptor: 'glpi-tickets-connexion', version: 1, params: { projet: '12' } },
    fields: [{ target: 'title', column: 'Titre' }, { target: 'state', column: 'Statut' }], valueMappings: { state: { 'En cours (Attribué)': 'en_cours', Clos: 'terminee' } }, ...over,
  } as SourceCreateInput);
const create = async (withSecret = true): Promise<ConnectorSummary> => {
  const c = await app.call('connectors.create', request());
  return withSecret ? app.call('connectors.setSecret', { id: c.id, secret: GLPI_CLIENT_SECRET }) : c;
};
const get = (id: string) => app.call('connectors.get', { id });
async function settle(id: string, deny = false): Promise<ConnectorSummary> {
  const c = await app.call('connectors.toolConnect', { id });
  expect(c.login).toMatchObject({ state: 'pending', pending: { opened: true } });
  await glpi.approve(c.login!.pending!.authorizationUrl, deny);
  for (let i = 0; i < 300; i++) {
    const s = await get(id);
    if (s.login!.state !== 'pending') return s;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('attente dépassée');
}
const analyse = (id: string) => app.call('connectors.analyse', { id });
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const nowhere = (values: string[]) => {
  for (const f of files(env.workspacesDir)) {
    const text = readFileSync(f).toString('latin1');
    for (const v of values) expect(text.includes(v), f).toBe(false);
  }
};

describe('GLPI 11 par sa page de connexion', () => {
  it('connexion, test, lecture en deux temps sur plusieurs paquets, application, relance sans doublon', async () => {
    glpi.tickets.push(...tickets(119), { id: 120, name: 'Ticket clos', status: 6, projects: [12] }, { id: 300, name: 'Autre projet', status: 2, projects: [7] }, { id: 301, name: 'À la corbeille', status: 2, projects: [12], deleted: true });
    const c = await create();
    expect(c.login).toMatchObject({ state: 'disconnected', redirectUri: 'http://127.0.0.1/project-os' });
    const on = await settle(c.id);
    expect(on.login).toMatchObject({ state: 'connected', pending: null, lastError: null });
    expect(await app.call('connectors.testRemote', { id: c.id })).toMatchObject({ ok: true });
    glpi.log.length = 0;
    const a = await analyse(c.id);
    expect(a.problems).toEqual([]);
    // 121 liens en 3 pages, puis 3 paquets de tickets ; le ticket de la corbeille est écarté.
    expect(a.source).toMatchObject({ pages: 6, records: 120 });
    expect(glpi.log.every((l) => l.method === 'GET' && /^Bearer acces-/.test(l.headers.authorization ?? ''))).toBe(true);
    await app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    const items = await app.call('items.list', { projectId });
    expect(items).toHaveLength(120);
    expect(items.find((i) => i.title === 'Ticket clos')!.state).toBe('terminee');
    expect(await analyse(c.id)).toMatchObject({ problems: [], nothingToDo: true });
    // Secrets : au coffre seulement ; ni dans l'espace, ni dans une réponse, ni dans une adresse.
    nowhere([...glpi.issued, GLPI_CLIENT_SECRET]);
    const out = JSON.stringify([await get(c.id), await app.call('connectors.syncs', { connectionId: c.id })]);
    for (const v of [...glpi.issued, GLPI_CLIENT_SECRET]) expect(out).not.toContain(v);
    expect(glpi.log.some((l) => l.path.includes('acces-') || l.path.includes(GLPI_CLIENT_SECRET))).toBe(false);
  }, 60_000);

  it('projet sans ticket : lecture vide, sans demande de tickets', async () => {
    const c = await create();
    await settle(c.id);
    glpi.log.length = 0;
    expect(await analyse(c.id)).toMatchObject({ problems: [], source: { records: 0 } });
    expect(glpi.log).toHaveLength(1);
  });

  it('jeton expiré : renouvelé une seule fois pour deux lectures simultanées ; accord retiré : reconnexion demandée', async () => {
    glpi.tickets.push(...tickets(2));
    const c = await create();
    await settle(c.id);
    now += 3600_000;
    glpi.log.length = 0;
    await Promise.all([app.call('connectors.testRemote', { id: c.id }), app.call('connectors.testRemote', { id: c.id })]);
    expect(glpi.log.filter((l) => l.path.endsWith('/token'))).toHaveLength(1);
    now += 3600_000;
    glpi.revoke();
    expect(JSON.stringify((await analyse(c.id)).problems)).toContain('n’est pas reliée à l’outil');
    expect((await get(c.id)).login).toMatchObject({ state: 'disconnected', lastError: expect.stringContaining('reconnectez-vous') });
    expect((await settle(c.id)).login!.state).toBe('connected');
    expect((await analyse(c.id)).source).toMatchObject({ records: 2 });
  });

  it('D-1267 : accès oublié par GLPI avant l’heure : un nouveau jeton est demandé une fois ; refusé encore, la reconnexion est conseillée', async () => {
    glpi.tickets.push(...tickets(60));
    const c = await create();
    await settle(c.id);
    glpi.forgetAccess();
    glpi.log.length = 0;
    expect((await analyse(c.id)).source).toMatchObject({ records: 60 });
    expect(glpi.log.filter((l) => l.path.endsWith('/token'))).toHaveLength(1);
    glpi.forgetAccess();
    expect(await app.call('connectors.testRemote', { id: c.id })).toMatchObject({ ok: true });
    // Deux lectures ensemble : un seul nouveau jeton, les deux aboutissent.
    glpi.forgetAccess();
    glpi.log.length = 0;
    const both = await Promise.all([app.call('connectors.testRemote', { id: c.id }), app.call('connectors.testRemote', { id: c.id })]);
    expect(both.map((t) => t.ok)).toEqual([true, true]);
    expect(glpi.log.filter((l) => l.path.endsWith('/token'))).toHaveLength(1);
    // Aucun jeton n'est plus accepté : dit, sans recommencer sans fin.
    glpi.refuseAll = true;
    glpi.log.length = 0;
    expect(JSON.stringify((await analyse(c.id)).problems)).toContain('Déconnectez-vous puis reconnectez-vous');
    expect(glpi.log).toHaveLength(3);
    // Accord retiré en plus : la connexion n'est plus dite reliée.
    glpi.refuseAll = false;
    glpi.forgetAccess();
    glpi.revoke();
    expect(JSON.stringify((await analyse(c.id)).problems)).toContain('n’est pas reliée à l’outil');
    expect((await get(c.id)).login).toMatchObject({ state: 'disconnected' });
    nowhere([...glpi.issued]);
  }, 60_000);

  it('refus sur la page, secret absent ou faux, droit non accordé : dit, rien n’est relié', async () => {
    const bare = await create(false);
    await expect(app.call('connectors.toolConnect', { id: bare.id })).rejects.toThrow(/secret du client/);
    await app.call('connectors.setSecret', { id: bare.id, secret: 'mauvais-secret-FAUX' });
    const wrong = await settle(bare.id);
    expect(wrong.login).toMatchObject({ state: 'disconnected', lastError: expect.stringContaining('invalid_client') });
    expect(JSON.stringify(wrong)).not.toContain('mauvais-secret-FAUX');
    await app.call('connectors.setSecret', { id: bare.id, secret: GLPI_CLIENT_SECRET });
    expect((await settle(bare.id, true)).login).toMatchObject({ state: 'disconnected', lastError: expect.stringContaining('refusée') });
    glpi.scope = 'email';
    expect((await settle(bare.id)).login).toMatchObject({ state: 'disconnected', lastError: expect.stringContaining('droit de lire') });
    expect(JSON.stringify((await analyse(bare.id)).problems)).toContain('n’est pas reliée');
  });

  it('adresse en http vers un autre poste refusée, même acceptée ; GLPI trop ancien : 404 dit', async () => {
    await expect(app.call('connectors.create', request({ url: 'http://glpi.exemple.test', allowInsecure: true }))).rejects.toThrow(/https/);
    glpi.old = true;
    const c = await create();
    await settle(c.id);
    expect(JSON.stringify((await analyse(c.id)).problems)).toContain('introuvable (404)');
  });

  it('adresse ou client changé : les jetons ne partent pas ; déconnexion et retrait : effacés du coffre', async () => {
    const c = await settle((await create()).id);
    const key = `connectors/tool-${c.id}`;
    const stored = () => JSON.stringify(secrets).includes('acces-') || (secrets as unknown as { get(k: string): string | null }).get(key) !== null;
    expect(stored()).toBe(true);
    const moved = await app.call('connectors.update', { id: c.id, rev: c.rev, remote: { ...c.remote!, username: 'autre-client' } });
    expect(moved.login!.state).toBe('disconnected');
    expect(stored()).toBe(false);
    glpi.log.length = 0;
    await analyse(c.id);
    expect(glpi.log).toHaveLength(0);
    await app.call('connectors.toolDisconnect', { id: c.id });
    expect(stored()).toBe(false);
    const back = await app.call('connectors.update', { id: c.id, rev: moved.rev, remote: c.remote! });
    await app.call('connectors.setSecret', { id: c.id, secret: GLPI_CLIENT_SECRET });
    await settle(c.id);
    await app.call('connectors.archive', { id: c.id, rev: back.rev, reason: 'Essai' });
    expect(stored()).toBe(false);
  });
});
