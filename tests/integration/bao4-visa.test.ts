/**
 * BAO-4 relance D-264, étape R-c (UC-18) — visa au choix par projet (D-264 question 3 : « laisser le choix et avoir les deux possibilité :
 * Pas de validation et visa » ; D-265 question 19 : « Oui, refus avec motif » ; question 20 : « Compté tout de suite (Recommandé) »).
 * - réglage par projet (mode, période), lu par tout lecteur du projet ; un compte qui ne lit pas le projet reçoit le refus d'un projet
 *   inconnu (m6) ; une ligne au Journal pour le changement de réglage seulement ;
 * - le **même droit** sert à lire les états et à viser (m6) : « Saisir les temps d'une autre personne » **et** « Viser les temps » ;
 * - **aucune ligne au Journal** pour un visa, un refus, leur retrait ou leur levée (B2) ;
 * - verrou d'une période visée, saisie tardive comprise (m15) ; refus avec motif, levé par une correction ; période ouverte ou vide non
 *   visable ; chevauchement refusé (m5) ; « dont N non visées » au seul responsable ;
 * - fusion, effacement d'une personne retirée, purge ; export anonymisé (R-c1).
 * Horloge fixée : mercredi 2 décembre 2026 (novembre et la semaine du 16 au 22 novembre sont finis ; décembre est en cours).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { TimesheetsService } from '../../src/backend/modules/timesheets/service';
import { ACCESS_PRESETS, buildRules } from '../../src/core/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { TimesheetReviewSettings } from '../../src/core/contracts/api/timesheets';
import { OWN_DECISION_VOID, TIMESHEETS_PEOPLE_SERVICE, UNKNOWN_PROJECT, type TimesheetsPeoplePort } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULES = buildRules(API_MODULE_PARAMS);
const WS = { kind: 'workspace' } as const;
const READ = { kind: 'nature', nature: 'read' } as const;
const WRITE_ITEMS = { kind: 'group', group: 'items', nature: 'write' } as const;
const NOV = { start: '2026-11-01', end: '2026-11-30' };
const OCT = { start: '2026-10-01', end: '2026-10-31' };
const DEC = { start: '2026-12-01', end: '2026-12-31' };
const cap = (method: string) => ({ grant: { kind: 'capability', method } as const, scope: WS });
/** Relance 8 (m3) : phrase du refus d'un visa de ses propres temps en équipe. */
const OWN = 'Vos propres temps sont visés par un autre responsable du projet.';
/** Relance 8 (m2) : rien de la validation des temps ni de la note n'entre dans une ligne de saisie (`timesheets.entries_set`). */
const LEAKS = ['approved', 'refused', 'to_review', 'visé', 'visa', 'Visa', 'refus', 'Refus', 'motif', 'note', 'Note', 'Zéphyr', 'à viser'];

let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 2, 10, 0, 0) });
});
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
  env = undefined;
});

const refused = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

async function team() {
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10 } });
  const a2 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Recette', fields: { responsable: 'Paul', charge: 4 } });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const preset = (key: string) => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
  const account = async (name: string, permissions: readonly AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions: [...permissions] });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    return acc.id;
  };
  const ids = {
    marc: admin.id,
    paul: await account('Paul', preset('responsable-projet')),
    claire: await account('Claire', preset('contributeur')),
    nina: await account('Nina', preset('contributeur')),
    olga: await account('Olga', preset('observateur')),
    // Sophie : Contributrice du seul projet Beta. Théo : lit le seul type « action » et écrit les éléments d'Alpha.
    sophie: await account('Sophie', preset('contributeur'), { kind: 'project', projectId: beta }),
    theo: await account('Théo', [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }, { grant: WRITE_ITEMS, scope: { kind: 'project', projectId: alpha } }]),
    // Victor : rôle sur mesure — toutes les lectures et le seul droit « Viser les temps » (`timesheets.approve`), rien d'autre.
    victor: await account('Victor', [{ grant: READ, scope: WS }, { grant: { kind: 'capability', method: 'timesheets.approve' }, scope: WS }]),
    // Rémi : rôle sur mesure — toutes les lectures et « Saisir les temps d'une autre personne » seul, sans « Viser les temps ».
    remi: await account('Rémi', [{ grant: READ, scope: WS }, { grant: { kind: 'capability', method: 'timesheets.setFor' }, scope: WS }]),
    // Relance 8 (m1) — Zoé : « Saisir les temps d'une autre personne » et « Viser les temps », mais elle ne lit que le type « action ».
    zoe: await account('Zoé', [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }, cap('timesheets.setFor'), cap('timesheets.approve')]),
    // Relance 8 (m4) — Ugo : viseur sans « refuser » ; Yann : viseur sans « retirer ».
    ugo: await account('Ugo', [{ grant: READ, scope: WS }, cap('timesheets.setFor'), cap('timesheets.approve'), cap('timesheets.unapprove')]),
    yann: await account('Yann', [{ grant: READ, scope: WS }, cap('timesheets.setFor'), cap('timesheets.approve'), cap('timesheets.refuse')]),
  };
  let people = (await a.call('people.list')).people;
  for (const name of ['Marc', 'Paul', 'Claire', 'Nina', 'Olga', 'Sophie', 'Théo', 'Victor', 'Hugo']) people = (await a.call('people.add', { name })).people;
  const person = (name: string) => people.find((p) => p.name === name)!.id;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const denials = () => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'`)!.n;
  const settings = (projectId = alpha) => a.call('timesheets.reviewSettings', { projectId });
  const rowOf = (s: TimesheetReviewSettings, name: string, period: { start: string; end: string }) => s.periods?.find((r) => r.personId === person(name) && r.start === period.start && r.end === period.end);
  const visas = () => a.requireSession().db.all<{ person_id: string; period_start: string; period_end: string; state: string; reason: string | null }>('SELECT person_id, period_start, period_end, state, reason FROM timesheets_visas ORDER BY person_id, period_start');
  const reviewEvents = () => a.requireSession().db.all<{ action: string; data: string | null }>("SELECT action, data FROM events WHERE action LIKE 'timesheets.%' AND action NOT IN ('timesheets.entries_set', 'timesheets.remaining_set', 'timesheets.person_erased')");
  const entriesSet = () => a.requireSession().db.all<{ data: string | null; changes: string | null }>("SELECT data, changes FROM events WHERE action = 'timesheets.entries_set'");
  return { a, alpha, beta, a1, a2, ids, person, as, denials, settings, rowOf, visas, reviewEvents, entriesSet };
}
type Team = Awaited<ReturnType<typeof team>>;

