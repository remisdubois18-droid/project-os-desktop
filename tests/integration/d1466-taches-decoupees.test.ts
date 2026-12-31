/**
 * D-1466 (UC-19, UC-21) — un élément découpé a partout les dates de ses sous-éléments : « Dépendances » d'un projet, entre deux projets, feuille de route
 * et essai d'un déplacement. Par l'application réelle.
 * Dates comptées à la main, lundi à vendredi (février 2032 : 2 lu, 6 ve, 9 lu, 20 ve, 23 lu ; aucun jour férié).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { planProject } from '../../src/core/domain/all-tasks-timeline';
import { plannedFinish, projectSpans } from '../../src/core/domain/wbs-rollup';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

const TODAY = '2032-01-05';
let env: TestEnv;
let app: BackendApp;
let p: string;
let q: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const project = (name: string, code: string) => app.call('projects.create', { name, code, methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
  p = (await project('Amont', 'AMO')).id;
  q = (await project('Aval', 'AVA')).id;
});
afterEach(() => env.cleanup());

const action = (projectId: string, title: string, debut: string, echeance: string, parentId?: string) =>
  app.call('items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance }, ...(parentId ? { parentId } : {}) });
const waits = (projectId: string, down: { id: string }, up: { id: string }) => app.call('links.create', { projectId, fromId: down.id, toId: up.id, kind: 'depends_on' });
/** Un lot daté du 2 au 6 février, dont la seule sous-tâche finit le 20. */
async function lot() {
  const parent = await action(p, 'Lot', '2032-02-02', '2032-02-06');
  const child = await action(p, 'Couler', '2032-02-02', '2032-02-20', parent.id);
  return { parent, child };
}

describe('D-1466 — « Dépendances » lit les dates des sous-éléments', () => {
  it.each(['même projet', 'autre projet'])('le retard d’un lot se voit : %s', async (where) => {
    const owner = where === 'même projet' ? p : q;
    const { parent } = await lot();
    await waits(owner, await action(owner, 'Suivre', '2032-02-09', '2032-02-13'), parent);
    const view = await app.call('portfolio.dependencies', { today: TODAY, projectId: owner });
    expect(view.edges[0]!.upstream).toMatchObject({ start: '2032-02-02', due: '2032-02-20', fromSubItems: true });
    expect(view.edges[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_after_start']);
    // Du 9 au 20 février : 10 jours de travail.
    expect(view.edges[0]!.conflicts[0]!.message).toMatch(/finit le 20\/02\/2032, après le début de .*\(09\/02\/2032\) : 10 jours de travail de retard\./);
    expect((await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === owner)!.dependencyConflicts).toBe(1);
  });

  it('un lot dont l’échéance propre est passée n’est en retard que si ses sous-éléments le sont', async () => {
    const { parent } = await lot();
    await waits(p, await action(p, 'Suivre', '2032-02-23', '2032-02-24'), parent);
    const kinds = async (today: string) => (await app.call('portfolio.dependencies', { today, projectId: p })).edges[0]!.conflicts.map((c) => [c.kind, c.message]);
    expect(await kinds('2032-02-10')).toEqual([]);
    const [late] = await kinds('2032-02-23');
    expect(late![0]).toBe('upstream_overdue');
    expect(late![1]).toMatch(/est en retard : ses sous-éléments devaient finir le 20\/02\/2032 et il n’est pas terminé\./);
  });

  it('un lot qui attend : son premier sous-élément compte, pas son début propre', async () => {
    const before = await action(p, 'Préparer', '2032-01-26', '2032-02-04');
    const waiting = await action(p, 'Lot', '2032-02-02', '2032-02-06');
    await action(p, 'Couler', '2032-02-09', '2032-02-13', waiting.id);
    await waits(p, waiting, before);
    expect((await app.call('portfolio.dependencies', { today: TODAY, projectId: p })).conflictCount).toBe(0);
  });

  it('essayer un déplacement : la date dite est la fin des sous-éléments', async () => {
    const { parent } = await lot();
    await waits(q, await action(q, 'Suivre', '2032-02-23', '2032-02-24'), parent);
    const trial = await app.call('portfolio.tryShift', { today: TODAY, projectId: p, days: 7, includeClosed: false });
    expect(trial.broken).toHaveLength(1);
    expect(trial.broken[0]!.message).toContain('27/02/2032');
  });
});

describe('D-1466 — une seule fin de projet', () => {
  it('feuille de route, « Toutes les tâches » et Gantt : la même fin, même quand le lot allait plus loin', async () => {
    const parent = await action(p, 'Lot', '2032-02-02', '2032-06-30');
    const child = await action(p, 'Couler', '2032-02-02', '2032-02-13', parent.id);
    const row = (await app.call('portfolio.roadmap', { today: TODAY, includeClosed: false })).rows.find((r) => r.projectId === p)!;
    expect(row.span).toEqual({ start: '2032-02-02', end: '2032-02-13' });
    const items = await app.call('items.list', { projectId: p });
    expect(plannedFinish(phasesMethod, items)).toBe('2032-02-13');
    // Le filtre cache la sous-tâche : le lot garde ses dates.
    const shown = items.filter((i) => i.id !== child.id).map((item) => ({ item, column: 'todo' as const }));
    expect(planProject(phasesMethod, shown, TODAY, false, projectSpans(phasesMethod, items)).period).toEqual({ start: '2032-02-02', end: '2032-02-13' });
  });
});

describe('D-1466 — le portefeuille lit les éléments comme le projet', () => {
  it('un élément rangé, avancé ou commencé après une première lecture : la lecture gardée est refaite', async () => {
    const parent = await action(p, 'Lot', '2032-02-02', '2032-02-06');
    const child = await action(p, 'Couler', '2032-02-02', '2032-02-20');
    await waits(p, await action(p, 'Suivre', '2032-02-09', '2032-02-13'), parent);
    const due = async () => (await app.call('portfolio.dependencies', { today: TODAY, projectId: p })).edges[0]!.upstream.due;
    const trial = async () => app.call('portfolio.tryShift', { today: TODAY, projectId: p, days: 7, includeClosed: false });
    expect(await due()).toBe('2032-02-06');
    expect((await trial()).moved).toBe(3);
    // Ni l'un ni l'autre ne change la révision de l'élément.
    await app.call('items.setParent', { id: child.id, parentId: parent.id });
    expect(await due()).toBe('2032-02-20');
    await app.call('items.setProgress', { id: child.id, percentComplete: 40, actualStart: '2026-01-05', actualEnd: null });
    expect(await trial()).toMatchObject({ held: 1 });
    await app.call('items.setParent', { id: child.id, parentId: null });
    expect(await due()).toBe('2032-02-06');
  });
});
