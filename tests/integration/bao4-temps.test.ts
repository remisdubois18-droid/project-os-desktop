/**
 * BAO-4 étape 1 (UC-18) — temps passés, espace individuel : saisie, correction, retrait ; refus (type sans charge, élément d'un autre
 * projet, date invalide) ; jour non travaillé permis et signalé ; prévu, réalisé, reste à faire, réestimation ; corbeille ; personne
 * retirée ou fusionnée ; unité d'une méthode migrée ; purge ; Journal sans jour ni quantité ; tables propres au poste.
 * Dates écrites en dur (semaine du lundi 16 au dimanche 22 novembre 2026).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { TimesheetsService } from '../../src/backend/modules/timesheets/service';
import { calendarFor, calendarsOf } from '../../src/core/domain/workcal-resolve';
import { timesheetsParams } from '../../src/core/contracts/api/timesheets';
import { resolveFinanceConfig } from '../../src/core/finance/config';
import { itemDates, lateItems, nonWorkedText, TIMESHEETS_PEOPLE_SERVICE, UNKNOWN_ITEM, UNKNOWN_PROJECT, type TimesheetsPeoplePort } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let alpha: string;
let beta: string;
let claire: string;
let paul: string;

const MON = '2026-11-16';
const TUE = '2026-11-17';
const WED = '2026-11-18';

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  await app.call('people.add', { name: 'Claire' });
  const people = (await app.call('people.add', { name: 'Paul' })).people;
  claire = people.find((p) => p.name === 'Claire')!.id;
  paul = people.find((p) => p.name === 'Paul')!.id;
});
afterEach(() => {
  vi.useRealTimers();
  env.cleanup();
});

const db = () => app.requireSession().db;
const action = (projectId: string, title: string, fields: Record<string, string | number> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const setFor = (personId: string, entries: { itemId: string; day: string; quantity: number | null }[], projectId = alpha) => app.call('timesheets.setFor', { projectId, personId, entries });
const week = (personId?: string, weekOf = WED) => app.call('timesheets.week', { projectId: alpha, weekOf, ...(personId ? { personId } : {}) });
const summary = (projectId = alpha) => app.call('timesheets.summary', { projectId });
const rowOf = async (itemId: string) => (await summary()).rows.find((r) => r.itemId === itemId)!;
const entries = () => db().all<{ item_id: string; person_id: string; day: string; quantity: number; unit: string; updated_by: string }>('SELECT * FROM timesheets_entries ORDER BY item_id, person_id, day');
const refused = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

describe('BAO-4 : saisie des temps', () => {
  it('saisie, correction, retrait : valeurs absolues par case, unité de la méthode gardée, qui a saisi', async () => {
    const a = await action(alpha, 'Migration', { responsable: 'Claire', charge: 10 });
    expect(await setFor(claire, [{ itemId: a.id, day: MON, quantity: 1.5 }, { itemId: a.id, day: TUE, quantity: 2 }])).toEqual({ written: 2, removed: 0 });
    expect(entries().map((e) => [e.day, e.quantity, e.unit, e.person_id])).toEqual([[MON, 1.5, 'j', claire], [TUE, 2, 'j', claire]]);
    expect(entries()[0]!.updated_by).toBeTruthy();
    // Correction d'une case, retrait d'une autre (0), case inchangée non réécrite.
    expect(await setFor(claire, [{ itemId: a.id, day: MON, quantity: 1 }, { itemId: a.id, day: TUE, quantity: 0 }])).toEqual({ written: 1, removed: 1 });
    expect(await setFor(claire, [{ itemId: a.id, day: MON, quantity: 1 }, { itemId: a.id, day: WED, quantity: null }])).toEqual({ written: 0, removed: 0 });
    const w = await week(claire);
    expect(w).toMatchObject({ configured: true, unit: 'j', person: { id: claire, name: 'Claire' } });
    expect(w.days).toEqual(['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']);
    // Étape 3 (D-274) : Claire est la responsable de l'élément — `inCharge` le dit pour la personne affichée.
    expect(w.rows).toEqual([{ itemId: a.id, ref: a.ref, title: 'Migration', typeKey: 'action', status: 'open', cells: [{ day: MON, quantity: 1 }], inCharge: true }]);
    // Une autre semaine, une autre personne : rien.
    expect((await week(claire, '2026-11-23')).rows[0]!.cells).toEqual([]);
    expect((await week(paul)).rows[0]!.cells).toEqual([]);
  });

  it('espace individuel : la personne du poste choisit dans la liste ; sans personne à son nom, « ses propres temps » est refusé et rien n’est créé', async () => {
    const a = await action(alpha, 'Migration', { charge: 2 });
    const w = await week();
    expect(w.self).toBeNull();
    expect(w.person).toBeNull();
    expect(w.people.map((p) => p.name)).toEqual(['Claire', 'Paul']);
    const r = await refused(app.call('timesheets.set', { projectId: alpha, entries: [{ itemId: a.id, day: MON, quantity: 1 }] }));
    expect(r.code).toBe('FORBIDDEN');
    expect(r.message).toContain('ne porte le nom de votre profil');
    expect(entries()).toEqual([]);
    expect((await app.call('people.list')).people.map((p) => p.name)).toEqual(['Claire', 'Paul']);
  });

  it('« moi » est la fiche marquée, même sous un autre nom que le profil ; sans marque, la fiche au nom du profil', async () => {
    const a = await action(alpha, 'Migration', { charge: 2 });
    const profil = (await app.call('profile.get')).name;
    await app.call('people.add', { name: profil });
    expect((await week()).self?.name).toBe(profil);
    await app.call('people.setMe', { id: claire });
    const w = await week();
    expect(w.self).toEqual({ id: claire, name: 'Claire' });
    expect(w.person).toEqual({ id: claire, name: 'Claire' });
    await app.call('timesheets.set', { projectId: alpha, entries: [{ itemId: a.id, day: MON, quantity: 1 }] });
    expect(entries().map((e) => e.person_id)).toEqual([claire]);
    // « Moi » change pendant que la feuille de Claire est affichée : rien n'est écrit chez l'autre.
    await app.call('people.setMe', { id: paul });
    const r = await refused(app.call('timesheets.set', { projectId: alpha, expectedPersonId: claire, entries: [{ itemId: a.id, day: TUE, quantity: 1 }] }));
    expect(r.code).toBe('CONFLICT');
    expect(entries()).toHaveLength(1);
  });

  it('refus : type sans charge, élément d’un autre projet, élément inconnu, personne hors liste, date impossible, case en double — rien n’est écrit', async () => {
    const a = await action(alpha, 'Migration', { charge: 2 });
    const other = await action(beta, 'Ailleurs', { charge: 2 });
    const decision = await app.call('items.create', { projectId: alpha, typeKey: 'decision', title: 'Choisir', fields: {} });
    const cell = (itemId: string, day = MON, quantity: number | null = 1) => ({ itemId, day, quantity });
    expect(await refused(setFor(claire, [cell(a.id), cell(decision.id)]))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne porte pas de charge') });
    // Élément d'un autre projet et élément inconnu : le même refus, mot pour mot.
    const elsewhere = await refused(setFor(claire, [cell(other.id)]));
    const unknown = await refused(setFor(claire, [cell('inconnu')]));
    expect(elsewhere).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_ITEM });
    expect(unknown).toMatchObject({ code: elsewhere.code, message: elsewhere.message });
    expect(await refused(setFor('personne-inconnue', [cell(a.id)]))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('liste des personnes') });
    expect(await refused(setFor(claire, [cell(a.id, '2026-02-30')]))).toMatchObject({ code: 'VALIDATION' });
    expect(await refused(setFor(claire, [cell(a.id, '1999-12-31')]))).toMatchObject({ code: 'VALIDATION' });
    expect(await refused(setFor(claire, [cell(a.id, MON, -1)]))).toMatchObject({ code: 'VALIDATION' });
    expect(await refused(setFor(claire, [cell(a.id), cell(a.id, MON, 2)]))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('deux fois') });
    expect(await refused(week(claire, '2026-13-01'))).toMatchObject({ code: 'VALIDATION' });
    expect(await refused(summary('projet-inconnu'))).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_PROJECT });
    expect(entries()).toEqual([]);
  });

  it('R-a (D-264, question 9 « Autorisé ») : temps nouveau accepté sur un élément terminé et sur un annulé ; la grille les rend sans temps ; une ligne au Journal par enregistrement ; charge et tableau suivent la règle', async () => {
    const done = await action(alpha, 'Migration', { responsable: 'Claire', charge: 10, echeance: '2026-11-27' });
    const cancelled = await action(alpha, 'Recette', { responsable: 'Claire', charge: 10, echeance: '2026-11-27' });
    // Échéance à venir, calculée sur l'horloge : une échéance écrite en dur devient passée et la charge ne tombe plus dans le graphique
    // (rouge à partir du 2026-11-30 ; rectifié par l'orchestrateur à l'intégration, D-274).
    const soon = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
    const open = await action(alpha, 'Bilan', { responsable: 'Claire', charge: 1, echeance: soon });
    let item = await app.call('items.get', { id: done.id });
    item = await app.call('items.transition', { id: done.id, rev: item.rev, to: 'en_cours' });
    await app.call('items.transition', { id: done.id, rev: item.rev, to: 'terminee' });
    item = await app.call('items.get', { id: cancelled.id });
    await app.call('items.transition', { id: cancelled.id, rev: item.rev, to: 'annulee' });
    // La grille rend les deux éléments fermés même sans aucun temps (l'écran les range dans un groupe replié).
    expect((await week(claire)).rows.map((r) => [r.title, r.status, r.cells.length])).toEqual([
      ['Migration', 'done', 0],
      ['Recette', 'cancelled', 0],
      ['Bilan', 'open', 0],
    ]);
    const lines = () => db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'timesheets.entries_set'")!.n;
    const before = lines();
    // Temps nouveaux : sur le terminé (Claire, deux jours), sur l'annulé (Paul) — acceptés ; une ligne au Journal par enregistrement.
    expect(await setFor(claire, [{ itemId: done.id, day: MON, quantity: 2 }, { itemId: done.id, day: TUE, quantity: 1 }, { itemId: open.id, day: TUE, quantity: 0.5 }])).toEqual({ written: 3, removed: 0 });
    expect(await setFor(paul, [{ itemId: cancelled.id, day: MON, quantity: 3 }])).toEqual({ written: 1, removed: 0 });
    expect(lines()).toBe(before + 2);
    expect(entries().map((e) => [e.item_id, e.person_id, e.day, e.quantity])).toEqual(
      [[done.id, claire, MON, 2], [done.id, claire, TUE, 1], [cancelled.id, paul, MON, 3], [open.id, claire, TUE, 0.5]].sort((a, b) => (a[0]! < b[0]! ? -1 : a[0]! > b[0]! ? 1 : 0)),
    );
    // Tableau : le terminé compte au prévu (10) et au réalisé (3), reste nul ; l'annulé garde sa ligne et son prévu, retiré du total,
    // ses 3 j restent au réalisé ; ni reste ni écart.
    const s = await summary();
    expect(s.rows.find((r) => r.itemId === done.id)).toMatchObject({ status: 'done', planned: 10, plannedCounted: true, actual: 3, remaining: 0 });
    expect(s.rows.find((r) => r.itemId === cancelled.id)).toMatchObject({ status: 'cancelled', planned: 10, plannedCounted: false, actual: 3, remaining: null, variance: null });
    expect(s.totals).toMatchObject({ planned: 11, actual: 6.5, remaining: 0.5 });
    // Charge (onglet « Charge ») après la saisie : ni le terminé ni l'annulé ; seul le reste de « Bilan » (1 − 0,5).
    const w = await app.call('finance.workload', { projectId: alpha });
    expect(w.resources.map((r) => [r.resource, r.total])).toEqual([['Claire', 0.5]]);
    expect(w.resources.flatMap((r) => r.cells.flatMap((c) => c.contributions.map((x) => x.itemId)))).toEqual([open.id]);
    // Corriger ou retirer un temps reste permis.
    expect(await setFor(claire, [{ itemId: done.id, day: MON, quantity: 1.5 }])).toEqual({ written: 1, removed: 0 });
    expect(await setFor(paul, [{ itemId: cancelled.id, day: MON, quantity: 0 }])).toEqual({ written: 0, removed: 1 });
  });

  it('projet à la corbeille : aucune saisie ; méthode sans charge : onglet non configuré, saisie refusée', async () => {
    const a = await action(alpha, 'Migration', { charge: 2 });
    const p = await app.call('projects.get', { id: alpha });
    await app.call('projects.delete', { id: alpha, rev: p.project.rev });
    expect(await refused(setFor(claire, [{ itemId: a.id, day: MON, quantity: 1 }]))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refused(app.call('timesheets.setRemaining', { projectId: alpha, itemId: a.id, remaining: 1 }))).toMatchObject({ code: 'FORBIDDEN' });
    // Un projet à la corbeille ne se lit plus par la feuille de temps : le même refus qu'un projet inconnu.
    expect(await refused(week(claire))).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_PROJECT });
    expect(entries()).toEqual([]);
    // La 1.16.0 est la dernière version fournie sans réglage de charge (D-674).
    const plain = (await app.call('projects.create', { name: 'Sans charge', methodKey: 'builtin.simple', methodVersion: '1.16.0' })).id;
    const b = await app.call('items.create', { projectId: plain, typeKey: 'action', title: 'Faire', fields: {} });
    expect(await app.call('timesheets.week', { projectId: plain, weekOf: MON })).toMatchObject({ configured: false, unit: null, rows: [] });
    expect(await summary(plain)).toMatchObject({ configured: false, rows: [] });
    expect(await refused(setFor(claire, [{ itemId: b.id, day: MON, quantity: 1 }], plain))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne configure pas la charge') });
  });

  it('jour de fermeture de l’équipe : le temps est permis, et la phrase le signale (jours de travail lus par `workcal.get`)', async () => {
    const a = await action(alpha, 'Migration', { charge: 2 });
    await app.call('workcal.setTeam', { rhythm: null, closed: [{ from: WED, to: WED, part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });
    expect(await setFor(claire, [{ itemId: a.id, day: WED, quantity: 1 }, { itemId: a.id, day: TUE, quantity: 1 }])).toEqual({ written: 2, removed: 0 });
    const calendar = calendarFor('Claire', calendarsOf(await app.call('workcal.get'))).calendar;
    expect(nonWorkedText(calendar, WED, 'Claire')).toContain('mercredi 18 novembre n’est pas un jour travaillé de Claire');
    expect(nonWorkedText(calendar, TUE, 'Claire')).toBeNull();
    expect((await week(claire)).rows[0]!.cells).toEqual([{ day: TUE, quantity: 1 }, { day: WED, quantity: 1 }]);
  });
});

describe('BAO-4 : prévu, réalisé, reste à faire', () => {
  it('tableau juste : prévu de l’élément, réalisé cumulé, reste calculé, écart ; réalisé par personne sans classement', async () => {
    const a = await action(alpha, 'Migration', { responsable: 'Claire', charge: 10 });
    const b = await action(alpha, 'Recette', { charge: 2 });
    const c = await action(alpha, 'Sans prévu');
    await setFor(paul, [{ itemId: a.id, day: MON, quantity: 3 }, { itemId: c.id, day: MON, quantity: 0.5 }]);
    await setFor(claire, [{ itemId: a.id, day: MON, quantity: 1 }, { itemId: b.id, day: TUE, quantity: 3 }]);
    const s = await summary();
    expect(s).toMatchObject({ configured: true, unit: 'j', otherUnitEntries: 0 });
    expect(s.rows.map((r) => [r.title, r.planned, r.actual, r.remaining, r.remainingSource, r.variance])).toEqual([
      ['Migration', 10, 4, 6, 'computed', 0],
      ['Recette', 2, 3, 0, 'computed', 1],
      ['Sans prévu', null, 0.5, null, 'none', null],
    ]);
    expect(s.totals).toEqual({ planned: 12, actual: 7.5, remaining: 6, variance: 1 });
    // Par personne : trié par nom, jamais par quantité (Paul a plus de temps que Claire sur « Migration »).
    expect(s.rows[0]!.byPerson).toEqual([
      { personId: claire, name: 'Claire', actual: 1, planned: 10 },
      { personId: paul, name: 'Paul', actual: 3 },
    ]);
  });

  it('réestimer le reste à faire : la valeur passe avant le calcul, sa source est dite ; la retirer rend le calcul ; élément terminé : refusé', async () => {
    const a = await action(alpha, 'Migration', { charge: 10 });
    await setFor(claire, [{ itemId: a.id, day: MON, quantity: 4 }]);
    const s = await app.call('timesheets.setRemaining', { projectId: alpha, itemId: a.id, remaining: 9 });
    expect(s.rows[0]).toMatchObject({ remaining: 9, remainingSource: 'reestimated', variance: 3, canReestimate: true });
    expect(s.rows[0]!.estimate).toMatchObject({ remaining: 9, estimatedBy: expect.any(String) });
    expect((await app.call('timesheets.setRemaining', { projectId: alpha, itemId: a.id, remaining: null })).rows[0]).toMatchObject({ remaining: 6, remainingSource: 'computed', estimate: null });
    expect(db().all('SELECT * FROM timesheets_remaining')).toEqual([]);
    // Élément terminé : reste nul, aucune réestimation.
    await app.call('timesheets.setRemaining', { projectId: alpha, itemId: a.id, remaining: 2 });
    let item = await app.call('items.get', { id: a.id });
    item = await app.call('items.transition', { id: a.id, rev: item.rev, to: 'en_cours' });
    item = await app.call('items.transition', { id: a.id, rev: item.rev, to: 'terminee' });
    expect(await rowOf(a.id)).toMatchObject({ status: 'done', remaining: 0, remainingSource: 'done', variance: -6, canReestimate: false });
    expect(await refused(app.call('timesheets.setRemaining', { projectId: alpha, itemId: a.id, remaining: 3 }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('terminé') });
    expect(await refused(app.call('timesheets.setRemaining', { projectId: alpha, itemId: 'inconnu', remaining: 3 }))).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_ITEM });
  });

  it('élément à la corbeille : ses temps ne comptent plus, ne sont pas effacés, et reviennent à la restauration', async () => {
    const a = await action(alpha, 'Migration', { charge: 10 });
    await setFor(claire, [{ itemId: a.id, day: MON, quantity: 4 }]);
    const deleted = await app.call('items.delete', { id: a.id, rev: a.rev });
    expect((await summary()).rows).toEqual([]);
    expect((await summary()).totals.actual).toBe(0);
    expect((await week(claire)).rows).toEqual([]);
    expect(entries()).toHaveLength(1);
    // Saisir sur un élément supprimé : le même refus qu'un élément inconnu.
    expect(await refused(setFor(claire, [{ itemId: a.id, day: TUE, quantity: 1 }]))).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_ITEM });
    await app.call('items.restore', { id: a.id, rev: deleted.rev });
    expect(await rowOf(a.id)).toMatchObject({ actual: 4, remaining: 6 });
  });

  it('personne retirée de la liste : ses temps restent comptés, sans nom ; le responsable peut les effacer (jamais ceux d’une personne de la liste)', async () => {
    const a = await action(alpha, 'Migration', { charge: 10 });
    await setFor(claire, [{ itemId: a.id, day: MON, quantity: 4 }]);
    await setFor(paul, [{ itemId: a.id, day: MON, quantity: 1 }]);
    await app.call('people.remove', { id: claire });
    const s = await summary();
    expect(s.rows[0]).toMatchObject({ actual: 5 });
    expect(s.rows[0]!.byPerson).toEqual([
      { personId: paul, name: 'Paul', actual: 1 },
      { personId: claire, name: null, actual: 4 },
    ]);
    expect(s.removedPeople).toEqual([{ personId: claire, entries: 1 }]);
    expect(JSON.stringify(s)).not.toContain('Claire');
    expect(await refused(app.call('timesheets.erasePerson', { projectId: alpha, personId: paul }))).toMatchObject({ code: 'VALIDATION' });
    const after = await app.call('timesheets.erasePerson', { projectId: alpha, personId: claire });
    expect(after.rows[0]).toMatchObject({ actual: 1 });
    expect(after.removedPeople).toEqual([]);
    expect(entries().map((e) => e.person_id)).toEqual([paul]);
  });

  it('fusion de deux personnes : par le port du module, les temps suivent la personne gardée (même jour : additionnés)', async () => {
    const a = await action(alpha, 'Migration', { charge: 10 });
    await setFor(claire, [{ itemId: a.id, day: MON, quantity: 4 }, { itemId: a.id, day: TUE, quantity: 1 }]);
    await setFor(paul, [{ itemId: a.id, day: MON, quantity: 1 }]);
    const session = app.requireSession();
    const port = session.service<TimesheetsPeoplePort>(TIMESHEETS_PEOPLE_SERVICE, () => {
      throw new Error('Le port des temps passés n’est pas inscrit.');
    });
    expect(session.tx(() => port.personMerged(claire, paul))).toBe(2);
    expect(entries().map((e) => [e.person_id, e.day, e.quantity])).toEqual([[paul, MON, 5], [paul, TUE, 1]]);
    expect((await rowOf(a.id)).byPerson).toEqual([{ personId: paul, name: 'Paul', actual: 6 }]);
  });

  it('unité : un temps gardé dans une autre unité (méthode migrée) n’est ni compté ni converti, et c’est dit', async () => {
    const a = await action(alpha, 'Migration', { charge: 10 });
    await setFor(claire, [{ itemId: a.id, day: MON, quantity: 4 }, { itemId: a.id, day: TUE, quantity: 8 }]);
    await app.call('timesheets.setRemaining', { projectId: alpha, itemId: a.id, remaining: 3 });
    // État d'après une migration de méthode vers une autre unité : le temps du mardi et la réestimation datent de l'ancienne unité.
    db().run("UPDATE timesheets_entries SET unit = 'h' WHERE day = ?", TUE);
    db().run("UPDATE timesheets_remaining SET unit = 'h'");
    const s = await summary();
    expect(s.rows[0]).toMatchObject({ actual: 4, remaining: 6, remainingSource: 'computed', otherUnitEntries: 1 });
    expect(s).toMatchObject({ otherUnitEntries: 1, otherUnitEstimates: 1 });
    const w = await week(claire);
    expect(w.rows[0]!.cells).toEqual([{ day: MON, quantity: 4 }]);
    expect(w.otherUnitEntries).toBe(1);
    // Une nouvelle saisie de la case l'écrit dans l'unité de la méthode.
    await setFor(claire, [{ itemId: a.id, day: TUE, quantity: 1 }]);
    expect(entries().map((e) => [e.day, e.quantity, e.unit])).toEqual([[MON, 4, 'j'], [TUE, 1, 'j']]);
  });

  it('purge d’un projet : ses temps et ses réestimations, eux seuls, dans la transaction de l’appelant', async () => {
    const a = await action(alpha, 'Migration', { charge: 10 });
    const b = await action(beta, 'Ailleurs', { charge: 2 });
    await setFor(claire, [{ itemId: a.id, day: MON, quantity: 4 }]);
    await setFor(claire, [{ itemId: b.id, day: MON, quantity: 1 }], beta);
    await app.call('timesheets.setRemaining', { projectId: alpha, itemId: a.id, remaining: 3 });
    const session = app.requireSession();
    const service = new TimesheetsService(session);
    expect(() =>
      session.tx(() => {
        service.purgeProject(alpha);
        throw new Error('annulée');
      }),
    ).toThrow('annulée');
    expect(entries()).toHaveLength(2);
    expect(session.tx(() => service.purgeProject(alpha))).toBe(2);
    expect(entries().map((e) => e.item_id)).toEqual([b.id]);
    expect(db().all('SELECT * FROM timesheets_remaining')).toEqual([]);
  });
});

describe('BAO-4 : Journal et tables propres au poste', () => {
  it('Journal : une ligne par enregistrement, qui a saisi et pour qui — ni jour, ni quantité, ni élément ; jamais une ligne par case', async () => {
    const a = await action(alpha, 'Migration secrète', { charge: 10 });
    const before = db().get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    await setFor(claire, [{ itemId: a.id, day: MON, quantity: 7.25 }, { itemId: a.id, day: TUE, quantity: 3.75 }, { itemId: a.id, day: WED, quantity: 1.25 }]);
    const events = db().all<{ entity_kind: string; entity_id: string; action: string; project_id: string; changes: string; data: string }>('SELECT * FROM events ORDER BY seq').slice(before);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ entity_kind: 'timesheet', action: 'timesheets.entries_set', project_id: alpha, changes: '[]' });
    expect(JSON.parse(events[0]!.data)).toEqual({ summary: 'Temps passés de Claire saisis' });
    // Heure d'inscription écartée : « 10:30:33.751Z » contient « 3.75 » (rouge selon l'heure du passage, PR 98).
    const { at: _at, ...withoutTime } = events[0] as Record<string, unknown>;
    const text = JSON.stringify(withoutTime);
    for (const secret of ['7.25', '7,25', '3.75', '1.25', MON, TUE, WED, a.id, 'Migration secrète']) expect(text, secret).not.toContain(secret);
    // Rien de changé : aucune ligne de plus.
    await setFor(claire, [{ itemId: a.id, day: MON, quantity: 7.25 }]);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(before + 1);
    // La réestimation désigne l'élément, sans son titre ni une personne.
    await app.call('timesheets.setRemaining', { projectId: alpha, itemId: a.id, remaining: 2 });
    const last = db().all<{ entity_kind: string; entity_id: string; data: string }>('SELECT * FROM events ORDER BY seq').at(-1)!;
    expect(last).toMatchObject({ entity_kind: 'timesheet_remaining', entity_id: a.id });
    expect(last.data).not.toContain('Migration secrète');
  });

  it('R-d : jour du serveur rendu par le tableau ; élément à replanifier ; la date choisie passe par `items.update` (opération ordinaire, captée), aucune écriture du module', async () => {
    const late = await action(alpha, 'Migration', { responsable: 'Claire', charge: 10, debut: '2020-01-06', echeance: '2020-01-17' });
    await setFor(claire, [{ itemId: late.id, day: MON, quantity: 4 }]);
    // Relecture m8 : horloge fixée (seule `Date` est simulée) — jeudi 8 octobre 2026, 10 h, heure du poste : l'essai ne casse pas à minuit.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 8, 10, 0, 0) });
    const s = await summary();
    expect(s.asOf).toBe('2026-10-08');
    const def = (await app.call('projects.get', { id: alpha })).method.definition;
    const workload = resolveFinanceConfig(def).config!.workload!;
    const candidates = async () => {
      const rows = (await summary()).rows;
      const items = await app.call('items.list', { projectId: alpha });
      return rows.map((r) => ({ ...r, ...itemDates(def, workload, items.find((i) => i.id === r.itemId)!) }));
    };
    expect(lateItems(await candidates(), s.asOf).map((r) => [r.ref, r.remaining])).toEqual([[late.ref, 6]]);
    // L'onglet « Charge » renvoie à la section « À replanifier ».
    expect((await app.call('finance.workload', { projectId: alpha })).explanations.join(' ')).toContain('Voir la rubrique « Temps », section « À replanifier ».');
    // La date validée : une modification ordinaire de l'élément (Journal d'un élément), pas une écriture du module.
    const item = await app.call('items.get', { id: late.id });
    await app.call('items.update', { id: late.id, rev: item.rev, fields: { echeance: '2031-03-14' } });
    expect(lateItems(await candidates(), s.asOf)).toEqual([]);
    // Relance D-264, R-c : cinq méthodes du visa, aucune écriture hors du module.
    expect(Object.keys(timesheetsParams).sort()).toEqual([
      'timesheets.approve',
      'timesheets.erasePerson',
      'timesheets.refuse',
      'timesheets.reviewSettings',
      'timesheets.set',
      'timesheets.setFor',
      'timesheets.setRemaining',
      'timesheets.setReviewSettings',
      'timesheets.summary',
      'timesheets.unapprove',
      'timesheets.week',
    ]);
    expect(db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'item' AND action = 'updated' AND entity_id = ?", late.id)!.n).toBe(1);
  });

  it('tables propres au poste : classées « station » dans le fichier d’un projet, aucune table non classée ; rien n’est capté ni rejoué', async () => {
    const { classes, unclassified } = classifyTables(BACKEND_MODULES, readSchema(db()));
    expect(classes.get('timesheets_entries')).toEqual({ kind: 'station' });
    expect(classes.get('timesheets_remaining')).toEqual({ kind: 'station' });
    // Relance D-264, R-c (m16) : réglage et visas, propres au poste comme les temps.
    expect(classes.get('timesheets_review_settings')).toEqual({ kind: 'station' });
    expect(classes.get('timesheets_visas')).toEqual({ kind: 'station' });
    expect(unclassified).toEqual([]);
    const module = BACKEND_MODULES.find((m) => m.id === 'timesheets')!;
    expect(module.replication).toMatchObject({ stationTables: ['timesheets_entries', 'timesheets_remaining', 'timesheets_review_settings', 'timesheets_visas'], stationEventKinds: ['timesheet', 'timesheet_remaining'] });
    expect(module.replication?.replicatedTables).toBeUndefined();
    expect(module.tableScopes).toBeUndefined();
    // Minimisation : colonnes des deux tables, aucune heure, aucun nom de personne ; depuis R-b (D-264, « Note facultative ») une note facultative.
    const columns = (t: string) => db().all<{ name: string }>(`SELECT name FROM pragma_table_info('${t}')`).map((c) => c.name);
    expect(columns('timesheets_entries')).toEqual(['project_id', 'item_id', 'person_id', 'day', 'quantity', 'unit', 'updated_at', 'updated_by', 'note']);
    expect(columns('timesheets_remaining')).toEqual(['item_id', 'project_id', 'remaining', 'unit', 'updated_at', 'updated_by']);
  });
});
