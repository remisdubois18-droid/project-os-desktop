/**
 * Mandat D-288, lot 3, point 7 (tranche l3-3) — les quatre mesures de l'encart « Avancement » sur le service réel : éléments lus
 * (`items.list`), tableau « Temps » (`timesheets.summary`) et méthode du projet (`projects.get`), passés à la fonction unique du noyau
 * (`computeProgressMeasures`), comme le fait l'écran.
 *   - Recette : deux actions prévues à 1 j et 9 j, seule la première terminée → 50 % des actions, 10 % de la charge prévue ;
 *   - le temps consommé vient des saisies (L3.7-d), et ne fait pas avancer (S11-b) ;
 *   - panne : temps corrigé puis retiré, temps d'une autre unité, élément sans charge (L3.7-e) ;
 *   - accès limité : un compte qui ne lit qu'une des deux actions (règle « responsable = @moi ») n'obtient ni la charge, ni les temps, ni l'état de l'autre, et
 *     aucune lecture n'inscrit de refus au Journal.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { computeProgressMeasures, MEASURE_NO_PLANNED_TEXT } from '../../src/core/domain/cockpit';
import { otherUnitText, unknownRemainingText } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const MON = '2026-11-16';
const TUE = '2026-11-17';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

/** Ce que lit l'écran : la méthode du projet, les éléments lus et le tableau « Temps ». */
async function measuresOf(a: BackendApp, projectId: string) {
  const def = (await a.call('projects.get', { id: projectId })).method.definition;
  const items = await a.call('items.list', { projectId });
  const times = await a.call('timesheets.summary', { projectId });
  return computeProgressMeasures(def, items, times);
}

async function finish(a: BackendApp, id: string) {
  const item = await a.call('items.get', { id });
  await a.call('items.transition', { id, rev: item.rev, to: 'terminee' });
}

async function individual() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Indicateurs' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = (await a.call('projects.create', { name: 'Recette KPI', methodKey: 'exemple.simple_pilotage' })).id;
  const a1 = await a.call('items.create', { projectId: project, typeKey: 'action', title: 'Cadrer', fields: { responsable: 'Claire', charge: 1 } });
  const a2 = await a.call('items.create', { projectId: project, typeKey: 'action', title: 'Réaliser', fields: { responsable: 'Claire', charge: 9 } });
  const claire = (await a.call('people.add', { name: 'Claire' })).people.find((p) => p.name === 'Claire')!.id;
  const setFor = (entries: { itemId: string; day: string; quantity: number | null }[]) => a.call('timesheets.setFor', { projectId: project, personId: claire, entries });
  return { a, project, a1, a2, setFor };
}

describe('mandat-l3-3 — recette sur le service', () => {
  it('deux actions à 1 j et 9 j, seule la première terminée : 50 % des actions, 10 % de la charge prévue ; réalisé = temps saisis', async () => {
    const w = await individual();
    let m = await measuresOf(w.a, w.project);
    expect(m.done[0]).toMatchObject({ label: 'Actions', done: 0, total: 2, ratio: 0 });
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0, doneLoad: 0, plannedLoad: 10 });
    expect(m.actual).toEqual({ status: 'ok', value: 0, noTimes: true });

    await finish(w.a, w.a1.id);
    m = await measuresOf(w.a, w.project);
    expect(m.done[0]).toMatchObject({ done: 1, total: 2, ratio: 0.5 });
    expect(m.scope).toBe('actions');
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0.1, doneLoad: 1, plannedLoad: 10 });
    expect(m.remaining).toEqual({ status: 'ok', value: 9, unknown: 0 });

    // Temps saisis : 1 j sur la terminée, 2,5 j sur l'autre. Le réalisé est leur somme ; la part et le nombre ne bougent pas (S11-b).
    await w.setFor([{ itemId: w.a1.id, day: MON, quantity: 1 }, { itemId: w.a2.id, day: MON, quantity: 2 }, { itemId: w.a2.id, day: TUE, quantity: 0.5 }]);
    m = await measuresOf(w.a, w.project);
    expect(m.actual).toEqual({ status: 'ok', value: 3.5, noTimes: false });
    expect(m.remaining).toEqual({ status: 'ok', value: 6.5, unknown: 0 });
    expect(m.loadShare).toMatchObject({ ratio: 0.1 });
    expect(m.done[0]).toMatchObject({ ratio: 0.5 });
    // Mêmes chiffres que le tableau de l'onglet « Temps » : une seule règle.
    const table = await w.a.call('timesheets.summary', { projectId: w.project });
    expect([table.totals.actual, table.totals.remaining]).toEqual([3.5, 6.5]);
  });

  it('panne et données absentes : temps corrigé puis retiré, temps d’une autre unité, action sans charge, méthode passée en heures', async () => {
    const w = await individual();
    await finish(w.a, w.a1.id);
    await w.setFor([{ itemId: w.a2.id, day: MON, quantity: 2 }, { itemId: w.a2.id, day: TUE, quantity: 1 }]);
    expect((await measuresOf(w.a, w.project)).actual).toMatchObject({ value: 3 });
    // Correction : le temps du mardi est retiré ; le réalisé suit la saisie, sans reste d'ancienne valeur.
    await w.setFor([{ itemId: w.a2.id, day: TUE, quantity: null }]);
    let m = await measuresOf(w.a, w.project);
    expect(m.actual).toEqual({ status: 'ok', value: 2, noTimes: false });
    expect(m.remaining).toMatchObject({ value: 7 });

    // Un temps gardé dans une autre unité (méthode migrée) : ni compté ni converti, et dit.
    w.a.requireSession().db.run("UPDATE timesheets_entries SET unit = 'h' WHERE day = ?", MON);
    m = await measuresOf(w.a, w.project);
    expect(m.actual).toEqual({ status: 'ok', value: 0, noTimes: false });
    expect(m.notes).toContain(otherUnitText(1, 'j'));

    // Une action sans charge : hors de la part (dite), son reste inconnu (dit) ; la part des autres reste juste.
    await w.a.call('items.create', { projectId: w.project, typeKey: 'action', title: 'Sans charge', fields: {} });
    m = await measuresOf(w.a, w.project);
    expect(m.done[0]).toMatchObject({ done: 1, total: 3 });
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0.1, doneLoad: 1, plannedLoad: 10 });
    expect(m.unloaded).toBe(1);
    expect(m.notes).toContain('1 élément sans charge prévue : hors de la part de la charge.');
    expect(m.notes).toContain(unknownRemainingText(1));
  });

  it('projet sans aucune charge prévue : la part est non calculable, jamais « 0 % »', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Sans charge' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const project = (await a.call('projects.create', { name: 'Vide', methodKey: 'exemple.simple_pilotage' })).id;
    const x = await a.call('items.create', { projectId: project, typeKey: 'action', title: 'Sans charge', fields: {} });
    await finish(a, x.id);
    const m = await measuresOf(a, project);
    expect(m.done[0]).toMatchObject({ done: 1, total: 1, ratio: 1 });
    expect(m.loadShare).toEqual({ status: 'na', reason: MEASURE_NO_PLANNED_TEXT });
  });
});

