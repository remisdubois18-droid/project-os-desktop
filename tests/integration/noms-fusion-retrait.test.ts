/**
 * Liste des personnes : une fiche renommée peut être absorbée par une fusion, ses autres écritures la suivent ; retirer une personne retire aussi
 * son taux et sa capacité ; un ancien nom resté dans un projet compte avant le retrait.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { directoryOf } from '../../src/core/people';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const people = async () => (await app.call('people.list')).people;
const idOf = async (name: string) => (await people()).find((p) => p.name === name)!.id;
const rename = async (from: string, to: string) => app.call('people.rename', { id: await idOf(from), name: to });
const task = (responsable: string) => app.call('items.create', { projectId, typeKey: 'action', title: 'Relire', fields: { responsable } });
const count = (table: string) => Number(app.requireSession().db.get<{ n: number }>(`SELECT count(*) AS n FROM ${table}`)!.n);
const rate = async (name: string, amount: number | null) => app.call('resources.setRate', { personId: await idOf(name), amount, currency: '€', unit: 'j' });

describe('fusion d’une fiche renommée', () => {
  it('elle est absorbée, son ancien nom la suit avec sa confirmation d’origine, et tout prend le nom gardé', async () => {
    const t = await task('Zoé Lambda');
    await app.call('people.add', { name: 'Zoé Omega' });
    await rename('Zoé Lambda', 'Zoe Omega L.');
    app.requireSession().db.run("UPDATE people_aliases SET confirmed_at = '2030-01-02T03:04:05.000Z', confirmed_by = 'Autre Personne'");
    await app.call('people.merge', { keep: 'Zoé Omega', absorb: 'Zoe Omega L.', confirmed: true });
    const kept = await people();
    expect(kept.map((p) => p.name)).toEqual(['Zoé Omega']);
    expect(kept[0]!.aliases).toEqual([
      { name: 'Zoé Lambda', confirmedAt: '2030-01-02T03:04:05.000Z', confirmedBy: 'Autre Personne' },
      { name: 'Zoe Omega L.', confirmedAt: expect.any(String), confirmedBy: 'Testeur' },
    ]);
    expect((await app.call('items.get', { id: t.id })).fields.responsable).toBe('Zoé Omega');
    // Une écriture qui l'a suivie se défait aussi seule.
    await app.call('people.unmerge', { id: kept[0]!.id, alias: 'Zoé Lambda' });
    expect((await people())[0]!.aliases.map((a) => a.name)).toEqual(['Zoe Omega L.']);
  });

  it('fusion défaite : la fiche revient avec ses anciens noms et ses jours de travail, même après une seconde fusion', async () => {
    for (const name of ['Aa Un', 'Kk Garde', 'Zz Fin']) await app.call('people.add', { name });
    const span = { from: '2027-02-02', to: '2027-02-02', part: 'day' as const };
    await app.call('workcal.setPerson', { account: null, name: 'Aa Un', rhythms: [], off: [span], worked: [] });
    await rename('Aa Un', 'Bb Deux');
    await rename('Kk Garde', 'Kk Gardien');
    const merge = (keep: string, absorb: string) => app.call('people.merge', { keep, absorb, confirmed: true });
    const list = async () => (await people()).map((p) => [p.name, p.aliases.map((a) => a.name)]);
    await merge('Kk Gardien', 'Bb Deux');
    await merge('Zz Fin', 'Kk Gardien');
    await app.call('people.unmerge', { id: await idOf('Zz Fin'), alias: 'Kk Gardien' });
    expect(await list()).toEqual([['Kk Gardien', ['Kk Garde', 'Aa Un', 'Bb Deux']], ['Zz Fin', []]]);
    await app.call('people.unmerge', { id: await idOf('Kk Gardien'), alias: 'Bb Deux' });
    expect(await list()).toEqual([['Bb Deux', ['Aa Un']], ['Kk Gardien', ['Kk Garde']], ['Zz Fin', []]]);
    expect((await app.call('workcal.get')).people.map((p) => p.name)).toEqual(['Bb Deux']);
  });

  it('le nom absorbé repris par la fiche gardée : ses anciens noms deviennent les siens', async () => {
    for (const name of ['Aa Un', 'Kk Garde']) await app.call('people.add', { name });
    await rename('Aa Un', 'Bb Deux');
    await app.call('people.merge', { keep: 'Kk Garde', absorb: 'Bb Deux', confirmed: true });
    await rename('Kk Garde', 'Bb Deux');
    await app.call('people.unmerge', { id: await idOf('Bb Deux'), alias: 'Kk Garde' });
    expect((await people()).map((p) => [p.name, p.aliases.map((a) => a.name)])).toEqual([['Bb Deux', ['Aa Un']]]);
  });

  it('renommée après avoir reçu un taux, puis absorbée : le taux suit la personne gardée', async () => {
    await app.call('people.add', { name: 'Zoé Lambda' });
    await app.call('people.add', { name: 'Zoé Omega' });
    await rate('Zoé Lambda', 400);
    await rename('Zoé Lambda', 'Zoe Omega L.');
    await app.call('people.merge', { keep: 'Zoé Omega', absorb: 'Zoe Omega L.', confirmed: true });
    const card = await app.call('resources.person', { personId: await idOf('Zoé Omega') });
    expect(card.rate?.entries.map((e) => e.amount)).toEqual([400]);
  });

  it('trop d’écritures pour une seule personne : refus, rien n’est écrit', async () => {
    const db = app.requireSession().db;
    for (const name of ['Zoé Lambda', 'Zoé Omega']) await app.call('people.add', { name });
    for (const [name, n] of [['Zoé Lambda', 30], ['Zoé Omega', 20]] as const) {
      const id = await idOf(name);
      for (let i = 1; i <= n; i++) db.run("INSERT INTO people_aliases (alias, person_id, position, confirmed_at, confirmed_by) VALUES (?, ?, ?, '2030-01-01T00:00:00.000Z', 'Testeur')", `${name} ${i}`, id, i);
    }
    const before = directoryOf(await app.call('people.list'));
    await expect(app.call('people.merge', { keep: 'Zoé Omega', absorb: 'Zoé Lambda', confirmed: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('écritures au plus') });
    expect(directoryOf(await app.call('people.list'))).toEqual(before);
  });
});

describe('retrait d’une personne', () => {
  it('son taux et sa capacité partent avec elle ; ceux des autres restent', async () => {
    for (const name of ['Zoé Lambda', 'Noa Persan']) {
      await app.call('people.add', { name });
      await rate(name, 400);
      await app.call('resources.setCapacity', { personId: await idOf(name), unit: 'j', period: 'week', capacity: 4 });
    }
    await app.call('people.remove', { id: await idOf('Zoé Lambda') });
    const noa = await idOf('Noa Persan');
    for (const table of ['resources_rates', 'resources_capacities', 'resources_known_people']) expect(app.requireSession().db.all(`SELECT person_id FROM ${table}`), table).toEqual([{ person_id: noa }]);
  });

  it('le taux resté sous une fiche absorbée, ou sous une fiche retirée par une version d’avant, part aussi', async () => {
    for (const name of ['Zoé Lambda', 'Zoé Omega', 'Noa Persan']) await app.call('people.add', { name });
    await rate('Zoé Lambda', 400);
    await rate('Noa Persan', 300);
    await app.call('people.merge', { keep: 'Zoé Omega', absorb: 'Zoé Lambda', confirmed: true });
    app.requireSession().db.run('DELETE FROM people WHERE id = ?', await idOf('Noa Persan'));
    // La prochaine écriture du module oublie la fiche retirée : plus rien ne peut rendre son taux.
    await app.call('people.add', { name: 'Ana Ruiz' });
    await rate('Ana Ruiz', 200);
    await rate('Ana Ruiz', null);
    expect(count('resources_rates')).toBe(2);
    await app.call('people.remove', { id: await idOf('Zoé Omega') });
    expect(count('resources_rates')).toBe(0);
  });

  it('le taux d’une autre personne reste : refaire une fusion défaite le rend', async () => {
    for (const name of ['Luc Aa', 'Luc Bb', 'Zoé Cc']) await app.call('people.add', { name });
    for (const [name, amount] of [['Luc Aa', 400], ['Luc Bb', 500], ['Zoé Cc', 100]] as const) await rate(name, amount);
    const luc = await idOf('Luc Aa');
    const merge = () => app.call('people.merge', { keep: 'Luc Aa', absorb: 'Luc Bb', confirmed: true });
    await merge();
    await app.call('people.unmerge', { id: luc, alias: 'Luc Bb' });
    await app.call('people.remove', { id: await idOf('Zoé Cc') });
    await merge();
    expect((await app.call('resources.person', { personId: luc })).rate?.entries.map((e) => e.amount).sort()).toEqual([400, 500]);
  });

  it('un ancien nom resté dans un projet qui n’a pas suivi compte encore : le refus dit le nom à chercher', async () => {
    const t = await task('Zoé Lambda');
    await rename('Zoé Lambda', 'Zoé Omega');
    // Comme un projet partagé ouvert en lecture : il garde l'ancien nom.
    const old = () => app.requireSession().db.run("UPDATE items SET fields = json_set(fields, '$.responsable', 'Zoé Lambda') WHERE id = ?", t.id);
    old();
    const refusal = async () => app.call('people.remove', { id: await idOf('Zoé Omega') }).then(() => null, (e: { message: string }) => e.message);
    expect(await refusal()).toBe('« Zoé Omega » est citée dans 1 élément, sous son autre écriture « Zoé Lambda » : choisissez d’abord une autre personne à ces endroits, ou fusionnez cette fiche avec une autre.');
    await task('Zoé Omega');
    expect(await refusal()).toContain('est citée dans 2 éléments, dont certains sous son autre écriture « Zoé Lambda » :');
  });

  it('base où un ancien nom est resté : un nouveau renommage, ou une fusion, le rattrape partout, d’un seul geste', async () => {
    const { db } = app.requireSession();
    const program = await app.call('portfolio.saveProgram', { name: 'Relation', owner: 'Aa Un' });
    const t = await task('Aa Un');
    await rename('Aa Un', 'Bb Deux');
    const older = () => {
      db.run("UPDATE portfolio_programs SET owner = 'Aa Un'");
      db.run("UPDATE items SET fields = json_set(fields, '$.responsable', 'Aa Un') WHERE id = ?", t.id);
    };
    const seen = async () => [(await app.call('portfolio.programs')).programs.find((x) => x.id === program.id)!.owner, (await app.call('items.get', { id: t.id })).fields.responsable];
    older();
    const seq = db.get<{ n: number }>('SELECT max(seq) AS n FROM events')!.n;
    await rename('Bb Deux', 'Cc Trois');
    expect(await seen()).toEqual(['Cc Trois', 'Cc Trois']);
    expect(db.all<{ c: string }>('SELECT DISTINCT correlation_id AS c FROM events WHERE seq > ?', seq)).toHaveLength(1);
    older();
    await app.call('people.add', { name: 'Kk Garde' });
    await app.call('people.merge', { keep: 'Kk Garde', absorb: 'Cc Trois', confirmed: true });
    expect(await seen()).toEqual(['Kk Garde', 'Kk Garde']);
    await app.call('portfolio.saveProgram', { id: program.id, name: 'Relation', owner: '' });
  });
});
