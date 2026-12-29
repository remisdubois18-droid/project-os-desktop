/** D-861 : les déroulés suivent la copie d'un projet, un modèle de projet, une fusion et un déplacement. Par l'API réelle et le code de l'écran. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { planFromTemplate, templateFromProject } from '../../src/core/project-templates';
import { localDay, localInstant, localTime } from '../../src/core/reminders/personal';
import type { Atomic } from '../../src/renderer/api/atomic';
import { performMerge, readMergeSource, undoMerge } from '../../src/renderer/features/projects/merge/merge-run';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { createFromTemplate, readTeamCalendar, readTemplateMethod, readTemplateSource } from '../../src/renderer/features/projects/project-templates/project-template-run';
import { performTransfer, undoTransfer } from '../../src/renderer/features/projects/transfer/transfer-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let call: CopyCall;
let atomic: Atomic<CopyCall>;
let here: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Déroulés' });
  here = (await app.call('projects.create', { name: 'Ici', methodKey: 'builtin.simple' })).id;
  call = app.call.bind(app) as unknown as CopyCall;
  atomic = await lotOf<CopyCall>(app);
});
afterEach(() => env.cleanup());

const make = (typeKey: string, title: string, fields: Record<string, string> = {}): Promise<Item> => app.call('items.create', { projectId: here, typeKey, title, fields });
const deroule = (itemId: string | null, title = 'Bascule', jour = '2031-03-10') =>
  app.call('runsheet.create', {
    projectId: here, title, startAt: localInstant(jour, '20:30')!, itemId, notes: 'Appeler le site avant',
    steps: [{ title: 'Couper', offsetMin: 0, durationMin: 10, assignee: 'Camille Roy' }, { title: 'On continue ?', offsetMin: 10, durationMin: 5, kind: 'gate' }, { title: 'Remettre', offsetMin: 0, durationMin: 15, track: 'back' }],
  });
/** Ce que l'on voit des déroulés d'un projet. */
const vus = async (projectId: string) =>
  (await app.call('runsheet.list', { projectId })).map((r) => ({
    titre: r.title, notes: r.notes, debut: `${localDay(new Date(r.startAt))} ${localTime(new Date(r.startAt))}`, lance: r.startedAt !== null, element: r.itemLabel?.split(' — ')[1] ?? null,
    etapes: r.steps.map((s) => [s.track, s.kind, s.title, s.offsetMin, s.durationMin, s.assignee, s.endedAt !== null]),
  }));
const ETAPES = [['main', 'step', 'Couper', 0, 10, 'Camille Roy', false], ['back', 'step', 'Remettre', 0, 15, null, false], ['main', 'gate', 'On continue ?', 10, 5, null, false]];

describe('copier un projet', () => {
  it('le déroulé repart de zéro, décalé avec le projet et rattaché à la copie de son élément', async () => {
    const mep = await make('mise_en_production', 'Mise en service', { debut: '2031-03-10' });
    const r = await deroule(mep.id);
    await app.call('runsheet.start', { id: r.id });
    await app.call('runsheet.endStep', { id: r.id, stepId: r.steps[0]!.id });
    const { result: done } = await performProjectCopy(call, { sourceId: here, name: 'Copie', typeKeys: ['mise_en_production'], dates: { mode: 'shift', days: 7 } }, atomic);
    expect(done).toMatchObject({ complete: true, runsheetsDone: 1 });
    const copie = await vus(done!.project!.id);
    expect(copie).toEqual([{ titre: 'Bascule', notes: 'Appeler le site avant', debut: '2031-03-17 20:30', lance: false, element: 'Mise en service', etapes: ETAPES }]);
    expect((await vus(here))[0]).toMatchObject({ lance: true, debut: '2031-03-10 20:30' });
  });

  it('son type laissé de côté, le déroulé ne se copie pas et la copie le compte', async () => {
    const mep = await make('mise_en_production', 'Mise en service', { debut: '2031-03-10' });
    await make('action', 'Prévenir', { echeance: '2031-03-10' });
    await deroule(mep.id);
    const { result: done } = await performProjectCopy(call, { sourceId: here, name: 'Copie', typeKeys: ['action'], dates: { mode: 'keep' } }, atomic);
    expect(await vus(done!.project!.id)).toEqual([]);
    expect(done!.skipped.runsheetsLeft).toBe(1);
  });
});

describe('garder en modèle de projet', () => {
  it('le modèle garde l’heure et un rôle, sans nom ni date ; le projet neuf reçoit le déroulé', async () => {
    await make('action', 'Prévenir', { debut: '2031-03-03', echeance: '2031-03-04' });
    const mep = await make('mise_en_production', 'Mise en service', { debut: '2031-03-10' });
    await deroule(mep.id);
    const { read } = await readTemplateSource(call, here);
    const made = templateFromProject({ ...read!, typeKeys: ['action', 'mise_en_production'], withSheet: false });
    if (!made.ok) throw new Error(made.message);
    expect(made.content.runsheets).toMatchObject([{ title: 'Bascule', time: '20:30', steps: [{ title: 'Couper' }, { track: 'back' }, { kind: 'gate' }] }]);
    expect(JSON.stringify(made.content)).not.toMatch(/Camille|2031/);
    const { id } = await app.call('projecttemplate.create', { title: 'Type', content: made.content });
    const { content } = await app.call('projecttemplate.read', { id });
    const m = (await readTemplateMethod(call, content))!;
    const role = content.runsheets![0]!.steps[0]!.role!;
    const planned = planFromTemplate({ content: m.content, def: m.record.definition, startsOn: '2031-06-02', calendar: await readTeamCalendar(call), people: new Map([[role, 'Sacha Bernard']]) });
    if (!planned.ok) throw new Error(planned.message);
    const neuf = await createFromTemplate(call, { name: 'Neuf', method: m.record, planned }, atomic);
    const [sheet] = await vus(neuf.project!.id);
    expect(sheet).toMatchObject({ titre: 'Bascule', element: 'Mise en service', lance: false });
    expect(sheet!.debut).toBe(`${(await app.call('items.list', { projectId: neuf.project!.id })).find((i) => i.typeKey === 'mise_en_production')!.fields.debut as string} 20:30`);
    expect(sheet!.etapes[0]![5]).toBe('Sacha Bernard');
  });
});

