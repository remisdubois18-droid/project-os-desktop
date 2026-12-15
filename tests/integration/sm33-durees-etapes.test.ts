/**
 * SM-33 (D-132 (2), D-136 (1) et (3), D-145) — la date proposée d'une étape, par l'API `phases.overview`.
 * Le premier jour d'une première étape est la création du projet (horloge réelle) : on compare donc à `addWorkdays` ou `addDays` appliqués
 * au jour d'entrée lu dans la réponse ; les dates écrites en dur (22 novembre, 1er décembre) sont prouvées par `sm33-durees-jours`.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { calendarFor, calendarsOf } from '../../src/core/domain/workcal-resolve';
import { addWorkdays } from '../../src/core/domain/workdays';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const monTo = (n: number) => ({ weeks: [Array.from({ length: n }, (_, i) => ({ day: i + 1, part: 'day' as const }))], anchor: null });

/** Publie une méthode à partir des phases fournies, avec ou sans `durationUnit` et un rôle d'étape ; rend le projet créé dessus. */
async function projectOn(key: string, unit: 'work' | 'calendar' | undefined, opts: { roles?: boolean; person?: string; screen?: boolean } = {}): Promise<string> {
  const base = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: phasesMethod.version }, key, name: `Durées ${key}` });
  const def = structuredClone(base.definition) as MethodDefinition & { durationUnit?: string; formatVersion?: number };
  def.phases[0]!.suggestedDurationDays = 20;
  def.phases[1]!.suggestedDurationDays = 10;
  if (opts.roles) {
    def.projectRoles = [{ key: 'chef', label: 'Chef de projet' }];
    def.phases[0]!.ownerRole = 'chef';
  }
  if (unit) {
    if (!opts.screen) def.formatVersion = 2; // l'écran n'écrit que le choix : le serveur passe la méthode en v2
    def.durationUnit = unit;
  }
  await app.call('methods.updateDraft', { key: base.key, version: base.version, definition: def });
  await app.call('methods.publish', { key: base.key, version: base.version });
  const id = (await app.call('projects.create', { name: key, methodKey: key })).id;
  if (opts.person) await app.call('phases.assignRole', { projectId: id, roleKey: 'chef', person: opts.person });
  return id;
}
const calendarOf = async (name: string | null) => calendarFor(name, calendarsOf(await app.call('workcal.get', {}))).calendar;
const entered = async (id: string) => toIsoDate(new Date((await app.call('phases.overview', { projectId: id })).phases[0]!.enteredAt!));

describe('SM-33 critères (1) et (5) : sans unité, jours du calendrier, comme avant', () => {
  it('une méthode sans durationUnit : date et texte d’aujourd’hui', async () => {
    const id = await projectOn('test.v1', undefined);
    const o = await app.call('phases.overview', { projectId: id });
    const start = await entered(id);
    expect(o.phases[0]).toMatchObject({ suggestedEnd: addDays(start, 20), suggestionBasis: `20 jours après l’entrée dans l’étape (${formatDateFr(start)})` });
    expect(o.phases[1]).toMatchObject({ suggestedEnd: addDays(addDays(start, 20), 10) });
  });
  it('un durationUnit « calendar » écrit : même résultat', async () => {
    const id = await projectOn('test.cal', 'calendar');
    const start = await entered(id);
    expect((await app.call('phases.overview', { projectId: id })).phases[0]!.suggestedEnd).toBe(addDays(start, 20));
  });
});

