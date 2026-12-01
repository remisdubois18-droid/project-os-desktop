/**
 * BAO-4, demande D4 (UC-18, D-274) — temps passés d'une personne fusionnée : `people.merge` appelle le port du module des temps dans sa
 * transaction ; les temps de la personne absorbée suivent la personne gardée, **sauf** dans un projet qui ne se modifie plus (clôturé,
 * archivé, à la corbeille) et, en équipe, quand la personne gardée est celle du compte qui fusionne (règle des fuites D-267).
 * Toujours par `app.call('people.merge', …)`, jamais par le port directement. Dates écrites en dur (semaine du lundi 16 novembre 2026).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_PRESETS } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const MON = '2026-11-16';
const TUE = '2026-11-17';
const WEEK = { start: '2026-11-16', end: '2026-11-22' } as const;
const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };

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

interface EntryLine {
  project_id: string;
  item_id: string;
  person_id: string;
  day: string;
  quantity: number;
  unit: string;
  updated_at: string;
  updated_by: string;
}

function tools(a: BackendApp) {
  const db = () => a.requireSession().db;
  return {
    db,
    action: (projectId: string, title: string) => a.call('items.create', { projectId, typeKey: 'action', title, fields: { charge: 10 } }),
    setFor: (projectId: string, personId: string, entries: { itemId: string; day: string; quantity: number | null; note?: string }[]) => a.call('timesheets.setFor', { projectId, personId, entries }),
    merge: (keep: string, absorb: string) => a.call('people.merge', { keep, absorb, confirmed: true }),
    entries: () => db().all<EntryLine>('SELECT project_id, item_id, person_id, day, quantity, unit, updated_at, updated_by FROM timesheets_entries ORDER BY project_id, item_id, day, person_id'),
    /** Où sont les temps : « personne jour quantité », triés. */
    held: (projectId?: string) =>
      db()
        .all<EntryLine>('SELECT project_id, item_id, person_id, day, quantity FROM timesheets_entries ORDER BY item_id, day, person_id')
        .filter((e) => projectId === undefined || e.project_id === projectId)
        .map((e) => [e.person_id, e.day, e.quantity]),
    visas: () => db().all<{ project_id: string; person_id: string; period_start: string; period_end: string; state: string }>('SELECT project_id, person_id, period_start, period_end, state FROM timesheets_visas ORDER BY project_id, person_id, period_start'),
    /** Visa posé directement (état d'avant la fusion ; qui vise n'est pas l'objet de ces essais). */
    visa: (projectId: string, personId: string, range: { start: string; end: string } = WEEK) =>
      db().run("INSERT INTO timesheets_visas (project_id, person_id, period_start, period_end, state, reason, created_at, created_by) VALUES (?, ?, ?, ?, 'approved', NULL, '2026-12-01T09:00:00.000Z', 'Marc')", projectId, personId, range.start, range.end),
    events: () => db().get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n,
    personId: async (name: string) => (await a.call('people.list')).people.find((p) => p.name === name)?.id ?? null,
  };
}

/** Espace individuel : Alpha, Beta, Gamma ; Claire et Paul inscrits. */
async function solo() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const create = async (name: string) => (await a.call('projects.create', { name, methodKey: 'exemple.simple_pilotage' })).id;
  const [alpha, beta, gamma] = [await create('Alpha'), await create('Beta'), await create('Gamma')];
  await a.call('people.add', { name: 'Claire' });
  const people = (await a.call('people.add', { name: 'Paul' })).people;
  const claire = people.find((p) => p.name === 'Claire')!.id;
  const paul = people.find((p) => p.name === 'Paul')!.id;
  const close = async (id: string) => {
    const p = (await a.call('projects.get', { id })).project;
    return a.call('projects.close', { id, rev: p.rev, kind: 'approved', comment: 'Clôture de l’essai.' });
  };
  return { a, alpha, beta, gamma, claire, paul, close, ...tools(a) };
}

