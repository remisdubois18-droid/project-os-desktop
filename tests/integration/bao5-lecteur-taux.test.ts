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
