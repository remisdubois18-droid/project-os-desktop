/**
 * BAO-15, étape 2 — dates réelles de fin par l'API réelle et le vrai chargeur de l'écran
 * (`src/renderer/features/changes/load-ends.ts`, pont d'essai) : plus de 200 événements dans le projet → toutes les dates
 * trouvées (la borne par défaut de l'historique ne coupe rien) ; en équipe, un élément que le compte ne lit pas est
 * absent (filtre existant `filterHistoryEvents`), sans refus inscrit.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { actualEnds, type ActualEndEvent } from '../../src/core/changes/actual-ends';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { toIsoDate } from '../../src/core/domain/dates';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => current!.invoke(method, params, options as never),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = { load: '../../src/renderer/features/changes/load-ends', client: '../../src/renderer/api/client' };
let loadItemEvents: (projectId: string, ids: readonly string[]) => Promise<ActualEndEvent[] | 'no' | 'partial'>;
const eventsOf = (r: ActualEndEvent[] | 'no' | 'partial'): ActualEndEvent[] => {
  if (!Array.isArray(r)) throw new Error(`historique non lu : ${r}`);
  return r;
};
let resetExpectedAccount: () => void;
beforeAll(async () => {
  ({ loadItemEvents } = (await import(RUNTIME.load)) as { loadItemEvents: typeof loadItemEvents });
  ({ resetExpectedAccount } = (await import(RUNTIME.client)) as { resetExpectedAccount: () => void });
});

let env: TestEnv;
afterEach(() => {
  current = null;
  env.cleanup();
});

/** Heure du poste d'essai ; `null` : l'heure réelle. */
let clockAt: string | null = null;

