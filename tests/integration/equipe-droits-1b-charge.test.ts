/**
 * EQUIPE-DROITS, étape 1b (LST) — charge du filtrage des listes (fiche UC08 § 3.5) :
 * - `items.list` d'un lecteur partiel (règle « @moi », décidée élément par élément) sur 1 500 éléments : sous 1 s ;
 * - `links.list` d'un lecteur de tout le projet avec 500 dépendances vers un autre projet : liste entière, aucune décision ;
 * - vue des dépendances du portefeuille (20 projets) pour un lecteur partiel : la lecture d'un projet est décidée une fois par
 *   projet (mémo), pas une fois par extrémité.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Condition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-12-01';
const cap = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const ME: Condition = { op: 'eq', field: 'responsable', value: '@moi' };

async function space() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}
async function team(app: BackendApp) {
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  return async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
}
const spies = (app: BackendApp) => {
  const svc = accessService(app.requireSession()) as unknown as Record<'itemReader' | 'readsWholeProject' | 'readsProjectDependencies', (...a: unknown[]) => unknown>;
  return { readers: vi.spyOn(svc, 'itemReader'), whole: vi.spyOn(svc, 'readsWholeProject'), projects: vi.spyOn(svc, 'readsProjectDependencies') };
};

describe('étape 1b : charge des listes filtrées', () => {
  it('items.list, 1 500 éléments, lecteur « @moi » (750 lus) : sous 1 s', async () => {
    const app = await space();
    const p = await app.call('projects.create', { name: 'Grand', methodKey: 'builtin.simple' });
    for (let i = 0; i < 1500; i++) await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Action ${i}`, fields: { responsable: i % 2 ? 'Carla' : 'Bruno' } });
    const member = await team(app);
    await member('Carla', [
      { grant: cap('items.list'), scope: WS },
      { grant: cap('items.get'), scope: WS, rule: ME },
    ]);
    await app.call('items.list', { projectId: p.id, ids: [] }); // amorce (attributions, méthode)
    const started = performance.now();
    const listed = await app.call('items.list', { projectId: p.id });
    const ms = performance.now() - started;
    expect(listed).toHaveLength(750);
    expect(listed.every((i) => i.fields.responsable === 'Carla')).toBe(true);
    expect(ms).toBeLessThan(1000);
  }, 240_000);

  it('links.list, lecteur de tout le projet, 500 dépendances vers un autre projet : liste entière, aucune décision', async () => {
    const app = await space();
    const travaux = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    const secret = await app.call('projects.create', { name: 'Secret', methodKey: 'builtin.simple' });
    const from = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Aval' });
    for (let i = 0; i < 500; i++) {
      const to = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: `Amont ${i}` });
      await app.call('links.create', { projectId: travaux.id, fromId: from.id, toId: to.id, kind: 'depends_on' });
    }
    const individual = await app.call('links.list', { projectId: travaux.id, includeIncoming: true });
    expect(individual).toHaveLength(500);
    const member = await team(app);
    await member('Léa', [{ grant: READ, scope: WS }], { kind: 'project', projectId: travaux.id });
    const s = spies(app);
    const started = performance.now();
    expect(await app.call('links.list', { projectId: travaux.id, includeIncoming: true })).toEqual(individual);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(s.readers.mock.calls).toHaveLength(0);
    // Lecteur partiel (ne lit que l'aval, sous « @moi ») : même liste, une seule lecture par lots, sous 1 s.
    await member('Carla', [
      { grant: cap('links.list'), scope: WS },
      { grant: cap('items.get'), scope: WS, rule: { op: 'eq', field: 'title', value: 'Aval' } },
    ]);
    s.readers.mockClear();
    const t2 = performance.now();
    expect(await app.call('links.list', { projectId: travaux.id, includeIncoming: true })).toEqual(individual);
    expect(performance.now() - t2).toBeLessThan(1000);
    expect(s.readers.mock.calls).toHaveLength(1);
  }, 240_000);

  it('portefeuille de 20 projets, lecteur partiel : la lecture d’un projet est décidée une fois par projet', async () => {
    const app = await space();
    const hub = await app.call('projects.create', { name: 'Pivot', methodKey: 'builtin.simple' });
    const mine = await app.call('items.create', { projectId: hub.id, typeKey: 'action', title: 'Mon action', fields: { responsable: 'Pia' } });
    const projects: string[] = [];
    for (let n = 0; n < 20; n++) {
      const p = await app.call('projects.create', { name: `Projet ${n}`, methodKey: 'builtin.simple' });
      projects.push(p.id);
      for (let i = 0; i < 5; i++) {
        const up = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Amont ${n}-${i}`, fields: { responsable: 'Bruno' } });
        await app.call('links.create', { projectId: hub.id, fromId: mine.id, toId: up.id, kind: 'depends_on' });
      }
    }
    const member = await team(app);
    await member('Pia', [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
      { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS },
      { grant: cap('items.get'), scope: WS, rule: ME },
    ]);
    const s = spies(app);
    const started = performance.now();
    const o = await app.call('portfolio.dependencies', { today: TODAY });
    const ms = performance.now() - started;
    expect(o.edges).toHaveLength(100);
    // Pia lit la fiche de chaque projet, pas chaque élément : toutes les extrémités des 20 projets sont réduites.
    expect(o.edges.every((e) => e.downstream.nature === 'real' && e.upstream.nature === 'replacement' && e.upstream.projectName === 'projet non accessible')).toBe(true);
    expect(s.projects.mock.calls).toHaveLength(20);
    // Relance 1 de 1b, décision (e) : la clause (b) « projet lu » est retirée — la vue ne décide plus « lit chaque élément » (avant : 20, une par projet).
    expect(s.whole.mock.calls).toHaveLength(0);
    expect(ms).toBeLessThan(1000);
  }, 240_000);
});
