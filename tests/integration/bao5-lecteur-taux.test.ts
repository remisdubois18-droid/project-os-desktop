/**
 * BAO-5, lecteur interne des taux enregistrés (S1-D1, D-274 ; UC-15, UC-18) — clé `RESOURCE_RATES_SERVICE`, inscrite par le module
 * `resources` à l'ouverture de l'espace, lue par la source S1 du réalisé valorisé (BAO-4) ; jamais exposée par une méthode d'API ni par
 * un écran ; aucun contrôle de droit (seul son consommateur filtre). Contre le vrai serveur, sans aucun faux lecteur.
 *   - `rates` : taux d'aujourd'hui, personnes résolues par BAO-5 (absorbée → gardée ; retirée : absente) ;
 *   - `resolvePerson` : personne de la liste d'aujourd'hui → elle-même, sinon `null` (règle D4 : jamais par l'empreinte) ;
 *   - aucun refus inscrit, aucun événement ; même vue sur le poste seul et en équipe, quel que soit le compte ; erreur → `null`.
 * Attendus écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { NO_RATES_SOURCE, RESOURCE_RATES_SERVICE, type ResourceRatesSource, type StoredRatesView } from '../../src/core/resources';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();

async function solo(app?: (e: TestEnv) => BackendApp) {
  env = testEnv();
  const a = app ? app(env) : env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key })).id;
  const ids = new Map<string, string>();
  for (const name of ['Claire', 'Paul', 'Hugo']) for (const p of (await a.call('people.add', { name })).people) ids.set(p.name, p.id);
  const person = (name: string) => ids.get(name)!;
  const setRate = (name: string, amount: number) => a.call('resources.setRate', { personId: person(name), amount, currency: '€', unit: 'j' });
  const reader = () => a.requireSession().service<ResourceRatesSource>(RESOURCE_RATES_SERVICE, () => NO_RATES_SOURCE);
  const db = () => a.requireSession().db;
  const count = (where: string) => db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE ${where}`)!.n;
  /** Taux de la vue : « personne montant », triés. */
  const rates = (v: StoredRatesView | null) => (v ? v.rates.map((r) => [r.personId, r.amount, r.currency, r.unit]).sort() : null);
  return { a, alpha, person, setRate, reader, db, count, rates };
}

