/**
 * EQUIPE-DROITS, étape 5b (UC-36, UC-18 ; D-274, décision de la coordination Q-5a-1, par analogie avec la réponse 10 « Pas soi-même ») — en
 * équipe, on ne fusionne pas un nom dans sa propre personne : `people.merge` refuse (`FORBIDDEN`, un seul texte) une fusion dont la personne
 * gardée **est** liée au compte de l'acteur, ou **le devient** (créée sous le nom de son compte et liée à lui), administrateur compris ; un autre
 * chef de projet ou l'administrateur la fait. Le refus vient après ceux d'aujourd'hui (`planMerge`, deux comptes) et avant toute écriture ;
 * aucun refus de droit n'est inscrit. Hors équipe, rien ne change.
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
 * Équipe : l'Administrateur (« Admin ») ; Marc, Responsable d'Alpha (ce qui lui donne `people.merge`) et Contributeur de Beta ; Paul,
 * Responsable d'Alpha. Personnes : Claire et Hugo, sans compte. Un élément de Beta est confié à « Claire » (champ « Responsable ») ; Claire y a
 * 3 j avec une note, et 2 j dans Alpha, saisis par l'Administrateur. Aucune personne « Paul » : le nom du compte de Paul reste hors liste.
 * Main rendue à l'Administrateur.
 */
async function team() {
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
  const b1 = await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Chez Claire', fields: { charge: 10, responsable: 'Claire' } });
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
  const marc = await account('Marc', [['responsable-projet', { kind: 'project', projectId: alpha }], ['contributeur', { kind: 'project', projectId: beta }]]);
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
    people: db().all('SELECT id, name, account_id, created_at FROM people ORDER BY id'),
    aliases: db().all('SELECT alias, person_id, position, confirmed_at, confirmed_by FROM people_aliases ORDER BY person_id, position'),
    distinct: db().all('SELECT * FROM people_distinct ORDER BY name_a, name_b'),
    entries: db().all('SELECT project_id, item_id, person_id, day, quantity, unit, note, updated_at, updated_by FROM timesheets_entries ORDER BY project_id, item_id, day, person_id'),
    visas: db().all('SELECT * FROM timesheets_visas ORDER BY project_id, person_id, period_start'),
    events: db().all("SELECT seq, action FROM events WHERE action <> 'access.account_selected' ORDER BY seq"),
  });
  const denials = () => db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
  /** Ce que le compte courant reçoit sur l'élément de Claire dans Beta (où Marc n'est que Contributeur). */
  const claireRow = async () => {
    const row = (await a.call('timesheets.summary', { projectId: beta })).rows.find((r) => r.itemId === b1.id)!;
    return { canReestimate: row.canReestimate, minePlanned: row.minePlanned, mine: row.mine };
  };
  const betaWeek = () => a.call('timesheets.week', { projectId: beta, weekOf: MON });
  const merge = (keep: string, absorb: string) => a.call('people.merge', { keep, absorb, confirmed: true });
  /** La personne « Marc », liée au compte de Marc (inscrite par l'Administrateur sous le nom du compte). */
  const marcPerson = async () => {
    await a.call('people.add', { name: 'Marc' });
    const id = (await personId('Marc'))!;
    expect((await a.call('people.list')).people.find((p) => p.id === id)!.accountId).toBe(marc);
    return id;
  };
  return { a, alpha, beta, a1, b1, admin, marc, paul, claire, hugo, db, personId, setFor, as, tables, denials, claireRow, betaWeek, merge, marcPerson };
}

