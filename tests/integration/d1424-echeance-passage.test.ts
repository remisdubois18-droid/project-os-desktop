/** D-1424 : une échéance « dans n jours » posée par un passage de statut attend un jour de travail, comme celle d'un automatisme (D-868). */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { TransitionEffect } from '../../src/core/contracts/method';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

/** Une méthode dont « Commencer » pose l'échéance, et une date libre, `days` jours plus tard. */
async function project(days: number, more: TransitionEffect[] = []): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.1.0' }, key: `org.j${days}`, name: `Dans ${days} jours` });
  const def = structuredClone(draft.definition);
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.fields.push({ key: 'libre', label: 'Fin de garantie', type: 'date' });
  const set: TransitionEffect[] = [{ field: action.roles!.due!, to: 'today', days }, { field: 'libre', to: 'today', days }, ...more];
  def.workflows.find((w) => w.key === 'action')!.transitions = [{ from: '*', to: 'en_cours', label: 'Commencer', set }];
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return (await app.call('projects.create', { name: `P${days}`, methodKey: draft.key })).id;
}
const weekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());

it('sept jours de suite : jamais un samedi ni un dimanche ; une autre date tombe où elle tombe', async () => {
  const today = toIsoDate(new Date());
  let moved = 0;
  for (let days = 1; days <= 7; days++) {
    const p = await project(days);
    const i = await app.call('items.create', { projectId: p, typeKey: 'action', title: 'A' });
    const { fields } = await app.call('items.transition', { id: i.id, rev: i.rev, to: 'en_cours' });
    const asked = addDays(today, days);
    const due = (fields.echeance ?? fields.date_fin) as string;
    expect(weekend(due), `${days} jours`).toBe(false);
    expect(due >= asked).toBe(true);
    if (weekend(asked)) moved += 1;
    if (due !== asked) expect(due > asked).toBe(true);
    expect(fields.libre).toBe(asked);
  }
  expect(moved).toBeGreaterThan(0);
}, 60_000);