describe('BAO-5 S1-D1 : lecteur interne des taux', () => {
  it('inscrit par le module et retrouvé par sa clé ; sans module `resources` : `NO_RATES_SOURCE`, qui rend `null`', async () => {
    const w = await solo();
    expect(w.reader()).not.toBe(NO_RATES_SOURCE);
    await w.setRate('Paul', 500);
    expect(w.rates(w.reader().stored())).toEqual([[w.person('Paul'), 500, '€', 'j']]);
    expect(NO_RATES_SOURCE.stored()).toBeNull();
    env!.cleanup();
    const bare = await solo((e) => e.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'resources') }));
    expect(bare.reader()).toBe(NO_RATES_SOURCE);
    expect(bare.reader().stored()).toBeNull();
  }, 120_000);

  it('Claire absorbée par Paul (lu avant toute écriture de BAO-5 qui suit la fusion) : son taux vise Paul ; `resolvePerson` ne rend que la liste', async () => {
    const w = await solo();
    const claire = w.person('Claire');
    await w.setRate('Claire', 400);
    await w.a.call('people.merge', { keep: 'Paul', absorb: 'Claire', confirmed: true });
    // Aucune écriture de BAO-5 depuis la fusion : la ligne du taux est encore sous l'identifiant de Claire.
    expect(w.db().all<{ person_id: string }>('SELECT person_id FROM resources_rates').map((r) => r.person_id)).toEqual([claire]);
    const v = w.reader().stored()!;
    expect(w.rates(v)).toEqual([[w.person('Paul'), 400, '€', 'j']]);
    expect(v.resolvePerson(w.person('Paul'))).toBe(w.person('Paul'));
    // Personne absorbée : `null` (ses temps suivent par le port de la fusion, jamais par l'empreinte de BAO-5).
    expect(v.resolvePerson(claire)).toBeNull();
    expect(v.resolvePerson('inconnu')).toBeNull();
  }, 120_000);

  it('personne retirée de la liste : aucun taux rendu (la ligne reste en base), `resolvePerson` rend `null`', async () => {
    const w = await solo();
    const hugo = w.person('Hugo');
    await w.setRate('Hugo', 300);
    await w.setRate('Paul', 500);
    await w.a.call('people.remove', { id: hugo });
    expect(w.db().all<{ person_id: string }>('SELECT person_id FROM resources_rates ORDER BY person_id').map((r) => r.person_id)).toEqual([hugo, w.person('Paul')].sort());
    const v = w.reader().stored()!;
    expect(w.rates(v)).toEqual([[w.person('Paul'), 500, '€', 'j']]);
    expect(v.resolvePerson(hugo)).toBeNull();
  }, 120_000);

  it('aucun refus inscrit et aucun événement de plus, même lu sous un compte sans aucun droit des taux ; poste seul et équipe : la même vue', async () => {
    const w = await solo();
    await w.setRate('Paul', 500);
    await w.setRate('Claire', 410.5);
    const alone = w.rates(w.reader().stored());
    expect(alone).toEqual([[w.person('Claire'), 410.5, '€', 'j'], [w.person('Paul'), 500, '€', 'j']].sort());
    const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
    const acc = await w.a.call('access.createAccount', { name: 'Sam Lecteur' });
    const role = await w.a.call('access.createRole', { name: 'Observation', fromPreset: 'observateur' });
    await w.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: w.alpha } });
    await w.a.call('access.selectAccount', { accountId: acc.id });
    // Le compte ne lit pas les taux par l'API…
    expect((await w.a.call('resources.project', { projectId: w.alpha })).rates).toBeNull();
    const events = w.count('1 = 1');
    const denials = w.count("entity_kind = 'access_denial'");
    // … le lecteur interne, lui, ne décide rien : même vue, rien d'écrit.
    const v = w.reader().stored()!;
    expect(w.rates(v)).toEqual(alone);
    expect(v.resolvePerson(w.person('Paul'))).toBe(w.person('Paul'));
    expect(w.count('1 = 1')).toBe(events);
    expect(w.count("entity_kind = 'access_denial'")).toBe(denials);
    await w.a.call('access.selectAccount', { accountId: admin.id });
    expect(w.rates(w.reader().stored())).toEqual(alone);
  }, 120_000);

  it('erreur de lecture : `null`, jamais une erreur', async () => {
    const w = await solo();
    await w.setRate('Paul', 500);
    w.db().run('ALTER TABLE resources_rates RENAME TO resources_rates_cachee');
    expect(w.reader().stored()).toBeNull();
  }, 120_000);
});
describe('BAO-5 S1-D1, partie 2 (recalée par la relance 1, option b) : la fusion ne réécrit pas les affectations d’un projet qui ne se modifie plus', () => {
  it('projet clôturé, archivé ou à la corbeille : l’affectation de Claire absorbée reste sous son identifiant en base et se lit sous Paul, avant et après une écriture de BAO-5 ; projet actif : elle est réécrite sous Paul', async () => {
    const w = await solo();
    const create = async (name: string) => (await w.a.call('projects.create', { name, methodKey: METHOD.key })).id;
    const [beta, gamma, delta] = [await create('Beta'), await create('Gamma'), await create('Delta')];
    const claire = w.person('Claire');
    const paul = w.person('Paul');
    const items = new Map<string, string>();
    for (const projectId of [w.alpha, beta, gamma, delta]) {
      const it = await w.a.call('items.create', { projectId, typeKey: 'action', title: 'Migration', fields: { responsable: 'Paul', charge: 10 } });
      items.set(projectId, it.id);
      await w.a.call('resources.assign', { projectId, itemId: it.id, parts: [{ personId: claire, percent: 40 }, { personId: paul, percent: 30 }] });
    }
    const rev = async (id: string) => (await w.a.call('projects.get', { id })).project.rev;
    const close = async (id: string) => w.a.call('projects.close', { id, rev: await rev(id), kind: 'approved', comment: 'Clôture de l’essai.' });
    await close(beta);
    await close(gamma);
    await w.a.call('projects.archive', { id: gamma, rev: await rev(gamma) });
    await w.a.call('projects.delete', { id: delta, rev: await rev(delta) });
    await w.a.call('people.merge', { keep: 'Paul', absorb: 'Claire', confirmed: true });

    const rows = (projectId: string) =>
      w.db().all<{ person_id: string; percent: number }>('SELECT person_id, percent FROM resources_assignments WHERE project_id = ? ORDER BY person_id', projectId).map((r) => [r.person_id, r.percent]);
    const frozen = (projectId: string) => expect(rows(projectId)).toEqual([[claire, 40], [paul, 30]].sort((x, y) => (x[0]! < y[0]! ? -1 : 1)));
    /** Projet clôturé : la part de Claire se lit sous Paul (parts réunies), jamais « personne retirée ». */
    const readBeta = async () => {
      const r = await w.a.call('resources.project', { projectId: beta });
      expect(r.items.map((i) => i.parts.map((p) => [p.personId, p.name, p.percent]))).toEqual([[[paul, 'Paul', 70]]]);
      // Charge : Paul 70 % + le reste (30 %) par le champ « responsable » (Paul) = 10 j ; aucune charge sans personne.
      expect(r.loads).toEqual([{ personId: paul, name: 'Paul', load: 10 }]);
    };
    await readBeta();
    // Écriture de BAO-5 qui suit la fusion : `reconcile` passe.
    await w.setRate('Hugo', 300);
    expect(rows(w.alpha)).toEqual([[paul, 70]]);
    for (const p of [beta, gamma, delta]) frozen(p);
    await readBeta();
    // Une seconde écriture ne change rien de plus.
    await w.a.call('resources.assign', { projectId: w.alpha, itemId: items.get(w.alpha)!, parts: [{ personId: paul, percent: 80 }] });
    for (const p of [beta, gamma, delta]) frozen(p);
    await readBeta();
  }, 120_000);

  it('B1 : Claire affectée dans Beta actif, fusion, clôture de Beta sans écriture de BAO-5 entre les deux : la part se lit sous Paul, avant et après une écriture de BAO-5 (taux d’Hugo) ; rien n’est réécrit dans Beta ; l’empreinte de Claire reste', async () => {
    const w = await solo();
    const beta = (await w.a.call('projects.create', { name: 'Beta', methodKey: METHOD.key })).id;
    const claire = w.person('Claire');
    const paul = w.person('Paul');
    const hugo = w.person('Hugo');
    const it = await w.a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Migration', fields: { responsable: 'Hugo', charge: 10 } });
    await w.a.call('resources.assign', { projectId: beta, itemId: it.id, parts: [{ personId: claire, percent: 40 }] });
    await w.a.call('people.merge', { keep: 'Paul', absorb: 'Claire', confirmed: true });
    const rev = (await w.a.call('projects.get', { id: beta })).project.rev;
    await w.a.call('projects.close', { id: beta, rev, kind: 'approved', comment: 'Clôture de l’essai.' });

    const rows = () => w.db().all<{ person_id: string; percent: number }>('SELECT person_id, percent FROM resources_assignments WHERE project_id = ?', beta).map((r) => [r.person_id, r.percent]);
    const known = () => w.db().all<{ person_id: string }>('SELECT person_id FROM resources_known_people WHERE person_id = ?', claire).length;
    const readBeta = async () => {
      const r = await w.a.call('resources.project', { projectId: beta });
      expect(r.items.map((i) => i.parts.map((p) => [p.personId, p.name, p.percent]))).toEqual([[[paul, 'Paul', 40]]]);
      // Charge : Paul 40 % = 4 j ; le reste (60 %) par le champ « responsable » (Hugo) = 6 j ; aucune charge sans personne.
      expect(r.loads).toEqual([{ personId: hugo, name: 'Hugo', load: 6 }, { personId: paul, name: 'Paul', load: 4 }]);
    };
    expect(rows()).toEqual([[claire, 40]]);
    expect(known()).toBe(1);
    await readBeta();
    await w.setRate('Hugo', 300);
    expect(rows()).toEqual([[claire, 40]]);
    expect(known()).toBe(1);
    await readBeta();
  }, 120_000);
});
