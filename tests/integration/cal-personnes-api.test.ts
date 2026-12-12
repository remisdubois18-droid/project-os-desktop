/**
 * CAL-c (D-136 Q2, Q6, D-150, D-64) — jours de travail de chaque personne : écriture par la personne (jours rattachés à son compte) et par
 * l'Administrateur (toute personne, avec ou sans compte), refus de tout autre compte, mode individuel (la seule personne écrit tout),
 * rythme daté (le passé garde l'ancien), jour retiré gardé « retiré » et restaurable (D-64), Journal « qui a changé les jours de qui »
 * sans les dates. Dates écrites en dur ; aucune horloge lue.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { WorkcalSpan } from '../../src/core/contracts/api/workcal';
import { calendarFor, calendarsOf } from '../../src/core/domain/workcal-resolve';
import { addWorkdays, countWorkdays, isWorkday } from '../../src/core/domain/workdays';
import { readCalendarOf } from '../../src/backend/modules/workcal/read';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const day = (d: string, part: WorkcalSpan['part'] = 'day'): WorkcalSpan => ({ from: d, to: d, part });
const span = (from: string, to: string, part: WorkcalSpan['part'] = 'day'): WorkcalSpan => ({ from, to, part });
const empty = { rhythms: [], off: [], worked: [] };
const monToWed = { weeks: [[1, 2, 3].map((d) => ({ day: d, part: 'day' as const }))], anchor: null };
const monToFri = { weeks: [[1, 2, 3, 4, 5].map((d) => ({ day: d, part: 'day' as const }))], anchor: null };

async function individual() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Seul' });
  return a;
}

const events = (a: BackendApp) => a.requireSession().db.all<{ actor_name: string; project_id: string | null; entity_kind: string; entity_id: string; action: string; changes: string; data: string }>(`SELECT actor_name, project_id, entity_kind, entity_id, action, changes, data FROM events WHERE action LIKE 'workcal.person%'`);

describe('CAL-c : mode individuel (la seule personne écrit tout)', () => {
  it('écrit les jours d’un nom ; trimé ; lu par `workcal.get` ; un compte est refusé (pas de comptes)', async () => {
    const a = await individual();
    const state = await a.call('workcal.setPerson', { account: null, name: '  Claire ', rhythms: [], off: [span('2031-03-10', '2031-03-14')], worked: [day('2031-03-15', 'am')] });
    expect(state.self).toMatchObject({ team: false, accountId: null });
    expect(state.people).toEqual([expect.objectContaining({ name: 'Claire', account: null, off: [span('2031-03-10', '2031-03-14')], worked: [day('2031-03-15', 'am')] })]);
    expect((await a.call('workcal.get')).people.map((p) => p.name)).toEqual(['Claire']);
    await expect(a.call('workcal.setPerson', { account: 'x', name: null, ...empty })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('exactement un des deux : un compte ou un nom', async () => {
    const a = await individual();
    await expect(a.call('workcal.setPerson', { account: null, name: null, ...empty })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(a.call('workcal.setPerson', { account: 'a', name: 'b', ...empty })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(a.call('workcal.setPerson', { account: null, name: '   ', ...empty })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('valeur impossible : refusée en entier, rien d’écrit', async () => {
    const a = await individual();
    const db = a.requireSession().db;
    for (const bad of [
      { off: [span('2031-03-14', '2031-03-10')] },
      { off: [span('1999-12-31', '2000-01-02')] },
      { rhythms: [{ from: '2031-01-01', rhythm: { weeks: [[]], anchor: null } }] },
      { rhythms: [{ from: '2031-01-01', rhythm: monToFri }, { from: '2031-01-01', rhythm: monToWed }] },
      { rhythms: [{ from: '2031-01-01', rhythm: { weeks: [[{ day: 1, part: 'day' as const }], [{ day: 2, part: 'day' as const }]], anchor: '2031-01-02' } }] },
    ]) {
      await expect(a.call('workcal.setPerson', { account: null, name: 'Claire', ...empty, ...bad })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    for (const t of ['workcal_people', 'workcal_person_days', 'workcal_person_rhythms']) expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n, t).toBe(0);
    expect(events(a)).toEqual([]);
  });
});

describe('CAL-c : rythme daté, retrait gardé (D-64), Journal sans dates', () => {
  it('le passé garde l’ancien rythme : `calendarFor(…, { asOf })` lit celui en vigueur ce jour-là', async () => {
    const a = await individual();
    const state = await a.call('workcal.setPerson', { account: null, name: 'Marie', ...empty, rhythms: [{ from: '2031-09-01', rhythm: monToWed }, { from: '2032-01-05', rhythm: monToFri }] });
    const cals = calendarsOf(state);
    // jeudi 2031-10-02 : rythme lundi-mercredi en vigueur ; jeudi 2032-02-05 : lundi-vendredi.
    expect(isWorkday(calendarFor('Marie', cals, { asOf: '2031-10-02' }).calendar, '2031-10-02')).toBe(false);
    expect(isWorkday(calendarFor('Marie', cals, { asOf: '2032-02-05' }).calendar, '2032-02-05')).toBe(true);
    // Avant la première période : le rythme de l'équipe (lundi à vendredi de départ).
    expect(isWorkday(calendarFor('Marie', cals, { asOf: '2031-08-07' }).calendar, '2031-08-07')).toBe(true);
    // Sans `asOf` : le plus récent.
    expect(isWorkday(calendarFor('Marie', cals).calendar, '2032-02-05')).toBe(true);
    expect(state.people[0]!.rhythms).toEqual([{ from: '2031-09-01', rhythm: monToWed }, { from: '2032-01-05', rhythm: monToFri }]);
    // Un rythme absent à partir d'une date = celui de l'équipe.
    const reset = await a.call('workcal.setPerson', { account: null, name: 'Marie', ...empty, rhythms: [{ from: '2031-09-01', rhythm: monToWed }, { from: '2032-01-05', rhythm: null }] });
    expect(isWorkday(calendarFor('Marie', calendarsOf(reset), { asOf: '2032-02-05' }).calendar, '2032-02-05')).toBe(true);
  });

  it('CAL-r : un compte qui franchit le changement de rythme prend le rythme de chaque jour, à l’écran comme dans la lecture du serveur', async () => {
    const a = await individual();
    const state = await a.call('workcal.setPerson', { account: null, name: 'Marie', ...empty, rhythms: [{ from: '2031-09-01', rhythm: monToWed }, { from: '2032-01-05', rhythm: monToFri }] });
    // 2031-12-29 (lundi) au 2032-01-09 : lundi-mercredi (3), puis lundi-vendredi (5) ; jeudi 1er janvier férié ; vendredi 2 non travaillé = 8.
    for (const asOf of [undefined, '2031-12-29', '2032-01-05']) {
      const options = asOf === undefined ? {} : { asOf };
      expect(countWorkdays(calendarFor('Marie', calendarsOf(state), options).calendar, '2031-12-29', '2032-01-09'), String(asOf)).toBe(8);
      expect(countWorkdays(readCalendarOf(a.requireSession().db, ' Marie ', options).calendar, '2031-12-29', '2032-01-09'), `serveur ${String(asOf)}`).toBe(8);
    }
    expect(addWorkdays(readCalendarOf(a.requireSession().db, 'Marie', { asOf: '2031-12-29' }).calendar, '2031-12-29', 6)).toBe('2032-01-08');
    // Avant la première période : le rythme de base (lundi à vendredi de départ), pas le dernier rythme de Marie.
    expect(isWorkday(readCalendarOf(a.requireSession().db, 'Marie', {}).calendar, '2031-08-08')).toBe(true);
    expect(isWorkday(readCalendarOf(a.requireSession().db, 'Marie', {}).calendar, '2031-09-05')).toBe(false);
  });

  it('un jour retiré est gardé « retiré » (qui, quand) ; ressaisi, il est rétabli, même ligne', async () => {
    const a = await individual();
    await a.call('workcal.setPerson', { account: null, name: 'Claire', ...empty, off: [day('2031-03-10'), day('2031-03-11')] });
    const db = a.requireSession().db;
    const ids = db.all<{ id: string }>('SELECT id FROM workcal_person_days ORDER BY from_day').map((r) => r.id);
    const gone = await a.call('workcal.setPerson', { account: null, name: 'Claire', ...empty, off: [day('2031-03-10')] });
    expect(gone.people[0]!.off).toEqual([day('2031-03-10')]);
    expect(gone.withdrawn).toEqual([expect.objectContaining({ scope: 'person', person: 'Claire', kind: 'off', from: '2031-03-11', removedBy: expect.any(String) })]);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM workcal_person_days')!.n).toBe(2);
    const back = await a.call('workcal.setPerson', { account: null, name: 'Claire', ...empty, off: [day('2031-03-10'), day('2031-03-11')] });
    expect(back.withdrawn).toEqual([]);
    expect(db.all<{ id: string }>('SELECT id FROM workcal_person_days ORDER BY from_day').map((r) => r.id)).toEqual(ids);
    // Rythme retiré : gardé de même.
    const off = [day('2031-03-10'), day('2031-03-11')];
    await a.call('workcal.setPerson', { account: null, name: 'Claire', ...empty, off, rhythms: [{ from: '2031-09-01', rhythm: monToWed }] });
    const noRhythm = await a.call('workcal.setPerson', { account: null, name: 'Claire', ...empty, off });
    expect(noRhythm.withdrawn).toEqual([expect.objectContaining({ kind: 'rhythm', from: '2031-09-01' })]);
    const again = await a.call('workcal.setPerson', { account: null, name: 'Claire', ...empty, off, rhythms: [{ from: '2031-09-01', rhythm: monToWed }] });
    expect(again.withdrawn).toEqual([]);
    expect(again.people[0]!.rhythms).toEqual([{ from: '2031-09-01', rhythm: monToWed }]);
  });
});
