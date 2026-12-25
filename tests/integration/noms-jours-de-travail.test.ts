/**
 * Personne renommée ou fusionnée : ses jours de travail la suivent partout où ils se comptent (planning, rappels, échéances), comme dans la
 * charge. Ceux de son nom valent d'abord ; défaire la fusion rend les siens à l'autre écriture. Rien n'est réécrit dans les jours notés.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { calendarsForProject } from '../../src/core/domain/workcal-lent';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { isWorkday } from '../../src/core/domain/workdays';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let project: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  project = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const span = (from: string, to = from) => ({ from, to, part: 'day' as const });
const note = (name: string, off: ReturnType<typeof span>[]) => app.call('workcal.setPerson', { account: null, name, rhythms: [], off, worked: [] });
const idOf = async (name: string) => (await app.call('people.list')).people.find((p) => p.name === name)!.id;
const planning = async () => (await app.call('planning.workdays', { projectId: project, viewKey: 'planning', from: '2027-02-01', to: '2027-02-28' })).calendars;
/** Ce que l'écran compte pour ce nom : les calendriers lus de `workcal.get`. */
const works = async (name: string, iso: string) => isWorkday(calendarFor(name, calendarsForProject(await app.call('workcal.get'), project)).calendar, iso);
const task = (responsable: string) => app.call('items.create', { projectId: project, typeKey: 'action', title: 'Relire les plans', fields: { responsable, debut: '2027-02-01', echeance: '2027-02-05' } });

