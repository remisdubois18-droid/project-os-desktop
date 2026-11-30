/**
 * EQUIPE-DROITS, étape 5a (UC-36, UC-18 ; D-274, réponse 10 du propriétaire : « Pas soi-même ») — en équipe, on ne se relie pas soi-même à une
 * personne de la liste : `people.setAccount` refuse de relier une personne **au compte de l'acteur**, quel que soit son droit (administrateur
 * compris) ; délier reste permis ; hors équipe, rien ne change. Les autres chemins qui pourraient aboutir au même effet (une personne qui porte
 * déjà des temps, des notes ou des alias reliée au compte de l'acteur, par lui) sont essayés un à un.
 * Toujours par `app.call(…)`, jamais par le service directement. Dates écrites en dur (semaine du lundi 16 novembre 2026).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_PRESETS } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const MON = '2026-11-16';
const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };
const SELF = 'Vous ne pouvez pas vous relier vous-même à une personne de la liste : demandez-le à un autre chef de projet ou à l’administrateur.';
/** EQUIPE-DROITS 5b (D-274, Q-5a-1) : la fusion dans sa propre personne est refusée ; les deux essais `people.merge` ci-dessous le disent. */
const SELF_MERGE = 'Vous ne pouvez pas fusionner un nom dans votre propre personne : demandez-le à un autre chef de projet ou à l’administrateur.';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const refused = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code?: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

/**
 * Équipe : l'Administrateur (« Admin ») ; Marc, Responsable d'Alpha et Observateur de Beta ; Paul, Responsable d'Alpha. Claire et Hugo, personnes
 * sans compte. Claire a des temps dans Alpha (2 j) et dans Beta (3 j, avec une note), saisis par l'Administrateur. Main rendue à l'Administrateur.
 */
async function team() {
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
  const b1 = await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Ailleurs', fields: { charge: 10 } });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!.id;
  const preset = (key: string): readonly AccessPermission[] => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
  const account = async (name: string, roles: readonly [string, Scope][]) => {
    const acc = await a.call('access.createAccount', { name });
    for (const [key, scope] of roles) {
      const role = await a.call('access.createRole', { name: `${key} de ${name} (${scope.kind === 'project' ? scope.projectId.slice(0, 6) : 'espace'})`, permissions: [...preset(key)] });
      await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    }
    return acc.id;
  };
  const marc = await account('Marc', [['responsable-projet', { kind: 'project', projectId: alpha }], ['observateur', { kind: 'project', projectId: beta }]]);
  const paul = await account('Paul', [['responsable-projet', { kind: 'project', projectId: alpha }]]);
  for (const name of ['Claire', 'Hugo']) await a.call('people.add', { name });
  const db = () => a.requireSession().db;
  const personId = async (name: string) => (await a.call('people.list')).people.find((p) => p.name === name)?.id ?? null;
  const claire = (await personId('Claire'))!;
  const hugo = (await personId('Hugo'))!;
  const setFor = (projectId: string, person: string, entries: { itemId: string; day: string; quantity: number; note?: string }[]) => a.call('timesheets.setFor', { projectId, personId: person, entries });
  await setFor(alpha, claire, [{ itemId: a1.id, day: MON, quantity: 2 }]);
  await setFor(beta, claire, [{ itemId: b1.id, day: MON, quantity: 3, note: 'Note Zéphyrin' }]);
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const tables = () => ({
    people: db().all('SELECT id, name, account_id FROM people ORDER BY id'),
    aliases: db().all('SELECT alias, person_id, position, confirmed_at, confirmed_by FROM people_aliases ORDER BY person_id, position'),
    distinct: db().all('SELECT * FROM people_distinct ORDER BY name_a, name_b'),
    entries: db().all('SELECT project_id, item_id, person_id, day, quantity, unit, note FROM timesheets_entries ORDER BY project_id, item_id, day, person_id'),
    events: db().all("SELECT seq, action FROM events WHERE action <> 'access.account_selected' ORDER BY seq"),
  });
  const denials = () => db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
  /** Ce que le compte courant lit de « ses » temps dans Beta (où Marc n'est qu'Observateur). */
  const betaWeek = () => a.call('timesheets.week', { projectId: beta, weekOf: MON });
  const accountOf = async (id: string) => (await a.call('people.list')).people.find((p) => p.id === id)?.accountId ?? null;
  const merge = (keep: string, absorb: string) => a.call('people.merge', { keep, absorb, confirmed: true });
  return { a, alpha, beta, a1, b1, admin, marc, paul, claire, hugo, db, personId, setFor, as, tables, denials, betaWeek, accountOf, merge };
}

