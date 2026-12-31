/** D-1383, D-1384 : le point dit combien d'éléments ont quitté le projet ; une réservation qui reste et une décision datée de demain se disent. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { keptBookingsText } from '../../src/core/bookings/kept';
import { futureDecisionText } from '../../src/core/decisions/future-date';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { stateCategory } from '../../src/core/domain/method-model';
import { simpleMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());
const action = (title: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: {} });

describe('D-1383 — depuis le dernier point', () => {
  it('un élément supprimé entre deux points est compté, jamais nommé ; supprimé après, il ne change pas le point', async () => {
    const [a, b, c] = [await action('Secret A'), await action('Secret B'), await action('Installer')];
    const point = async (reportDate: string) => app.call('report.create', { projectId, reportDate, weather: 'good', weatherNote: '' });
    await point('2026-12-01');
    await app.call('items.delete', { id: a.id, rev: a.rev });
    await app.call('items.transition', { id: c.id, rev: c.rev, to: 'en_cours' });
    await point('2026-12-08');
    const since = async () => (await app.call('report.latest', { projectId, sections: [] }))!.context.since;
    const lines = ['Commencé : ' + `${c.ref} — Installer`, '1 élément n’est plus dans le projet : supprimé, fusionné ou déplacé.'];
    expect(await since()).toEqual(lines);
    await app.call('items.delete', { id: b.id, rev: b.rev });
    expect(await since()).toEqual(lines);
  });
});

describe('D-1384 — ce qui reste et ce qui étonne', () => {
  it('la réservation d’un élément supprimé reste : la question le dit, avec la salle et la date', async () => {
    const a = await action('Atelier');
    const thing = await app.call('bookings.addThing', { name: 'Horizon', kind: 'room', place: '', count: 1, notes: '' });
    const book = (day: string) => app.call('bookings.save', { thingId: thing.id, startAt: `${day}T09:00`, endAt: `${day}T10:00`, quantity: 1, label: '', projectId, itemId: a.id });
    await book('2031-01-12');
    const said = async (ids: string[]) => keptBookingsText(await app.call('bookings.list', { projectId, from: '2030-01-01T00:00' }), ids);
    expect(await said([a.id])).toBe('La réservation de « Horizon », le 12/01/2031, de 9 h à 10 h, reste après la suppression. Pour la libérer, annulez-la dans la rubrique « Matériel et salles ».');
    await book('2031-01-13');
    expect(await said([a.id])).toBe('2 réservations restent après la suppression : « Horizon », 2 dates, du 12/01/2031 au 13/01/2031. Pour les libérer, annulez-les dans la rubrique « Matériel et salles ».');
    expect(await said(['autre'])).toBeNull();
    await app.call('items.delete', { id: a.id, rev: a.rev });
    expect(await app.call('bookings.list', { projectId })).toHaveLength(2);
  });

  it('une décision datée de demain : dit avant de la prendre, puis dans sa fiche ; rien n’est refusé', async () => {
    const today = toIsoDate(new Date());
    const tomorrow = addDays(today, 1);
    const type = simpleMethod.objectTypes.find((t) => t.traits.includes('decision'))!;
    const key = type.roles!.date!;
    const make = async (day: string) => app.call('items.create', { projectId, typeKey: type.key, title: 'Choisir', fields: { [key]: day } });
    const taken = (options: { to: string; warning?: string | undefined }[]) => options.filter((o) => stateCategory(simpleMethod, type.key, o.to) === 'done').map((o) => o.warning);
    const d = await make(tomorrow);
    const options = await app.call('items.availableTransitions', { id: d.id });
    expect(taken(options)[0]).toBe(`La date de cette décision est à venir (${formatDateFr(tomorrow)}). Corrigez-la dans la fiche si la décision est déjà prise.`);
    expect(options.filter((o) => stateCategory(simpleMethod, type.key, o.to) !== 'done').every((o) => o.warning === undefined)).toBe(true);
    expect(taken(await app.call('items.availableTransitions', { id: (await make(today)).id }))[0]).toBeUndefined();
    const state = options.find((o) => stateCategory(simpleMethod, type.key, o.to) === 'done')!.to;
    expect(futureDecisionText(simpleMethod, { typeKey: type.key, state: d.state, fields: d.fields }, today)).toBeNull();
    expect(futureDecisionText(simpleMethod, { typeKey: type.key, state, fields: d.fields }, today)).toContain(`avec une date à venir (${formatDateFr(tomorrow)})`);
    expect(futureDecisionText(simpleMethod, { typeKey: type.key, state, fields: d.fields }, tomorrow)).toBeNull();
  });
});