describe('mandat-l3-3 — accès limité', () => {
  it('un compte qui ne lit qu’une action n’obtient ni la charge, ni l’état, ni les temps de l’autre ; aucun refus inscrit', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const project = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const a1 = await a.call('items.create', { projectId: project, typeKey: 'action', title: 'Lue', fields: { responsable: 'Claire', charge: 1 } });
    const a2 = await a.call('items.create', { projectId: project, typeKey: 'action', title: 'Cachée', fields: { responsable: 'Paul', charge: 9 } });
    await finish(a, a2.id);
    await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' });
    let people = (await a.call('people.list')).people;
    for (const name of ['Claire', 'Paul']) people = (await a.call('people.add', { name })).people;
    const person = (n: string) => people.find((p) => p.name === n)!.id;
    await a.call('timesheets.setFor', { projectId: project, personId: person('Claire'), entries: [{ itemId: a1.id, day: MON, quantity: 0.5 }] });
    await a.call('timesheets.setFor', { projectId: project, personId: person('Paul'), entries: [{ itemId: a2.id, day: MON, quantity: 7 }] });
    // L'Administrateur voit tout : 1 terminée sur 2, 90 % de la charge prévue portée par la terminée, 7,5 j réalisés.
    const full = await measuresOf(a, project);
    expect(full.done[0]).toMatchObject({ done: 1, total: 2 });
    expect(full.loadShare).toEqual({ status: 'ok', ratio: 0.9, doneLoad: 9, plannedLoad: 10 });
    expect(full.actual).toMatchObject({ value: 7.5 });

    // Claire ne lit que les éléments dont elle est responsable (règle « @moi ») : l'action « Lue », pas « Cachée » (Paul).
    const claire = await a.call('access.createAccount', { name: 'Claire' });
    const onProject = { kind: 'project', projectId: project } as const;
    const permissions: AccessPermission[] = [
      { grant: { kind: 'capability', method: 'projects.get' }, scope: onProject },
      { grant: { kind: 'capability', method: 'items.list' }, scope: onProject },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
    ];
    const role = await a.call('access.createRole', { name: 'Lecture de ses actions', permissions });
    await a.call('access.assign', { accountId: claire.id, roleId: role.id, scope: { kind: 'workspace' } });
    const denials = () => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'`)!.n;
    const before = denials();
    await a.call('access.selectAccount', { accountId: claire.id });
    const limited = await measuresOf(a, project);
    // Rien de l'action cachée : ni son état terminé, ni ses 9 j prévus, ni ses 7 j saisis.
    expect(limited.done[0]).toMatchObject({ done: 0, total: 1 });
    expect(limited.loadShare).toEqual({ status: 'ok', ratio: 0, doneLoad: 0, plannedLoad: 1 });
    expect(limited.actual).toEqual({ status: 'ok', value: 0.5, noTimes: false });
    expect(limited.remaining).toEqual({ status: 'ok', value: 0.5, unknown: 0 });
    expect(JSON.stringify(limited)).not.toContain('Cachée');
    expect(denials()).toBe(before);
  });
});