describe('EQUIPE-DROITS 5b — Marc ne fusionne pas « Claire » dans sa propre personne', () => {
  it('personne « Marc » liée à son compte : refusé, rien d’écrit (liste, alias, temps, notes) ; « réestimer » et « son prévu » sur l’élément de Claire inchangés ; aucun refus de droit inscrit', async () => {
    const w = await team();
    const mine = await w.marcPerson();
    await w.as(w.marc);
    const rowBefore = await w.claireRow();
    // Point de départ : Marc, Contributeur de Beta, n'est pas en charge de l'élément de Claire (sans 5b, la fusion le rendait « en charge »).
    expect(rowBefore).toEqual({ canReestimate: false, minePlanned: undefined, mine: 0 });
    const weekBefore = await w.betaWeek();
    const before = w.tables();
    const denials = w.denials();
    expect(await refused(w.merge('Marc', 'Claire'))).toMatchObject({ code: 'FORBIDDEN', message: SELF_MERGE });
    expect(w.tables()).toEqual(before);
    expect(w.denials()).toBe(denials);
    expect(await w.claireRow()).toEqual(rowBefore);
    const week = await w.betaWeek();
    expect(week).toEqual(weekBefore);
    expect(week.person).toMatchObject({ id: mine });
    expect(week.personAliases ?? []).toEqual([]);
    expect(JSON.stringify(week)).not.toContain('Zéphyrin');
    const list = await w.a.call('people.list');
    expect(list.people.find((p) => p.id === mine)!.aliases).toEqual([]);
    expect(list.people.find((p) => p.id === w.claire)).toMatchObject({ name: 'Claire', accountId: null, aliases: [] });
  }, 120_000);

  it('personne gardée créée par la fusion sous le nom du compte de Marc, et qui lui serait liée : refusé, aucune personne créée', async () => {
    const w = await team();
    await w.as(w.marc);
    const before = w.tables();
    const denials = w.denials();
    expect(await refused(w.merge('Marc', 'Claire'))).toMatchObject({ code: 'FORBIDDEN', message: SELF_MERGE });
    // Écriture absorbée hors liste : la personne « Marc » n'est pas créée non plus.
    expect(await refused(w.merge('Marc', 'M. Martin'))).toMatchObject({ code: 'FORBIDDEN', message: SELF_MERGE });
    expect(w.tables()).toEqual(before);
    expect(w.denials()).toBe(denials);
    expect(await w.personId('Marc')).toBeNull();
    expect(await w.claireRow()).toEqual({ canReestimate: false, minePlanned: undefined, mine: 0 });
  }, 120_000);

  it('le refus ne dit rien de plus : même code et même texte, que Claire porte des temps ou non, que la personne existe ou soit à créer, et pour l’administrateur', async () => {
    const w = await team();
    await w.a.call('people.add', { name: 'Admin' });
    expect(await w.personId('Admin')).not.toBeNull();
    const seen: unknown[] = [];
    // L'administrateur, dont la personne « Admin » est liée à son compte : pas exempté.
    seen.push(await refused(w.merge('Admin', 'Claire')));
    seen.push(await refused(w.merge('Admin', 'Hugo')));
    await w.as(w.marc);
    seen.push(await refused(w.merge('Marc', 'Claire')));
    seen.push(await refused(w.merge('Marc', 'Hugo')));
    seen.push(await refused(w.merge('Marc', 'Inconnu Total')));
    await w.as(w.admin);
    await w.marcPerson();
    await w.as(w.marc);
    seen.push(await refused(w.merge('Marc', 'Claire')));
    seen.push(await refused(w.merge('Marc', 'Hugo')));
    for (const e of seen) expect(e).toEqual(expect.objectContaining({ code: 'FORBIDDEN', message: SELF_MERGE }));
    expect(new Set(seen.map((e) => JSON.stringify(e))).size).toBe(1);
  }, 120_000);
});

describe('EQUIPE-DROITS 5b — un autre compte fait la fusion', () => {
  it('l’administrateur fusionne « Claire » dans « Marc » : permis ; les temps et les notes de Claire suivent Marc', async () => {
    const w = await team();
    const mine = await w.marcPerson();
    const state = await w.merge('Marc', 'Claire');
    expect(state.people.find((p) => p.id === mine)).toMatchObject({ accountId: w.marc, aliases: [{ name: 'Claire', confirmedBy: 'Admin' }] });
    expect(w.db().all<{ person_id: string; note: string | null }>('SELECT person_id, note FROM timesheets_entries ORDER BY quantity')).toEqual([
      { person_id: mine, note: null },
      { person_id: mine, note: 'Note Zéphyrin' },
    ]);
    await w.as(w.marc);
    expect(JSON.stringify(await w.betaWeek())).toContain('Note Zéphyrin');
  }, 120_000);

  it('Paul (autre responsable) fusionne « Claire » dans « Marc » : permis, les temps suivent Marc ; personne « Marc » créée par Paul sous le nom du compte de Marc : permis', async () => {
    const w = await team();
    const mine = await w.marcPerson();
    await w.as(w.paul);
    await w.merge('Marc', 'Claire');
    expect(w.db().all<{ person_id: string }>('SELECT DISTINCT person_id FROM timesheets_entries')).toEqual([{ person_id: mine }]);
    // Seconde équipe : la personne « Marc » n'existe pas encore, Paul la crée par la fusion ; elle est liée au compte de Marc.
    env!.cleanup();
    env = undefined;
    const v = await team();
    await v.as(v.paul);
    const created = (await v.merge('Marc', 'Claire')).people.find((p) => p.name === 'Marc')!;
    expect(created).toMatchObject({ accountId: v.marc, aliases: [{ name: 'Claire', confirmedBy: 'Paul' }] });
    expect(v.db().all<{ person_id: string }>('SELECT DISTINCT person_id FROM timesheets_entries')).toEqual([{ person_id: created.id }]);
  }, 240_000);
});

