/** D-819 : étapes de déroulé à venir (« Mon travail », rappels) et déroulé préparé depuis une vague, par l'API réelle. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { resolveRolloutConfig, waveSteps, withRecommendedRollout } from '../../src/core/rollout';
import { offersRunsheet, RUNSHEET_STEPS_MAX } from '../../src/core/runsheets/model';
import { testEnv, type TestEnv } from '../helpers/backend';

const MIN = 60_000;
let env: TestEnv;
let app: BackendApp;
let def: MethodDefinition;
let projectId: string;
const at = (minutes: number) => new Date(Date.now() + minutes * MIN).toISOString();
/** Fenêtre large autour de maintenant : l'essai ne dépend pas de l'heure du poste. */
const upcoming = (from = -60, until = 24 * 60) => app.call('runsheet.upcoming', { from: at(from), until: at(until) });
const titles = async (from?: number, until?: number) => (await upcoming(from, until)).map((s) => s.title);
const sheet = (title: string, start: number, steps: { title: string; offsetMin: number; assignee?: string }[]) =>
  app.call('runsheet.create', { projectId, title, startAt: at(start), steps: steps.map((s) => ({ durationMin: 10, ...s })) });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Étapes' });
  def = { ...withRecommendedRollout(simpleMethod), key: 'test.vagues', name: 'Avec déploiement', version: '1.0.0' };
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'test.vagues' })).id;
});
afterEach(() => env.cleanup());

describe('étapes à venir', () => {
  it('rend les étapes ouvertes dans l’ordre des heures, avec leur projet et leur responsable', async () => {
    const a = await sheet('Bascule', 60, [{ title: 'Copier', offsetMin: 30, assignee: 'Camille Roy' }, { title: 'Couper', offsetMin: 0 }]);
    await sheet('Répétition', 70, [{ title: 'Essayer', offsetMin: 0 }]);
    const steps = await upcoming();
    expect(steps.map((s) => s.title)).toEqual(['Couper', 'Essayer', 'Copier']);
    expect(steps[2]).toMatchObject({ projectId, projectName: 'Essai', sheetId: a.id, sheetTitle: 'Bascule', assignee: 'Camille Roy', running: false, live: false, kind: 'step' });
    expect(await titles(-60, 65)).toEqual(['Couper']);
  });

  it('un déroulé d’hier jamais lancé ne réclame rien ; lancé, ses étapes en retard restent dues', async () => {
    const r = await sheet('Hier', -26 * 60, [{ title: 'Couper', offsetMin: 0 }, { title: 'Copier', offsetMin: 10 }]);
    expect(await titles()).toEqual([]);
    await app.call('runsheet.start', { id: r.id });
    await app.call('runsheet.startStep', { id: r.id, stepId: r.steps[0]!.id });
    expect((await upcoming()).map((s) => [s.title, s.running, s.live])).toEqual([['Couper', true, true], ['Copier', false, true]]);
    await app.call('runsheet.endStep', { id: r.id, stepId: r.steps[0]!.id });
    expect(await titles()).toEqual(['Copier']);
    await app.call('runsheet.close', { id: r.id });
    expect(await titles()).toEqual([]);
  });

  it('retour en arrière : ses étapes seulement, une fois décidé', async () => {
    const r = await sheet('Bascule', -5, [{ title: 'Couper', offsetMin: 0 }]);
    await app.call('runsheet.addStep', { id: r.id, track: 'back', kind: 'step', title: 'Remettre', offsetMin: 0, durationMin: 5 });
    await app.call('runsheet.start', { id: r.id });
    expect(await titles()).toEqual(['Couper']);
    await app.call('runsheet.goBack', { id: r.id });
    expect(await titles()).toEqual(['Remettre']);
  });

  it('un projet à la corbeille ne montre plus rien', async () => {
    await sheet('Bascule', 60, [{ title: 'Couper', offsetMin: 0 }]);
    const { rev } = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.delete', { id: projectId, rev });
    expect(await titles()).toEqual([]);
  });
});

describe('déroulé préparé depuis une vague', () => {
  it('une étape par ligne encore à faire, avec son responsable ; la vague et ses lignes ne changent pas', async () => {
    const config = resolveRolloutConfig(def).config!;
    const grid = config.grids[0]!;
    const who = def.objectTypes.find((t) => t.key === grid.typeKey)!.roles!.assignee!;
    const wave = await app.call('items.create', { projectId, typeKey: config.waveType!, title: 'Vague 1', fields: {} });
    const line = (title: string, fields: Record<string, unknown>) => app.call('items.create', { projectId, typeKey: grid.typeKey, title, fields: fields as never });
    const inWave = { [grid.waveField!]: wave.id };
    await line('Site A', { ...inWave, [who]: 'Camille Roy' });
    await line('Site B', inWave);
    await line('Site fini', { ...inWave, ...Object.fromEntries(grid.steps.map((s) => [s.doneField, '2026-12-01'])) });
    await line('Site ailleurs', {});
    const items = await app.call('items.list', { projectId });
    const ready = waveSteps(def, items, wave.id);
    expect(ready).toEqual({ total: 2, steps: [{ title: 'Site A', assignee: 'Camille Roy', offsetMin: 0, durationMin: 30 }, { title: 'Site B', assignee: null, offsetMin: 30, durationMin: 30 }] });
    const r = await app.call('runsheet.create', { projectId, title: 'Vague 1', startAt: at(60), itemId: wave.id, steps: ready.steps });
    expect(r.steps.map((s) => [s.title, s.assignee, s.offsetMin, s.track, s.kind])).toEqual([['Site A', 'Camille Roy', 0, 'main', 'step'], ['Site B', null, 30, 'main', 'step']]);
    expect(r.itemId).toBe(wave.id);
    expect(await app.call('items.list', { projectId })).toEqual(items);
    expect(offersRunsheet(def, config.waveType!)).toBe(true);
    expect(offersRunsheet(def, grid.typeKey)).toBe(false);
    expect(offersRunsheet(simpleMethod, config.waveType!)).toBe(false);
  });

  it('tout ou rien : une étape refusée n’écrit pas de déroulé ; au-delà du plafond, refusé', async () => {
    const make = (steps: { title: string }[]) => app.call('runsheet.create', { projectId, title: 'Vague', startAt: at(60), steps: steps.map((s) => ({ ...s, offsetMin: 0, durationMin: 5 })) });
    await expect(make([{ title: 'Site A' }, { title: '  ' }])).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(make(Array.from({ length: RUNSHEET_STEPS_MAX + 1 }, () => ({ title: 'x' })))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('runsheet.list', { projectId })).toEqual([]);
  });
});
