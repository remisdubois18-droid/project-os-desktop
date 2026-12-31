/**
 * Jours de travail propres à un projet (D-1367, UC-16), API réelle : enregistrés, comptés partout dans ce projet et nulle part ailleurs, gardés dans sa
 * copie, dans un prêt et dans l'équipe. Dates comptées à la main, mai 2027 : jeudi 6 (Ascension) et lundi 17 (Pentecôte) fériés.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readCalendarOf, readCalendars } from '../../src/backend/modules/workcal/read';
import type { WorkcalProjectDays } from '../../src/core/contracts/api/workcal';
import { NO_PROJECT_DAYS, PROJECT_DAYS_UNREADABLE } from '../../src/core/domain/workcal-project';
import { countWorkdays, isWorkday } from '../../src/core/domain/workdays';
import type { CallFn } from '../../src/renderer/api/atomic';
import { performProjectCopy } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { tasksLosingDays } from '../../src/renderer/features/workdays/lost-days';
import { testEnv, type TestEnv } from '../helpers/backend';
import { creer, echanger, fermerPostes, partage } from '../helpers/postes';
import { call as post, relayKit, type RelayKit } from './f3-montage';
import { pathIn, setDay, takeAt } from './f3-retour-montage';

let env: TestEnv | null = null;
let kit: RelayKit | null = null;
afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  env = kit = null;
  fermerPostes();
});
const span = (from: string, to = from) => ({ from, to, part: 'day' as const });
const SIX = { weeks: [[1, 2, 3, 4, 5, 6].map((day) => ({ day, part: 'day' as const }))], anchor: null };
const set = (app: BackendApp, projectId: string, days: Partial<WorkcalProjectDays>) => app.call('workcal.setProject', { projectId, ...NO_PROJECT_DAYS, ...days });
const team = (app: BackendApp, closed: ReturnType<typeof span>[]) => app.call('workcal.setTeam', { rhythm: null, closed, worked: [], alsaceMoselle: false, holidaysOff: [] });
const cal = (app: BackendApp, projectId?: string) => readCalendarOf(app.requireSession().db, null, { projectId }).calendar;

async function station() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Jours' });
  const project = async (name: string) => (await app.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
  return { app, chantier: await project('Chantier'), autre: await project('Autre') };
}

describe('jours propres à un projet', () => {
  it('ne comptent que dans ce projet, se remplacent en entier et se lisent au Journal', async () => {
    const { app, chantier, autre } = await station();
    const state = await set(app, chantier, { rhythm: SIX, closed: [span('2027-05-11')] });
    expect(state.projects).toEqual([{ projectId: chantier, days: { ...NO_PROJECT_DAYS, rhythm: SIX, closed: [span('2027-05-11')] } }]);
    expect([chantier, autre, undefined].map((id) => countWorkdays(cal(app, id), '2027-05-10', '2027-05-16'))).toEqual([5, 5, 5]);
    expect([chantier, autre].map((id) => isWorkday(cal(app, id), '2027-05-15'))).toEqual([true, false]);
    // Le même réglage ne s'écrit pas deux fois.
    await set(app, chantier, { rhythm: SIX, closed: [span('2027-05-11')] });
    await set(app, chantier, {});
    expect((await app.call('workcal.get')).projects).toBeUndefined();
    expect(readCalendars(app.requireSession().db, { projectId: chantier }).project).toBeNull();
    const seen = (await app.call('history.list', { projectId: chantier })).filter((e) => e.action === 'workcal.project_set');
    expect(seen).toHaveLength(2);
    expect(seen.map((e) => (e.data as { summary: string }).summary).sort()).toEqual(['Jours de travail du projet : ceux de l’équipe', 'Jours de travail du projet : semaine : lundi, mardi, mercredi, jeudi, vendredi, samedi ; fermeture le 11/05/2027']);
  });

  it('refusés en entier : semaine vide, période à l’envers, projet clôturé ; illisibles, ils se disent', async () => {
    const { app, chantier, autre } = await station();
    await expect(set(app, chantier, { rhythm: { weeks: [[]], anchor: null } })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(set(app, chantier, { closed: [span('2027-05-12', '2027-05-10')] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('workcal.get')).projects).toBeUndefined();
    const p = (await app.call('projects.get', { id: autre })).project;
    await app.call('projects.close', { id: autre, rev: p.rev, kind: 'approved', comment: 'Bilan fait.' });
    await expect(set(app, autre, { openOnHolidays: true })).rejects.toThrow();
    await set(app, chantier, { openOnHolidays: true });
    app.requireSession().db.run("UPDATE workcal_project_days SET closed = 'x'");
    expect((await app.call('workcal.get')).projects).toEqual([{ projectId: chantier, days: null }]);
    expect(() => cal(app, chantier)).toThrow(PROJECT_DAYS_UNREADABLE);
    expect(isWorkday(cal(app, autre), '2027-05-06')).toBe(false);
    // Un nouvel enregistrement répare.
    await set(app, chantier, { openOnHolidays: true });
    expect(isWorkday(cal(app, chantier), '2027-05-06')).toBe(true);
  });

  it('une fermeture propre au projet fait chercher ses seules tâches raccourcies', async () => {
    const { app, chantier, autre } = await station();
    for (const projectId of [chantier, autre]) await app.call('items.create', { projectId, typeKey: 'action', title: 'Pose', fields: { debut: '2027-05-10', echeance: '2027-05-14' } });
    const before = await app.call('workcal.get');
    const after = await set(app, chantier, { closed: [span('2027-05-12')] });
    const { projects } = await tasksLosingDays(app.call.bind(app) as unknown as CallFn, before, after, '2027-04-20', chantier);
    expect(projects.map((p) => [p.name, p.tasks.map((t) => [t.lost, t.to?.end])])).toEqual([['Chantier', [[1, '2027-05-18']]]]);
  });

  it('se retrouvent dans la copie du projet, qui décale ses dates avec eux', async () => {
    const { app, chantier } = await station();
    await app.call('items.create', { projectId: chantier, typeKey: 'action', title: 'Pose', fields: { debut: '2027-05-10', echeance: '2027-05-14' } });
    await set(app, chantier, { rhythm: SIX });
    const out = await performProjectCopy(app.call.bind(app) as never, { sourceId: chantier, name: 'Suite', typeKeys: ['action'], dates: { mode: 'start', on: '2027-05-15' } } as never);
    expect(out.refusal).toBeNull();
    const id = out.result!.project!.id;
    expect((await app.call('workcal.get')).projects?.map((p) => p.projectId).sort()).toEqual([chantier, id].sort());
    expect((await app.call('items.list', { projectId: id })).map((i) => i.fields.debut)).toEqual(['2027-05-15']); // un samedi, travaillé ici
  });
});

describe('jours propres à un projet, ailleurs que sur ce poste', () => {
  it('voyagent avec un prêt, sur les jours du prêteur', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    const id = kit.seed.projectId;
    await team(kit.paul.app, [span('2026-12-24')]);
    await set(kit.paul.app, id, { worked: [span('2026-12-26')], closed: [span('2026-12-29')] });
    const gift = await post(kit.paul.app, 'projectfile.give', { projectId: id, plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, gift), kit.marie);
    await team(kit.marie.app, [span('2026-12-28')]);
    expect(['2026-12-24', '2026-12-26', '2026-12-28', '2026-12-29'].map((d) => isWorkday(cal(kit!.marie.app, id), d))).toEqual([false, true, true, false]);
  });

  it('arrivent chez les autres membres ; deux réglages différents se rejoignent, un désaccord se voit dans « À vérifier »', async () => {
    const { postes: [a, b], projet } = await partage('Ana', 'Bao');
    await creer(a!, projet, 'Pose');
    await set(a!.app, projet, { rhythm: SIX });
    echanger([a!, b!]);
    const seen = async (p: typeof a) => (await p!.app.call('workcal.get')).projects?.[0]?.days;
    expect(await seen(b)).toMatchObject({ rhythm: SIX });
    await set(a!.app, projet, { rhythm: SIX, openOnHolidays: true });
    await set(b!.app, projet, { rhythm: SIX, openOnClosures: true });
    echanger([a!, b!]);
    expect(await seen(a)).toMatchObject({ openOnHolidays: true, openOnClosures: true });
    expect(await seen(b)).toEqual(await seen(a));
    await set(a!.app, projet, { rhythm: SIX, closed: [span('2027-05-11')] });
    await set(b!.app, projet, { rhythm: SIX, closed: [span('2027-05-12')] });
    echanger([a!, b!]);
    expect(await seen(b)).toEqual(await seen(a));
    const { entries } = await a!.app.call('team.review', {});
    expect(entries.map((e) => [e.subject, e.field])).toEqual([[expect.stringMatching(/^Jours de travail du projet/), 'Fermetures']]);
  });
});
