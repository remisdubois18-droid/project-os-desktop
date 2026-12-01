/**
 * EQUIPE-DROITS, étape 5 (UC-18, UC-36 ; D-274, réponse 2 : personne n'approuve ses propres heures ; Q-5-2 : avertir seulement) — un viseur dont
 * le compte n'est lié à aucune personne de la liste n'est pas reconnu dans le tableau du visa : le serveur le lui dit (`ownPersonMissing`) et
 * marque la ligne d'une personne sans compte qui porte le nom de son compte (`namedLikeCaller`). Aucun refus nouveau : les gestes restent
 * offerts ; le visa posé ainsi cesse de compter dès que le compte est relié à cette personne (C1). Horloge figée (2 décembre 2026).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_PRESETS } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { TimesheetReviewSettings } from '../../src/core/contracts/api/timesheets';
import { NAMED_LIKE_CALLER, OWN_PERSON_MISSING } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const NOV = { start: '2026-11-01', end: '2026-11-30' };
const DAY = '2026-11-16';

let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 2, 10, 0, 0) });
});
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
  env = undefined;
});

/**
 * Équipe : l'Administrateur (« Admin ») ; Marc et Paul, Responsables d'Alpha ; Tom, en lecture sur Alpha. Personnes : « Paul » (liée à son
 * compte), « Marc » **sans compte** (inscrite puis déliée : le détour de 5a), « Hugo » (sans compte). Marc et Hugo portent des temps de
 * novembre (période finie), saisis par Paul ; Alpha est en visa mensuel. Main rendue à l'Administrateur.
 */
async function team() {
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!.id;
  const preset = (key: string): readonly AccessPermission[] => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
  const onAlpha = { kind: 'project', projectId: alpha } as const;
  const account = async (name: string, permissions: readonly AccessPermission[]) => {
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions: [...permissions] });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: onAlpha });
    return acc.id;
  };
  const marc = await account('Marc', preset('responsable-projet'));
  const paul = await account('Paul', preset('responsable-projet'));
  const tom = await account('Tom', [{ grant: { kind: 'nature', nature: 'read' }, scope: onAlpha }]);
  let people = (await a.call('people.list')).people;
  for (const name of ['Paul', 'Marc', 'Hugo']) people = (await a.call('people.add', { name })).people;
  const person = (name: string) => people.find((p) => p.name === name)!.id;
  await a.call('people.setAccount', { id: person('Marc'), accountId: null });
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  await as(paul);
  for (const name of ['Marc', 'Hugo']) await a.call('timesheets.setFor', { projectId: alpha, personId: person(name), entries: [{ itemId: a1.id, day: DAY, quantity: 2 }] });
  await a.call('timesheets.setReviewSettings', { projectId: alpha, mode: 'visa', period: 'month' });
  await as(admin);
  const settings = () => a.call('timesheets.reviewSettings', { projectId: alpha });
  const rowOf = (s: TimesheetReviewSettings, name: string) => s.periods?.find((r) => r.personId === person(name) && r.start === NOV.start && r.end === NOV.end);
  const denials = () => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
  return { a, alpha, a1, admin, marc, paul, tom, person, as, settings, rowOf, denials };
}

describe('EQUIPE-DROITS 5 — les deux phrases, mot pour mot', () => {
  it('`OWN_PERSON_MISSING` et `NAMED_LIKE_CALLER`', () => {
    expect(OWN_PERSON_MISSING).toBe(
      'Votre compte n’est lié à aucune personne de la liste des personnes : l’outil ne reconnaît pas vos propres temps dans ce tableau. Ne visez pas vos propres temps ; demandez à un autre chef de projet ou à l’administrateur de relier votre compte à votre personne.',
    );
    expect(NAMED_LIKE_CALLER).toBe('Cette personne porte le nom de votre compte : si ce sont vos temps, ne les visez pas.');
  });
});