describe('fusionner', () => {
  it('le déroulé passe à l’élément gardé ; « Annuler » le rend', async () => {
    const [a, b] = [await make('action', 'Basculer'), await make('action', 'Basculer !')];
    await deroule(b.id);
    const done = await performMerge(call, atomic, await readMergeSource(call, here, [a.id, b.id]), { keepId: a.id, picks: {} });
    expect((await vus(here))[0]!.element).toBe('Basculer');
    await undoMerge(call, atomic, done);
    expect((await vus(here))[0]).toMatchObject({ element: 'Basculer !', debut: '2031-03-10 20:30', etapes: ETAPES });
  });
});

describe('vers un autre projet', () => {
  let there: string;
  beforeEach(async () => {
    there = (await app.call('projects.create', { name: 'Là-bas', methodKey: 'builtin.phases' })).id;
  });
  const go = (id: string, mode: 'move' | 'copy') => performTransfer(call, atomic, here, there, { mode, itemIds: [id], types: { action: 'action' } });

  it('déplacé : le déroulé en préparation part, celui déjà lancé reste et se dit ; « Annuler » le retire', async () => {
    const a = await make('action', 'Basculer');
    await deroule(a.id);
    const lance = await deroule(a.id, 'Répétition');
    await app.call('runsheet.start', { id: lance.id });
    const done = await go(a.id, 'move');
    expect(done.plan.runsheetsStay).toBe(1);
    expect(await vus(there)).toEqual([{ titre: 'Bascule', notes: 'Appeler le site avant', debut: '2031-03-10 20:30', lance: false, element: 'Basculer', etapes: ETAPES }]);
    await undoTransfer(atomic, done);
    expect(await vus(there)).toEqual([]);
    expect((await vus(here)).map((r) => [r.titre, r.element]).sort()).toEqual([['Bascule', 'Basculer'], ['Répétition', 'Basculer']]);
  });

  it('copié : tous ses déroulés, remis en préparation ; ceux d’ici ne bougent pas', async () => {
    const a = await make('action', 'Basculer');
    const r = await deroule(a.id);
    await app.call('runsheet.start', { id: r.id });
    await go(a.id, 'copy');
    expect((await vus(there)).map((x) => [x.titre, x.lance])).toEqual([['Bascule', false]]);
    expect((await vus(here)).map((x) => x.lance)).toEqual([true]);
  });
});

describe('réservations de salles', () => {
  const reserver = async (itemId: string) => {
    const salle = await app.call('bookings.addThing', { name: 'Salle Azur', kind: 'room', place: '', count: 1, notes: '' });
    await app.call('bookings.save', { thingId: salle.id, startAt: '2031-03-10T09:00', endAt: '2031-03-10T10:00', quantity: 1, label: 'Atelier', projectId: here, itemId });
    return salle;
  };
  const prises = async (projectId: string) => (await app.call('bookings.list', { projectId })).map((b) => [b.thingName, b.startAt, b.label, b.item?.title ?? null]);

  it('fusion : la réservation passe à l’élément gardé, même si la salle n’est plus dans la liste ; « Annuler » la rend', async () => {
    const [a, b] = [await make('action', 'Atelier'), await make('action', 'Atelier !')];
    const salle = await reserver(b.id);
    await app.call('bookings.retireThing', { id: salle.id, retired: true });
    const done = await performMerge(call, atomic, await readMergeSource(call, here, [a.id, b.id]), { keepId: a.id, picks: {} });
    expect(await prises(here)).toEqual([['Salle Azur', '2031-03-10T09:00', 'Atelier', 'Atelier']]);
    await undoMerge(call, atomic, done);
    expect(await prises(here)).toEqual([['Salle Azur', '2031-03-10T09:00', 'Atelier', 'Atelier !']]);
  });

  it('déplacement : elle part avec l’élément, et revient avec « Annuler » ; une copie la laisse et la compte', async () => {
    const there = (await app.call('projects.create', { name: 'Là-bas', methodKey: 'builtin.phases' })).id;
    const a = await make('action', 'Atelier');
    await reserver(a.id);
    const go = (mode: 'move' | 'copy') => performTransfer(call, atomic, here, there, { mode, itemIds: [a.id], types: { action: 'action' } });
    const copie = await go('copy');
    expect([copie.plan.bookings, copie.plan.bookingsStay, await prises(there)]).toEqual([[], 1, []]);
    const done = await go('move');
    expect(done).toMatchObject({ bookingsLeft: 0 });
    expect([await prises(here), await prises(there)]).toEqual([[], [['Salle Azur', '2031-03-10T09:00', 'Atelier', 'Atelier']]]);
    await undoTransfer(atomic, done);
    expect([await prises(here), await prises(there)]).toEqual([[['Salle Azur', '2031-03-10T09:00', 'Atelier', 'Atelier']], []]);
  });
});