/** Claire saisit 2 j le 16 et 1 j le 18 novembre sur « Migration » ; Paul passe le projet en visa mensuel. */
async function monthly(w: Team) {
  await w.as(w.ids.claire);
  await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: '2026-11-16', quantity: 2 }, { itemId: w.a1.id, day: '2026-11-18', quantity: 1 }] });
  await w.as(w.ids.paul);
  await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'visa', period: 'month' });
}

describe('R-c : catalogue', () => {
  it('`reviewSettings` toujours permise avec contrôle de l’appelant ; quatre écritures du groupe « Budget et charge », portée : le projet ; préréglages', () => {
    expect(RULES.get('timesheets.reviewSettings')).toMatchObject({ status: 'always', nature: 'read', group: 'finance', callerChecked: true });
    for (const m of ['timesheets.setReviewSettings', 'timesheets.approve', 'timesheets.unapprove', 'timesheets.refuse']) {
      expect(RULES.get(m), m).toMatchObject({ status: 'precise', nature: 'write', group: 'finance', target: { kind: 'project', param: 'projectId' } });
    }
  });
});

describe('R-c : mode « Pas de validation » (défaut)', () => {
  it('rien ne change : réglage par défaut, aucun état, aucun « dont N non visées », visa refusé', async () => {
    const w = await team();
    await w.as(w.ids.claire);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: '2026-11-16', quantity: 2 }] });
    expect(await w.settings()).toMatchObject({ projectId: w.alpha, mode: 'none', period: 'week', canReview: false });
    await w.as(w.ids.paul);
    const s = await w.settings();
    expect(s).toMatchObject({ mode: 'none', canReview: true });
    expect(s.periods).toBeUndefined();
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).notReviewed).toBeUndefined();
    expect((await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: '2026-11-16', personId: w.person('Claire') })).review).toBeUndefined();
    expect(await refused(w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV }))).toMatchObject({ code: 'VALIDATION' });
    expect(w.visas()).toEqual([]);
  }, 120_000);
});

describe('R-c : réglage, lecture et droits', () => {
  it('le réglage : écrit par le responsable (une ligne au Journal, sans nom de personne), lu par tout lecteur du projet ; refusé à une Contributrice', async () => {
    const w = await team();
    await w.as(w.ids.claire);
    expect(await refused(w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'visa', period: 'month' }))).toMatchObject({ code: 'FORBIDDEN' });
    await w.as(w.ids.paul);
    expect(await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'visa', period: 'month' })).toMatchObject({ mode: 'visa', period: 'month' });
    // Même réglage : rien de plus au Journal.
    await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'visa', period: 'month' });
    expect(w.reviewEvents().map((e) => [e.action, JSON.parse(e.data!).summary])).toEqual([['timesheets.review_set', 'Validation des temps : réglage changé (visa du chef de projet, période mensuelle)']]);
    for (const reader of [w.ids.olga, w.ids.claire, w.ids.theo]) {
      await w.as(reader);
      const before = w.denials();
      const s = await w.settings();
      expect(s, reader).toMatchObject({ mode: 'visa', period: 'month', canReview: false });
      expect(s.periods, reader).toBeUndefined();
      expect(w.denials(), reader).toBe(before);
    }
  }, 120_000);

  it('un compte limité à un autre projet ne lit rien du réglage : même refus qu’un projet inconnu, sans refus inscrit (m6)', async () => {
    const w = await team();
    await w.as(w.ids.paul);
    await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'visa', period: 'month' });
    await w.as(w.ids.sophie);
    const before = w.denials();
    const other = await refused(w.settings(w.alpha));
    const unknown = await refused(w.settings('p-inconnu'));
    expect(other).toEqual(unknown);
    expect(other).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_PROJECT });
    expect(w.denials()).toBe(before);
    // Son propre projet : lu.
    expect(await w.settings(w.beta)).toMatchObject({ mode: 'none' });
    // Une écriture sur Alpha : refusée par le contrôle d'accès, comme pour toute écriture hors de son projet.
    expect(await refused(w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV }))).toMatchObject({ code: 'FORBIDDEN' });
  }, 120_000);

  it('le même droit lit les états et vise (m6) : la personne, son responsable, une Observatrice, et un rôle sur mesure qui n’a que « Viser les temps »', async () => {
    const w = await team();
    await monthly(w);
    // Responsable : il lit l'état « à viser » de Claire et le « dont N non visés ».
    const s = await w.settings();
    expect(s.canReview).toBe(true);
    expect(w.rowOf(s, 'Claire', NOV)).toMatchObject({ name: 'Claire', state: 'to_review', quantity: 3, entries: 2 });
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).notReviewed).toBe(3);
    // La personne : ni états, ni « dont N » ; elle ne vise pas ses temps (droit refusé par le contrôle d'accès).
    await w.as(w.ids.claire);
    expect((await w.settings()).periods).toBeUndefined();
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).notReviewed).toBeUndefined();
    expect(await refused(w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV }))).toMatchObject({ code: 'FORBIDDEN' });
    // L'Observatrice : mode et période, aucun état par personne, aucun « dont N ».
    await w.as(w.ids.olga);
    const o = await w.settings();
    expect(o).toMatchObject({ mode: 'visa', period: 'month', canReview: false });
    expect(JSON.stringify(o)).not.toContain(w.person('Claire'));
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).notReviewed).toBeUndefined();
    // Victor : « Viser les temps » seul, sans « Saisir les temps d'une autre personne » — il ne lit aucun état et ne vise rien.
    await w.as(w.ids.victor);
    expect((await w.settings()).canReview).toBe(false);
    expect((await w.settings()).periods).toBeUndefined();
    expect(await refused(w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refused(w.a.call('timesheets.refuse', { projectId: w.alpha, personId: w.person('Claire'), ...NOV, reason: 'Non' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(w.visas()).toEqual([]);
    // Rémi : « Saisir les temps d'une autre personne » sans « Viser les temps » — il gère les temps, ne lit aucun état, ne vise rien.
    await w.as(w.ids.remi);
    expect(await w.settings()).toMatchObject({ canManage: true, canReview: false });
    expect((await w.settings()).periods).toBeUndefined();
    expect(await refused(w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV }))).toMatchObject({ code: 'FORBIDDEN' });
  }, 120_000);
});