async function setup() {
  env = testEnv();
  clockAt = null;
  const app = env.makeApp({ clock: () => new Date(clockAt ?? Date.now()) });
  current = app;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const project = await app.call('projects.create', { name: 'Travaux', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
  return { app, project };
}
const move = async (app: BackendApp, id: string, to: string) => {
  const it = await app.call('items.get', { id });
  return app.call('items.transition', { id, rev: it.rev, to });
};
const denials = (app: BackendApp) => app.requireSession().db.all<{ entity_id: string }>(`SELECT entity_id FROM events WHERE action = 'access.denied'`).length;
const transitionDay = async (app: BackendApp, id: string) => {
  const events = await app.call('history.list', { entityId: id, limit: 1000 });
  const last = events.find((e) => e.action === 'transitioned' && e.changes.some((c) => c.field === 'state' && c.after === 'terminee'))!;
  return toIsoDate(new Date(last.at));
};

describe('dates réelles de fin', () => {
  it('plus de 200 événements : toutes les dates trouvées ; rouvert non terminé : aucune', async () => {
    const { app, project } = await setup();
    const a = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'B' });
    const c = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'C' });
    await move(app, a.id, 'terminee');
    await move(app, b.id, 'terminee');
    await move(app, b.id, 'en_cours');
    await move(app, b.id, 'terminee');
    await move(app, c.id, 'terminee');
    await move(app, c.id, 'en_cours');
    const noise = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Bruit' });
    let rev = noise.rev;
    for (let n = 0; n < 230; n++) rev = (await app.call('items.update', { id: noise.id, rev, title: `Bruit ${n}` })).rev;

    // Une seule lecture bornée par défaut ne voit pas les transitions de A et B.
    const bounded = await app.call('history.list', { projectId: project.id });
    expect(bounded).toHaveLength(200);
    expect(bounded.some((e) => e.entityId === a.id)).toBe(false);

    const items = await app.call('items.list', { projectId: project.id });
    const events = await loadItemEvents(project.id, [a.id, b.id, c.id]);
    const ends = actualEnds(phasesMethod, items, eventsOf(events));
    expect(ends.get(a.id)).toEqual({ kind: 'date', date: await transitionDay(app, a.id) });
    expect(ends.get(b.id)).toEqual({ kind: 'date', date: await transitionDay(app, b.id) });
    expect(ends.has(c.id)).toBe(false);
  });

  it('transitions à des jours différents : chaque élément a le jour de sa dernière fin, valeurs écrites à la main', async () => {
    const { app, project } = await setup();
    const a = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'B' });
    const c = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'C' });
    clockAt = '2027-03-01T12:00:00.000Z';
    await move(app, a.id, 'terminee');
    clockAt = '2027-03-03T12:00:00.000Z';
    await move(app, b.id, 'terminee');
    clockAt = '2027-03-08T12:00:00.000Z';
    await move(app, b.id, 'en_cours');
    clockAt = '2027-03-15T12:00:00.000Z';
    await move(app, b.id, 'terminee');
    clockAt = '2027-03-22T12:00:00.000Z';
    await move(app, c.id, 'terminee');
    clockAt = '2027-03-29T12:00:00.000Z';
    await app.call('items.update', { id: a.id, rev: (await app.call('items.get', { id: a.id })).rev, title: 'A modifiée après sa fin' });
    const items = await app.call('items.list', { projectId: project.id });
    const ends = actualEnds(phasesMethod, items, eventsOf(await loadItemEvents(project.id, [a.id, b.id, c.id])));
    expect(ends.get(a.id)).toEqual({ kind: 'date', date: '2027-03-01' });
    expect(ends.get(b.id)).toEqual({ kind: 'date', date: '2027-03-15' });
    expect(ends.get(c.id)).toEqual({ kind: 'date', date: '2027-03-22' });
  });

  it('page par page : un élément de plus de 1000 événements garde sa date', async () => {
    const { app, project } = await setup();
    const a = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'A' });
    await move(app, a.id, 'terminee');
    let rev = (await app.call('items.get', { id: a.id })).rev;
    for (let n = 0; n < 1001; n++) rev = (await app.call('items.update', { id: a.id, rev, title: `A ${n}` })).rev;
    const events = eventsOf(await loadItemEvents(project.id, [a.id]));
    expect(events.length).toBeGreaterThan(1001);
    expect(new Set(events.map((e) => e.seq)).size).toBe(events.length); // aucune page lue deux fois
    const done = events.find((e) => e.changes.some((c) => c.field === 'state' && c.after === 'terminee'))!;
    expect(done).toBeDefined();
    const items = await app.call('items.list', { projectId: project.id });
    expect(actualEnds(phasesMethod, items, events).get(a.id)).toEqual({ kind: 'date', date: toIsoDate(new Date(done.at)) });
  }, 120_000);

  it('équipe : élément que le compte ne lit pas → absent ; aucun refus inscrit', async () => {
    const { app, project } = await setup();
    const a = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Action lisible' });
    const l = await app.call('items.create', { projectId: project.id, typeKey: 'livrable', title: 'Livrable caché' });
    await move(app, a.id, 'terminee');
    await move(app, l.id, 'valide');
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const scope = { kind: 'project' as const, projectId: project.id };
    const cap = (method: string, s: AccessPermission['scope'] = scope): AccessPermission => ({ grant: { kind: 'capability', method }, scope: s });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', {
      name: 'Actions seulement',
      permissions: [cap('projects.get'), cap('history.list'), cap('items.list', { kind: 'type', typeKey: 'action', projectId: project.id }), cap('items.get', { kind: 'type', typeKey: 'action', projectId: project.id })],
    });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    const before = denials(app);
    await app.call('access.selectAccount', { accountId: lou.id });
    resetExpectedAccount();
    // Les éléments que l'écran reçoit pour ce compte : les actions seulement ; le livrable lui est refusé.
    const items = await app.call('items.list', { projectId: project.id, typeKeys: ['action'] });
    expect(items.map((i) => i.id)).toEqual([a.id]);
    const beforeProbe = denials(app);
    await expect(app.call('items.get', { id: l.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const probes = denials(app) - beforeProbe;
    // Même en demandant l'historique du livrable, rien ne revient : le filtre existant le retire.
    const events = eventsOf(await loadItemEvents(project.id, [a.id, l.id]));
    expect(events.some((e) => e.entityId === l.id)).toBe(false);
    const ends = actualEnds(phasesMethod, items, events);
    expect([...ends.keys()]).toEqual([a.id]);
    expect(ends.get(a.id)!.kind).toBe('date');
    expect(denials(app) - probes).toBe(before);
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});
