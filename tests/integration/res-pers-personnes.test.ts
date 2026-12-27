/**
 * RES-PERS (UC-18, UC-16, UC-36) — la liste des personnes contre le vrai serveur : inscription, renommage (aucun alias posé, relance 1),
 * fusion **confirmée** seulement, fusion défaite, aucun élément réécrit, aucun événement au Journal ; la charge du projet et la charge
 * partagée regroupent par personne, capacité et jours de travail compris. Dates écrites en dur (semaine du lundi 5 octobre 2026).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { setCapacity } from '../helpers/capacite';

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
const counts = (a: BackendApp) => ({
  events: a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n,
  people: a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM people')!.n,
  aliases: a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM people_aliases')!.n,
});

describe('RES-PERS : la liste des personnes', () => {
  it('départ vide ; inscrire, aucun doublon, renommer (D-319 : l’ancien nom reste une autre écriture), retirer', async () => {
    const { a } = await world();
    expect(await a.call('people.list')).toEqual({ people: [], distinct: [] });
    expect(names(await a.call('people.add', { name: '  Jean Martin ' }))).toEqual([['Jean Martin', []]]);
    // D-319 : une fiche du même nom existe déjà (peut-être inscrite depuis un champ « personne ») : rien ne change, aucun doublon.
    expect(names(await a.call('people.add', { name: 'Jean Martin ' }))).toEqual([['Jean Martin', []]]);
    await expect(a.call('people.add', { name: '   ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const [jean] = (await a.call('people.list')).people;
    expect(jean).toMatchObject({ aliases: [] });
    // D-319 : renommer garde l'ancien nom comme autre écriture de la fiche (alias signé) ; il ne peut alors plus devenir une autre personne.
    expect(names(await a.call('people.rename', { id: jean!.id, name: 'Jean Martin-Dupont' }))).toEqual([['Jean Martin-Dupont', ['Jean Martin']]]);
    expect(counts(a)).toMatchObject({ people: 1, aliases: 1 });
    await expect(a.call('people.add', { name: 'Jean Martin' })).rejects.toMatchObject({ message: '« Jean Martin » est déjà une autre écriture de « Jean Martin-Dupont ».' });
    // Reprendre comme nom cette écriture déjà fusionnée : les deux s'échangent, sans alias nouveau.
    expect(names(await a.call('people.rename', { id: jean!.id, name: 'Jean Martin' }))).toEqual([['Jean Martin', ['Jean Martin-Dupont']]]);
    expect(counts(a)).toMatchObject({ people: 1, aliases: 1 });
    expect(await a.call('people.remove', { id: jean!.id })).toEqual({ people: [], distinct: [] });
    // Le Journal dit qu'une personne a été retirée, et par qui, sans la nommer.
    const removed = a.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'people.removed'");
    expect(removed).toHaveLength(1);
    expect(removed[0]!.data).not.toContain('Jean');
    expect(counts(a)).toMatchObject({ people: 0, aliases: 0 });
    await expect(a.call('people.remove', { id: jean!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('une fusion ne s’écrit que confirmée : sans `confirmed: true`, refus à la frontière et rien d’écrit', async () => {
    const { a } = await world();
    for (const bad of [{ keep: 'Jean Martin', absorb: 'J. Martin' }, { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: false }, { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: 'oui' }]) {
      await expect(a.call('people.merge', bad as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(counts(a)).toMatchObject({ people: 0, aliases: 0 });
  });

  it('fusion confirmée : la personne gardée est créée, l’autre écriture devient son alias, avec qui a confirmé et quand ; la fiche absorbée est réécrite dans les éléments (D-319)', async () => {
    const { a, alpha, action } = await world();
    // D-319 : « J. Martin », cité par l'élément, est inscrit comme fiche à la création de l'élément.
    const item = await action(alpha.id, 'Serveurs', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    const before = counts(a);
    expect(before.people).toBe(1);
    const state = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    expect(state.people).toEqual([{ id: expect.any(String), name: 'Jean Martin', me: false, aliases: [{ name: 'J. Martin', confirmedAt: expect.any(String), confirmedBy: 'Testeur' }] }]);
    // Un événement « modifié » pour l'élément réécrit ; aucun pour la liste elle-même.
    expect(counts(a)).toEqual({ events: before.events + 1, people: 1, aliases: 1 });
    const after = await a.call('items.get', { id: item.id });
    expect(after.fields.responsable).toBe('Jean Martin');
    expect(after.rev).toBe(item.rev + 1);
    // Refus : déjà fusionnées ; même écriture.
    await expect(a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true })).rejects.toMatchObject({ code: 'VALIDATION', message: '« J. Martin » est déjà une autre écriture de « Jean Martin ».' });
    await expect(a.call('people.merge', { keep: 'Jean Martin', absorb: ' Jean Martin ', confirmed: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(counts(a)).toEqual({ events: before.events + 1, people: 1, aliases: 1 });
  });

  it('fusion de deux personnes inscrites : la personne absorbée quitte la liste, ses autres écritures la suivent ; défaire une fusion rend la fiche avec les siennes', async () => {
    const { a } = await world();
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    await a.call('people.merge', { keep: 'Martin Jean', absorb: 'M. Jean', confirmed: true });
    const merged = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'Martin Jean', confirmed: true });
    expect(names(merged)).toEqual([['Jean Martin', ['J. Martin', 'M. Jean', 'Martin Jean']]]);
    const jean = merged.people[0]!;
    expect(names(await a.call('people.unmerge', { id: jean.id, alias: 'Martin Jean' }))).toEqual([['Jean Martin', ['J. Martin']], ['Martin Jean', ['M. Jean']]]);
    await expect(a.call('people.unmerge', { id: jean.id, alias: 'Martin Jean' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Une écriture qui n'en avait pas d'autre redevient un nom hors liste ; elle peut redevenir une personne.
    expect(names(await a.call('people.unmerge', { id: jean.id, alias: 'J. Martin' }))).toEqual([['Jean Martin', []], ['Martin Jean', ['M. Jean']]]);
    expect(names(await a.call('people.add', { name: 'J. Martin' }))).toEqual([['J. Martin', []], ['Jean Martin', []], ['Martin Jean', ['M. Jean']]]);
  });

});

describe('RES-PERS : la charge regroupe par personne', () => {
  it('charge du projet : avant la fusion deux ressources ; après, une seule, capacité appliquée à la somme ; la fusion défaite rend les deux', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const { a, alpha, action } = await world();
    await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    await action(alpha.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    await setCapacity((m, p) => a.call(m as never, p as never) as Promise<unknown>, 'Jean Martin', 5);
    const rows = async () => (await a.call('finance.workload', { projectId: alpha.id })).resources.map((r) => [r.resource, r.total, r.capacity, r.overloadedPeriods]);
    expect(await rows()).toEqual([['J. Martin', 4, null, 0], ['Jean Martin', 3, 5, 0]]);
    const merged = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    expect(await rows()).toEqual([['Jean Martin', 7, 5, 1]]);
    const w = await a.call('finance.workload', { projectId: alpha.id });
    expect(w.alerts.map((x) => x.message)).toEqual([expect.stringContaining('Jean Martin — Semaine du 05/10/2026 : 7 j pour une capacité de 5 j')]);
    // D-319 : la fiche absorbée est réécrite dans l'élément ; défaire la fusion libère l'écriture sans retoucher les éléments.
    await a.call('people.unmerge', { id: merged.people[0]!.id, alias: 'J. Martin' });
    expect(await rows()).toEqual([['Jean Martin', 7, 5, 1]]);
  });

  it('charge partagée : une personne sur deux projets, capacité de la fiche appliquée à la somme, signalement d’écritures voisines levé par la fusion', async () => {
    // R5-D1 (b), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ; depuis que la
    // charge partagée suit la règle du retard, ses dates passées rendraient l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const { a, alpha, beta, action } = await world();
    await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    await action(beta.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    await setCapacity((m, p) => a.call(m as never, p as never) as Promise<unknown>, 'Jean Martin', 5);
    const before = await a.call('portfolio.workload', { period: 'week' });
    expect(before.groups[0]!.resources.map((r) => [r.resource, r.total, r.overloadedPeriods])).toEqual([['J. Martin', 4, 0], ['Jean Martin', 3, 0]]);
    expect(before.nameWarnings.filter((n) => n.kind === 'variants').map((n) => n.names)).toEqual([['J. Martin', 'Jean Martin']]);
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    const after = await a.call('portfolio.workload', { period: 'week' });
    expect(after.groups[0]!.resources.map((r) => [r.resource, r.total, r.capacity, r.overloadedPeriods])).toEqual([['Jean Martin', 7, 5, 1]]);
    expect(after.groups[0]!.resources[0]!.byProject.map((p) => [p.projectName, p.total])).toEqual([['Alpha', 3], ['Beta', 4]]);
    expect(after.nameWarnings.filter((n) => n.kind === 'variants')).toEqual([]);
    expect(after.alerts.map((x) => x.resource)).toEqual(['Jean Martin']);
  });

  it('une fusion suit les jours de travail rattachés au nom : ceux notés sous l’alias réduisent la capacité de la personne', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const { a, alpha, action } = await world();
    await action(alpha.id, 'Recette', { responsable: 'Jean Martin', charge: 4, echeance: '2026-10-06' });
    await setCapacity((m, p) => a.call(m as never, p as never) as Promise<unknown>, 'Jean Martin', 5);
    await a.call('workcal.setPerson', { account: null, name: 'J. Martin', rhythms: [], off: [{ from: '2026-10-07', to: '2026-10-08', part: 'day' }], worked: [] });
    const jean = async () => (await a.call('finance.workload', { projectId: alpha.id })).resources.find((r) => r.resource === 'Jean Martin')!;
    expect((await jean()).cells[0]).toMatchObject({ load: 4, overload: false });
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    expect((await jean()).days).toEqual({ origin: 'person', person: 'Jean Martin' });
    expect((await jean()).cells[0]).toMatchObject({ load: 4, capacity: 3, overload: true });
    // Les jours de travail eux-mêmes ne sont pas réécrits : la lecture les donne à la personne.
    expect((await a.call('workcal.get')).people.map((p) => p.name)).toEqual(['Jean Martin']);
    expect(a.requireSession().db.all('SELECT name FROM workcal_people')).toEqual([{ name: 'J. Martin' }]);
  });
});

describe('RES-PERS : propre au poste', () => {
  it('le module déclare ses tables propres au poste (RES-PERS2 : les refus mémorisés aussi) et aucune méthode captée', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const m = BACKEND_MODULES.find((x) => x.id === 'people')!;
    expect(m.replication).toEqual({ stationTables: ['people', 'people_aliases', 'people_cited', 'people_distinct', 'people_skills'] });
    expect(m.tableScopes).toBeUndefined();
  });
});