describe('EQUIPE-DROITS 5 — viseur dont le compte n’est lié à aucune personne : averti, jamais refusé', () => {
  it('Marc reçoit `ownPersonMissing` ; la ligne « Marc » (sans compte, même nom) porte `namedLikeCaller` ; « Hugo » ne porte rien ; « Viser » reste offert et fait', async () => {
    const w = await team();
    await w.as(w.marc);
    const denials = w.denials();
    const s = await w.settings();
    expect(s).toMatchObject({ mode: 'visa', canReview: true, ownPersonMissing: true, gestures: { approve: true, refuse: true, unapprove: true } });
    const marc = w.rowOf(s, 'Marc')!;
    expect(marc).toMatchObject({ name: 'Marc', state: 'to_review', quantity: 2, namedLikeCaller: true });
    expect(marc.own).toBeUndefined();
    const hugo = w.rowOf(s, 'Hugo')!;
    expect(hugo).toMatchObject({ name: 'Hugo', state: 'to_review' });
    expect('namedLikeCaller' in hugo).toBe(false);
    // Aucun refus nouveau : Marc vise la période « Marc » (avertir seulement, Q-5-2), et celle de Hugo.
    const approved = await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Marc'), ...NOV });
    expect(w.rowOf(approved, 'Marc')).toMatchObject({ state: 'approved', decidedBy: 'Marc', namedLikeCaller: true });
    expect(approved.ownPersonMissing).toBe(true);
    expect(w.rowOf(await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Hugo'), ...NOV }), 'Hugo')).toMatchObject({ state: 'approved' });
    expect(w.denials()).toBe(denials);
  }, 120_000);

  it('Paul (lié à sa personne) ne reçoit rien ; Tom (lecture) ne reçoit ni états ni drapeau ; l’Administrateur (sans personne, aucun homonyme) reçoit le seul avertissement', async () => {
    const w = await team();
    await w.as(w.paul);
    const paul = await w.settings();
    expect(paul.canReview).toBe(true);
    expect('ownPersonMissing' in paul).toBe(false);
    expect(paul.periods).toHaveLength(2);
    expect(paul.periods!.some((r) => 'namedLikeCaller' in r)).toBe(false);
    await w.as(w.tom);
    const tom = await w.settings();
    expect(tom).toMatchObject({ mode: 'visa', canReview: false });
    expect(tom.periods).toBeUndefined();
    expect('ownPersonMissing' in tom).toBe(false);
    await w.as(w.admin);
    const admin = await w.settings();
    expect(admin.ownPersonMissing).toBe(true);
    expect(admin.periods).toHaveLength(2);
    expect(admin.periods!.some((r) => 'namedLikeCaller' in r)).toBe(false);
  }, 120_000);

  it('hors du mode visa : aucun drapeau, même pour Marc', async () => {
    const w = await team();
    await w.as(w.paul);
    await w.a.call('timesheets.setReviewSettings', { projectId: w.alpha, mode: 'none', period: 'month' });
    await w.as(w.marc);
    const s = await w.settings();
    expect(s).toMatchObject({ mode: 'none', canReview: true });
    expect('ownPersonMissing' in s).toBe(false);
    expect(s.periods).toBeUndefined();
  }, 120_000);

  it('une personne liée à un autre compte, même du nom du viseur, ne porte pas `namedLikeCaller` ; une autre écriture du nom du compte le porte', async () => {
    const w = await team();
    // « H. Durand », autre écriture de Hugo (fusion confirmée) ; le compte de Marc prend ensuite ce nom.
    await w.a.call('people.merge', { keep: 'Hugo', absorb: 'H. Durand', confirmed: true });
    const acc = (await w.a.call('access.accounts')).find((x) => x.id === w.marc)!;
    await w.a.call('access.updateAccount', { id: w.marc, rev: acc.rev, name: 'H. Durand' });
    await w.as(w.marc);
    const s = await w.settings();
    expect(s.ownPersonMissing).toBe(true);
    expect(w.rowOf(s, 'Hugo')).toMatchObject({ namedLikeCaller: true });
    expect('namedLikeCaller' in w.rowOf(s, 'Marc')!).toBe(false);
    // Hugo relié au compte de Paul (par l'Administrateur) : sa ligne n'est plus celle d'une personne sans compte.
    await w.as(w.admin);
    w.a.requireSession().db.run('UPDATE people SET account_id = NULL WHERE account_id = ?', w.paul);
    w.a.requireSession().db.run('UPDATE people SET account_id = ? WHERE id = ?', w.paul, w.person('Hugo'));
    await w.as(w.marc);
    const after = await w.settings();
    expect(after.ownPersonMissing).toBe(true);
    expect(after.periods!.some((r) => 'namedLikeCaller' in r)).toBe(false);
  }, 120_000);

  it('Marc vise la période « Marc », puis l’Administrateur relie Marc à « Marc » : le drapeau disparaît, la ligne devient `own`, le visa de Marc ne compte plus (C1)', async () => {
    const w = await team();
    await w.as(w.marc);
    await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Marc'), ...NOV });
    expect(w.rowOf(await w.settings(), 'Marc')).toMatchObject({ state: 'approved', decidedBy: 'Marc' });
    await w.as(w.admin);
    await w.a.call('people.setAccount', { id: w.person('Marc'), accountId: w.marc });
    await w.as(w.marc);
    const s = await w.settings();
    expect('ownPersonMissing' in s).toBe(false);
    const row = w.rowOf(s, 'Marc')!;
    expect(row).toMatchObject({ state: 'to_review', own: true, voided: true });
    expect(row.decidedBy).toBeUndefined();
    expect('namedLikeCaller' in row).toBe(false);
    expect(s.periods!.some((r) => 'namedLikeCaller' in r)).toBe(false);
    // Paul, autre responsable, lit la même période « à viser » et la vise.
    await w.as(w.paul);
    expect(w.rowOf(await w.settings(), 'Marc')).toMatchObject({ state: 'to_review', voided: true });
    expect(w.rowOf(await w.a.call('timesheets.approve', { projectId: w.alpha, personId: w.person('Marc'), ...NOV }), 'Marc')).toMatchObject({ state: 'approved', decidedBy: 'Paul' });
  }, 120_000);
});

describe('EQUIPE-DROITS 5 — poste seul : rien ne change à l’écran du visa', () => {
  it('hors équipe, ni `ownPersonMissing` ni `namedLikeCaller`, même sans personne au nom du profil et avec une personne sans compte', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Solo' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
    const hugo = (await a.call('people.add', { name: 'Hugo' })).people[0]!.id;
    await a.call('timesheets.setFor', { projectId: alpha, personId: hugo, entries: [{ itemId: a1.id, day: DAY, quantity: 1 }] });
    await a.call('timesheets.setReviewSettings', { projectId: alpha, mode: 'visa', period: 'month' });
    const s = await a.call('timesheets.reviewSettings', { projectId: alpha });
    expect(s).toMatchObject({ canReview: true, mode: 'visa' });
    expect(s.periods).toHaveLength(1);
    expect('ownPersonMissing' in s).toBe(false);
    expect('namedLikeCaller' in s.periods![0]!).toBe(false);
  }, 60_000);
});