describe('Relance 8 : viseur, visa de ses propres temps, gestes par droit', () => {
  it('m1 : « Saisir les temps d’une autre personne » et « Viser les temps », mais une lecture partielle des éléments — ni visa, ni état, ni motif, aucun geste', async () => {
    const w = await team();
    await monthly(w);
    const claire = w.person('Claire');
    // Un élément qu'elle ne lit pas : une décision.
    await w.a.call('items.create', { projectId: w.alpha, typeKey: 'decision', title: 'Choisir', fields: {} });
    await w.a.call('timesheets.refuse', { projectId: w.alpha, personId: claire, ...NOV, reason: 'Motif de Zéphyrin' });
    await w.as(w.ids.zoe);
    const before = w.denials();
    const s = await w.settings();
    expect(s).toMatchObject({ mode: 'visa', canManage: true, canReview: false, gestures: { approve: false, refuse: false, unapprove: false } });
    expect(s.periods).toBeUndefined();
    // Elle lit la feuille de Claire (elle gère les temps), sans le motif du refus.
    const wk = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: '2026-11-16', personId: claire });
    expect(wk.review!.refusals).toEqual([]);
    expect(JSON.stringify([s, wk])).not.toContain('Zéphyrin');
    expect(w.denials()).toBe(before);
    for (const call of [
      w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, ...NOV }),
      w.a.call('timesheets.unapprove', { projectId: w.alpha, personId: claire, ...NOV }),
    ]) {
      expect(await refused(call)).toMatchObject({ code: 'FORBIDDEN' });
    }
    expect(w.visas()).toEqual([{ person_id: claire, period_start: NOV.start, period_end: NOV.end, state: 'refused', reason: 'Motif de Zéphyrin' }]);
  }, 120_000);

  it('m3 : en équipe, un responsable ne vise, ne refuse ni ne retire rien sur ses propres temps (phrase dite) ; la période reste « à viser » ; un autre responsable la vise', async () => {
    const w = await team();
    await monthly(w);
    const paul = w.person('Paul');
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: '2026-11-10', quantity: 2 }] });
    const before = w.denials();
    const s = await w.settings();
    expect(w.rowOf(s, 'Paul', NOV)).toMatchObject({ state: 'to_review', own: true });
    expect(w.rowOf(s, 'Claire', NOV)!.own).toBeUndefined();
    for (const call of [
      w.a.call('timesheets.approve', { projectId: w.alpha, personId: paul, ...NOV }),
      w.a.call('timesheets.refuse', { projectId: w.alpha, personId: paul, ...NOV, reason: 'Non' }),
    ]) {
      expect(await refused(call)).toEqual(expect.objectContaining({ code: 'FORBIDDEN', message: OWN }));
    }
    expect(w.visas()).toEqual([]);
    expect(w.rowOf(await w.settings(), 'Paul', NOV)).toMatchObject({ state: 'to_review' });
    expect(w.denials()).toBe(before);
    // Marc (Administrateur) vise les temps de Paul ; Paul ne retire pas ce visa.
    await w.as(w.ids.marc);
    expect(w.rowOf(await w.settings(), 'Paul', NOV)!.own).toBeUndefined();
    expect(w.rowOf(await w.a.call('timesheets.approve', { projectId: w.alpha, personId: paul, ...NOV }), 'Paul', NOV)).toMatchObject({ state: 'approved', decidedBy: 'Marc' });
    await w.as(w.ids.paul);
    expect(await refused(w.a.call('timesheets.unapprove', { projectId: w.alpha, personId: paul, ...NOV }))).toEqual(expect.objectContaining({ code: 'FORBIDDEN', message: OWN }));
    expect(w.visas().map((v) => [v.person_id, v.state])).toEqual([[paul, 'approved']]);
    // Il vise toujours les temps de Claire.
    expect(w.rowOf(await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV }), 'Claire', NOV)).toMatchObject({ state: 'approved' });
  }, 120_000);

  it('m3 : seul (espace individuel), la personne du poste vise, refuse et retire sur ses propres temps', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Solo' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const item = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
    const me = a.requireSession().actor.name;
    const self = (await a.call('people.add', { name: me })).people.find((p) => p.name === me)!.id;
    await a.call('timesheets.set', { projectId: alpha, entries: [{ itemId: item.id, day: '2026-11-16', quantity: 2 }] });
    await a.call('timesheets.setReviewSettings', { projectId: alpha, mode: 'visa', period: 'month' });
    const s = await a.call('timesheets.reviewSettings', { projectId: alpha });
    expect(s.gestures).toEqual({ settings: true, approve: true, refuse: true, unapprove: true });
    const mine = (x: TimesheetReviewSettings) => x.periods!.find((r) => r.personId === self && r.start === NOV.start)!;
    expect(mine(s)).toMatchObject({ state: 'to_review' });
    expect(mine(s).own).toBeUndefined();
    expect(mine(await a.call('timesheets.refuse', { projectId: alpha, personId: self, ...NOV, reason: 'À reprendre' }))).toMatchObject({ state: 'refused' });
    expect(mine(await a.call('timesheets.approve', { projectId: alpha, personId: self, ...NOV }))).toMatchObject({ state: 'approved', decidedBy: me });
    expect(mine(await a.call('timesheets.unapprove', { projectId: alpha, personId: self, ...NOV }))).toMatchObject({ state: 'to_review' });
  }, 120_000);

  it('m4 : l’écran reçoit les gestes permis, un par un — « Saisir pour une autre personne » seul, « Viser » seul, viseur sans « refuser », viseur sans « retirer » ; aucun refus inscrit', async () => {
    const w = await team();
    await monthly(w);
    const claire = w.person('Claire');
    const expected: [string, string, Record<string, boolean>][] = [
      ['Paul', w.ids.paul, { settings: true, approve: true, refuse: true, unapprove: true }],
      ['Rémi', w.ids.remi, { settings: false, approve: false, refuse: false, unapprove: false }],
      ['Victor', w.ids.victor, { settings: false, approve: false, refuse: false, unapprove: false }],
      ['Ugo', w.ids.ugo, { settings: false, approve: true, refuse: false, unapprove: true }],
      ['Yann', w.ids.yann, { settings: false, approve: true, refuse: true, unapprove: false }],
      ['Olga', w.ids.olga, { settings: false, approve: false, refuse: false, unapprove: false }],
      ['Claire', w.ids.claire, { settings: false, approve: false, refuse: false, unapprove: false }],
    ];
    for (const [name, id, gestures] of expected) {
      await w.as(id);
      const before = w.denials();
      expect((await w.settings()).gestures, name).toEqual(gestures);
      expect(w.denials(), name).toBe(before);
    }
    // Rémi (« Saisir les temps d'une autre personne » seul) : le réglage lui est refusé par le contrôle d'accès s'il l'appelle quand même.
    await w.as(w.ids.remi);
    expect(await refused(w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'none', period: 'week' }))).toMatchObject({ code: 'FORBIDDEN' });
    // Ugo vise et retire, ne refuse pas ; Yann refuse, ne retire pas.
    await w.as(w.ids.ugo);
    expect(await refused(w.a.call('timesheets.refuse', { projectId: w.alpha, personId: claire, ...NOV, reason: 'Non' }))).toMatchObject({ code: 'FORBIDDEN' });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, ...NOV });
    await w.a.call('timesheets.unapprove', { projectId: w.alpha, personId: claire, ...NOV });
    await w.as(w.ids.yann);
    await w.a.call('timesheets.refuse', { projectId: w.alpha, personId: claire, ...NOV, reason: 'À revoir' });
    expect(await refused(w.a.call('timesheets.unapprove', { projectId: w.alpha, personId: claire, ...NOV }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(w.visas().map((v) => v.state)).toEqual(['refused']);
  }, 120_000);
});

