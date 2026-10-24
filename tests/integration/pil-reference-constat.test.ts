/**
 * Tranche PIL-B, REV-PI-5 a : une référence de simple constat, sans demande de changement, reste permise à tout moment, y compris
 * après une première référence et sans aucun changement approuvé. Complète `tests/integration/baselines.test.ts` (première capture
 * sans changement) par des captures successives.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

describe('PIL-B : référence de simple constat (REV-PI-5 a)', () => {
  it('trois références successives sans demande de changement : acceptées, numérotées 1 à 3, sans changement lié', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });
    for (const label of ['Avant les congés', 'Retour des congés', 'Fin de trimestre']) await app.call('baselines.capture', { projectId: project.id, label });
    const list = await app.call('baselines.list', { projectId: project.id });
    expect(list.map((b) => [b.number, b.label, b.changeId]).sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual([
      [1, 'Avant les congés', null],
      [2, 'Retour des congés', null],
      [3, 'Fin de trimestre', null],
    ]);
  });

  it('un changement approuvé attend sa référence : un constat reste possible, sans le consommer ; la référence liée suit', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
    const c = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title: 'Report', fields: { justification: 'Retard' } });
    const c1 = await app.call('items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
    const c2 = await app.call('items.update', { id: c.id, rev: c1.rev, fields: { impact_delai: 7 } });
    await app.call('items.transition', { id: c.id, rev: c2.rev, to: 'approuvee', comment: 'Accepté' });
    const constat = await app.call('baselines.capture', { projectId: project.id, label: 'Constat' });
    expect(constat.changeId).toBeNull();
    const linked = await app.call('baselines.capture', { projectId: project.id, label: 'Après le report', changeId: c.id });
    expect(linked.changeId).toBe(c.id);
    expect((await app.call('baselines.list', { projectId: project.id })).map((b) => [b.number, b.changeId]).sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual([
      [1, null],
      [2, c.id],
    ]);
  });
});
