/**
 * BAO-4, demande D4 (UC-18, D-274) — temps passés d'une personne fusionnée : `people.merge` appelle le port du module des temps dans sa
 * transaction ; les temps de la personne absorbée suivent la personne gardée, **sauf** dans un projet qui ne se modifie plus (clôturé,
 * archivé, à la corbeille). V1 individuelle (D-313) : les cas d'équipe sont retirés.
 * Toujours par `app.call('people.merge', …)`, jamais par le port directement. Dates écrites en dur (semaine du lundi 16 novembre 2026).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const MON = '2026-11-16';
const TUE = '2026-11-17';
const WEEK = { start: '2026-11-16', end: '2026-11-22' } as const;
const WS = { kind: 'workspace' } as const;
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
    await w.merge('Paul', 'Claire');
    expect(w.held()).toEqual([[w.paul, MON, 4]]);
  }, 120_000);
});