describe('EQUIPE-DROITS 5b — ce qui reste permis à Marc, et les refus d’avant', () => {
  it('Marc fusionne « Claire » dans « Hugo » (sans compte) : permis, les temps suivent Hugo', async () => {
    const w = await team();
    await w.marcPerson();
    await w.as(w.marc);
    await w.merge('Hugo', 'Claire');
    expect(w.db().all<{ person_id: string }>('SELECT DISTINCT person_id FROM timesheets_entries')).toEqual([{ person_id: w.hugo }]);
  }, 120_000);

  it('personne gardée créée sous le nom du compte de Marc alors que ce compte est déjà lié à une autre personne : elle n’est pas la sienne, permis (8 (c) de BAO-4)', async () => {
    const w = await team();
    // Robert est la personne du compte de Marc (lien posé avant que le compte ne change de nom).
    await w.a.call('people.add', { name: 'Robert' });
    w.db().run('UPDATE people SET account_id = ? WHERE name = ?', w.marc, 'Robert');
    await w.as(w.marc);
    const created = (await w.merge('Marc', 'Claire')).people.find((p) => p.name === 'Marc')!;
    expect(created.accountId).toBeNull();
    expect(w.db().all<{ person_id: string }>('SELECT DISTINCT person_id FROM timesheets_entries')).toEqual([{ person_id: created.id }]);
  }, 120_000);

  it('le détour de 5a : Marc fusionne « Claire » dans sa personne « Marc » déliée — permis (les temps la suivent, elle n’est pas à lui) ; il ne s’y relie pas lui-même', async () => {
    const w = await team();
    const mine = await w.marcPerson();
    await w.as(w.marc);
    await w.a.call('people.setAccount', { id: mine, accountId: null });
    await w.merge('Marc', 'Claire');
    expect(w.db().all<{ person_id: string }>('SELECT DISTINCT person_id FROM timesheets_entries')).toEqual([{ person_id: mine }]);
    expect(await refused(w.a.call('people.setAccount', { id: mine, accountId: w.marc }))).toMatchObject({ code: 'FORBIDDEN' });
  }, 120_000);

  it('Marc fusionne « Paul » (nom d’un compte) dans « Marc » : le refus des deux comptes (`VALIDATION`), pas celui de 5b ; une personne liée ne s’absorbe pas non plus', async () => {
    const w = await team();
    await w.marcPerson();
    await w.as(w.marc);
    const before = w.tables();
    expect(await refused(w.merge('Marc', 'Paul'))).toMatchObject({ code: 'VALIDATION', message: '« Marc » et « Paul » sont deux comptes de l’équipe : deux comptes ne se fusionnent pas.' });
    // L'autre sens : la personne « Marc », liée, ne s'absorbe pas (`planMerge`) — refus d'avant, inchangé.
    expect(await refused(w.merge('Claire', 'Marc'))).toMatchObject({ code: 'VALIDATION' });
    expect(w.tables()).toEqual(before);
  }, 120_000);
});

describe('EQUIPE-DROITS 5b — poste seul : rien ne change', () => {
  it('hors équipe, la personne gardée porte l’identifiant de l’acteur du poste : la fusion est faite et les temps suivent (8 (f) de BAO-4)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Solo' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const item = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
    await a.call('people.add', { name: 'Claire' });
    const people = (await a.call('people.add', { name: 'Paul' })).people;
    const claire = people.find((p) => p.name === 'Claire')!.id;
    const paul = people.find((p) => p.name === 'Paul')!.id;
    await a.call('timesheets.setFor', { projectId: alpha, personId: claire, entries: [{ itemId: item.id, day: MON, quantity: 4 }] });
    a.requireSession().db.run('UPDATE people SET account_id = ? WHERE id = ?', a.requireSession().actor.id, paul);
    expect((await a.call('access.status')).team).toBe(false);
    const state = await a.call('people.merge', { keep: 'Paul', absorb: 'Claire', confirmed: true });
    expect(state.people.find((p) => p.id === paul)!.aliases.map((x) => x.name)).toEqual(['Claire']);
    expect(a.requireSession().db.all<{ person_id: string }>('SELECT person_id FROM timesheets_entries')).toEqual([{ person_id: paul }]);
  }, 60_000);
});