describe('SM-33 critère (2) : jours de travail, calendrier de l’équipe', () => {
  it('la date égale addWorkdays ; le texte dit « jours de travail » ; l’étape suivante part de la date suggérée', async () => {
    const id = await projectOn('test.work', 'work');
    const start = await entered(id);
    const cal = await calendarOf(null);
    const first = addWorkdays(cal, start, 20);
    const o = await app.call('phases.overview', { projectId: id });
    expect(o.phases[0]).toMatchObject({ suggestedEnd: first, suggestionBasis: `20 jours de travail après l’entrée dans l’étape (${formatDateFr(start)})` });
    expect(first).not.toBe(addDays(start, 20));
    expect(o.phases[1]).toMatchObject({ suggestedEnd: addWorkdays(cal, first, 10), suggestionBasis: `10 jours de travail après la date suggérée du jalon précédent (${formatDateFr(first)})` });
  });
  it('une fermeture de l’équipe change la date proposée (le calendrier lu est celui du serveur)', async () => {
    const id = await projectOn('test.team', 'work');
    const start = await entered(id);
    await app.call('workcal.setTeam', { rhythm: monTo(4), closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
    const o = await app.call('phases.overview', { projectId: id });
    expect(o.phases[0]!.suggestedEnd).toBe(addWorkdays(await calendarOf(null), start, 20));
  });
});

describe('SM-33 : ce que l’écran écrit (le choix seul) est accepté et compté', () => {
  it('un brouillon qui n’a que durationUnit « work » est accepté, publié en v2, et les dates se comptent en jours de travail', async () => {
    const id = await projectOn('test.ecran', 'work', { screen: true });
    const project = (await app.call('projects.get', { id })).project;
    const published = await app.call('methods.get', { key: project.methodKey, version: project.methodVersion });
    expect((published.definition as { formatVersion?: number }).formatVersion).toBe(2);
    const start = await entered(id);
    expect((await app.call('phases.overview', { projectId: id })).phases[0]!.suggestedEnd).toBe(addWorkdays(await calendarOf(null), start, 20));
  });
});

describe('SM-33 : calendrier de la personne nommée, sinon de l’équipe (D-136 (1))', () => {
  it('rôle de l’étape tenu par Paul (lundi à jeudi) : on compte avec les jours de Paul', async () => {
    await app.call('workcal.setPerson', { account: null, name: 'Paul', off: [], worked: [], rhythms: [{ from: '2020-01-06', rhythm: monTo(4) }] });
    const id = await projectOn('test.paul', 'work', { roles: true, person: 'Paul' });
    const start = await entered(id);
    const paul = addWorkdays(await calendarOf('Paul'), start, 20);
    const team = addWorkdays(await calendarOf(null), start, 20);
    expect(paul).not.toBe(team);
    expect((await app.call('phases.overview', { projectId: id })).phases[0]!.suggestedEnd).toBe(paul);
  });
  it('rôle non tenu, ou étape sans rôle : les jours de l’équipe', async () => {
    await app.call('workcal.setPerson', { account: null, name: 'Paul', off: [], worked: [], rhythms: [{ from: '2020-01-06', rhythm: monTo(4) }] });
    const id = await projectOn('test.vide', 'work', { roles: true });
    const start = await entered(id);
    expect((await app.call('phases.overview', { projectId: id })).phases[0]!.suggestedEnd).toBe(addWorkdays(await calendarOf(null), start, 20));
  });
});

describe('SM-33 critère (4) : aucune date enregistrée ne bouge', () => {
  it('date prévue, entrées et historique identiques avant et après le choix de l’unité ; la date proposée n’est jamais écrite', async () => {
    const calId = await projectOn('test.avant', undefined);
    const workId = await projectOn('test.apres', 'work');
    const snap = async (id: string) => (await app.call('phases.overview', { projectId: id })).phases.map((p) => [p.key, p.status, p.enteredAt === null, p.plannedEnd]);
    expect(await snap(workId)).toEqual(await snap(calId));
    await app.call('phases.plan', { projectId: workId, phaseKey: 'cadrage', plannedEnd: '2027-03-01', previousPlannedEnd: null });
    const o = await app.call('phases.overview', { projectId: workId });
    expect(o.phases[0]!.plannedEnd).toBe('2027-03-01');
    // La suivante part de la date prévue, en jours de travail.
    expect(o.phases[1]!.suggestedEnd).toBe(addWorkdays(await calendarOf(null), '2027-03-01', 10));
    expect((await app.call('history.list', { projectId: workId })).filter((e) => e.action === 'milestone_planned')).toHaveLength(1);
    // Une suggestion lue ne s'écrit nulle part : relire deux fois ne crée aucune ligne de plus.
    await app.call('phases.overview', { projectId: workId });
    expect((await app.call('history.list', { projectId: workId })).filter((e) => e.action === 'milestone_planned')).toHaveLength(1);
  });
  it('une version publiée reste en jours du calendrier : un projet sur la version sans unité ne change pas quand une autre méthode choisit « jours de travail »', async () => {
    const id = await projectOn('test.fige', undefined);
    const start = await entered(id);
    await projectOn('test.autre', 'work');
    expect((await app.call('phases.overview', { projectId: id })).phases[0]!.suggestedEnd).toBe(addDays(start, 20));
  });
});
