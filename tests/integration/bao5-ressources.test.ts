/**
 * BAO-5 (UC-18) contre le vrai serveur — ressources : taux d'une personne, affectations d'un élément à plusieurs personnes, charge du
 * projet répartie par part, coût prévu, fusion et retrait d'une personne. V1 individuelle (D-313) : droits des comptes et préréglages retirés.
 * Semaine du lundi 5 octobre 2026 ; attendus écrits en dur, jamais recalculés par la fonction essayée.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { buildRules } from '../../src/core/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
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
const db = (a: BackendApp) => a.requireSession().db;
const table = (a: BackendApp, name: string) => db(a).all<Record<string, unknown>>(`SELECT * FROM ${name}`);
const count = (a: BackendApp, name: string) => db(a).get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${name}`)!.n;
const rate = (a: BackendApp, personId: string, amount: number | null, unit = 'j', currency = '€') => a.call('resources.setRate', { personId, amount, currency, unit });
const loads = (w: { resources: { resource: string | null; total: number }[] }) => w.resources.map((r) => [r.resource, r.total]);

/* ============================================================================================ 1. Déclarations */
describe('BAO-5 — module propre au poste et catalogue', () => {
  it('trois tables propres au poste, aucune méthode captée, événements du poste', () => {
    const m = BACKEND_MODULES.find((x) => x.id === 'resources')!;
    expect(m.replication).toEqual({ stationTables: TABLES, uncapturedMethods: ['resources.*'], stationEventKinds: ['resource_rate', 'resource_assignment'] });
    expect(m.tableScopes).toBeUndefined();
    expect(m.migrations.map((x) => x.id)).toEqual(['resources.0001_init']);
  });

  it('aucune colonne de nom dans les tables : des identifiants, des nombres, une empreinte, des colonnes « *_at » et « *_by »', async () => {
    const { a } = await world();
    const columns = (t: string) => db(a).all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name);
    expect(columns('resources_rates')).toEqual(['person_id', 'amount', 'currency', 'unit', 'updated_at', 'updated_by']);
    expect(columns('resources_assignments')).toEqual(['project_id', 'item_id', 'person_id', 'percent', 'updated_at', 'updated_by']);
    expect(columns('resources_known_people')).toEqual(['person_id', 'name_key']);
  });

  it('fichier d’un projet : les trois tables sont classées « station » (jamais reprises), aucune table du schéma n’est « non classée »', async () => {
    const { a } = await world();
    const schema = readSchema(db(a));
    const { classes, unclassified } = classifyTables(BACKEND_MODULES, schema);
    for (const t of TABLES) expect(classes.get(t), t).toEqual({ kind: 'station' });
    expect(unclassified).toEqual([]);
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

