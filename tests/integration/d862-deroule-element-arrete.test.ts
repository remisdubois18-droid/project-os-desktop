/** D-862 : le déroulé d'une mise en production annulée, supprimée ou reportée, par l'API réelle. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { stateCategory } from '../../src/core/domain/method-model';
import { simpleMethod } from '../../src/core/methods/builtin';
import { localDay, localInstant, localTime } from '../../src/core/reminders/personal';
import { offersRunsheet } from '../../src/core/runsheets/model';
import { testEnv, type TestEnv } from '../helpers/backend';

const type = simpleMethod.objectTypes.find((t) => offersRunsheet(simpleMethod, t.key) && t.workflow && t.roles?.date)!;
const jour = type.roles!.date!;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let mep: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Déroulés' });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: simpleMethod.key })).id;
  mep = (await app.call('items.create', { projectId, typeKey: type.key, title: 'Bascule', fields: { [jour]: '2031-03-10' } })).id;
});
afterEach(() => env.cleanup());

const creer = (startAt: string) => app.call('runsheet.create', { projectId, title: 'Déroulé', startAt, itemId: mep, steps: [{ title: 'Couper', offsetMin: 0, durationMin: 10 }] });
const bientot = () => creer(new Date(Date.now() + 3_600_000).toISOString());
const rappels = async () => (await app.call('runsheet.upcoming', { from: new Date(Date.now() - 3_600_000).toISOString(), until: new Date(Date.now() + 86_400_000).toISOString() })).map((s) => s.title);
const lu = async () => (await app.call('runsheet.list', { projectId }))[0]!;
const debut = async () => {
  const at = new Date((await lu()).startAt);
  return `${localDay(at)} ${localTime(at)}`;
};
async function annuler(): Promise<void> {
  const { rev } = await app.call('items.get', { id: mep });
  const t = (await app.call('items.availableTransitions', { id: mep })).find((o) => o.allowed && stateCategory(simpleMethod, type.key, o.to) === 'cancelled')!;
  await app.call('items.transition', { id: mep, rev, to: t.to, comment: 'Reporté sans date' });
}

describe('l’opération ne se fera pas', () => {
  it('à la corbeille : plus aucun rappel, le déroulé le dit ; restaurée, les rappels reviennent', async () => {
    await bientot();
    expect(await rappels()).toEqual(['Couper']);
    const { rev } = await app.call('items.get', { id: mep });
    await app.call('items.delete', { id: mep, rev });
    expect([await rappels(), (await lu()).itemStopped]).toEqual([[], 'deleted']);
    const { rev: apres } = await app.call('items.get', { id: mep });
    await app.call('items.restore', { id: mep, rev: apres });
    expect([await rappels(), (await lu()).itemStopped]).toEqual([['Couper'], null]);
  });

  it('annulée : pareil ; mais un déroulé déjà lancé garde ses étapes dues', async () => {
    const r = await bientot();
    await annuler();
    expect([await rappels(), (await lu()).itemStopped]).toEqual([[], 'cancelled']);
    await app.call('runsheet.start', { id: r.id });
    expect(await rappels()).toEqual(['Couper']);
  });
});

describe('l’opération change de date', () => {
  const dater = async (day: string, undo = false) => {
    const { rev } = await app.call('items.get', { id: mep });
    await app.call('items.update', { id: mep, rev, fields: { [jour]: day }, ...(undo ? { undo: true } : {}) });
  };
  it('le déroulé suit, se dit une fois, et revient avec « Annuler »', async () => {
    await creer(localInstant('2031-03-10', '20:00')!);
    await dater('2031-03-17');
    expect(await debut()).toBe('2031-03-17 20:00');
    expect(await app.call('runsheet.takeMoved', {})).toHaveLength(1);
    await dater('2031-03-10', true);
    expect(await debut()).toBe('2031-03-10 20:00');
  });
  it('une répétition prévue avant l’opération reste à sa date', async () => {
    await creer(localInstant('2031-03-03', '20:00')!);
    await dater('2031-03-17');
    expect(await debut()).toBe('2031-03-03 20:00');
  });
});