describe('BAO-4 D4 : la fusion confirmée déplace les temps (espace individuel)', () => {
  it('1. Claire absorbée par Paul : ses temps suivent Paul (même jour : additionnés), plus aucune « personne retirée »', async () => {
    const w = await solo();
    const item = await w.action(w.alpha, 'Migration');
    await w.setFor(w.alpha, w.claire, [{ itemId: item.id, day: MON, quantity: 4 }, { itemId: item.id, day: TUE, quantity: 1 }]);
    await w.setFor(w.alpha, w.paul, [{ itemId: item.id, day: MON, quantity: 1 }]);
    const before = w.entries();
    const state = await w.merge('Paul', 'Claire');
    expect(state.people.map((p) => p.name)).toEqual(['Paul']);
    expect(w.held()).toEqual([[w.paul, MON, 5], [w.paul, TUE, 1]]);
    const s = await w.a.call('timesheets.summary', { projectId: w.alpha });
    expect(s.removedPeople).toEqual([]);
    expect(s.rows.find((r) => r.itemId === item.id)!.byPerson).toEqual([{ personId: w.paul, name: 'Paul', actual: 6 }]);
    // Une fusion n'est pas une saisie : ni date ni auteur de saisie réécrits (point 5).
    const moved = w.entries().find((e) => e.day === TUE)!;
    const was = before.find((e) => e.day === TUE)!;
    expect([moved.updated_at, moved.updated_by]).toEqual([was.updated_at, was.updated_by]);
  }, 120_000);

  it('2. personne gardée créée par la fusion : elle reçoit les temps ; nom hors liste absorbé, ou nom d’une personne déjà retirée : rien ne bouge', async () => {
    const w = await solo();
    const item = await w.action(w.alpha, 'Migration');
    await w.setFor(w.alpha, w.claire, [{ itemId: item.id, day: MON, quantity: 4 }]);
    await w.setFor(w.alpha, w.paul, [{ itemId: item.id, day: TUE, quantity: 2 }]);
    // Nom hors liste absorbé : aucune personne ne quitte la liste, aucun temps ne bouge.
    await w.merge('Paul', 'P. Durand');
    expect(w.held()).toEqual([[w.claire, MON, 4], [w.paul, TUE, 2]]);
    // Personne retirée de la liste, puis son nom absorbé plus tard : ce n'est plus la même personne, ses temps restent sans nom.
    await w.a.call('people.remove', { id: w.claire });
    await w.merge('Paul', 'Claire');
    expect(w.held()).toEqual([[w.claire, MON, 4], [w.paul, TUE, 2]]);
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).removedPeople).toEqual([{ personId: w.claire, entries: 1 }]);
    // Nom hors liste gardé, personne inscrite absorbée : la personne créée reçoit les temps.
    await w.a.call('people.add', { name: 'Hugo' });
    const hugo = (await w.personId('Hugo'))!;
    await w.setFor(w.alpha, hugo, [{ itemId: item.id, day: '2026-11-18', quantity: 3 }]);
    await w.merge('Hugues Martin', 'Hugo');
    const created = (await w.personId('Hugues Martin'))!;
    expect(created).toBeTruthy();
    expect(created).not.toBe(hugo);
    expect(w.held()).toEqual([[w.claire, MON, 4], [w.paul, TUE, 2], [created, '2026-11-18', 3]]);
  }, 120_000);

  it('3. projet clôturé, archivé ou à la corbeille : rien n’y suit, aucun visa n’y bouge ; projet actif : les temps suivent, élément à la corbeille compris ; aucun rattrapage à la réouverture', async () => {
    const w = await solo();
    const delta = (await w.a.call('projects.create', { name: 'Delta', methodKey: 'exemple.simple_pilotage' })).id;
    const a1 = await w.action(w.alpha, 'Migration');
    const a2 = await w.action(w.alpha, 'Reprise');
    const b1 = await w.action(w.beta, 'Recette');
    const g1 = await w.action(w.gamma, 'Bilan');
    const d1 = await w.action(delta, 'Abandon');
    await w.setFor(w.alpha, w.claire, [{ itemId: a1.id, day: MON, quantity: 4 }, { itemId: a2.id, day: TUE, quantity: 2 }]);
    await w.setFor(w.beta, w.claire, [{ itemId: b1.id, day: MON, quantity: 1 }, { itemId: b1.id, day: TUE, quantity: 1 }]);
    await w.setFor(w.beta, w.paul, [{ itemId: b1.id, day: MON, quantity: 1 }]);
    await w.setFor(w.gamma, w.claire, [{ itemId: g1.id, day: MON, quantity: 3 }]);
    await w.setFor(delta, w.claire, [{ itemId: d1.id, day: MON, quantity: 0.5 }]);
    // Paul : une période visée dans Beta, où Claire a des temps les mêmes jours ; Claire : une période visée dans Gamma.
    w.visa(w.beta, w.paul);
    w.visa(w.gamma, w.claire);
    await w.a.call('items.delete', { id: a2.id, rev: a2.rev });
    const closedBeta = await w.close(w.beta);
    expect(closedBeta.status).toBe('closed');
    const closedGamma = await w.close(w.gamma);
    expect((await w.a.call('projects.archive', { id: w.gamma, rev: closedGamma.rev })).status).toBe('archived');
    const pd = (await w.a.call('projects.get', { id: delta })).project;
    await w.a.call('projects.delete', { id: delta, rev: pd.rev });
    const visas = w.visas();

    await w.merge('Paul', 'Claire');

    // Alpha (actif) : tout suit, y compris le temps de l'élément à la corbeille.
    expect(w.held(w.alpha)).toEqual([[w.paul, MON, 4], [w.paul, TUE, 2]].sort());
    // Beta (clôturé), Gamma (archivé), Delta (à la corbeille) : aucune ligne écrite.
    expect(w.held(w.beta)).toEqual([[w.claire, MON, 1], [w.paul, MON, 1], [w.claire, TUE, 1]]);
    expect(w.held(w.gamma)).toEqual([[w.claire, MON, 3]]);
    expect(w.held(delta)).toEqual([[w.claire, MON, 0.5]]);
    expect(w.visas()).toEqual(visas);
    expect(w.visas()).toEqual([
      { project_id: w.beta, person_id: w.paul, period_start: WEEK.start, period_end: WEEK.end, state: 'approved' },
      { project_id: w.gamma, person_id: w.claire, period_start: WEEK.start, period_end: WEEK.end, state: 'approved' },
    ].sort((x, y) => (x.project_id < y.project_id ? -1 : 1)));
    expect((await w.a.call('timesheets.summary', { projectId: w.beta })).removedPeople).toEqual([{ personId: w.claire, entries: 2 }]);
    expect((await w.a.call('timesheets.summary', { projectId: w.gamma })).removedPeople).toEqual([{ personId: w.claire, entries: 1 }]);
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).removedPeople).toEqual([]);
    // L'élément d'Alpha restauré : son temps est sous Paul.
    const trashed = await w.a.call('items.get', { id: a2.id });
    await w.a.call('items.restore', { id: a2.id, rev: trashed.rev });
    const week = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON, personId: w.paul });
    expect(week.rows.find((r) => r.itemId === a2.id)!.cells).toEqual([{ day: TUE, quantity: 2 }]);
    // Beta rouvert après la fusion : aucun rattrapage.
    await w.a.call('projects.reopen', { id: w.beta, rev: closedBeta.rev, reason: 'Réouverture de l’essai.' });
    expect(w.held(w.beta)).toEqual([[w.claire, MON, 1], [w.paul, MON, 1], [w.claire, TUE, 1]]);
    expect(w.visas()).toEqual(visas);
  }, 120_000);

  it('4. même jour, même élément, autre unité : ce temps reste sous l’identifiant de la personne absorbée, compté parmi les personnes retirées', async () => {
    const w = await solo();
    const item = await w.action(w.alpha, 'Migration');
    await w.setFor(w.alpha, w.claire, [{ itemId: item.id, day: MON, quantity: 4 }, { itemId: item.id, day: TUE, quantity: 1 }]);
    await w.setFor(w.alpha, w.paul, [{ itemId: item.id, day: MON, quantity: 1 }]);
    // État d'après une migration de méthode : le temps de Claire du lundi date d'une autre unité.
    w.db().run("UPDATE timesheets_entries SET unit = 'h' WHERE person_id = ? AND day = ?", w.claire, MON);
    await w.merge('Paul', 'Claire');
    expect(w.entries().map((e) => [e.person_id, e.day, e.quantity, e.unit])).toEqual([[w.claire, MON, 4, 'h'], [w.paul, MON, 1, 'j'], [w.paul, TUE, 1, 'j']]);
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).removedPeople).toEqual([{ personId: w.claire, entries: 1 }]);
  }, 120_000);

  it('5. atomicité : le déplacement des temps échoue, toute la fusion est annulée (liste, alias, temps, visas)', async () => {
    const w = await solo();
    const item = await w.action(w.alpha, 'Migration');
    await w.setFor(w.alpha, w.claire, [{ itemId: item.id, day: MON, quantity: 4 }, { itemId: item.id, day: '2026-11-10', quantity: 1 }]);
    await w.setFor(w.alpha, w.paul, [{ itemId: item.id, day: TUE, quantity: 1 }]);
    w.visa(w.alpha, w.paul);
    w.visa(w.alpha, w.claire, { start: '2026-11-09', end: '2026-11-15' });
    const [people, entries, visas] = [await w.a.call('people.list'), w.entries(), w.visas()];
    w.db().exec("CREATE TEMP TRIGGER bao4_panne BEFORE UPDATE ON timesheets_entries BEGIN SELECT RAISE(ABORT, 'panne voulue par l''essai'); END");
    await refused(w.merge('Paul', 'Claire'));
    w.db().exec('DROP TRIGGER bao4_panne');
    expect(await w.a.call('people.list')).toEqual(people);
    expect(people.people.map((p) => [p.name, p.aliases.length])).toEqual([['Claire', 0], ['Paul', 0]]);
    expect(w.entries()).toEqual(entries);
    expect(w.visas()).toEqual(visas);
    // Sans la panne, la même fusion se fait.
    await w.merge('Paul', 'Claire');
    expect(w.held().every((e) => e[0] === w.paul)).toBe(true);
  }, 120_000);

  it('6. visas d’un projet actif : la période visée de Paul qui reçoit des temps de Claire perd son visa, sans ligne au Journal ; le visa de Claire suit', async () => {
    const w = await solo();
    const item = await w.action(w.alpha, 'Migration');
    await w.setFor(w.alpha, w.claire, [{ itemId: item.id, day: MON, quantity: 4 }, { itemId: item.id, day: '2026-11-10', quantity: 1 }]);
    await w.setFor(w.alpha, w.paul, [{ itemId: item.id, day: TUE, quantity: 1 }]);
    w.visa(w.alpha, w.paul);
    w.visa(w.alpha, w.claire, { start: '2026-11-09', end: '2026-11-15' });
    const events = w.events();
    await w.merge('Paul', 'Claire');
    expect(w.visas()).toEqual([{ project_id: w.alpha, person_id: w.paul, period_start: '2026-11-09', period_end: '2026-11-15', state: 'approved' }]);
    expect(w.events()).toBe(events);
  }, 120_000);

  it('9. défaire la fusion : les temps restent à la personne gardée, la personne absorbée n’est pas réinscrite', async () => {
    const w = await solo();
    const item = await w.action(w.alpha, 'Migration');
    await w.setFor(w.alpha, w.claire, [{ itemId: item.id, day: MON, quantity: 4 }]);
    await w.merge('Paul', 'Claire');
    const state = await w.a.call('people.unmerge', { id: w.paul, alias: 'Claire' });
    expect(state.people.map((p) => [p.name, p.aliases.length])).toEqual([['Paul', 0]]);
    expect(w.held()).toEqual([[w.paul, MON, 4]]);
  }, 120_000);

  it('10. historique : la fusion n’inscrit aucun événement, même quand elle déplace des temps et lève un visa', async () => {
    const w = await solo();
    const item = await w.action(w.alpha, 'Migration');
    await w.setFor(w.alpha, w.claire, [{ itemId: item.id, day: MON, quantity: 4 }]);
    w.visa(w.alpha, w.paul);
    const before = w.db().all('SELECT * FROM events ORDER BY seq');
    await w.merge('Paul', 'Claire');
    expect(w.held()).toEqual([[w.paul, MON, 4]]);
    expect(w.visas()).toEqual([]);
    expect(w.db().all('SELECT * FROM events ORDER BY seq')).toEqual(before);
    expect(await w.a.call('history.list', {})).toHaveLength(before.length);
  }, 120_000);

  it('11. export anonymisé après la fusion : ni « Claire » ni « Paul » en clair ; les temps portent l’identifiant de la personne gardée', async () => {
    const w = await solo();
    const item = await w.action(w.alpha, 'Migration');
    await w.setFor(w.alpha, w.claire, [{ itemId: item.id, day: MON, quantity: 4 }]);
    await w.merge('Paul', 'Claire');
    const dest = join(env!.root, 'export-anonyme.json');
    await w.a.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(dest, 'utf8');
    expect(text).not.toContain('Claire');
    expect(text).not.toContain('Paul');
    // Les temps désignent la personne gardée par son identifiant (les anciens événements, eux, ne sont pas réécrits).
    const table = (JSON.parse(text) as { tables: { name: string; rows: { person_id: string }[] }[] }).tables.find((t) => t.name === 'timesheets_entries')!;
    expect(table.rows.map((r) => r.person_id)).toEqual([w.paul]);
    expect(w.held()).toEqual([[w.paul, MON, 4]]);
  }, 120_000);

  it('8 (f). espace individuel : la personne gardée porte l’identifiant du profil du poste, les temps suivent quand même (l’exception ne vaut qu’en équipe)', async () => {
    const w = await solo();
    const item = await w.action(w.alpha, 'Migration');
    await w.setFor(w.alpha, w.claire, [{ itemId: item.id, day: MON, quantity: 4 }]);
    // État laissé par un ancien lien : Paul porte l'identifiant de l'acteur du poste.
    w.db().run('UPDATE people SET account_id = ? WHERE id = ?', w.a.requireSession().actor.id, w.paul);
    expect((await w.a.call('access.status')).team).toBe(false);
    await w.merge('Paul', 'Claire');
    expect(w.held()).toEqual([[w.paul, MON, 4]]);
  }, 120_000);
});