describe('EQUIPE-DROITS 5a — le cas du propriétaire : Marc fusionne Claire dans Hugo, puis tente de relier Hugo à son propre compte', () => {
  it('refusé (sans ni avec confirmation), rien d’écrit, aucun refus de droit inscrit ; Marc ne lit pas les temps ni la note de Claire', async () => {
    const w = await team();
    await w.as(w.marc);
    await w.merge('Hugo', 'Claire');
    // La fusion a fait suivre les temps de Claire à Hugo (personne sans compte) : ce n'est pas l'objet de l'étape, c'est l'état de départ.
    expect(w.db().all<{ person_id: string }>('SELECT person_id FROM timesheets_entries').every((e) => e.person_id === w.hugo)).toBe(true);
    const before = w.tables();
    const denials = w.denials();
    const weekBefore = await w.betaWeek();
    for (const confirmed of [undefined, true]) {
      const e = await refused(w.a.call('people.setAccount', confirmed ? { id: w.hugo, accountId: w.marc, confirmed } : { id: w.hugo, accountId: w.marc }));
      expect(e).toMatchObject({ code: 'FORBIDDEN', message: SELF });
    }
    expect(w.tables()).toEqual(before);
    expect(w.denials()).toBe(denials);
    expect(await w.accountOf(w.hugo)).toBeNull();
    const week = await w.betaWeek();
    expect(week).toEqual(weekBefore);
    expect(week.person).toBeNull();
    expect(JSON.stringify(week)).not.toContain('Zéphyrin');
    expect((await w.a.call('timesheets.summary', { projectId: w.beta })).rows.find((r) => r.itemId === w.b1.id)).toMatchObject({ mine: 0 });
  }, 120_000);

  it('le refus ne dit rien de plus : même code et même texte pour une personne neuve, une personne chargée, une personne déjà liée à un autre compte, ou quand le compte de Marc est déjà lié', async () => {
    const w = await team();
    await w.a.call('people.add', { name: 'Ana' });
    const ana = (await w.personId('Ana'))!;
    // Hugo est lié au compte de Paul (par l'Administrateur) : la garde passe avant « déjà lié », elle couvre aussi ce cas.
    await w.a.call('people.setAccount', { id: w.hugo, accountId: w.paul, confirmed: true });
    const hugoNow = (await w.personId('Paul'))!;
    expect(hugoNow).toBe(w.hugo);
    await w.as(w.marc);
    const before = w.tables();
    const seen: unknown[] = [];
    for (const id of [ana, w.claire, w.hugo]) {
      for (const confirmed of [undefined, true]) seen.push(await refused(w.a.call('people.setAccount', confirmed ? { id, accountId: w.marc, confirmed } : { id, accountId: w.marc })));
    }
    // Le compte de Marc est lié à une personne « Marc » (par l'Administrateur) : le refus reste celui du lien à soi, pas « déjà lié à … ».
    await w.as(w.admin);
    await w.a.call('people.add', { name: 'Marc' });
    const marcPerson = (await w.personId('Marc'))!;
    expect(await w.accountOf(marcPerson)).toBe(w.marc);
    await w.as(w.marc);
    const before2 = w.tables();
    seen.push(await refused(w.a.call('people.setAccount', { id: ana, accountId: w.marc })));
    // Relier à nouveau sa propre personne déjà liée : refusé aussi, rien n'est écrit.
    seen.push(await refused(w.a.call('people.setAccount', { id: marcPerson, accountId: w.marc })));
    expect(w.tables()).toEqual(before2);
    expect(before2.people.length).toBe(before.people.length + 1);
    for (const e of seen) expect(e).toEqual(expect.objectContaining({ code: 'FORBIDDEN', message: SELF }));
    expect(new Set(seen.map((e) => JSON.stringify(e))).size).toBe(1);
    expect(await w.accountOf(w.hugo)).toBe(w.paul);
  }, 120_000);

  it('l’administrateur relie Hugo au compte de Marc : permis ; Paul (autre responsable) le relie au compte de Marc : permis', async () => {
    const w = await team();
    await w.as(w.marc);
    await w.merge('Hugo', 'Claire');
    await w.as(w.admin);
    const linked = await w.a.call('people.setAccount', { id: w.hugo, accountId: w.marc, confirmed: true });
    expect(linked.people.find((p) => p.id === w.hugo)).toMatchObject({ name: 'Marc', accountId: w.marc, aliases: [{ name: 'Claire', confirmedBy: 'Marc' }, { name: 'Hugo', confirmedBy: 'Admin' }] });
    // Délié par l'Administrateur, en reprenant l'ancien nom ; puis relié par Paul.
    await w.a.call('people.setAccount', { id: w.hugo, accountId: null, restoreName: 'Hugo' });
    expect(await w.accountOf(w.hugo)).toBeNull();
    await w.as(w.paul);
    const byPaul = await w.a.call('people.setAccount', { id: w.hugo, accountId: w.marc, confirmed: true });
    expect(byPaul.people.find((p) => p.id === w.hugo)).toMatchObject({ name: 'Marc', accountId: w.marc, aliases: [{ name: 'Claire', confirmedBy: 'Marc' }, { name: 'Hugo', confirmedBy: 'Paul' }] });
  }, 120_000);

  it('l’administrateur n’est pas exempté : il ne se relie pas lui-même ; Paul ne se relie pas lui-même', async () => {
    const w = await team();
    const before = w.tables();
    expect(await refused(w.a.call('people.setAccount', { id: w.hugo, accountId: w.admin, confirmed: true }))).toMatchObject({ code: 'FORBIDDEN', message: SELF });
    await w.as(w.paul);
    expect(await refused(w.a.call('people.setAccount', { id: w.hugo, accountId: w.paul, confirmed: true }))).toMatchObject({ code: 'FORBIDDEN', message: SELF });
    expect(w.tables()).toEqual(before);
  }, 120_000);

  it('Marc délie sa propre personne : permis (lien seul, ou en reprenant un ancien nom) ; il ne la relie pas lui-même ensuite', async () => {
    const w = await team();
    // « M. Durand », reliée au compte de Marc par l'Administrateur (fusion confirmée) : elle s'appelle « Marc », « M. Durand » est son autre écriture.
    await w.a.call('people.add', { name: 'M. Durand' });
    const durand = (await w.personId('M. Durand'))!;
    await w.a.call('people.setAccount', { id: durand, accountId: w.marc, confirmed: true });
    expect((await w.a.call('people.list')).people.find((p) => p.id === durand)).toMatchObject({ name: 'Marc', accountId: w.marc, aliases: [{ name: 'M. Durand' }] });
    await w.as(w.marc);
    // Délier en reprenant l'ancien nom : permis, ce que le lien avait fait est défait.
    const undone = await w.a.call('people.setAccount', { id: durand, accountId: null, restoreName: 'M. Durand' });
    expect(undone.people.find((p) => p.id === durand)).toMatchObject({ name: 'M. Durand', accountId: null, aliases: [] });
    const before = w.tables();
    expect(await refused(w.a.call('people.setAccount', { id: durand, accountId: w.marc, confirmed: true }))).toMatchObject({ code: 'FORBIDDEN', message: SELF });
    expect(w.tables()).toEqual(before);
    // L'Administrateur le relie (même nom désormais : simple lien) ; Marc délie le lien seul : permis.
    await w.as(w.admin);
    await w.a.call('people.rename', { id: durand, name: 'Durand' });
    await w.a.call('people.add', { name: 'Marc' });
    const marcPerson = (await w.personId('Marc'))!;
    expect(await w.accountOf(marcPerson)).toBe(w.marc);
    await w.as(w.marc);
    expect((await w.a.call('people.setAccount', { id: marcPerson, accountId: null })).people.find((p) => p.id === marcPerson)!.accountId).toBeNull();
    expect(await refused(w.a.call('people.setAccount', { id: marcPerson, accountId: w.marc }))).toMatchObject({ code: 'FORBIDDEN', message: SELF });
    expect(await w.accountOf(marcPerson)).toBeNull();
  }, 120_000);
});