describe('Relance 9 (C1) : en équipe, un visa de ses propres temps ne vaut jamais, quel que soit l’ordre des gestes', () => {
  const VOID = 'Un visa ou un refus posé par le compte de cette personne sur ses propres temps ne compte pas en équipe : la période reste à viser.';
  const author = (w: Team) =>
    w.a.requireSession().db.all<{ person_id: string; period_start: string; state: string; created_by: string; created_by_account_id: string | null }>(
      'SELECT person_id, period_start, state, created_by, created_by_account_id FROM timesheets_visas ORDER BY period_start',
    );
  /** Paul saisit 2 j le 10 novembre sur « Recette » (ses propres temps), projet en visa mensuel. */
  async function ownTimes(w: Team) {
    await monthly(w);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: '2026-11-10', quantity: 2 }] });
    return w.person('Paul');
  }
  /**
   * La sonde du relecteur : Paul délie son compte de la personne « Paul », décide sur novembre de « Paul », puis son compte est relié.
   * EQUIPE-DROITS 5a (D-274, réponse 10) : Paul ne se relie plus lui-même (refusé) ; c'est Marc (Administrateur) qui relie, puis la main revient à Paul.
   */
  async function probe(w: Team, paul: string, decision: 'approve' | 'refuse' = 'approve') {
    await w.as(w.ids.paul);
    await w.a.call('people.setAccount', { id: paul, accountId: null });
    if (decision === 'approve') await w.a.call('timesheets.approve', { projectId: w.alpha, personId: paul, ...NOV });
    else await w.a.call('timesheets.refuse', { projectId: w.alpha, personId: paul, ...NOV, reason: 'Motif posé par soi-même' });
    await relinkByMarc(w, paul);
  }
  /** Relier la personne « Paul » au compte de Paul : refusé à Paul (pas soi-même), fait par Marc ; main rendue à Paul. */
  async function relinkByMarc(w: Team, paul: string) {
    await expect(w.a.call('people.setAccount', { id: paul, accountId: w.ids.paul })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await w.as(w.ids.marc);
    await w.a.call('people.setAccount', { id: paul, accountId: w.ids.paul });
    await w.as(w.ids.paul);
  }
  const paulWeek = (w: Team, paul: string) => w.a.call('timesheets.week', { projectId: w.alpha, weekOf: '2026-11-09', personId: paul });

  it('la sonde (délier, viser, relier) : la période reste « à viser », sans verrou, comptée « non visée », et l’écran reçoit de quoi le dire ; un autre responsable la vise', async () => {
    const w = await team();
    const paul = await ownTimes(w);
    await probe(w, paul);
    // La ligne existe : elle garde son auteur (nom et compte).
    expect(author(w)).toEqual([{ person_id: paul, period_start: NOV.start, state: 'approved', created_by: 'Paul', created_by_account_id: w.ids.paul }]);
    // Paul : « à viser », `own`, aucune trace d'un visa qui vaudrait ; aucun jour verrouillé ; tout est « non visé ».
    const mine = w.rowOf(await w.settings(), 'Paul', NOV)!;
    expect(mine).toMatchObject({ state: 'to_review', own: true, voided: true, quantity: 2 });
    expect(mine.decidedAt).toBeUndefined();
    expect(mine.decidedBy).toBeUndefined();
    expect((await paulWeek(w, paul)).review).toMatchObject({ locks: [], refusals: [] });
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).notReviewed).toBe(5);
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: '2026-11-10', quantity: 3 }] })).toEqual({ written: 1, removed: 0 });
    // Il ne retire pas non plus cette ligne lui-même (m3, inchangé).
    expect(await refused(w.a.call('timesheets.unapprove', { projectId: w.alpha, personId: paul, ...NOV }))).toEqual(expect.objectContaining({ code: 'FORBIDDEN', message: OWN }));
    // Marc : même lecture (sans `own`), aucun verrou quand il saisit pour Paul, puis il vise : ce visa-là vaut.
    await w.as(w.ids.marc);
    const seen = w.rowOf(await w.settings(), 'Paul', NOV)!;
    expect(seen).toMatchObject({ state: 'to_review', voided: true });
    expect(seen.own).toBeUndefined();
    expect(seen.decidedBy).toBeUndefined();
    expect((await paulWeek(w, paul)).review!.locks).toEqual([]);
    expect(await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: paul, entries: [{ itemId: w.a2.id, day: '2026-11-11', quantity: 1 }] })).toEqual({ written: 1, removed: 0 });
    const approved = w.rowOf(await w.a.call('timesheets.approve', { projectId: w.alpha, personId: paul, ...NOV }), 'Paul', NOV)!;
    expect(approved).toMatchObject({ state: 'approved', decidedBy: 'Marc' });
    expect(approved.voided).toBeUndefined();
    expect(author(w)).toEqual([{ person_id: paul, period_start: NOV.start, state: 'approved', created_by: 'Marc', created_by_account_id: w.ids.marc }]);
    const locks = (await paulWeek(w, paul)).review!.locks;
    expect(locks.length).toBe(7);
    expect(new Set(locks.map((l) => l.approvedBy))).toEqual(new Set(['Marc']));
    await w.as(w.ids.paul);
    expect(await refused(w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: '2026-11-10', quantity: 1 }] }))).toMatchObject({ code: 'CONFLICT' });
    expect(VOID).toBe(OWN_DECISION_VOID);
  }, 120_000);

  it('autres ordres : un refus posé par soi-même ne vaut pas non plus ; un visa sans effet ne gêne ni le visa d’une autre période (chevauchement), ni son retrait par un autre responsable ; ancienne ligne sans compte d’auteur : reconnue par le nom', async () => {
    const w = await team();
    const paul = await ownTimes(w);
    await probe(w, paul, 'refuse');
    // Refus posé par soi-même : ni état « refusée », ni motif rendu, à personne.
    expect(w.rowOf(await w.settings(), 'Paul', NOV)).toMatchObject({ state: 'to_review', own: true, voided: true });
    expect(w.rowOf(await w.settings(), 'Paul', NOV)!.reason).toBeUndefined();
    expect((await paulWeek(w, paul)).review!.refusals).toEqual([]);
    await w.as(w.ids.marc);
    expect(JSON.stringify(await w.settings())).not.toContain('Motif posé par soi-même');
    // Marc retire la ligne sans effet (appel direct) : plus rien.
    await w.a.call('timesheets.unapprove', { projectId: w.alpha, personId: paul, ...NOV });
    expect(author(w)).toEqual([]);
    expect(w.rowOf(await w.settings(), 'Paul', NOV)!.voided).toBeUndefined();
    // Visa de novembre posé par Paul sur lui-même, puis réglage hebdomadaire : Marc vise la semaine du 9 — la ligne sans effet ne bloque pas.
    await probe(w, paul);
    await w.as(w.ids.marc);
    await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'visa', period: 'week' });
    const week = { start: '2026-11-09', end: '2026-11-15' };
    expect(w.rowOf(await w.settings(), 'Paul', week)).toMatchObject({ state: 'to_review', voided: true });
    expect(w.rowOf(await w.a.call('timesheets.approve', { projectId: w.alpha, personId: paul, ...week }), 'Paul', week)).toMatchObject({ state: 'approved', decidedBy: 'Marc' });
    expect(author(w)).toEqual([{ person_id: paul, period_start: week.start, state: 'approved', created_by: 'Marc', created_by_account_id: w.ids.marc }]);
    // Ancienne ligne (posée avant la colonne du compte d'auteur) : le nom de l'auteur, comparé à la personne liée, décide.
    const db = w.a.requireSession().db;
    db.run("UPDATE timesheets_visas SET created_by = 'Paul', created_by_account_id = NULL");
    expect(w.rowOf(await w.settings(), 'Paul', week)).toMatchObject({ state: 'to_review', voided: true });
    db.run("UPDATE timesheets_visas SET created_by = 'Marc'");
    expect(w.rowOf(await w.settings(), 'Paul', week)).toMatchObject({ state: 'approved', decidedBy: 'Marc' });
  }, 120_000);

  it('retour en espace individuel : le compte y est seul, le visa posé par lui-même vaut de nouveau (visée, verrou) ; rien n’a été retiré', async () => {
    const w = await team();
    const paul = await ownTimes(w);
    await probe(w, paul);
    expect(w.rowOf(await w.settings(), 'Paul', NOV)).toMatchObject({ state: 'to_review', voided: true });
    await w.as(w.ids.marc);
    await w.a.call('access.disableTeam', { reason: 'Essai du retour en espace individuel' });
    const row = w.rowOf(await w.settings(), 'Paul', NOV)!;
    expect(row).toMatchObject({ state: 'approved', decidedBy: 'Paul' });
    expect(row.voided).toBeUndefined();
    expect(row.own).toBeUndefined();
    expect((await paulWeek(w, paul)).review!.locks.length).toBe(7);
    expect(await refused(w.a.call('timesheets.setFor', { projectId: w.alpha, personId: paul, entries: [{ itemId: w.a2.id, day: '2026-11-10', quantity: 1 }] }))).toMatchObject({ code: 'CONFLICT' });
    expect(author(w).length).toBe(1);
  }, 120_000);

  it('m2 : Marc refuse, Paul (délié) vise à la place du refus, puis relie son compte : la période reste « à viser », sans verrou — l’auteur de la ligne remplacée est mis à jour', async () => {
    const w = await team();
    const paul = await ownTimes(w);
    await w.as(w.ids.marc);
    await w.a.call('timesheets.refuse', { projectId: w.alpha, personId: paul, ...NOV, reason: 'À reprendre' });
    expect(author(w)).toEqual([{ person_id: paul, period_start: NOV.start, state: 'refused', created_by: 'Marc', created_by_account_id: w.ids.marc }]);
    await w.as(w.ids.paul);
    await w.a.call('people.setAccount', { id: paul, accountId: null });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: paul, ...NOV });
    await relinkByMarc(w, paul);
    // Le visa a remplacé le refus de Marc : la ligne est de Paul (nom et compte), donc sans effet.
    expect(author(w)).toEqual([{ person_id: paul, period_start: NOV.start, state: 'approved', created_by: 'Paul', created_by_account_id: w.ids.paul }]);
    expect(w.rowOf(await w.settings(), 'Paul', NOV)).toMatchObject({ state: 'to_review', own: true, voided: true });
    expect((await paulWeek(w, paul)).review).toMatchObject({ locks: [], refusals: [] });
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: '2026-11-10', quantity: 3 }] })).toEqual({ written: 1, removed: 0 });
  }, 120_000);

  it('m3 : ancienne ligne (sans compte d’auteur) posée sous une autre écriture de la personne liée : sans effet ; sous le nom d’un tiers : vaut', async () => {
    const w = await team();
    const paul = await ownTimes(w);
    await w.as(w.ids.marc);
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: paul, ...NOV });
    const db = w.a.requireSession().db;
    db.run("INSERT INTO people_aliases (alias, person_id, position, confirmed_at, confirmed_by) VALUES ('P. Dubois', ?, 1, '2026-11-01T00:00:00.000Z', 'Marc')", paul);
    db.run("UPDATE timesheets_visas SET created_by = 'P. Dubois', created_by_account_id = NULL");
    expect(w.rowOf(await w.settings(), 'Paul', NOV)).toMatchObject({ state: 'to_review', voided: true });
    expect((await paulWeek(w, paul)).review!.locks).toEqual([]);
    db.run("UPDATE timesheets_visas SET created_by = 'Marc'");
    expect(w.rowOf(await w.settings(), 'Paul', NOV)).toMatchObject({ state: 'approved', decidedBy: 'Marc' });
    expect((await paulWeek(w, paul)).review!.locks.length).toBe(7);
  }, 120_000);

  it('une Observatrice ne voit rien de plus au Journal : la sonde et sa correction n’inscrivent aucun événement, aucun refus', async () => {
    const w = await team();
    const paul = await ownTimes(w);
    // Tous les événements en base, par action — sauf le choix du compte sur le poste, que l'essai lui-même provoque en changeant de compte.
    const events = () => w.a.requireSession().db.all<{ action: string; n: number }>("SELECT action, COUNT(*) AS n FROM events WHERE action <> 'access.account_selected' GROUP BY action ORDER BY action");
    const journal = async () => {
      await w.as(w.ids.olga);
      const out = JSON.stringify([await w.a.call('history.list', { projectId: w.alpha }), await w.a.call('history.list', {})]);
      await w.as(w.ids.paul);
      return out;
    };
    const before = { journal: await journal(), events: events(), denials: w.denials() };
    await probe(w, paul);
    await w.settings();
    await paulWeek(w, paul);
    await w.as(w.ids.marc);
    await w.settings();
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: paul, ...NOV });
    expect({ journal: await journal(), events: events(), denials: w.denials() }).toEqual(before);
    // Elle ne lit toujours ni état ni ligne de personne.
    await w.as(w.ids.olga);
    const s = await w.settings();
    expect(s.periods).toBeUndefined();
    expect(JSON.stringify(s)).not.toContain('voided');
  }, 120_000);
});

