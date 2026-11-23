/**
 * BAO-5 (UC-18) contre le vrai serveur — ressources : taux d'une personne, affectations d'un élément à plusieurs personnes, charge du
 * projet répartie par part, coût prévu, fusion et retrait d'une personne, et **droits** (le taux et tout coût suivent le droit des taux).
 * Semaine du lundi 5 octobre 2026 ; attendus écrits en dur, jamais recalculés par la fonction essayée.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { RECOVERY_FIELDS } from '../../src/backend/modules/sync/recovery-fields';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { stationDataOf } from '../../src/backend/modules/sync/station';
import { buildRules, selectorCovers } from '../../src/core/access';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };
const TABLES = ['resources_rates', 'resources_assignments', 'resources_known_people'];

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: METHOD.key, fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const person = async (name: string) => (await a.call('people.add', { name })).people.find((p) => p.name === name)!.id;
  return { a, alpha, beta, action, person };
}
async function team() {
  const w = await world();
  const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const member = async (name: string, role: { fromPreset: string } | { permissions: AccessPermission[] } | null, scope: Scope = WS) => {
    await w.a.call('access.selectAccount', { accountId: admin.id });
    const acc = await w.a.call('access.createAccount', { name });
    if (role) {
      const r = await w.a.call('access.createRole', { name: `Rôle de ${name}`, ...role });
      await w.a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    }
    await w.a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const as = (accountId: string) => w.a.call('access.selectAccount', { accountId });
  return { ...w, admin, member, as };
}
const db = (a: BackendApp) => a.requireSession().db;
const table = (a: BackendApp, name: string) => db(a).all<Record<string, unknown>>(`SELECT * FROM ${name}`);
const count = (a: BackendApp, name: string) => db(a).get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${name}`)!.n;
const denials = (a: BackendApp) => db(a).get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
const rate = (a: BackendApp, personId: string, amount: number | null, unit = 'j', currency = '€') => a.call('resources.setRate', { personId, amount, currency, unit });
const loads = (w: { resources: { resource: string | null; total: number }[] }) => w.resources.map((r) => [r.resource, r.total]);

/* ============================================================================================ 1. Déclarations */
describe('BAO-5 — module propre au poste, catalogue et préréglages', () => {
  it('trois tables propres au poste, aucune méthode captée, événements du poste ; les deux écritures sont à l’inventaire de la reprise en `station`', () => {
    const m = BACKEND_MODULES.find((x) => x.id === 'resources')!;
    expect(m.replication).toEqual({ stationTables: TABLES, uncapturedMethods: ['resources.*'], stationEventKinds: ['resource_rate', 'resource_assignment'] });
    expect(m.tableScopes).toBeUndefined();
    expect(m.migrations.map((x) => x.id)).toEqual(['resources.0001_init']);
    const station = stationDataOf(BACKEND_MODULES);
    for (const t of TABLES) expect(station.tables, t).toContain(t);
    expect(station.eventKinds).toEqual(expect.arrayContaining(['resource_rate', 'resource_assignment']));
    const fields = RECOVERY_FIELDS as Record<string, { kind: string } | undefined>;
    for (const w of ['resources.setRate', 'resources.assign']) expect(fields[w]?.kind, w).toBe('no-replicated-effect');
    // Les lectures ne sont pas des écritures : elles ne sont pas à l'inventaire de la reprise.
    for (const r of ['resources.project', 'resources.person']) expect(fields[r], r).toBeUndefined();
  });

  it('aucune colonne de nom dans les tables : des identifiants, des nombres, une empreinte, des colonnes « *_at » et « *_by »', async () => {
    const { a } = await world();
    const columns = (t: string) => db(a).all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name);
    expect(columns('resources_rates')).toEqual(['person_id', 'amount', 'currency', 'unit', 'updated_at', 'updated_by']);
    expect(columns('resources_assignments')).toEqual(['project_id', 'item_id', 'person_id', 'percent', 'updated_at', 'updated_by']);
    expect(columns('resources_known_people')).toEqual(['person_id', 'name_key']);
  });

  it('fichier d’un projet : les trois tables sont classées « station » (jamais reprises), aucune table du schéma n’est « non classée » ; portées : aucun défaut', async () => {
    const { a } = await world();
    const schema = readSchema(db(a));
    const { classes, unclassified } = classifyTables(BACKEND_MODULES, schema);
    for (const t of TABLES) expect(classes.get(t), t).toEqual({ kind: 'station' });
    expect(unclassified).toEqual([]);
    const columnsOf = (table: string) => {
      const rows = db(a).all<{ name: string }>('SELECT name FROM pragma_table_info(?)', table);
      return rows.length ? rows.map((r) => r.name) : null;
    };
    const report = checkTableScopes(BACKEND_MODULES, columnsOf);
    expect(report.problems.filter((p) => p.module === 'resources')).toEqual([]);
    expect(report.unscoped.filter((u) => u.module === 'resources')).toEqual([]);
  });

  it('catalogue : quatre méthodes, groupe « Budget et charge » ; le taux s’écrit sur l’espace (jamais « sur une portée quelconque »), l’affectation sur le projet', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    expect([...rules.keys()].filter((m) => m.startsWith('resources.')).sort()).toEqual(['resources.assign', 'resources.person', 'resources.project', 'resources.setRate']);
    expect(rules.get('resources.setRate')).toMatchObject({ nature: 'write', group: 'finance', target: { kind: 'workspace' } });
    expect(rules.get('resources.setRate')!.anyScope).toBeUndefined();
    expect(rules.get('resources.assign')).toMatchObject({ nature: 'write', group: 'finance', target: { kind: 'project', param: 'projectId' } });
    expect(rules.get('resources.assign')!.target).toEqual(rules.get('finance.setCapacity')!.target);
    expect(rules.get('resources.project')).toMatchObject({ nature: 'read', group: 'finance', target: { kind: 'project', param: 'projectId' } });
    expect(rules.get('resources.person')).toMatchObject({ nature: 'read', group: 'finance', anyScope: true });
    for (const m of ['resources.assign', 'resources.person', 'resources.project', 'resources.setRate']) {
      expect(rules.get(m)!.always, m).toBeUndefined();
      expect(rules.get(m)!.anyAccount, m).toBeUndefined();
    }
  });

  it('préréglages : Administrateur et Responsable de projet tiennent le taux et l’affectation ; Contributeur, Valideur et Observateur lisent sans jamais écrire', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    const covers = (key: string, method: string) => ACCESS_PRESETS.find((p) => p.key === key)!.permissions.some((p) => p.scope.kind === 'workspace' && !p.rule && selectorCovers(p.grant, rules.get(method)!));
    for (const key of ['administrateur', 'responsable-projet']) for (const m of ['resources.setRate', 'resources.assign', 'resources.project', 'resources.person']) expect(covers(key, m), `${key} ${m}`).toBe(true);
    for (const key of ['contributeur', 'valideur', 'observateur']) {
      for (const m of ['resources.setRate', 'resources.assign']) expect(covers(key, m), `${key} ${m}`).toBe(false);
      for (const m of ['resources.project', 'resources.person']) expect(covers(key, m), `${key} ${m}`).toBe(true);
    }
  });
});