describe('EQUIPE-DROITS 5a — poste seul : rien ne change', () => {
  it('hors équipe, `people.setAccount` garde son refus d’avant (« demande un espace en équipe »), même vers l’identifiant de l’acteur du poste ; délier reste permis', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Solo' });
    const p = (await a.call('people.add', { name: 'Hugo' })).people[0]!;
    const self = a.requireSession().actor.id;
    for (const accountId of [self, 'compte-inconnu']) {
      expect(await refused(a.call('people.setAccount', { id: p.id, accountId }))).toMatchObject({ code: 'VALIDATION', message: 'Lier une personne à un compte demande un espace en équipe.' });
    }
    expect((await a.call('people.setAccount', { id: p.id, accountId: null })).people[0]!.accountId).toBeNull();
  }, 60_000);
});

describe('EQUIPE-DROITS 5a — les autres chemins vers le même effet', () => {
  it('`people.add` : le lien automatique par le nom du compte de l’acteur porte sur une personne neuve (aucun temps, aucune note, aucun alias) — permis', async () => {
    const w = await team();
    await w.as(w.marc);
    const added = await w.a.call('people.add', { name: 'Marc' });
    const marcPerson = added.people.find((p) => p.name === 'Marc')!;
    expect(marcPerson).toMatchObject({ accountId: w.marc, aliases: [] });
    expect(w.db().get<{ n: number }>('SELECT COUNT(*) AS n FROM timesheets_entries WHERE person_id = ?', marcPerson.id)!.n).toBe(0);
    expect(JSON.stringify(await w.betaWeek())).not.toContain('Zéphyrin');
  }, 120_000);

  it('`people.rename` ne lie jamais : Hugo (chargé des temps de Claire) ne prend pas le nom du compte de Marc, et reste sans compte', async () => {
    const w = await team();
    await w.as(w.marc);
    await w.merge('Hugo', 'Claire');
    const before = w.tables();
    expect(await refused(w.a.call('people.rename', { id: w.hugo, name: 'Marc' }))).toMatchObject({ code: 'VALIDATION' });
    expect(w.tables()).toEqual(before);
    await w.a.call('people.rename', { id: w.hugo, name: 'Hugo B.' });
    expect(await w.accountOf(w.hugo)).toBeNull();
  }, 120_000);

  // Ancienne attente (5a) : la fusion était faite (alias posé, personne créée liée), seuls les temps et les notes ne suivaient pas. Depuis 5b : refusée.
  it('`people.merge` vers la personne de Marc (déjà liée à lui) : refusé depuis 5b, rien d’écrit ; les temps et les notes de Claire restent sur ses temps — ni joints à ceux de Marc, ni lus par lui', async () => {
    const w = await team();
    await w.a.call('people.add', { name: 'Marc' });
    const marcPerson = (await w.personId('Marc'))!;
    // Marc a lui-même un temps le même jour, sur le même élément de Beta, avec sa note (saisi par l'Administrateur).
    await w.setFor(w.beta, marcPerson, [{ itemId: w.b1.id, day: MON, quantity: 1, note: 'Note de Marc' }]);
    await w.as(w.marc);
    const before = w.tables();
    expect(await refused(w.merge('Marc', 'Claire'))).toMatchObject({ code: 'FORBIDDEN', message: SELF_MERGE });
    expect(w.tables()).toEqual(before);
    const state = await w.a.call('people.list');
    expect(state.people.find((p) => p.id === marcPerson)).toMatchObject({ accountId: w.marc, aliases: [] });
    expect(state.people.find((p) => p.id === w.claire)).toMatchObject({ name: 'Claire', accountId: null });
    // Les temps et la note de Claire restent sous son identifiant.
    const entries = w.tables().entries;
    expect(entries).toHaveLength(3);
    expect(entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ project_id: w.alpha, item_id: w.a1.id, person_id: w.claire, quantity: 2, note: null }),
        expect.objectContaining({ project_id: w.beta, item_id: w.b1.id, person_id: marcPerson, quantity: 1, note: 'Note de Marc' }),
        expect.objectContaining({ project_id: w.beta, item_id: w.b1.id, person_id: w.claire, quantity: 3, note: 'Note Zéphyrin' }),
      ]),
    );
    const week = await w.betaWeek();
    expect(week.person).toMatchObject({ id: marcPerson });
    expect(JSON.stringify(week)).not.toContain('Zéphyrin');
    expect(JSON.stringify(week)).toContain('Note de Marc');
  }, 120_000);

  it('`people.merge` qui créerait la personne gardée sous le nom du compte de Marc (liée à lui) : refusé depuis 5b, aucune personne créée ; temps et note de Claire restent sous son identifiant', async () => {
    const w = await team();
    await w.as(w.marc);
    const before = w.tables();
    expect(await refused(w.merge('Marc', 'Claire'))).toMatchObject({ code: 'FORBIDDEN', message: SELF_MERGE });
    expect(w.tables()).toEqual(before);
    expect(await w.personId('Marc')).toBeNull();
    expect(w.db().all<{ person_id: string; note: string | null }>('SELECT person_id, note FROM timesheets_entries ORDER BY quantity')).toEqual([
      { person_id: w.claire, note: null },
      { person_id: w.claire, note: 'Note Zéphyrin' },
    ]);
    expect(JSON.stringify(await w.betaWeek())).not.toContain('Zéphyrin');
  }, 120_000);

  it('le détour : Marc se délie, fusionne Claire dans sa personne déliée (les temps la suivent, elle n’est pas à lui), puis tente de se relier — refusé', async () => {
    const w = await team();
    await w.a.call('people.add', { name: 'Marc' });
    const marcPerson = (await w.personId('Marc'))!;
    await w.as(w.marc);
    await w.a.call('people.setAccount', { id: marcPerson, accountId: null });
    await w.merge('Marc', 'Claire');
    expect(w.db().all<{ person_id: string }>('SELECT person_id FROM timesheets_entries').every((e) => e.person_id === marcPerson)).toBe(true);
    const before = w.tables();
    expect(await refused(w.a.call('people.setAccount', { id: marcPerson, accountId: w.marc }))).toMatchObject({ code: 'FORBIDDEN', message: SELF });
    expect(w.tables()).toEqual(before);
    expect(JSON.stringify(await w.betaWeek())).not.toContain('Zéphyrin');
  }, 120_000);

  it('`unmerge`, `remove`, `markDistinct` et l’ancien nom repris au délier ne touchent jamais le compte lié d’une autre personne : Hugo reste sans compte', async () => {
    const w = await team();
    await w.as(w.marc);
    await w.merge('Hugo', 'Claire');
    await w.a.call('people.add', { name: 'Marc' });
    await w.a.call('people.unmerge', { id: w.hugo, alias: 'Claire' });
    await w.a.call('people.markDistinct', { names: ['Hugo', 'Hugues'] }).catch(() => undefined);
    await w.a.call('people.add', { name: 'Zoé' });
    await w.a.call('people.remove', { id: (await w.personId('Zoé'))! });
    expect(await w.accountOf(w.hugo)).toBeNull();
    const marcPerson = (await w.personId('Marc'))!;
    expect(await w.accountOf(marcPerson)).toBe(w.marc);
    expect(w.db().all<{ account_id: string | null }>('SELECT account_id FROM people WHERE account_id IS NOT NULL')).toEqual([{ account_id: w.marc }]);
  }, 120_000);
});