describe('R-c : visa, verrou, retrait', () => {
  it('le responsable vise une période finie : jours verrouillés (saisie tardive comprise), réestimation libre, chiffres identiques ; retrait du visa ; aucune ligne au Journal', async () => {
    const w = await team();
    await monthly(w);
    const before = await w.a.call('timesheets.summary', { projectId: w.alpha });
    const after = await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV });
    expect(w.rowOf(after, 'Claire', NOV)).toMatchObject({ state: 'approved', decidedBy: 'Paul' });
    const summary = await w.a.call('timesheets.summary', { projectId: w.alpha });
    expect(summary.totals).toEqual(before.totals);
    expect(summary.notReviewed).toBe(0);
    // Claire : ses jours de novembre sont verrouillés, dits dans sa grille ; une saisie y est refusée avec la phrase.
    await w.as(w.ids.claire);
    const wk = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: '2026-11-16' });
    expect(wk.review).toMatchObject({ mode: 'visa', period: 'month' });
    expect(wk.review!.locks.map((l) => l.day)).toEqual(['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']);
    expect(wk.review!.locks[0]).toMatchObject({ approvedBy: 'Paul' });
    const e = await refused(w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: '2026-11-17', quantity: 1 }] }));
    expect(e.code).toBe('CONFLICT');
    expect(e.message).toMatch(/^Période visée le 02\/12\/2026 par Paul : demandez le retrait du visa\./);
    // Saisie tardive sur un élément terminé (R-a) dans la période visée : même verrou (m15).
    await w.as(w.ids.marc);
    let item = await w.a.call('items.get', { id: w.a2.id });
    item = await w.a.call('items.transition', { id: w.a2.id, rev: item.rev, to: 'en_cours' });
    await w.a.call('items.transition', { id: w.a2.id, rev: item.rev, to: 'terminee' });
    expect(await refused(w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Claire'), entries: [{ itemId: w.a2.id, day: '2026-11-20', quantity: 1 }] }))).toMatchObject({ code: 'CONFLICT' });
    // La réestimation n'est pas verrouillée ; décembre (non visé) se saisit.
    await w.as(w.ids.claire);
    await w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId: w.a1.id, remaining: 5 });
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: '2026-12-01', quantity: 1 }] });
    // Retrait du visa : la période repasse « à viser », la saisie est de nouveau permise.
    await w.as(w.ids.paul);
    expect(w.rowOf(await w.a.call('timesheets.unapprove', { projectId: w.alpha, personId: w.person('Claire'), ...NOV }), 'Claire', NOV)).toMatchObject({ state: 'to_review' });
    await w.as(w.ids.claire);
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: '2026-11-17', quantity: 1 }] })).toEqual({ written: 1, removed: 0 });
    // B2 : aucune ligne au Journal pour le visa ni pour son retrait (seul le réglage en a une).
    expect(w.reviewEvents().map((x) => x.action)).toEqual(['timesheets.review_set']);
  }, 120_000);

  it('période en cours, période vide, période qui n’est pas celle du réglage, chevauchement (m5) ; verrou selon les bornes du visa posé (m13) ; repasser en « Pas de validation » lève le verrou', async () => {
    const w = await team();
    await monthly(w);
    const claire = w.person('Claire');
    // Décembre porte un temps, mais n'est pas fini : il ne se vise pas.
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: claire, entries: [{ itemId: w.a1.id, day: '2026-12-01', quantity: 1 }] });
    const current = await refused(w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, ...DEC }));
    expect(current).toMatchObject({ code: 'VALIDATION' });
    expect(current.message).toContain('n’est pas finie');
    const empty = await refused(w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, ...OCT }));
    expect(empty).toMatchObject({ code: 'VALIDATION' });
    expect(empty.message).toContain('aucun temps');
    expect(await refused(w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, start: '2026-11-02', end: '2026-11-30' }))).toMatchObject({ code: 'VALIDATION' });
    // Visa à la semaine, puis réglage au mois : novembre chevauche ce visa, refusé ; le 18 reste verrouillé, le 25 non.
    await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'visa', period: 'week' });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, start: '2026-11-16', end: '2026-11-22' });
    await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'visa', period: 'month' });
    const overlap = await refused(w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, ...NOV }));
    expect(overlap).toMatchObject({ code: 'VALIDATION' });
    expect(overlap.message).toContain('chevauche');
    expect(w.visas()).toEqual([{ person_id: claire, period_start: '2026-11-16', period_end: '2026-11-22', state: 'approved', reason: null }]);
    await w.as(w.ids.claire);
    expect(await refused(w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: '2026-11-18', quantity: 3 }] }))).toMatchObject({ code: 'CONFLICT' });
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: '2026-11-25', quantity: 1 }] })).toEqual({ written: 1, removed: 0 });
    // « Pas de validation » : le visa reste comme trace, le verrou est levé.
    await w.as(w.ids.paul);
    await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'none', period: 'month' });
    expect(w.visas()).toHaveLength(1);
    await w.as(w.ids.claire);
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: '2026-11-18', quantity: 3 }] })).toEqual({ written: 1, removed: 0 });
  }, 120_000);

  it('projet clos : viser, refuser et régler sont refusés comme toute écriture d’un projet clos (`assertWritable`) ; rien n’est écrit', async () => {
    const w = await team();
    await monthly(w);
    await w.as(w.ids.marc);
    const p = await w.a.call('projects.get', { id: w.alpha });
    await w.a.call('projects.close', { id: w.alpha, rev: p.project.rev, kind: 'approved', comment: 'Clôture pour l’essai' });
    await w.as(w.ids.paul);
    for (const call of [
      w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV }),
      w.a.call('timesheets.refuse', { projectId: w.alpha, personId: w.person('Claire'), ...NOV, reason: 'Non' }),
      w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'none', period: 'week' }),
    ]) {
      const e = await refused(call);
      expect(['VALIDATION', 'CONFLICT', 'FORBIDDEN']).toContain(e.code);
    }
    expect(w.visas()).toEqual([]);
    expect(await w.settings()).toMatchObject({ mode: 'visa' });
  }, 120_000);

  it('lecture partielle (compte limité à un type) : verrou de ses propres jours seulement, aucun refus inscrit', async () => {
    const w = await team();
    await monthly(w);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Théo'), entries: [{ itemId: w.a1.id, day: '2026-11-10', quantity: 1 }] });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Théo'), ...NOV });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV });
    await w.as(w.ids.theo);
    const before = w.denials();
    const wk = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: '2026-11-10' });
    expect(wk.review!.locks).toHaveLength(7);
    expect(JSON.stringify(wk)).not.toContain(w.person('Claire'));
    expect((await w.settings()).periods).toBeUndefined();
    expect(w.denials()).toBe(before);
  }, 120_000);
});