/* ============================================================================================ 2. Taux */
describe('BAO-5 — taux d’une personne', () => {
  it('saisi avec sa devise et son unité, relu, modifié, retiré ; l’événement dit qui et pour qui, jamais le montant', async () => {
    const { a, person } = await world();
    const marie = await person('Marie Durand');
    const set = await rate(a, marie, 457.25);
    expect(set).toEqual({ personId: marie, conflict: false, entries: [{ sourcePersonId: marie, amount: 457.25, currency: '€', unit: 'j', updatedAt: expect.any(String), updatedBy: 'Testeur' }] });
    expect(table(a, 'resources_rates')).toEqual([{ person_id: marie, amount: 457.25, currency: '€', unit: 'j', updated_at: set.entries[0]!.updatedAt, updated_by: 'Testeur' }]);
    expect((await a.call('resources.person', { personId: marie })).rate).toEqual(set);
    await rate(a, marie, 512.75);
    await rate(a, marie, null);
    expect(count(a, 'resources_rates')).toBe(0);
    expect(count(a, 'resources_known_people')).toBe(0);
    const events = db(a).all<{ project_id: string | null; action: string; changes: string; data: string; actor_name: string }>("SELECT project_id, action, changes, data, actor_name FROM events WHERE entity_kind = 'resource_rate' ORDER BY seq");
    expect(events.map((e) => [e.project_id, e.action, e.changes, JSON.parse(e.data), e.actor_name])).toEqual([
      [null, 'resources.rate_set', '[]', { summary: 'Taux de Marie Durand saisi', person: 'Marie Durand' }, 'Testeur'],
      [null, 'resources.rate_set', '[]', { summary: 'Taux de Marie Durand modifié', person: 'Marie Durand' }, 'Testeur'],
      [null, 'resources.rate_set', '[]', { summary: 'Taux de Marie Durand retiré', person: 'Marie Durand' }, 'Testeur'],
    ]);
    // Aucun événement, d'aucun genre, ne porte un montant de taux.
    const all = db(a).all<{ changes: string; data: string | null }>("SELECT changes, data FROM events WHERE entity_kind <> 'method'").map((e) => `${e.changes}${e.data ?? ''}`).join('\n');
    for (const amount of ['457', '512']) expect(all, amount).not.toContain(amount);
  });

  it('même taux saisi de nouveau, ou retrait d’un taux absent : rien d’écrit, aucun événement', async () => {
    const { a, person } = await world();
    const marie = await person('Marie Durand');
    const first = await rate(a, marie, 450);
    const events = count(a, 'events');
    expect(await rate(a, marie, 450)).toEqual(first);
    const paul = await person('Paul Petit');
    expect(await rate(a, paul, null)).toEqual({ personId: paul, entries: [], conflict: false });
    expect(count(a, 'events')).toBe(events);
  });

  it('refus : personne absente de la liste, montant négatif, devise ou unité vide ; rien d’écrit', async () => {
    const { a, person } = await world();
    const marie = await person('Marie Durand');
    await expect(rate(a, 'inconnue', 450)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Cette personne n’est plus dans la liste des personnes : rouvrez l’onglet et recommencez.' });
    await expect(rate(a, marie, -1)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(rate(a, marie, 450, '  ')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(rate(a, marie, 450, 'j', '')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(a.call('resources.setRate', { personId: marie, amount: 450, currency: '€', unit: 'j', name: 'Marie' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(count(a, 'resources_rates')).toBe(0);
  });

  it('taux « par h » ou dans une autre devise : enregistré tel quel, ni appliqué ni converti dans un projet en « j » et en « € », et dit', async () => {
    const { a, alpha, action, person } = await world();
    const marie = await person('Marie Durand');
    const paul = await person('Paul Petit');
    await action(alpha.id, 'Serveurs', { responsable: 'Marie Durand', charge: 10, echeance: '2026-10-07' });
    await action(alpha.id, 'Bascule', { responsable: 'Paul Petit', charge: 2, echeance: '2026-10-07' });
    await rate(a, marie, 60, 'h');
    await rate(a, paul, 500, 'j', '$');
    const r = await a.call('resources.project', { projectId: alpha.id });
    expect([r.unit, r.currency]).toEqual(['j', '€']);
    expect(r.cost!.total).toEqual({ load: 12, cost: 0, unratedLoad: 12 });
    expect(r.cost!.notApplied.map((n) => n.text)).toEqual([
      'Taux de « Marie Durand » : 60 € par h. Le projet compte la charge en j : ce taux n’est ni appliqué ni converti.',
      'Taux de « Paul Petit » : 500 $ par j. Le budget du projet est en € : ce taux n’est ni appliqué ni converti.',
    ]);
    // Dans l'unité et la devise du projet : appliqué.
    await rate(a, marie, 450);
    expect((await a.call('resources.project', { projectId: alpha.id })).cost!.total).toEqual({ load: 12, cost: 4500, unratedLoad: 2 });
  });
});

/* ============================================================================================ 3. Affectations, charge, coût */
describe('BAO-5 — affectations d’un élément à plusieurs personnes', () => {
  async function affected() {
    const w = await world();
    const marie = await w.person('Marie Durand');
    const paul = await w.person('Paul Petit');
    const item = await w.action(w.alpha.id, 'Serveurs', { responsable: 'Marie Durand', charge: 10, echeance: '2026-10-07' });
    const assign = (parts: { personId: string; percent: number }[], itemId = item.id, projectId = w.alpha.id) => w.a.call('resources.assign', { projectId, itemId, parts });
    return { ...w, marie, paul, item, assign };
  }

  it('deux personnes à 60 % et 40 % : la charge du projet compte 6 j et 4 j ; le coût prévu aussi ; l’événement dit les parts, jamais un taux', async () => {
    const { a, alpha, marie, paul, item, assign } = await affected();
    await rate(a, marie, 450);
    await rate(a, paul, 300);
    expect(loads(await a.call('finance.workload', { projectId: alpha.id }))).toEqual([['Marie Durand', 10]]);
    const res = await assign([{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }]);
    expect(res).toEqual({ itemId: item.id, ref: item.ref, title: 'Serveurs', load: 10, person: 'Marie Durand', done: false, rest: 0, parts: [{ personId: marie, name: 'Marie Durand', percent: 60 }, { personId: paul, name: 'Paul Petit', percent: 40 }] });
    expect(loads(await a.call('finance.workload', { projectId: alpha.id }))).toEqual([['Marie Durand', 6], ['Paul Petit', 4]]);
    const r = await a.call('resources.project', { projectId: alpha.id });
    expect(r.items).toEqual([res]);
    expect(r.cost!.people.map((p) => [p.name, p.load, p.cost])).toEqual([['Marie Durand', 6, 2700], ['Paul Petit', 4, 1200]]);
    expect(r.cost!.total).toEqual({ load: 10, cost: 3900, unratedLoad: 0 });
    expect(r.cost!.items).toEqual([{ itemId: item.id, ref: item.ref, title: 'Serveurs', done: false, counted: true, load: 10, cost: 3900, unratedLoad: 0 }]);
    const events = db(a).all<{ project_id: string; entity_id: string; changes: string; data: string }>("SELECT project_id, entity_id, changes, data FROM events WHERE entity_kind = 'resource_assignment'");
    expect(events.map((e) => [e.project_id, e.entity_id, JSON.parse(e.changes), JSON.parse(e.data)])).toEqual([
      [alpha.id, item.id, [{ field: 'assignments', before: [], after: ['Marie Durand 60 %', 'Paul Petit 40 %'] }], { ref: item.ref, title: 'Serveurs', summary: `Affectations de ${item.ref} : Marie Durand 60 %, Paul Petit 40 %` }],
    ]);
    const all = db(a).all<{ changes: string; data: string | null }>("SELECT changes, data FROM events WHERE entity_kind <> 'method'").map((e) => `${e.changes}${e.data ?? ''}`).join('\n');
    for (const secret of ['450', '300', '2700', '1200', '3900']) expect(all, secret).not.toContain(secret);
  });

  it('le reste (100 % − total) reste sur la personne du champ « personne » ; sans affectation, rien ne change ; liste vide : affectations retirées', async () => {
    const { a, alpha, paul, item, assign } = await affected();
    const before = await a.call('finance.workload', { projectId: alpha.id });
    expect((await assign([{ personId: paul, percent: 25 }])).rest).toBe(75);
    expect(loads(await a.call('finance.workload', { projectId: alpha.id }))).toEqual([['Marie Durand', 7.5], ['Paul Petit', 2.5]]);
    expect((await assign([])).parts).toEqual([]);
    expect(count(a, 'resources_assignments')).toBe(0);
    expect(await a.call('finance.workload', { projectId: alpha.id })).toEqual(before);
    expect(item.fields.responsable).toBe('Marie Durand');
    expect((await a.call('items.get', { id: item.id })).fields.responsable).toBe('Marie Durand');
  });

  it('refus, rien d’écrit : total 110 %, personne absente de la liste, élément d’un autre projet ou inconnu, type sans charge, projet supprimé', async () => {
    const { a, alpha, beta, action, marie, paul, item, assign } = await affected();
    await assign([{ personId: marie, percent: 50 }]);
    const rows = table(a, 'resources_assignments');
    const events = count(a, 'events');
    await expect(assign([{ personId: marie, percent: 60 }, { personId: paul, percent: 50 }])).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le total des parts fait 110 % : il ne dépasse pas 100 %. Rien n’est enregistré.' });
    await expect(assign([{ personId: 'absente', percent: 10 }])).rejects.toMatchObject({ code: 'VALIDATION', message: 'Une personne affectée n’est pas dans la liste des personnes : inscrivez-la d’abord. Rien n’est enregistré.' });
    await expect(assign([{ personId: marie, percent: 0 }])).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(assign([{ personId: marie, percent: 10 }], item.id, beta.id)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Élément introuvable dans ce projet.' });
    await expect(assign([{ personId: marie, percent: 10 }], 'inconnu')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const decision = await a.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Choix', fields: {} });
    await expect(assign([{ personId: marie, percent: 10 }], decision.id)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Cet élément n’est pas d’un type qui porte une charge : on ne lui affecte personne.' });
    const other = await action(beta.id, 'Recette', { responsable: 'Paul Petit', charge: 2 });
    await a.call('projects.delete', { id: beta.id, rev: (await a.call('projects.get', { id: beta.id })).project.rev });
    await expect(assign([{ personId: marie, percent: 10 }], other.id, beta.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(table(a, 'resources_assignments')).toEqual(rows);
    // Seuls les deux éléments créés ont ajouté des événements ; aucune affectation refusée n'en a écrit.
    expect(db(a).get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'resource_assignment'")!.n).toBe(1);
    expect(count(a, 'events')).toBeGreaterThan(events);
  });

  it('élément supprimé : ses affectations sont ignorées à la lecture, jamais effacées ; restauré, elles comptent de nouveau', async () => {
    const { a, alpha, marie, paul, item, assign } = await affected();
    await assign([{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }]);
    const deleted = await a.call('items.delete', { id: item.id, rev: (await a.call('items.get', { id: item.id })).rev });
    expect(count(a, 'resources_assignments')).toBe(2);
    expect((await a.call('resources.project', { projectId: alpha.id })).items).toEqual([]);
    expect(loads(await a.call('finance.workload', { projectId: alpha.id }))).toEqual([]);
    expect((await a.call('resources.person', { personId: paul })).projects).toEqual([]);
    await expect(assign([{ personId: marie, percent: 10 }])).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await a.call('items.restore', { id: item.id, rev: deleted.rev });
    expect(loads(await a.call('finance.workload', { projectId: alpha.id }))).toEqual([['Marie Durand', 6], ['Paul Petit', 4]]);
  });

  it('coût par élément : un élément terminé garde son coût sur sa ligne et compte dans le coût total, pas dans le coût restant (R-a3) ; un élément annulé n’est pas rendu', async () => {
    const { a, alpha, action, marie, item } = await affected();
    await rate(a, marie, 100);
    const done = await action(alpha.id, 'Câblage', { responsable: 'Marie Durand', charge: 4 });
    const cancelled = await action(alpha.id, 'Abandon', { responsable: 'Marie Durand', charge: 8 });
    await a.call('items.transition', { id: done.id, rev: done.rev, to: 'terminee' });
    await a.call('items.transition', { id: cancelled.id, rev: cancelled.rev, to: 'annulee', comment: 'Plus utile' } as never);
    const r = await a.call('resources.project', { projectId: alpha.id });
    expect(r.cost!.items.map((i) => [i.title, i.cost, i.done, i.counted])).toEqual([['Serveurs', 1000, false, true], ['Câblage', 400, true, true]]);
    expect(r.cost!.total).toEqual({ load: 14, cost: 1400, unratedLoad: 0 });
    expect(r.cost!.remaining).toEqual({ load: 10, cost: 1000, unratedLoad: 0 });
    expect(r.items.map((i) => [i.title, i.done])).toEqual([['Serveurs', false], ['Câblage', true]]);
    expect(item.id).toBe(r.items[0]!.itemId);
  });

  it('fiche ressource : nom, autres écritures, taux, affectations par projet, charge et coût prévus', async () => {
    const { a, alpha, beta, action, marie, paul, item, assign } = await affected();
    await a.call('people.merge', { keep: 'Marie Durand', absorb: 'M. Durand', confirmed: true });
    await rate(a, marie, 450);
    await assign([{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }]);
    const recette = await action(beta.id, 'Recette', { responsable: 'M. Durand', charge: 2 });
    const card = await a.call('resources.person', { personId: marie });
    expect(card.person).toEqual({ id: marie, name: 'Marie Durand', aliases: ['M. Durand'], accountId: null });
    expect(card.rateAccess).toBe(true);
    expect(card.rate!.entries.map((e) => [e.amount, e.currency, e.unit])).toEqual([[450, '€', 'j']]);
    expect(card.projects).toEqual([
      { projectId: alpha.id, name: 'Alpha', unit: 'j', currency: '€', load: 6, cost: { cost: 2700, unratedLoad: 0, rateNote: null }, assignments: [{ itemId: item.id, ref: item.ref, title: 'Serveurs', percent: 60, load: 6 }] },
      { projectId: beta.id, name: 'Beta', unit: 'j', currency: '€', load: 2, cost: { cost: 900, unratedLoad: 0, rateNote: null }, assignments: [] },
    ]);
    expect(recette.fields.responsable).toBe('M. Durand');
    const other = await a.call('resources.person', { personId: paul });
    expect(other.projects.map((p) => [p.name, p.load, p.cost])).toEqual([['Alpha', 4, { cost: 0, unratedLoad: 4, rateNote: null }]]);
    await expect(a.call('resources.person', { personId: 'inconnue' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Ni classement, ni note, ni comparaison : la fiche ne porte aucune autre clé.
    expect(Object.keys(card).sort()).toEqual(['person', 'projects', 'rate', 'rateAccess']);
  });
});

/* ============================================================================================ 4. Fusion et retrait d'une personne */
describe('BAO-5 — fusion et retrait d’une personne de la liste', () => {
  async function two() {
    const w = await world();
    const jean = await w.person('Jean Martin');
    const j = await w.person('J. Martin');
    const item = await w.action(w.alpha.id, 'Serveurs', { responsable: 'Paul Roux', charge: 10, echeance: '2026-10-07' });
    const assign = (parts: { personId: string; percent: number }[]) => w.a.call('resources.assign', { projectId: w.alpha.id, itemId: item.id, parts });
    const merge = () => w.a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    return { ...w, jean, j, item, assign, merge };
  }

  it('fusion de deux personnes qui ont chacune un taux : aucun n’est appliqué, et c’est dit ; un taux choisi, il est appliqué', async () => {
    const { a, alpha, jean, j, assign, merge } = await two();
    await rate(a, jean, 450);
    await rate(a, j, 300);
    await assign([{ personId: jean, percent: 40 }, { personId: j, percent: 30 }]);
    expect((await a.call('resources.project', { projectId: alpha.id })).cost!.total).toEqual({ load: 10, cost: 2700, unratedLoad: 3 });
    await merge();
    // Lecture seule : rien n'est encore réécrit, la résolution suit la personne gardée.
    expect(count(a, 'resources_rates')).toBe(2);
    const r = await a.call('resources.project', { projectId: alpha.id });
    expect(r.items[0]!.parts).toEqual([{ personId: jean, name: 'Jean Martin', percent: 70 }]);
    expect(r.rates).toEqual([{ personId: jean, conflict: true, entries: [expect.objectContaining({ sourcePersonId: jean, amount: 450 }), expect.objectContaining({ sourcePersonId: j, amount: 300 })] }]);
    expect(r.cost!.people.find((p) => p.personId === jean)).toMatchObject({ load: 7, cost: 0, unratedLoad: 7, rate: null, notApplied: { reason: 'several' } });
    expect(r.cost!.notApplied.map((n) => n.text)).toEqual(['« Jean Martin » a deux taux depuis une fusion (450 € par j, 300 € par j) : aucun n’est appliqué tant qu’un seul n’est pas choisi.']);
    expect(r.cost!.total.cost).toBe(0);
    expect(loads(await a.call('finance.workload', { projectId: alpha.id }))).toEqual([['Jean Martin', 7], ['Paul Roux', 3]]);
    // Un seul taux choisi : appliqué ; une seule ligne reste, sous la personne gardée.
    const chosen = await rate(a, jean, 300);
    expect(chosen).toMatchObject({ personId: jean, conflict: false, entries: [{ sourcePersonId: jean, amount: 300 }] });
    expect(table(a, 'resources_rates').map((x) => [x.person_id, x.amount])).toEqual([[jean, 300]]);
    expect(table(a, 'resources_assignments').map((x) => [x.person_id, x.percent])).toEqual([[jean, 70]]);
    expect(table(a, 'resources_known_people').map((x) => x.person_id)).toEqual([jean]);
    expect((await a.call('resources.project', { projectId: alpha.id })).cost!.total).toEqual({ load: 10, cost: 2100, unratedLoad: 3 });
    const last = db(a).all<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'resource_rate' ORDER BY seq").map((e) => JSON.parse(e.data).summary).at(-1);
    expect(last).toBe('Taux de Jean Martin choisi (un seul taux après une fusion)');
  });

  it('fusion quand seule la personne absorbée a un taux et une affectation : ils suivent la personne gardée', async () => {
    const { a, alpha, jean, j, assign, merge } = await two();
    await rate(a, j, 300);
    await assign([{ personId: j, percent: 50 }]);
    await merge();
    const r = await a.call('resources.project', { projectId: alpha.id });
    expect(r.items[0]!.parts).toEqual([{ personId: jean, name: 'Jean Martin', percent: 50 }]);
    expect(r.rates).toEqual([{ personId: jean, conflict: false, entries: [expect.objectContaining({ sourcePersonId: j, amount: 300 })] }]);
    expect(r.cost!.people.find((p) => p.personId === jean)).toMatchObject({ load: 5, cost: 1500 });
    // À la prochaine écriture du module, les lignes passent sous la personne gardée.
    await assign([{ personId: jean, percent: 50 }]);
    expect(table(a, 'resources_rates').map((x) => [x.person_id, x.amount])).toEqual([[jean, 300]]);
    expect(table(a, 'resources_assignments').map((x) => [x.person_id, x.percent])).toEqual([[jean, 50]]);
  });

  it('personne retirée de la liste : sa part est dite « personne retirée », comptée sans ressource et sans coût ; son taux n’est plus rendu ni appliqué, et n’est pas effacé', async () => {
    const { a, alpha, jean, j, assign } = await two();
    await rate(a, jean, 450);
    await rate(a, j, 300);
    await assign([{ personId: jean, percent: 40 }, { personId: j, percent: 30 }]);
    await a.call('people.remove', { id: j });
    const r = await a.call('resources.project', { projectId: alpha.id });
    expect(r.items[0]!.parts).toEqual([{ personId: jean, name: 'Jean Martin', percent: 40 }, { personId: null, name: null, percent: 30 }]);
    expect(r.rates!.map((x) => x.personId)).toEqual([jean]);
    expect(JSON.stringify(r)).not.toContain('300');
    expect(r.cost!.people.map((p) => [p.name, p.load, p.cost, p.unratedLoad])).toEqual([['Jean Martin', 4, 1800, 0], ['Paul Roux', 3, 0, 3], [null, 3, 0, 3]]);
    expect(loads(await a.call('finance.workload', { projectId: alpha.id }))).toEqual([['Jean Martin', 4], ['Paul Roux', 3], [null, 3]]);
    // Réinscrire quelqu'un sous le même nom n'en fait pas la même personne.
    const again = (await a.call('people.add', { name: 'J. Martin' })).people.find((p) => p.name === 'J. Martin')!.id;
    expect(again).not.toBe(j);
    expect((await a.call('resources.project', { projectId: alpha.id })).items[0]!.parts[1]).toEqual({ personId: null, name: null, percent: 30 });
    // L'affectation et le taux sont gardés tels quels : une écriture du module n'efface rien en silence (relance 1, question 5).
    await rate(a, jean, 460);
    expect(table(a, 'resources_rates').map((x) => x.person_id).sort()).toEqual([jean, j].sort());
    expect(JSON.stringify(await a.call('resources.project', { projectId: alpha.id }))).not.toContain('300');
    expect(table(a, 'resources_assignments').map((x) => x.person_id).sort()).toEqual([jean, j].sort());
  });

  it('renommer une personne ne change ni son taux ni ses affectations (rangés par identifiant)', async () => {
    const { a, alpha, jean, assign } = await two();
    await rate(a, jean, 450);
    await assign([{ personId: jean, percent: 40 }]);
    await a.call('people.rename', { id: jean, name: 'Jean-Luc Martin' });
    const r = await a.call('resources.project', { projectId: alpha.id });
    expect(r.items[0]!.parts).toEqual([{ personId: jean, name: 'Jean-Luc Martin', percent: 40 }]);
    expect(r.cost!.people.find((p) => p.personId === jean)).toMatchObject({ name: 'Jean-Luc Martin', load: 4, cost: 1800 });
  });
});

/* ============================================================================================ 5. Droits (équipe) */
describe('BAO-5 — droits : le taux et tout coût suivent le droit des taux sur l’espace', () => {
  /** Alpha : « Serveurs » 10 j, Marie 60 % et Paul 40 % ; « Secret » 4 j, Marie. Beta : « Recette » 2 j, Marie 50 %. Taux de Marie 457 €, de Paul 311 €. */
  async function seeded() {
    const t = await team();
    const { a, alpha, beta, action, person } = t;
    const marie = await person('Marie Durand');
    const paul = await person('Paul Petit');
    const serveurs = await action(alpha.id, 'Serveurs', { responsable: 'Marie Durand', charge: 10, echeance: '2026-10-07' });
    const secret = await action(alpha.id, 'Secret', { responsable: 'Marie Durand', charge: 4, echeance: '2026-10-08' });
    const recette = await action(beta.id, 'Recette', { responsable: 'Paul Petit', charge: 2, echeance: '2026-10-06' });
    await rate(a, marie, 457);
    await rate(a, paul, 311);
    await a.call('resources.assign', { projectId: alpha.id, itemId: serveurs.id, parts: [{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }] });
    await a.call('resources.assign', { projectId: beta.id, itemId: recette.id, parts: [{ personId: marie, percent: 50 }] });
    return { ...t, marie, paul, serveurs, secret, recette };
  }
  /** Aucun taux, aucun coût : ni les montants des taux, ni un coût qui en découle (2742 = 6 × 457 ; 1244 = 4 × 311 ; 457 et 311). */
  const SECRETS = ['457', '311', '2742', '1244', '1828', '4570', '5814', '228.5'];
  const noMoney = (value: unknown) => {
    // Identifiants et heures retirés avant la recherche : leurs chiffres sont quelconques.
    const text = JSON.stringify(value).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'ID').replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, 'HEURE');
    for (const s of SECRETS) expect(text, s).not.toContain(s);
  };

  it('Administrateur et Responsable de projet de l’espace : taux et coûts lus ; le responsable écrit un taux', async () => {
    const s = await seeded();
    const admin = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(admin.rateAccess).toBe(true);
    expect(admin.cost!.total).toEqual({ load: 14, cost: 5814, unratedLoad: 0 });
    await s.member('Rose Pilote', { fromPreset: 'responsable-projet' });
    const seen = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(seen).toEqual(admin);
    expect((await rate(s.a, s.paul, 320)).entries[0]).toMatchObject({ amount: 320, updatedBy: 'Rose Pilote' });
  }, 60_000);

  it('Responsable limité à un projet : ni taux ni aucun coût (par personne, par élément, total), aucun refus inscrit ; il affecte dans son projet, pas ailleurs ; il n’écrit aucun taux', async () => {
    const s = await seeded();
    await s.member('Léa Limitée', { fromPreset: 'responsable-projet' }, { kind: 'project', projectId: s.alpha.id });
    const before = denials(s.a);
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(r).toMatchObject({ configured: true, rateAccess: false, rates: null, cost: null });
    // La liste des personnes à affecter lui est rendue (il lit la liste des personnes) : des noms, rien d'autre.
    expect(r.people).toEqual([{ personId: s.marie, name: 'Marie Durand' }, { personId: s.paul, name: 'Paul Petit' }]);
    expect(r.items.map((i) => [i.title, i.load, i.parts.map((p) => [p.name, p.percent])])).toEqual([['Serveurs', 10, [['Marie Durand', 60], ['Paul Petit', 40]]], ['Secret', 4, []]]);
    noMoney(r);
    const card = await s.a.call('resources.person', { personId: s.marie });
    expect(card).toMatchObject({ rateAccess: false, rate: null });
    // Les seuls projets que le compte lit : Beta n'est ni rendu ni compté.
    expect(card.projects).toEqual([{ projectId: s.alpha.id, name: 'Alpha', unit: 'j', currency: '€', load: 10, cost: null, assignments: [{ itemId: s.serveurs.id, ref: s.serveurs.ref, title: 'Serveurs', percent: 60, load: 6 }] }]);
    noMoney(card);
    expect(JSON.stringify(card)).not.toContain('Recette');
    noMoney(await s.a.call('finance.workload', { projectId: s.alpha.id }));
    expect(denials(s.a)).toBe(before);
    // Affecter dans son projet : oui (même droit que « Modifier une capacité du projet »).
    expect((await s.a.call('resources.assign', { projectId: s.alpha.id, itemId: s.secret.id, parts: [{ personId: s.paul, percent: 50 }] })).rest).toBe(50);
    await expect(s.a.call('resources.assign', { projectId: s.beta.id, itemId: s.recette.id, parts: [] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(rate(s.a, s.marie, 1)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(table(s.a, 'resources_rates').map((x) => x.amount).sort()).toEqual([311, 457]);
  }, 60_000);

  it.each(['contributeur', 'valideur', 'observateur'])('%s (sur l’espace) : affectations et charge lues, ni taux ni coût par élément, aucun refus inscrit ; aucune écriture', async (preset) => {
    const s = await seeded();
    await s.member('Sam Lecteur', { fromPreset: preset });
    const before = denials(s.a);
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(r).toMatchObject({ rateAccess: false, rates: null, cost: null });
    expect(r.items).toHaveLength(2);
    noMoney(r);
    const card = await s.a.call('resources.person', { personId: s.marie });
    expect(card.projects.map((p) => [p.name, p.load, p.cost])).toEqual([['Alpha', 10, null], ['Beta', 1, null]]);
    noMoney(card);
    expect(denials(s.a)).toBe(before);
    await expect(s.a.call('resources.assign', { projectId: s.alpha.id, itemId: s.secret.id, parts: [] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(rate(s.a, s.marie, 1)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);

  it('compte limité à certains éléments : ni titre ni nombre d’un élément non lu (onglet, fiche ressource) ; même charge répartie que le lecteur complet sur les éléments qu’il lit', async () => {
    const s = await seeded();
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
    const reader = await s.member('Basile Partiel', { permissions: [group('projects'), group('finance'), group('access'), object(s.serveurs.id), object(s.recette.id)] });
    await expect(s.a.call('items.get', { id: s.secret.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const before = denials(s.a);
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(r.items.map((i) => i.title)).toEqual(['Serveurs']);
    expect(r).toMatchObject({ rateAccess: false, rates: null, cost: null });
    const card = await s.a.call('resources.person', { personId: s.marie });
    // « Secret » (4 j, Marie) n'est ni rendu ni compté : 6 j dans Alpha, pas 10.
    expect(card.projects.map((p) => [p.name, p.load, p.assignments.map((x) => x.title)])).toEqual([['Alpha', 6, ['Serveurs']], ['Beta', 1, ['Recette']]]);
    for (const view of [r, card]) expect(JSON.stringify(view)).not.toContain('Secret');
    const seen = await s.a.call('finance.workload', { projectId: s.alpha.id });
    expect(loads(seen)).toEqual([['Marie Durand', 6], ['Paul Petit', 4]]);
    expect(JSON.stringify(seen)).not.toContain('Secret');
    expect(denials(s.a)).toBe(before);
    // Un élément qu'il ne lit pas : même réponse qu'un élément inconnu, rien d'écrit.
    await s.as(s.admin.id);
    const role = await s.a.call('access.createRole', { name: 'Affecter', permissions: [{ grant: { kind: 'capability', method: 'resources.assign' }, scope: WS }] });
    await s.a.call('access.assign', { accountId: reader.id, roleId: role.id, scope: WS });
    await s.as(reader.id);
    await expect(s.a.call('resources.assign', { projectId: s.alpha.id, itemId: s.secret.id, parts: [{ personId: s.paul, percent: 10 }] })).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Élément introuvable dans ce projet.' });
    // Même réponse qu'un lecteur complet sur les mêmes éléments : l'Administrateur, une fois l'élément caché supprimé.
    await s.as(s.admin.id);
    await s.a.call('items.delete', { id: s.secret.id, rev: (await s.a.call('items.get', { id: s.secret.id })).rev });
    expect(seen).toEqual(await s.a.call('finance.workload', { projectId: s.alpha.id }));
  }, 60_000);

  it('compte limité à un type d’élément : seuls les éléments de ce type sont rendus et comptés', async () => {
    const s = await seeded();
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
      { grant: { kind: 'group', group: 'finance', nature: 'read' }, scope: WS },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', projectId: s.alpha.id, typeKey: 'decision' } as never },
    ];
    await s.member('Tom Décisions', { permissions: perms });
    const before = denials(s.a);
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(r.items).toEqual([]);
    expect(r).toMatchObject({ rateAccess: false, rates: null, cost: null });
    const card = await s.a.call('resources.person', { personId: s.marie });
    expect(card.projects).toEqual([]);
    for (const view of [r, card]) for (const title of ['Serveurs', 'Secret', 'Recette']) expect(JSON.stringify(view)).not.toContain(title);
    expect(denials(s.a)).toBe(before);
  }, 60_000);

  it('historique : l’événement d’une affectation n’est rendu qu’à qui lit l’élément ; celui d’un taux, à l’Administrateur seul ; aucun ne porte de montant', async () => {
    const s = await seeded();
    const kinds = async (projectId?: string) => (await s.a.call('history.list', { limit: 200, ...(projectId ? { projectId } : {}) })).filter((e) => e.entityKind.startsWith('resource_')).map((e) => [e.entityKind, e.entityId]);
    expect((await kinds()).sort()).toEqual([['resource_assignment', s.recette.id], ['resource_assignment', s.serveurs.id], ['resource_rate', s.marie], ['resource_rate', s.paul]].sort());
    // Les identifiants et les heures contiennent des chiffres quelconques : seuls les changements et les données des événements sont lus.
    noMoney((await s.a.call('history.list', { limit: 200 })).filter((e) => e.entityKind.startsWith('resource_')).map((e) => [e.changes, e.data]));
    // Un compte qui n'administre pas l'espace : les affectations des éléments qu'il lit, jamais l'événement d'un taux.
    await s.member('Sam Lecteur', { fromPreset: 'observateur' });
    expect((await kinds()).sort()).toEqual([['resource_assignment', s.recette.id], ['resource_assignment', s.serveurs.id]].sort());
    await s.member('Léa Limitée', { fromPreset: 'responsable-projet' }, { kind: 'project', projectId: s.alpha.id });
    expect(await kinds(s.alpha.id)).toEqual([['resource_assignment', s.serveurs.id]]);
  }, 60_000);
});
