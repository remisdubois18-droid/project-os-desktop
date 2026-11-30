/**
 * RES-PERS, relance 1 — suites de la relecture adverse, contre le vrai serveur :
 *   B1 : l'export « sans les noms des autres » ne laisse passer ni un nom de la liste, ni une autre écriture, ni qui a confirmé ;
 *   B2 : renommer ne pose plus d'alias ; lier un compte dont le nom diffère est une fusion, donc confirmée ; « Aucun compte » défait le
 *        lien ; le nom d'un compte fait foi à l'inscription et au renommage ;
 *   B3 : une fusion ne déplace que l'écriture citée dans la fenêtre — un alias n'est ni gardé ni absorbé, une personne qui a d'autres
 *        écritures ou un compte lié n'est pas absorbée ; défaire rend cette écriture ;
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
async function team() {
  const w = await world();
  const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const other = await w.a.call('access.createAccount', { name: 'Sophie Roy' });
  return { ...w, admin, other };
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

describe('B1 (suite, relecture de suivi) : variante de casse du nom d’un compte', () => {
  it('« sophie roy », écriture fusionnée sous le compte « Sophie Roy », n’apparaît pas en clair dans l’export de Marc Petit', async () => {
    const { a } = await team();
    await a.call('people.merge', { keep: 'Sophie Roy', absorb: 'sophie roy', confirmed: true });
    const dest = join(env!.root, 'export-casse.json');
    const res = await a.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    expect(res.anonymized).toBe(true);
    const raw = readFileSync(dest, 'utf8');
    for (const clear of ['sophie roy', 'Sophie Roy']) expect(raw, clear).not.toContain(clear);
  }, 60_000);
});

describe('B2 : renommer et lier un compte ne fusionnent rien sans confirmation', () => {
  it('renommer ne pose aucun alias : l’ancien nom redevient un nom libre', async () => {
    const { a } = await world();
    const [jean] = (await a.call('people.add', { name: 'Jean Martin' })).people;
    expect(names(await a.call('people.rename', { id: jean!.id, name: 'Jean Martin-Dupont' }))).toEqual([['Jean Martin-Dupont', []]]);
    expect(rows(a).aliases).toEqual([]);
    // L'ancien nom ne désigne plus personne : il peut être inscrit comme une autre personne.
    expect(names(await a.call('people.add', { name: 'Jean Martin' }))).toEqual([['Jean Martin', []], ['Jean Martin-Dupont', []]]);
  });

  it('reprendre comme nom une écriture déjà fusionnée : les deux écritures s’échangent, la confirmation d’origine est gardée (ni date ni auteur nouveaux)', async () => {
    const { a } = await world();
    const merged = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    a.requireSession().db.run("UPDATE people_aliases SET confirmed_at = '2020-01-02T03:04:05.000Z', confirmed_by = 'Autre Personne'");
    const swapped = await a.call('people.rename', { id: merged.people[0]!.id, name: 'J. Martin' });
    expect(swapped.people).toEqual([{ id: merged.people[0]!.id, name: 'J. Martin', accountId: null, aliases: [{ name: 'Jean Martin', confirmedAt: '2020-01-02T03:04:05.000Z', confirmedBy: 'Autre Personne' }] }]);
  });

  it('lier un compte dont le nom diffère est une fusion : refusée sans `confirmed: true`, rien d’écrit ; confirmée, elle est signée ; « Aucun compte » la défait', async () => {
    const { a, admin } = await team();
    const [mp] = (await a.call('people.add', { name: 'M. Petit' })).people;
    // EQUIPE-DROITS 5a (D-274, réponse 10) : on ne se relie pas soi-même — Marc Petit est relié par une autre responsable, Paule.
    await expect(a.call('people.setAccount', { id: mp!.id, accountId: admin.id, confirmed: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const paule = await a.call('access.createAccount', { name: 'Paule Adjointe' });
    await a.call('access.assign', { accountId: paule.id, roleId: (await a.call('access.createRole', { name: 'Adjointe', fromPreset: 'responsable-projet' })).id, scope: { kind: 'workspace' } });
    await a.call('access.selectAccount', { accountId: paule.id });
    const before = rows(a);
    await expect(a.call('people.setAccount', { id: mp!.id, accountId: admin.id })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Lier « M. Petit » au compte « Marc Petit » fusionne ces deux écritures : cela se confirme. Rien n’a été lié.',
    });
    for (const bad of [false, 'oui', 1]) await expect(a.call('people.setAccount', { id: mp!.id, accountId: admin.id, confirmed: bad } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(rows(a)).toEqual(before);
    const linked = await a.call('people.setAccount', { id: mp!.id, accountId: admin.id, confirmed: true });
    expect(linked.people).toEqual([{ id: mp!.id, name: 'Marc Petit', accountId: admin.id, aliases: [{ name: 'M. Petit', confirmedAt: expect.any(String), confirmedBy: 'Paule Adjointe' }] }]);
    // Délier seulement : le nom et l'autre écriture restent.
    expect(names(await a.call('people.setAccount', { id: mp!.id, accountId: null }))).toEqual([['Marc Petit', ['M. Petit']]]);
    await a.call('people.setAccount', { id: mp!.id, accountId: admin.id });
    // Délier et reprendre le nom d'avant : tout ce que le lien avait fait est défait.
    await expect(a.call('people.setAccount', { id: mp!.id, accountId: null, restoreName: 'Inconnu' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const undone = await a.call('people.setAccount', { id: mp!.id, accountId: null, restoreName: 'M. Petit' });
    expect(undone.people).toEqual([{ id: mp!.id, name: 'M. Petit', accountId: null, aliases: [] }]);
    expect(rows(a)).toEqual(before);
  }, 60_000);

  it('lier un compte du même nom ne pose aucun alias et ne demande pas de confirmation ; `restoreName` ne va qu’avec « Aucun compte »', async () => {
    const { a, admin, other } = await team();
    // Écrite directement : inscrire le nom d'un compte le lie d'office (essai suivant).
    a.requireSession().db.run("INSERT INTO people (id, name, account_id, created_at) VALUES ('p-sophie', 'Sophie Roy', NULL, '2026-10-05T08:00:00.000Z')");
    const linked = await a.call('people.setAccount', { id: 'p-sophie', accountId: other.id });
    expect(linked.people).toEqual([{ id: 'p-sophie', name: 'Sophie Roy', accountId: other.id, aliases: [] }]);
    await expect(a.call('people.setAccount', { id: 'p-sophie', accountId: admin.id, restoreName: 'Sophie Roy' })).rejects.toMatchObject({ code: 'VALIDATION' });
  }, 60_000);

  it('le nom d’un compte fait foi à l’inscription et au renommage', async () => {
    const { a, admin, other } = await team();
    // Inscrire le nom d'un compte : la personne est ce compte (liée), comme à la fusion.
    const added = await a.call('people.add', { name: 'Sophie Roy' });
    expect(added.people).toMatchObject([{ name: 'Sophie Roy', accountId: other.id, aliases: [] }]);
    const sophie = added.people[0]!;
    // Une personne liée ne prend pas un autre nom que celui de son compte.
    await expect(a.call('people.rename', { id: sophie.id, name: 'Sophie R.' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« Sophie Roy » est liée au compte « Sophie Roy » : le nom du compte fait foi. Pour lui donner un autre nom, déliez d’abord le compte.',
    });
    // Une personne sans ce compte ne prend pas le nom d'un compte.
    const ana = (await a.call('people.add', { name: 'Ana' })).people.find((p) => p.name === 'Ana')!;
    await expect(a.call('people.rename', { id: ana.id, name: 'Marc Petit' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« Marc Petit » est le nom d’un compte de l’équipe : pour donner ce nom à la personne, liez-la à ce compte.',
    });
    expect(names(await a.call('people.list'))).toEqual([['Ana', []], ['Sophie Roy', []]]);
    // Le nom d'un compte ne devient pas l'autre écriture d'un nom sans compte par un lien : deux comptes ne se fusionnent pas.
    // EQUIPE-DROITS 5a (D-274, réponse 10) : vers son propre compte, le refus est d'abord celui du lien à soi ; la règle des deux comptes est essayée par une autre responsable, Paule.
    await expect(a.call('people.setAccount', { id: sophie.id, accountId: admin.id, confirmed: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const paule = await a.call('access.createAccount', { name: 'Paule Adjointe' });
    await a.call('access.assign', { accountId: paule.id, roleId: (await a.call('access.createRole', { name: 'Adjointe', fromPreset: 'responsable-projet' })).id, scope: { kind: 'workspace' } });
    await a.call('access.selectAccount', { accountId: paule.id });
    await expect(a.call('people.setAccount', { id: sophie.id, accountId: admin.id, confirmed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« Sophie Roy » et « Marc Petit » sont deux comptes de l’équipe : deux comptes ne se fusionnent pas.',
    });
    expect(rows(a).aliases).toEqual([]);
  }, 60_000);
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

  it('en équipe : une personne liée à un compte n’est pas absorbée ; l’autre écriture d’un compte ne passe pas à un autre', async () => {
    const { a } = await team();
    await a.call('people.merge', { keep: 'Sophie Roy', absorb: 'S. Roy', confirmed: true });
    const before = rows(a);
    await expect(a.call('people.merge', { keep: 'Sophie R.', absorb: 'Sophie Roy', confirmed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« Sophie Roy » est liée à un compte de l’équipe : le nom du compte fait foi, gardez ce nom et fusionnez l’autre écriture avec lui.',
    });
    await expect(a.call('people.merge', { keep: 'Marc Petit', absorb: 'S. Roy', confirmed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« S. Roy » est déjà une autre écriture de « Sophie Roy » : défaites d’abord cette fusion dans la liste des personnes.',
    });
    expect(rows(a)).toEqual(before);
  }, 60_000);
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