describe('R-c : refus avec motif (D-265, question 19)', () => {
  it('le viseur refuse avec un motif ; la personne le lit et corrige, la période repasse « à viser » ; ni l’Observatrice ni une autre Contributrice ne le lisent ; jamais au Journal', async () => {
    const w = await team();
    await monthly(w);
    const claire = w.person('Claire');
    for (const reason of ['   ', 'Il manque\nle 18', 'a'.repeat(501)]) expect(await refused(w.a.call('timesheets.refuse', { projectId: w.alpha, personId: claire, ...NOV, reason })), JSON.stringify(reason)).toMatchObject({ code: 'VALIDATION' });
    const s = await w.a.call('timesheets.refuse', { projectId: w.alpha, personId: claire, ...NOV, reason: '  Il manque le 19, Zéphyrin  ' });
    expect(w.rowOf(s, 'Claire', NOV)).toMatchObject({ state: 'refused', reason: 'Il manque le 19, Zéphyrin', decidedBy: 'Paul' });
    // Un temps refusé compte comme non visé.
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).notReviewed).toBe(3);
    // Une Contributrice ne refuse pas.
    await w.as(w.ids.nina);
    expect(await refused(w.a.call('timesheets.refuse', { projectId: w.alpha, personId: claire, ...NOV, reason: 'Non' }))).toMatchObject({ code: 'FORBIDDEN' });
    // Ni Nina, ni l'Observatrice ne lisent le motif, nulle part.
    for (const reader of [w.ids.nina, w.ids.olga]) {
      await w.as(reader);
      const seen = JSON.stringify([await w.settings(), await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: '2026-11-16' }), await w.a.call('timesheets.summary', { projectId: w.alpha }), await w.a.call('history.list', { projectId: w.alpha })]);
      expect(seen, reader).not.toContain('Zéphyrin');
    }
    // Rémi gère les temps sans viser : la feuille de Claire lui est lue, sans le motif.
    await w.as(w.ids.remi);
    expect((await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: '2026-11-16', personId: claire })).review!.refusals).toEqual([]);
    // Claire lit le motif ; la période n'est pas verrouillée ; sa correction lève le refus (sans ligne au Journal).
    await w.as(w.ids.claire);
    const wk = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: '2026-11-16' });
    expect(wk.review!.refusals).toEqual([{ start: NOV.start, end: NOV.end, reason: 'Il manque le 19, Zéphyrin', refusedAt: expect.any(String) }]);
    expect(wk.review!.locks).toEqual([]);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: '2026-11-19', quantity: 1, note: 'Note de Zéphyrine' }] });
    expect(w.visas()).toEqual([]);
    expect((await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: '2026-11-16' })).review!.refusals).toEqual([]);
    await w.as(w.ids.paul);
    expect(w.rowOf(await w.settings(), 'Claire', NOV)).toMatchObject({ state: 'to_review', quantity: 4 });
    // Refus de nouveau, puis retiré par le viseur ; une période visée ne se refuse pas sans retirer le visa.
    await w.a.call('timesheets.refuse', { projectId: w.alpha, personId: claire, ...NOV, reason: 'Encore' });
    expect(w.rowOf(await w.a.call('timesheets.unapprove', { projectId: w.alpha, personId: claire, ...NOV }), 'Claire', NOV)).toMatchObject({ state: 'to_review' });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, ...NOV });
    expect(await refused(w.a.call('timesheets.refuse', { projectId: w.alpha, personId: claire, ...NOV, reason: 'Trop tard' }))).toMatchObject({ code: 'VALIDATION' });
    // B2 : rien au Journal du projet pour le refus, sa levée, son retrait, le visa.
    expect(w.reviewEvents().map((x) => x.action)).toEqual(['timesheets.review_set']);
    expect(JSON.stringify(w.a.requireSession().db.all('SELECT data, changes FROM events'))).not.toContain('Zéphyrin');
    // Relance 8 (m2) : les lignes de saisie — dont celle de la correction qui a levé le refus — ne disent ni état, ni motif, ni visa, ni note.
    const lines = w.entriesSet();
    expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const l of lines) {
      expect(JSON.parse(l.changes ?? '[]')).toEqual([]);
      expect(Object.keys(JSON.parse(l.data!))).toEqual(['summary']);
      for (const word of LEAKS) expect(l.data, word).not.toContain(word);
    }
  }, 120_000);

  it('B2 : une Observatrice qui lit l’historique après des visas et un refus n’y voit ni nom de personne visée ni état', async () => {
    const w = await team();
    await monthly(w);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Hugo'), entries: [{ itemId: w.a2.id, day: '2026-11-03', quantity: 1 }] });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV });
    await w.a.call('timesheets.refuse', { projectId: w.alpha, personId: w.person('Hugo'), ...NOV, reason: 'À revoir' });
    await w.as(w.ids.olga);
    const history = await w.a.call('history.list', { projectId: w.alpha });
    const reviewLines = history.filter((e) => e.action.startsWith('timesheets.') && e.action !== 'timesheets.entries_set');
    expect(reviewLines.map((e) => e.action)).toEqual(['timesheets.review_set']);
    const text = JSON.stringify(reviewLines);
    for (const word of ['Claire', 'Hugo', 'visée', 'refus', 'approved', 'refused', 'À revoir']) expect(text, word).not.toContain(word);
    // Relance 8 (m2) : les lignes de saisie lues par l'Observatrice ne disent ni état, ni motif, ni visa, ni note — y compris celle de la
    // saisie qui lève un refus, et celle d'un temps saisi avec une note.
    await w.as(w.ids.paul);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Hugo'), entries: [{ itemId: w.a2.id, day: '2026-11-04', quantity: 1, note: 'Note de Zéphyrine' }] });
    expect(w.visas().map((v) => v.state)).toEqual(['approved']);
    await w.as(w.ids.olga);
    const saisies = (await w.a.call('history.list', { projectId: w.alpha })).filter((e) => e.action === 'timesheets.entries_set');
    expect(saisies.length).toBeGreaterThanOrEqual(3);
    const seen = JSON.stringify(saisies);
    for (const word of [...LEAKS, 'À revoir']) expect(seen, word).not.toContain(word);
  }, 120_000);
});

