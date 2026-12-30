/** Essayer un projet plus tard dans la feuille de route (D-1052, UC-21), API réelle : dates, dépendances entre projets, charge ; rien n'est écrit. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const today = '2031-10-01';
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());

it('dit la fin, ce qui reste en place, les dépendances rompues et les surcharges ; aucune écriture', async () => {
  const p1 = (await app.call('projects.create', { name: 'Socle', methodKey: 'builtin.simple' })).id;
  const p2 = (await app.call('projects.create', { name: 'Ouverture', methodKey: 'builtin.simple' })).id;
  const { roles } = (await app.call('projects.get', { id: p1 })).method.definition.objectTypes.find((t) => t.key === 'action')!;
  const add = (projectId: string, title: string, start: string, due: string) =>
    app.call('items.create', { projectId, typeKey: 'action', title, fields: { [roles!.start!]: start, [roles!.due!]: due, [roles!.assignee!]: 'Camille', charge: 5 } });
  const person = (await app.call('people.add', { name: 'Camille' })).people.find((p) => p.name === 'Camille')!;
  await app.call('resources.setCapacity', { personId: person.id, unit: 'j', period: 'week', capacity: 5 });
  const begun = await add(p1, 'Préparer', '2031-10-06', '2031-10-10');
  const base = await add(p1, 'Installer', '2031-10-13', '2031-10-17');
  const open = await add(p2, 'Ouvrir', '2031-10-20', '2031-10-24');
  await app.call('links.create', { projectId: p2, fromId: open.id, toId: base.id, kind: 'depends_on' });
  const s = app.requireSession();
  const stamp = () => JSON.stringify([s.db.get('SELECT total_changes() AS n'), s.db.get('SELECT COUNT(*) AS n FROM events')]);
  const before = stamp();

  const later = await app.call('portfolio.tryShift', { today, projectId: p1, days: 7 });
  expect(later).toMatchObject({ before: { start: '2031-10-06', end: '2031-10-17' }, after: { start: '2031-10-13', end: '2031-10-24' }, moved: 2, held: 0, past: 0, unread: 0, mended: 0 });
  expect(later.broken).toHaveLength(1);
  expect(later.broken[0]).toMatchObject({ crossProject: true, message: expect.stringContaining('Ouvrir') as string });
  // « Installer » rejoint « Ouvrir » la semaine du 20 : 10 j pour 5.
  expect(later.overloads).toEqual([{ resource: 'Camille', unit: 'j', periods: [expect.any(String)] }]);
  const far = await app.call('portfolio.tryShift', { today, projectId: p2, days: 14 });
  expect([far.broken, far.overloads, far.after]).toEqual([[], [], { start: '2031-11-03', end: '2031-11-07' }]);
  expect((await app.call('portfolio.tryShift', { today, projectId: p1, days: -7 })).past).toBe(1);
  expect(stamp()).toBe(before);
  await expect(app.call('portfolio.tryShift', { today, projectId: 'inconnu', days: 7 })).rejects.toThrow(/feuille de route/);

  await app.call('items.transition', { id: begun.id, rev: begun.rev, to: 'en_cours' } as never);
  expect(await app.call('portfolio.tryShift', { today, projectId: p1, days: 7 })).toMatchObject({ after: { start: '2031-10-06', end: '2031-10-24' }, moved: 1, held: 1 });
});

it('dit les dates limites et les dates imposées qui ne seraient plus tenues, et celles qui le seraient de nouveau (D-1242)', async () => {
  const p = (await app.call('projects.create', { name: 'Salle', methodKey: 'builtin.simple' })).id;
  const { roles } = (await app.call('projects.get', { id: p })).method.definition.objectTypes.find((t) => t.key === 'action')!;
  const add = (title: string, start: string, due: string, parentId?: string) =>
    app.call('items.create', { projectId: p, typeKey: 'action', title, fields: { [roles!.start!]: start, [roles!.due!]: due }, ...(parentId ? { parentId } : {}) });
  const set = async (id: string, s: { constraint?: { type: 'mso' | 'snet' | 'fnlt'; date: string }; deadline?: string }) =>
    app.call('items.setScheduling', { id, constraint: s.constraint ?? null, deadline: s.deadline ?? null });
  const lot = await add('Travaux', '2031-10-06', '2031-10-10');
  await add('Peindre', '2031-10-06', '2031-10-10', lot.id);
  const floor = await add('Poser le sol', '2031-10-13', '2031-10-17');
  const visit = await add('Visite', '2031-10-20', '2031-10-20');
  const late = await add('Rapport', '2031-10-20', '2031-10-24');
  await set(lot.id, { deadline: '2031-10-15' });
  await set(floor.id, { constraint: { type: 'fnlt', date: '2031-10-24' }, deadline: '2031-10-31' });
  await set(visit.id, { constraint: { type: 'mso', date: '2031-10-20' } });
  await set(late.id, { deadline: '2031-10-20' });
  const at = async (days: number) => {
    const r = await app.call('portfolio.tryShift', { today, projectId: p, days });
    return { limits: r.limits.map((l) => `${l.kind} ${l.message.replace(/^\S+ /, '')}`).sort(), kept: r.limitsKept };
  };
  // Une semaine plus tard : le lot dépasse par sa sous-tâche, la visite quitte son jour ; le rapport, déjà en dépassement, n'est pas redit.
  expect(await at(7)).toEqual({ limits: ['constraint Visite : Commencer exactement le 20/10/2031', 'deadline Travaux : fin le 17/10/2031, date limite le 15/10/2031'], kept: 0 });
  expect((await at(21)).limits).toHaveLength(4);
  // Plus tôt, le rapport tient sa date limite.
  expect(await at(-7)).toEqual({ limits: ['constraint Visite : Commencer exactement le 20/10/2031'], kept: 1 });
});