/** Équipe : Marc (Administrateur), Paul (compte lié à la personne « Paul »), Rémi (rôles donnés par l'essai) ; Claire et Hugo sans compte. */
async function team(remiRoles: (alpha: string, beta: string) => readonly [string, Scope][]) {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  const t = tools(a);
  const a1 = await t.action(alpha, 'Migration');
  const b1 = await t.action(beta, 'Ailleurs');
  const marc = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!.id;
  const preset = (key: string): readonly AccessPermission[] => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
  const account = async (name: string, roles: readonly [string, Scope][]) => {
    const acc = await a.call('access.createAccount', { name });
    for (const [key, scope] of roles) {
      const role = await a.call('access.createRole', { name: `${key} de ${name} (${scope.kind === 'project' ? scope.projectId.slice(0, 6) : 'espace'})`, permissions: [...preset(key)] });
      await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    }
    return acc.id;
  };
  const paulAccount = await account('Paul', [['contributeur', WS]]);
  const remi = await account('Rémi', remiRoles(alpha, beta));
  for (const name of ['Marc', 'Paul', 'Claire', 'Hugo']) await a.call('people.add', { name });
  const claire = (await t.personId('Claire'))!;
  const paul = (await t.personId('Paul'))!;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const denials = () => t.db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
  return { a, alpha, beta, a1, b1, marc, remi, paulAccount, claire, paul, as, denials, ...t };
}