describe('R-c : personnes et projet (constat B3)', () => {
  it('fusion : visas suivis ; une période visée qui reçoit des temps perd son visa ; deux visas qui se chevauchent : celui de la personne gardée reste ; aucune ligne au Journal', async () => {
    const w = await team();
    await monthly(w);
    const [claire, hugo] = [w.person('Claire'), w.person('Hugo')];
    // Hugo : temps en octobre (visé) et en novembre ; Claire : novembre visé.
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: hugo, entries: [{ itemId: w.a2.id, day: '2026-10-05', quantity: 1 }, { itemId: w.a2.id, day: '2026-11-05', quantity: 1 }] });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: hugo, ...OCT });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, ...NOV });
    // Hugo : un visa à la semaine du 2 novembre (chevauche celui de Claire après la fusion).
    await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'visa', period: 'week' });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: hugo, start: '2026-11-02', end: '2026-11-08' });
    const events = w.a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const s = w.a.requireSession();
    const port = s.service<TimesheetsPeoplePort>(TIMESHEETS_PEOPLE_SERVICE, () => {
      throw new Error('Port absent.');
    });
    s.tx(() => port.personMerged(hugo, claire));
    // Octobre et la semaine du 2 novembre : visas d'Hugo suivis par Claire (aucun temps de Claire dans ces périodes : elles ne reçoivent
    // rien). Novembre de Claire : il reçoit le temps d'Hugo du 5, il perd son visa — la semaine d'Hugo ne chevauche donc plus rien.
    expect(w.visas()).toEqual([
      { person_id: claire, period_start: OCT.start, period_end: OCT.end, state: 'approved', reason: null },
      { person_id: claire, period_start: '2026-11-02', period_end: '2026-11-08', state: 'approved', reason: null },
    ]);
    expect(s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(events);
  }, 120_000);

  it('fusion : un visa de l’absorbée qui chevauche celui de la personne gardée est retiré ; un visa d’un autre projet, qui ne reçoit rien, est suivi', async () => {
    const w = await team();
    await monthly(w);
    const [claire, hugo] = [w.person('Claire'), w.person('Hugo')];
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: claire, ...NOV });
    // Hugo : un temps et un visa de novembre dans Beta, où Claire n'a aucun temps.
    await w.a.call('timesheets.setReviewSettings', { projectId: w.beta, mode: 'visa', period: 'month' });
    const b1 = await w.a.call('items.create', { projectId: w.beta, typeKey: 'action', title: 'Ailleurs', fields: { charge: 2 } });
    await w.a.call('timesheets.setFor', { projectId: w.beta, personId: hugo, entries: [{ itemId: b1.id, day: '2026-11-16', quantity: 1 }] });
    await w.a.call('timesheets.approve', { projectId: w.beta, personId: hugo, ...NOV });
    // Un visa d'Hugo dans Alpha, posé directement (sans temps : état d'avant une fusion) : il chevauche celui de Claire.
    w.a.requireSession().db.run("INSERT INTO timesheets_visas (project_id, person_id, period_start, period_end, state, reason, created_at, created_by) VALUES (?, ?, '2026-11-16', '2026-11-22', 'approved', NULL, '2026-12-01T09:00:00.000Z', 'Paul')", w.alpha, hugo);
    const s = w.a.requireSession();
    s.tx(() => s.service<TimesheetsPeoplePort>(TIMESHEETS_PEOPLE_SERVICE, () => { throw new Error('Port absent.'); }).personMerged(hugo, claire));
    expect(s.db.all('SELECT project_id, person_id, period_start, period_end FROM timesheets_visas ORDER BY project_id')).toEqual(
      [
        { project_id: w.alpha, person_id: claire, period_start: NOV.start, period_end: NOV.end },
        { project_id: w.beta, person_id: claire, period_start: NOV.start, period_end: NOV.end },
      ].sort((x, y) => (x.project_id < y.project_id ? -1 : 1)),
    );
  }, 120_000);

  it('effacement d’une personne retirée : ses visas aussi ; purge d’un projet : les deux tables nouvelles vidées', async () => {
    const w = await team();
    await monthly(w);
    const hugo = w.person('Hugo');
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: hugo, entries: [{ itemId: w.a2.id, day: '2026-11-03', quantity: 1 }] });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: hugo, ...NOV });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV });
    await w.as(w.ids.marc);
    await w.a.call('people.remove', { id: hugo });
    await w.a.call('timesheets.erasePerson', { projectId: w.alpha, personId: hugo });
    expect(w.visas().map((v) => v.person_id)).toEqual([w.person('Claire')]);
    const s = w.a.requireSession();
    const purged = s.tx(() => new TimesheetsService(s).purgeProject(w.alpha));
    expect(purged).toBeGreaterThan(0);
    for (const t of ['timesheets_entries', 'timesheets_remaining', 'timesheets_visas', 'timesheets_review_settings']) {
      expect(s.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t} WHERE project_id = ?`, w.alpha)!.n, t).toBe(0);
    }
  }, 120_000);
});

describe('R-c : export anonymisé (R-c1)', () => {
  it('les deux tables : `person_id` gardé, noms remplacés, motif retiré (`null`) ; l’export complet garde le motif', async () => {
    const w = await team();
    await monthly(w);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Hugo'), entries: [{ itemId: w.a2.id, day: '2026-11-03', quantity: 1 }] });
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Claire'), ...NOV });
    await w.a.call('timesheets.refuse', { projectId: w.alpha, personId: w.person('Hugo'), ...NOV, reason: 'Vu avec Gaspard Inconnu' });
    await w.as(w.ids.marc);
    const read = async (anonymized: boolean) => {
      const dest = join(env!.root, `export-${anonymized}.json`);
      await w.a.call('backup.exportData', { destination: dest, plain: true, ...(anonymized ? { privacy: { anonymizeOthers: true } } : {}) });
      const raw = readFileSync(dest, 'utf8');
      const doc = JSON.parse(raw) as { tables: { name: string; rows: Record<string, unknown>[] }[] };
      const t = (name: string) => doc.tables.find((x) => x.name === name)!.rows;
      return { raw, visas: t('timesheets_visas'), settings: t('timesheets_review_settings') };
    };
    const plain = await read(false);
    expect(plain.visas.map((v) => String(v.reason)).sort()).toEqual(['Vu avec Gaspard Inconnu', 'null']);
    expect(plain.settings).toEqual([expect.objectContaining({ mode: 'visa', period: 'month', updated_by: 'Paul' })]);
    const anon = await read(true);
    expect(anon.visas.map((v) => v.reason)).toEqual([null, null]);
    expect(anon.visas.map((v) => v.person_id).sort()).toEqual([w.person('Claire'), w.person('Hugo')].sort());
    for (const v of anon.visas) expect(v.created_by).not.toBe('Paul');
    expect(anon.settings[0]!.updated_by).not.toBe('Paul');
    for (const word of ['Gaspard', 'Inconnu']) expect(anon.raw, word).not.toContain(word);
  }, 120_000);
});
