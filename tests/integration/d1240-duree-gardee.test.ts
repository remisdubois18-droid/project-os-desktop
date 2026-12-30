/**
 * Fermeture ou congé ajouté après coup (D-1240, PL-07 ; UC-16, UC-21), API réelle : les tâches qui perdent des jours sont trouvées, et leur durée est
 * gardée d'un geste, suivantes comprises. Dates comptées à la main : mai 2027, jeudi 6 (Ascension) et lundi 17 (Pentecôte) fériés.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { WorkcalState } from '../../src/core/contracts/api/workcal';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { keepDurations, planKeep, tasksLosingDays, undoKeep, type LostProject } from '../../src/renderer/features/workdays/lost-days';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

const TODAY = '2027-04-20';
let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let call: CallFn;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  call = app.call.bind(app) as unknown as CallFn;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Jours' });
  projectId = (await app.call('projects.create', { name: 'Chantier', code: 'CH', methodKey: 'builtin.simple' })).id;
  atomic = (await lotOf<CallFn>(app)) as never;
});
afterEach(() => env.cleanup());

const make = (title: string, debut: string | null, echeance: string, more: { parentId?: string; responsable?: string; projectId?: string } = {}) =>
  app.call('items.create', { projectId: more.projectId ?? projectId, typeKey: 'action', title, fields: { echeance, ...(debut ? { debut } : {}), ...(more.responsable ? { responsable: more.responsable } : {}) }, ...(more.parentId ? { parentId: more.parentId } : {}) });
const waits = (succ: Item, pred: Item) => app.call('links.create', { projectId, fromId: succ.id, toId: pred.id, kind: 'depends_on' });
const dates = async (i: Item) => {
  const f = (await app.call('items.get', { id: i.id })).fields;
  return `${String(f.debut)} ${String(f.echeance)}`;
};
const close = async (from: string, to: string, part: 'day' | 'am' = 'day'): Promise<[WorkcalState, WorkcalState]> => {
  const before = await app.call('workcal.get');
  const team = before.team;
  return [before, await app.call('workcal.setTeam', { rhythm: team.rhythm, closed: [...team.closed, { from, to, part }], worked: team.worked, alsaceMoselle: team.alsaceMoselle, holidaysOff: team.holidaysOff })];
};
const lines = (p: LostProject) => p.tasks.map((t) => `${t.title} ${t.before - t.lost}/${t.before} ${t.to?.start} ${t.to?.end}`);
const all = (p: LostProject) => new Set(p.tasks.map((t) => t.id));

describe('fermeture ajoutée après coup', () => {
  it('trouve les tâches raccourcies ; ni jalon, ni parent, ni finie, ni passée, ni date seule, ni projet clos', async () => {
    const etude = await make('Étude', '2027-05-03', '2027-05-14');
    await make('Ailleurs', '2027-05-18', '2027-05-21');
    await make('Date seule', null, '2027-05-11');
    const lot = await make('Lot', '2027-05-03', '2027-05-14');
    await make('Dans le lot', '2027-05-11', '2027-05-13', { parentId: lot.id });
    const finie = await make('Finie', '2027-05-10', '2027-05-14');
    await app.call('items.setProgress', { id: finie.id, percentComplete: 100, actualStart: '2026-01-05', actualEnd: '2026-01-06' });
    const entamee = await make('Entamée', '2027-05-10', '2027-05-14');
    await app.call('items.setProgress', { id: entamee.id, percentComplete: 20, actualStart: '2026-01-05', actualEnd: null });
    await app.call('items.create', { projectId, typeKey: 'mise_en_production', title: 'Jalon', fields: { debut: '2027-05-10', fin: '2027-05-12' } });
    const range = await app.call('projects.create', { name: 'Clôturé', methodKey: 'builtin.simple' });
    await make('Vieille', '2027-05-10', '2027-05-14', { projectId: range.id });
    await app.call('projects.close', { id: range.id, rev: range.rev, kind: 'approved', comment: 'Bilan fait.' });

    const [before, after] = await close('2027-05-10', '2027-05-12');
    const lost = await tasksLosingDays(call, before, after, TODAY);
    expect(lost.unread).toBe(0);
    expect(lost.projects.map((p) => [p.name, p.writable])).toEqual([['Chantier', true]]);
    // Étude : 9 jours (3, 4, 5, 7, 10 à 14), il en reste 6. Même durée : 3, 4, 5, 7, 13, 14, 18, 19 et 20 mai.
    expect(lines(lost.projects[0]!)).toEqual(['Étude 6/9 2027-05-03 2027-05-20', 'Entamée 2/5 2027-05-10 2027-05-20', 'Dans le lot 1/3 2027-05-13 2027-05-18']);
    expect(await dates(etude)).toBe('2027-05-03 2027-05-14');
    // Le même état des deux côtés, une demi-journée fermée ou une tâche déjà passée : rien.
    expect((await tasksLosingDays(call, after, after, TODAY)).projects).toEqual([]);
    expect((await tasksLosingDays(call, before, after, '2027-06-01')).projects).toEqual([]);
    const [b2, a2] = await close('2027-05-18', '2027-05-18', 'am');
    expect((await tasksLosingDays(call, b2, a2, TODAY)).projects).toEqual([]);
  });

  it('garde la durée, repousse les suivantes, puis « Annuler » remet tout', async () => {
    const un = await make('Un', '2027-05-07', '2027-05-11');
    const deux = await make('Deux', '2027-05-12', '2027-05-14');
    const trois = await make('Trois', '2027-05-18', '2027-05-19');
    const loin = await make('Loin', '2027-06-07', '2027-06-08');
    await waits(deux, un);
    await waits(trois, deux);
    await waits(loin, trois);
    const [before, after] = await close('2027-05-10', '2027-05-12');
    const p = (await tasksLosingDays(call, before, after, TODAY)).projects[0]!;
    expect(lines(p)).toEqual(['Un 1/3 2027-05-07 2027-05-14', 'Deux 2/3 2027-05-13 2027-05-18']);

    // Un : 7, 13, 14. Deux attend Un : 18, 19, 20. Trois attend Deux : 21 et 24. Loin a assez de marge.
    const plan = planKeep(p, all(p));
    expect([...plan.spans.values()]).toEqual([{ start: '2027-05-07', end: '2027-05-14' }, { start: '2027-05-18', end: '2027-05-20' }]);
    expect(plan.followers).toEqual([{ ref: trois.ref, title: 'Trois', from: { start: '2027-05-18', end: '2027-05-19' }, to: { start: '2027-05-21', end: '2027-05-24' } }]);
    expect(plan.notes).toEqual([]);
    const refOf = p.ctx.refOf;
    const out = await keepDurations(call, atomic, plan.writes, refOf);
    expect(out.ok).toBe(true);
    expect([await dates(un), await dates(deux), await dates(trois), await dates(loin)]).toEqual(['2027-05-07 2027-05-14', '2027-05-18 2027-05-20', '2027-05-21 2027-05-24', '2027-06-07 2027-06-08']);
    expect(await undoKeep(atomic, out.ok ? out.undos : [], refOf)).toBeNull();
    expect([await dates(un), await dates(deux), await dates(trois)]).toEqual(['2027-05-07 2027-05-11', '2027-05-12 2027-05-14', '2027-05-18 2027-05-19']);
  });

  it('une seule tâche choisie : l’autre garde ses dates si le lien tient, sinon elle est repoussée comme une suivante', async () => {
    const un = await make('Un', '2027-05-07', '2027-05-11');
    const deux = await make('Deux', '2027-05-12', '2027-05-14');
    await waits(deux, un);
    const [before, after] = await close('2027-05-10', '2027-05-12');
    const p = (await tasksLosingDays(call, before, after, TODAY)).projects[0]!;
    const only = (id: string) => planKeep(p, new Set([id]));
    expect(only(deux.id)).toMatchObject({ writes: [{ fields: { debut: '2027-05-13', echeance: '2027-05-18' } }], followers: [], notes: [] });
    // Deux n'a plus que 2 jours : elle les garde, le 18 et le 19.
    expect(only(un.id).followers).toEqual([{ ref: deux.ref, title: 'Deux', from: { start: '2027-05-12', end: '2027-05-14' }, to: { start: '2027-05-18', end: '2027-05-19' } }]);
    expect(planKeep(p, new Set()).writes).toEqual([]);
  });

  it('la suite d’une tâche découpée est repoussée par son sous-élément ; une suivante que la personne ne peut pas changer reste, et c’est dit', async () => {
    const lot = await make('Lot', '2027-05-07', '2027-05-11');
    const dedans = await make('Dedans', '2027-05-07', '2027-05-11', { parentId: lot.id });
    const suite = await make('Suite', '2027-05-12', '2027-05-14');
    await waits(suite, lot);
    const [before, after] = await close('2027-05-10', '2027-05-10');
    const p = (await tasksLosingDays(call, before, after, TODAY)).projects[0]!;
    expect(lines(p)).toEqual(['Dedans 2/3 2027-05-07 2027-05-12']);
    expect(planKeep(p, all(p)).followers).toEqual([{ ref: suite.ref, title: 'Suite', from: { start: '2027-05-12', end: '2027-05-14' }, to: { start: '2027-05-13', end: '2027-05-18' } }]);
    // Droits d'une équipe : le reste s'écrit quand même.
    const limited = planKeep({ ...p, rightNote: () => 'Vous avez cette partie en lecture.' }, all(p));
    expect(limited).toMatchObject({ writes: [{ item: { id: dedans.id } }], followers: [], notes: [`Les suivantes de ${dedans.ref} restent à leur date. Vous avez cette partie en lecture.`] });
  });

  it('dit une date limite dépassée et une suivante qui ne bouge pas ; élément changé entre-temps : rien n’est écrit', async () => {
    const un = await make('Un', '2027-05-07', '2027-05-11');
    const deux = await make('Deux', '2027-05-12', '2027-05-14');
    await waits(deux, un);
    await app.call('items.setScheduling', { id: un.id, constraint: null, deadline: '2027-05-12' });
    await app.call('items.setProgress', { id: deux.id, percentComplete: 10, actualStart: '2026-01-05', actualEnd: null });
    const [before, after] = await close('2027-05-10', '2027-05-11');
    const p = (await tasksLosingDays(call, before, after, TODAY)).projects[0]!;
    expect(lines(p)).toEqual(['Un 1/3 2027-05-07 2027-05-13']);
    const plan = planKeep(p, all(p));
    expect(plan.notes.join(' ')).toMatch(new RegExp(`${un.ref}.*12/05/2027.*${deux.ref} est déjà commencé`));
    const fresh = await app.call('items.get', { id: un.id });
    await app.call('items.update', { id: un.id, rev: fresh.rev, fields: { responsable: 'Alice' } });
    expect(await keepDurations(call, atomic, plan.writes, p.ctx.refOf)).toMatchObject({ ok: false, why: expect.stringContaining(un.ref) as unknown });
    expect(await dates(un)).toBe('2027-05-07 2027-05-11');
  });
});

it('congé d’une personne : ses tâches seulement', async () => {
  await make('À Alice', '2027-05-10', '2027-05-14', { responsable: 'Alice Martin' });
  await make('À Bruno', '2027-05-10', '2027-05-14', { responsable: 'Bruno Petit' });
  const before = await app.call('workcal.get');
  const after = await app.call('workcal.setPerson', { account: null, name: 'Alice Martin', rhythms: [], off: [{ from: '2027-05-13', to: '2027-05-14', part: 'day' }], worked: [] });
  const lost = await tasksLosingDays(call, before, after, TODAY);
  // 10, 11, 12, puis 18 et 19 mai : le lundi 17 est férié.
  expect(lost.projects.map(lines)).toEqual([['À Alice 3/5 2027-05-10 2027-05-19']]);
});
