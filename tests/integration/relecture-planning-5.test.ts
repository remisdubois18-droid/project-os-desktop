/**
 * Relecture du planning, défaut 5 (UC-04, UC-16, UC-21 ; D-555) : dupliquer un projet reprend la contrainte de date et la date limite de chaque
 * élément, avec le même choix que ses dates (gardées, décalées, effacées). « Le plus tard possible » n'a pas de date : toujours gardée. La suite de
 * l'écran (`performProjectCopy`) est rejouée contre le vrai module, dans le lot de l'écran. Dates fixes.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { SCHEDULING_OUT_OF_BOUNDS, type DateChoice } from '../../src/core/domain/project-copy';
import type { TaskConstraint } from '../../src/core/domain/task-constraint';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  projectId = (await app.call('projects.create', { name: 'Modèle', methodKey: 'builtin.phases' })).id;
});
afterEach(() => env.cleanup());

const task = (title: string, extra: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, ...extra } as never) as Promise<Item>;
const impose = (id: string, constraint: TaskConstraint | null, deadline: string | null = null) => app.call('items.setScheduling', { id, constraint, deadline });
const copy = async (dates: DateChoice, call: CopyCall = (m, p) => (app.call as CopyCall)(m, p)) =>
  performProjectCopy(call, { sourceId: projectId, name: 'Copie', typeKeys: ['action'], dates }, await lotOf<CopyCall>(app));
const imposed = async (id: string) =>
  Object.fromEntries((await app.call('items.list', { projectId: id })).map((i) => [i.title, [i.constraintType ?? null, i.constraintDate ?? null, i.deadline ?? null]]));

async function seed() {
  const a = await task('Au plus tard', { fields: { debut: '2027-01-04', echeance: '2027-01-06' } });
  const b = await task('Exactement', { fields: { debut: '2027-01-11', echeance: '2027-01-12' } });
  const c = await task('Le plus tard possible', { fields: { debut: '2027-01-11', echeance: '2027-01-12' } });
  await task('Libre');
  await impose(a.id, { type: 'fnlt', date: '2027-01-06' }, '2027-01-07');
  await impose(b.id, { type: 'mso', date: '2027-01-11' }, '2027-01-15');
  await impose(c.id, { type: 'alap', date: null }, '2027-01-20');
  await app.call('links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on' });
}

describe('dupliquer un projet : dates imposées et dates limites', () => {
  it('gardées telles quelles', async () => {
    await seed();
    const before = await imposed(projectId);
    const { result } = await copy({ mode: 'keep' });
    expect(result).toMatchObject({ complete: true, failure: null, itemsDone: 4, schedulingDone: 3 });
    expect(await imposed(result!.project!.id)).toEqual(before);
    expect(before['Au plus tard']).toEqual(['fnlt', '2027-01-06', '2027-01-07']);
  });

  it('décalées comme les dates des éléments ; la source ne change pas', async () => {
    await seed();
    const before = await app.call('items.list', { projectId });
    const { result } = await copy({ mode: 'shift', days: 14 });
    expect(await imposed(result!.project!.id)).toEqual({
      'Au plus tard': ['fnlt', '2027-01-20', '2027-01-21'],
      Exactement: ['mso', '2027-01-25', '2027-01-29'],
      'Le plus tard possible': ['alap', null, '2027-02-03'],
      Libre: [null, null, null],
    });
    expect((await app.call('items.list', { projectId: result!.project!.id })).find((i) => i.title === 'Exactement')!.fields.debut).toBe('2027-01-25');
    expect(await app.call('items.list', { projectId })).toEqual(before);
  });

  it('effacées avec les dates ; « le plus tard possible » est gardée', async () => {
    await seed();
    const { result } = await copy({ mode: 'clear' });
    expect(result).toMatchObject({ complete: true, schedulingDone: 1 });
    expect(await imposed(result!.project!.id)).toEqual({
      'Au plus tard': [null, null, null],
      Exactement: [null, null, null],
      'Le plus tard possible': ['alap', null, null],
      Libre: [null, null, null],
    });
  });

  it('tâche parente : sa date limite et sa contrainte d’avant ses sous-éléments sont reprises sans refus', async () => {
    const parent = await task('Parent');
    await impose(parent.id, { type: 'snet', date: '2027-01-04' }, '2027-02-01');
    await impose((await task('Enfant', { parentId: parent.id })).id, { type: 'fnet', date: '2027-01-08' });
    const { result } = await copy({ mode: 'shift', days: 7 });
    expect(result!.failure).toBeNull();
    expect(await imposed(result!.project!.id)).toEqual({ Parent: ['snet', '2027-01-11', '2027-02-08'], Enfant: ['fnet', '2027-01-15', null] });
  });

  it('même lot : un refus de la date imposée n’écrit rien', async () => {
    await seed();
    const out = await performProjectCopy((m, p) => (app.call as CopyCall)(m, p), { sourceId: projectId, name: 'Copie', typeKeys: ['action'], dates: { mode: 'keep' } }, await lotOf<CopyCall>(app, { fail: (m) => m === 'items.setScheduling' }));
    expect(out.result).toMatchObject({ project: null, rolledBack: true, schedulingDone: 0, failure: { stage: 'items', message: 'Refus simulé.' } });
    expect(await app.call('projects.list', {})).toHaveLength(1);
  });

  it('décalage qui fait sortir une date imposée des années permises : refusé avant toute écriture', async () => {
    await impose((await task('Ancienne')).id, null, '2005-01-01');
    expect(await copy({ mode: 'shift', days: -3650 })).toEqual({ refusal: SCHEDULING_OUT_OF_BOUNDS, result: null });
    expect(await app.call('projects.list', {})).toHaveLength(1);
  });
});