/** Réponse sans identifiants ni dates (ils diffèrent d'un espace à l'autre). */
const shape = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (key, value: unknown) => (/^id$|Id$|At$|^at$/.test(key) && value !== null ? '…' : value)));

describe('BAO-4 D4 : droits et fuites (équipe)', () => {
  it('7. un Responsable d’Alpha seulement fusionne Claire (temps dans Beta, qu’il ne lit pas) avec Paul : réponse, historique et refus identiques à une fusion sans temps ; les temps de Beta suivent', async () => {
    const run = async (withTimes: boolean) => {
      const w = await team((alpha) => [['responsable-projet', { kind: 'project', projectId: alpha }]]);
      if (withTimes) await w.setFor(w.beta, w.claire, [{ itemId: w.b1.id, day: MON, quantity: 3, note: 'Note Zéphyrin' }, { itemId: w.b1.id, day: TUE, quantity: 2 }]);
      await w.as(w.remi);
      // L'historique que ce compte lit : celui d'Alpha (celui de l'espace lui est refusé par ses droits, il n'est pas demandé) ; et, lu en
      // base, tout l'historique de l'espace hors le changement de compte provoqué par l'essai.
      const history = async () => JSON.stringify(await w.a.call('history.list', { projectId: w.alpha }));
      const stored = () => w.db().all("SELECT * FROM events WHERE action <> 'access.account_selected' ORDER BY seq");
      const [before, events, denials] = [await history(), stored(), w.denials()];
      const answer = await w.merge('Paul', 'Claire');
      expect(await history()).toBe(before);
      expect(stored()).toEqual(events);
      expect(w.denials()).toBe(denials);
      expect(Object.keys(answer).sort()).toEqual(Object.keys(await w.a.call('people.list')).sort());
      const out = { answer: shape(answer), held: w.held(w.beta), paul: w.paul };
      env!.cleanup();
      env = undefined;
      return out;
    };
    const withTimes = await run(true);
    const without = await run(false);
    expect(withTimes.answer).toEqual(without.answer);
    expect(JSON.stringify(withTimes.answer)).not.toContain('Zéphyrin');
    expect(withTimes.held).toEqual([[withTimes.paul, MON, 3], [withTimes.paul, TUE, 2]]);
    expect(without.held).toEqual([]);
  }, 240_000);

  const remiOfBoth = (alpha: string, beta: string): readonly [string, Scope][] => [
    ['responsable-projet', { kind: 'project', projectId: alpha }],
    ['observateur', { kind: 'project', projectId: beta }],
  ];
  /** Claire a des temps dans Alpha et dans Beta (avec une note), saisis par Marc. */
  async function world() {
    const w = await team(remiOfBoth);
    await w.setFor(w.alpha, w.claire, [{ itemId: w.a1.id, day: MON, quantity: 2 }]);
    await w.setFor(w.beta, w.claire, [{ itemId: w.b1.id, day: MON, quantity: 3, note: 'Note Zéphyrin' }]);
    const stay = [[w.claire, MON, 2], [w.claire, MON, 3]].sort();
    const follow = (id: string) => [[id, MON, 2], [id, MON, 3]];
    return { ...w, stay, follow, sorted: () => w.held().sort() };
  }

  // EQUIPE-DROITS 5b (D-274, Q-5a-1, passage CH-272) : en équipe, la fusion dans sa propre personne est refusée (`FORBIDDEN`) ; un autre la fait.
  // Ancienne attente de 8 (a) et 8 (b) : la fusion était faite (alias posé, personne créée liée), seuls les temps ne suivaient pas.
  const SELF_MERGE = 'Vous ne pouvez pas fusionner un nom dans votre propre personne : demandez-le à un autre chef de projet ou à l’administrateur.';
  it('8 (a). sa propre personne : Rémi (Responsable d’Alpha, Observateur de Beta) absorbe Claire — refusé (EQUIPE-DROITS 5b), rien d’écrit, les temps ne suivent pas, il ne lit rien de plus dans Beta', async () => {
    const w = await world();
    await w.a.call('people.add', { name: 'Rémi' });
    const remiPerson = (await w.personId('Rémi'))!;
    expect((await w.a.call('people.list')).people.find((p) => p.id === remiPerson)!.accountId).toBe(w.remi);
    await w.as(w.remi);
    const seen = async () => ({ week: await w.a.call('timesheets.week', { projectId: w.beta, weekOf: MON }), summary: await w.a.call('timesheets.summary', { projectId: w.beta }) });
    const before = await seen();
    const denials = w.denials();
    const listBefore = await w.a.call('people.list');
    expect(await refused(w.merge('Rémi', 'Claire'))).toMatchObject({ code: 'FORBIDDEN', message: SELF_MERGE });
    // Rien n'est écrit : Claire reste dans la liste, la personne de Rémi n'a aucune autre écriture.
    expect(await w.a.call('people.list')).toEqual(listBefore);
    expect((await w.a.call('people.list')).people.find((p) => p.id === remiPerson)!.aliases).toEqual([]);
    // Les temps de Claire ne suivent pas : ni dans Alpha, ni dans Beta.
    expect(w.sorted()).toEqual(w.stay);
    const after = await seen();
    // Rien de plus lu : ni alias, ni jour, ni total.
    expect(after).toEqual(before);
    expect(after.week.person).toMatchObject({ id: remiPerson });
    expect(after.week.rows.flatMap((r) => r.cells)).toEqual([]);
    expect(after.summary.rows.find((r) => r.itemId === w.b1.id)).toMatchObject({ actual: 3 });
    expect(after.summary.rows.every((r) => r.byPerson === undefined)).toBe(true);
    expect(JSON.stringify(after)).not.toContain('Zéphyrin');
    expect(w.denials()).toBe(denials);
  }, 120_000);

  it('8 (b). personne gardée créée par la fusion sous le nom du compte qui fusionne, et qui lui serait liée : refusé (EQUIPE-DROITS 5b), aucune personne créée, les temps ne suivent pas', async () => {
    const w = await world();
    await w.as(w.remi);
    const listBefore = await w.a.call('people.list');
    expect(await refused(w.merge('Rémi', 'Claire'))).toMatchObject({ code: 'FORBIDDEN', message: SELF_MERGE });
    expect(await w.a.call('people.list')).toEqual(listBefore);
    expect(listBefore.people.find((p) => p.name === 'Rémi')).toBeUndefined();
    expect(w.sorted()).toEqual(w.stay);
  }, 120_000);

  it('8 (c). personne gardée créée sous ce nom alors que le compte qui fusionne est déjà lié à une autre personne : elle n’est pas la sienne, les temps suivent', async () => {
    const w = await world();
    // Robert est la personne du compte de Rémi (lien posé avant que le compte ne change de nom).
    await w.a.call('people.add', { name: 'Robert' });
    w.db().run('UPDATE people SET account_id = ? WHERE name = ?', w.remi, 'Robert');
    await w.as(w.remi);
    const state = await w.merge('Rémi', 'Claire');
    const created = state.people.find((p) => p.name === 'Rémi')!;
    expect(created.accountId).toBeNull();
    expect(w.sorted()).toEqual(w.follow(created.id).sort());
  }, 120_000);

  it('8 (d). personne gardée liée à un autre compte — limite R1-2 : Marc, Responsable des deux projets, fusionne Claire vers « Rémi », les temps suivent Rémi', async () => {
    const w = await world();
    await w.a.call('people.add', { name: 'Rémi' });
    const remiPerson = (await w.personId('Rémi'))!;
    await w.merge('Rémi', 'Claire');
    expect(w.sorted()).toEqual(w.follow(remiPerson).sort());
  }, 120_000);

  it('8 (e). personne gardée liée à aucun compte : les temps suivent', async () => {
    const w = await world();
    const hugo = (await w.personId('Hugo'))!;
    await w.as(w.remi);
    await w.merge('Hugo', 'Claire');
    expect(w.sorted()).toEqual(w.follow(hugo).sort());
  }, 120_000);
});
