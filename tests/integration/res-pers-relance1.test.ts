/**
 * RES-PERS, relance 1 — suites de la relecture adverse, contre le vrai serveur :
 *   B1 : l'export « sans les noms des autres » ne laisse passer ni un nom de la liste, ni une autre écriture, ni qui a confirmé ;
 *   B2 : renommer ne pose plus d'alias ;
 *   B3 : une fusion ne déplace que l'écriture citée dans la fenêtre — un alias n'est ni gardé ni absorbé, une personne qui a d'autres
 *        écritures n'est pas absorbée ; défaire rend cette écriture ;
 *   I2 : une capacité appliquée depuis une autre écriture est dite, avec ce que l'effacement fait et ne fait pas ;
 *   jours de travail notés sous le nom et sous un alias : ceux du nom valent, au projet comme au portefeuille.
 * Dates écrites en dur (semaine du lundi 5 octobre 2026).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => vi.useRealTimers()); // R5-D1 (a), BAO-4 relance 6 : horloge rendue après chaque essai.
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: METHOD.key, fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  return { a, alpha, beta, action };
}
const names = (s: { people: { name: string; aliases: { name: string }[] }[] }) => s.people.map((p) => [p.name, p.aliases.map((x) => x.name)]);
const rows = (a: BackendApp) => ({
  people: a.requireSession().db.all<{ name: string; account_id: string | null }>('SELECT name, account_id FROM people ORDER BY name'),
  aliases: a.requireSession().db.all<{ alias: string; confirmed_at: string; confirmed_by: string }>('SELECT alias, confirmed_at, confirmed_by FROM people_aliases ORDER BY alias'),
});

describe('B1 : export anonymisé', () => {
  it('« Ana Prestataire », inscrite dans la liste et citée dans aucun élément, n’apparaît pas en clair ; ni son autre écriture, ni qui a confirmé', async () => {
    const { a } = await world();
    await a.call('people.add', { name: 'Ana Prestataire' });
    await a.call('people.merge', { keep: 'Ana Prestataire', absorb: 'A. Lopez-Prestataire', confirmed: true });
    // Une fusion confirmée par une autre personne que celle qui exporte (écrite directement : un seul profil dans cet espace d'essai).
    a.requireSession().db.run("UPDATE people_aliases SET confirmed_by = 'Zoé Tiers'");
    const dest = join(env!.root, 'export.json');
    const res = await a.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    expect(res.anonymized).toBe(true);
    const raw = readFileSync(dest, 'utf8');
    for (const clear of ['Ana Prestataire', 'Prestataire', 'Lopez', 'Zoé Tiers']) expect(raw, clear).not.toContain(clear);
    const tables = JSON.parse(raw).tables as { name: string; rows: Record<string, unknown>[] }[];
    const people = tables.find((t) => t.name === 'people');
    // Soit les tables sont pseudonymisées, soit elles sont hors de l'export anonymisé : jamais en clair.
    if (people) expect(JSON.stringify(people.rows)).toMatch(/Personne \d+/);
    // L'espace, lui, n'est pas modifié.
    expect(names(await a.call('people.list'))).toEqual([['Ana Prestataire', ['A. Lopez-Prestataire']]]);
  }, 60_000);
});

describe('B2 : renommer ne fusionne rien sans confirmation', () => {
  it('D-319 : renommer garde l’ancien nom comme autre écriture de la fiche ; défaire la fusion le libère', async () => {
    const { a } = await world();
    const [jean] = (await a.call('people.add', { name: 'Jean Martin' })).people;
    expect(names(await a.call('people.rename', { id: jean!.id, name: 'Jean Martin-Dupont' }))).toEqual([['Jean Martin-Dupont', ['Jean Martin']]]);
    expect(rows(a).aliases).toHaveLength(1);
    // Libéré par « défaire la fusion », l'ancien nom peut être inscrit comme une autre personne.
    await a.call('people.unmerge', { id: jean!.id, alias: 'Jean Martin' });
    expect(names(await a.call('people.add', { name: 'Jean Martin' }))).toEqual([['Jean Martin', []], ['Jean Martin-Dupont', []]]);
  });

  it('reprendre comme nom une écriture déjà fusionnée : les deux écritures s’échangent, la confirmation d’origine est gardée (ni date ni auteur nouveaux)', async () => {
    const { a } = await world();
    const merged = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    a.requireSession().db.run("UPDATE people_aliases SET confirmed_at = '2020-01-02T03:04:05.000Z', confirmed_by = 'Autre Personne'");
    const swapped = await a.call('people.rename', { id: merged.people[0]!.id, name: 'J. Martin' });
    expect(swapped.people).toEqual([{ id: merged.people[0]!.id, name: 'J. Martin', accountId: null, me: false, aliases: [{ name: 'Jean Martin', confirmedAt: '2020-01-02T03:04:05.000Z', confirmedBy: 'Autre Personne' }] }]);
  });
});

describe('B3 : une fusion ne déplace que l’écriture confirmée', () => {
  it('un alias n’est ni gardé ni absorbé ; une personne qui a d’autres écritures n’est pas absorbée ; rien n’est écrit', async () => {
    const { a } = await world();
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    await a.call('people.merge', { keep: 'Martin Jean', absorb: 'M. Jean', confirmed: true });
    const before = rows(a);
    await expect(a.call('people.merge', { keep: 'J. Martin', absorb: 'Paul Roux', confirmed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« J. Martin » est une autre écriture de « Jean Martin » : pour fusionner avec cette personne, gardez le nom « Jean Martin ».',
    });
    await expect(a.call('people.merge', { keep: 'Paul Roux', absorb: 'M. Jean', confirmed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« M. Jean » est déjà une autre écriture de « Martin Jean » : défaites d’abord cette fusion dans la liste des personnes.',
    });
    await expect(a.call('people.merge', { keep: 'Jean Martin', absorb: 'Martin Jean', confirmed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message:
        '« Martin Jean » a elle-même d’autres écritures (« M. Jean ») : une fusion ne déplace qu’une écriture à la fois. Défaites d’abord ces fusions dans la liste des personnes, puis fusionnez chaque écriture avec « Jean Martin », une à une.',
    });
    expect(rows(a)).toEqual(before);
  });

  it('une personne inscrite sans autre écriture est absorbée seule, la confirmation des alias déjà posés ne change pas ; défaire rend l’écriture, hors liste', async () => {
    const { a } = await world();
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    a.requireSession().db.run("UPDATE people_aliases SET confirmed_at = '2020-01-02T03:04:05.000Z', confirmed_by = 'Autre Personne'");
    await a.call('people.add', { name: 'Martin Jean' });
    const merged = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'Martin Jean', confirmed: true });
    expect(merged.people).toEqual([
      {
        id: expect.any(String),
        name: 'Jean Martin',
        accountId: null,
        me: false,
        aliases: [
          { name: 'J. Martin', confirmedAt: '2020-01-02T03:04:05.000Z', confirmedBy: 'Autre Personne' },
          { name: 'Martin Jean', confirmedAt: expect.any(String), confirmedBy: 'Testeur' },
        ],
      },
    ]);
    const undone = await a.call('people.unmerge', { id: merged.people[0]!.id, alias: 'Martin Jean' });
    expect(names(undone)).toEqual([['Jean Martin', ['J. Martin']]]);
    expect(undone.people[0]!.aliases[0]).toMatchObject({ confirmedAt: '2020-01-02T03:04:05.000Z', confirmedBy: 'Autre Personne' });
  });
});

describe('I2 : capacité appliquée depuis une autre écriture', () => {
  it('la charge dit sous quelle écriture la capacité est saisie ; l’effacer sous le nom est sans effet et c’est dit ; saisie sous le nom, elle la remplace', async () => {
    const { a, alpha, action } = await world();
    await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    await a.call('finance.setCapacity', { projectId: alpha.id, resource: 'J. Martin', capacity: 4 });
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    const jean = async () => {
      const w = await a.call('finance.workload', { projectId: alpha.id });
      return { capacity: w.resources.find((r) => r.resource === 'Jean Martin')!.capacity, notes: w.explanations.filter((x) => x.includes('capacité') && x.startsWith('Liste des personnes')) };
    };
    const SOURCE =
      'Liste des personnes : la capacité appliquée à « Jean Martin » est celle saisie sous son autre écriture « J. Martin ». L’effacer sur la ligne de « Jean Martin » est sans effet : saisissez une capacité sous « Jean Martin » (elle la remplace), ou défaites la fusion pour modifier ou effacer celle de « J. Martin ».';
    expect(await jean()).toEqual({ capacity: 4, notes: [SOURCE] });
    // Effacer sous le nom de la personne : rien n'est saisi sous ce nom, rien ne change, et l'écran le dit toujours.
    await a.call('finance.setCapacity', { projectId: alpha.id, resource: 'Jean Martin', capacity: null });
    expect(await jean()).toEqual({ capacity: 4, notes: [SOURCE] });
    // Saisie sous le nom : elle vaut, celle de l'alias est dite non appliquée.
    await a.call('finance.setCapacity', { projectId: alpha.id, resource: 'Jean Martin', capacity: 6 });
    expect(await jean()).toEqual({ capacity: 6, notes: ['Liste des personnes : la capacité saisie sous « J. Martin » n’est pas appliquée, celle saisie sous « Jean Martin » vaut pour la personne.'] });
    // Effacée sous le nom : celle de l'alias s'applique de nouveau, et c'est dit.
    await a.call('finance.setCapacity', { projectId: alpha.id, resource: 'Jean Martin', capacity: null });
    expect(await jean()).toEqual({ capacity: 4, notes: [SOURCE] });
    // Même phrase à la charge partagée.
    await a.call('portfolio.setCapacity', { resource: 'J. Martin', unit: 'j', period: 'week', capacity: 5 });
    const shared = await a.call('portfolio.workload', { period: 'week' });
    expect(shared.groups[0]!.resources.map((r) => [r.resource, r.capacity])).toEqual([['Jean Martin', 5]]);
    expect(shared.explanations).toContain(SOURCE);
  });
});

describe('jours de travail notés sous le nom et sous un alias', () => {
  it('ceux du nom valent, ceux de l’alias ne sont ni comptés ni réécrits — charge du projet et charge partagée', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const { a, alpha, beta, action } = await world();
    await action(alpha.id, 'Recette', { responsable: 'Jean Martin', charge: 2, echeance: '2026-10-06' });
    await action(beta.id, 'Bascule', { responsable: 'J. Martin', charge: 2, echeance: '2026-10-08' });
    await a.call('finance.setCapacity', { projectId: alpha.id, resource: 'Jean Martin', capacity: 5 });
    await a.call('portfolio.setCapacity', { resource: 'Jean Martin', unit: 'j', period: 'week', capacity: 5 });
    // Sous le nom : le lundi 5 non travaillé (capacité 4) ; sous l'alias : mercredi 7 et jeudi 8 (capacité 3 si c'étaient eux).
    await a.call('workcal.setPerson', { account: null, name: 'Jean Martin', rhythms: [], off: [{ from: '2026-10-05', to: '2026-10-05', part: 'day' }], worked: [] });
    await a.call('workcal.setPerson', { account: null, name: 'J. Martin', rhythms: [], off: [{ from: '2026-10-07', to: '2026-10-08', part: 'day' }], worked: [] });
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    const project = (await a.call('finance.workload', { projectId: alpha.id })).resources.find((r) => r.resource === 'Jean Martin')!;
    expect(project.days).toEqual({ origin: 'person', person: 'Jean Martin' });
    expect(project.cells[0]).toMatchObject({ capacity: 4 });
    const shared = (await a.call('portfolio.workload', { period: 'week' })).groups[0]!.resources;
    expect(shared.map((r) => r.resource)).toEqual(['Jean Martin']);
    expect(shared[0]!.days).toEqual({ origin: 'person', person: 'Jean Martin' });
    expect(shared[0]!.cells.find((c) => c.load > 0)).toMatchObject({ load: 4, capacity: 4 });
    // Rien n'est réécrit dans les jours de travail.
    expect((await a.call('workcal.get')).people.map((p) => p.name).sort()).toEqual(['J. Martin', 'Jean Martin']);
  });
});