describe('les jours de travail suivent la personne', () => {
  it('renommée : son absence compte toujours au planning et à l’écran, sous son nouveau nom', async () => {
    await task('Thomas Girard');
    await note('Thomas Girard', [span('2027-02-02', '2027-02-04')]);
    expect(await planning()).toEqual([{ key: { kind: 'person', name: 'Thomas Girard' }, origin: 'person', off: [span('2027-02-02', '2027-02-04')] }]);
    await app.call('people.rename', { id: await idOf('Thomas Girard'), name: 'Thomas Girard-Leroy' });
    expect(await planning()).toEqual([{ key: { kind: 'person', name: 'Thomas Girard-Leroy' }, origin: 'person', off: [span('2027-02-02', '2027-02-04')] }]);
    expect(await works('Thomas Girard-Leroy', '2027-02-03')).toBe(false);
    // Un projet qui garde l'ancien nom (partagé, ouvert en lecture) compte les mêmes jours.
    expect(await works('Thomas Girard', '2027-02-03')).toBe(false);
    expect((await app.call('workcal.get')).people.map((p) => p.name)).toEqual(['Thomas Girard-Leroy']);
    // Deux renommages de suite.
    await app.call('people.rename', { id: await idOf('Thomas Girard-Leroy'), name: 'Thomas Leroy' });
    expect(await works('Thomas Leroy', '2027-02-03')).toBe(false);
  });

  it('renommée, puis ses jours changés à l’écran : ce qui est enregistré vaut, sans doublon compté', async () => {
    await task('Thomas Girard');
    await note('Thomas Girard', [span('2027-02-02', '2027-02-04')]);
    await app.call('people.rename', { id: await idOf('Thomas Girard'), name: 'Thomas Girard-Leroy' });
    const after = await note('Thomas Girard-Leroy', [span('2027-02-02')]);
    expect(after.people.find((p) => p.name === 'Thomas Girard-Leroy')!.off).toEqual([span('2027-02-02')]);
    expect(await works('Thomas Girard-Leroy', '2027-02-03')).toBe(true);
    expect(await works('Thomas Girard', '2027-02-03')).toBe(true);
    expect(await works('Thomas Girard-Leroy', '2027-02-02')).toBe(false);
  });

  it('fusionnée : les jours de la personne absorbée valent si l’autre n’en a pas ; défaire les lui rend', async () => {
    await task('Jean Martin');
    await note('J. Martin', [span('2027-02-03')]);
    await app.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    expect(await works('Jean Martin', '2027-02-03')).toBe(false);
    await app.call('people.unmerge', { id: await idOf('Jean Martin'), alias: 'J. Martin' });
    expect(await works('Jean Martin', '2027-02-03')).toBe(true);
    expect(await works('J. Martin', '2027-02-03')).toBe(false);
    expect((await app.call('workcal.get')).people.map((p) => p.name)).toEqual(['J. Martin']);
  });

  it('fusionnée avec une personne qui a ses propres jours : les siens valent pour les deux écritures', async () => {
    await note('Jean Martin', [span('2027-02-02')]);
    await note('J. Martin', [span('2027-02-03')]);
    await app.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    for (const name of ['Jean Martin', 'J. Martin']) {
      expect(await works(name, '2027-02-02'), name).toBe(false);
      expect(await works(name, '2027-02-03'), name).toBe(true);
    }
  });

  it('un jour retiré se retrouve sous le nouveau nom, pour être rétabli', async () => {
    await task('Thomas Girard');
    await note('Thomas Girard', [span('2027-02-02'), span('2027-02-04')]);
    await note('Thomas Girard', [span('2027-02-02')]);
    await app.call('people.rename', { id: await idOf('Thomas Girard'), name: 'Thomas Leroy' });
    expect((await app.call('workcal.get')).withdrawn.map((w) => [w.person, w.from])).toEqual([['Thomas Leroy', '2027-02-04']]);
  });

  it('ses jours changés après un renommage : le jour retiré reste rétablissable, et l’ancien nom désigne encore la personne', async () => {
    await task('Thomas Girard');
    await note('Thomas Girard', [span('2027-02-02'), span('2027-02-04')]);
    await app.call('people.rename', { id: await idOf('Thomas Girard'), name: 'Thomas Leroy' });
    const after = await note('Thomas Leroy', [span('2027-02-02')]);
    expect(after.withdrawn.filter((w) => w.person === 'Thomas Leroy').map((w) => w.from)).toEqual(['2027-02-04']);
    // Sans jours sous l'ancien nom, l'écrire note les jours de la personne.
    await app.call('people.rename', { id: await idOf('Thomas Leroy'), name: 'T. Leroy' });
    await app.call('people.add', { name: 'Ana Ruiz' });
    await app.call('people.rename', { id: await idOf('Ana Ruiz'), name: 'Ana Ruiz-Diaz' });
    expect((await note('Ana Ruiz', [span('2027-02-09')])).people.map((p) => p.name)).toContain('Ana Ruiz-Diaz');
    expect(await works('Ana Ruiz-Diaz', '2027-02-09')).toBe(false);
  });

  describe('jours corrigés entre deux changements de nom : la dernière saisie vaut', () => {
    const rename = async (from: string, to: string) => app.call('people.rename', { id: await idOf(from), name: to });
    const lines = async () => (await app.call('workcal.get')).people.map((p) => [p.name, p.off.map((o) => o.from)]);
    beforeEach(async () => {
      await task('Aa Un');
      await note('Aa Un', [span('2027-02-02')]);
      await rename('Aa Un', 'Bb Deux');
      await note('Bb Deux', [span('2027-02-04')]);
    });

    it('renommée de nouveau, puis ses jours changés', async () => {
      await rename('Bb Deux', 'Cc Trois');
      // L'ancienne saisie est dépassée : elle ne se montre plus.
      expect(await lines()).toEqual([['Cc Trois', ['2027-02-04']]]);
      for (const name of ['Cc Trois', 'Bb Deux', 'Aa Un']) {
        expect(await works(name, '2027-02-02'), name).toBe(true);
        expect(await works(name, '2027-02-04'), name).toBe(false);
      }
      const after = await note('Cc Trois', [span('2027-02-04'), span('2027-02-08')]);
      expect(after.people.map((p) => p.name)).toEqual(['Cc Trois']);
      // Le jour retiré sous l'ancien nom se rétablit encore.
      expect(after.withdrawn.map((w) => [w.person, w.from])).toEqual([['Cc Trois', '2027-02-02']]);
      expect(await works('Cc Trois', '2027-02-02')).toBe(true);
      expect(await works('Cc Trois', '2027-02-04')).toBe(false);
    });

    it('son premier nom repris, puis les jours d’alors saisis de nouveau', async () => {
      await rename('Bb Deux', 'Aa Un');
      expect(await lines()).toEqual([['Aa Un', ['2027-02-04']]]);
      expect(await works('Aa Un', '2027-02-02')).toBe(true);
      await note('Aa Un', [span('2027-02-02')]);
      expect(await lines()).toEqual([['Aa Un', ['2027-02-02']]]);
      expect(await works('Aa Un', '2027-02-04')).toBe(true);
    });

    it('absorbée par une personne sans jours', async () => {
      await app.call('people.add', { name: 'Kk Garde' });
      await app.call('people.merge', { keep: 'Kk Garde', absorb: 'Bb Deux', confirmed: true });
      expect(await works('Kk Garde', '2027-02-02')).toBe(true);
      expect(await works('Kk Garde', '2027-02-04')).toBe(false);
    });

    it('absorbée par une personne renommée qui a ses propres jours, plus anciens : les siens valent', async () => {
      await note('Kk Garde', [span('2027-02-09')]);
      await app.call('people.add', { name: 'Kk Garde' });
      await rename('Kk Garde', 'Kk Gardien');
      await note('Bb Deux', [span('2027-02-04')]);
      await app.call('people.merge', { keep: 'Kk Gardien', absorb: 'Bb Deux', confirmed: true });
      expect(await works('Kk Gardien', '2027-02-09')).toBe(false);
      expect(await works('Kk Gardien', '2027-02-04')).toBe(true);
    });

    it('base d’avant, où rien ne dit d’où vient une autre écriture : le nom le plus récent vaut', async () => {
      await rename('Bb Deux', 'Cc Trois');
      app.requireSession().db.run('UPDATE people_aliases SET came_with = NULL');
      expect(await works('Cc Trois', '2027-02-02')).toBe(true);
      expect(await works('Cc Trois', '2027-02-04')).toBe(false);
    });
  });
});
