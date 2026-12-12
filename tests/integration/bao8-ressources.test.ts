/**
 * BAO-8, étape 3 (UC-18 ; D-268) contre le vrai serveur — coût des ressources dans `finance.budget` : totaux seulement.
 * Nombres écrits à la main :
 *
 *   Serveurs : à faire, 8 j, Marie (450 €/j) → 3 600 €     Recette : terminée, 4 j, Paul (300 €/j) → 1 200 €
 *   coût prévu 4 800 € (12 j) ; coût restant 3 600 € (8 j) ; ligne « Licences » prévue 2 000 € → budget complet 6 800 €
 *
 * (Nombres choisis pour qu'aucun total ne contienne l'écriture d'un taux : l'essai cherche « 450 », « 300 » et « 1200 ».)
 *
 * Sous-étape 4b (D-269, D-270, D-271) — dernier bloc : budget complet = somme des coûts finaux estimés + coût prévu des
 * ressources ; alerte « Budget complet au-delà de l’enveloppe » dans `outlook.resources.alerts` seulement.
 * V1 individuelle (D-313) : les cas des comptes sans l'un des droits (non-fuite, D-267) sont retirés.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
/** La même méthode, budget configuré, **sans** la partie « charge » de son bloc `finance` (relance 1, m1 et m5). */
const NO_WORKLOAD_METHOD = (() => {
  const m = structuredClone(METHOD);
  m.key = 'exemple.simple_sans_charge';
  m.name = 'Méthode simple — budget sans charge';
  delete (m.modules!.finance as { workload?: unknown }).workload;
  return m;
})();
/** Ce qui ne doit jamais sortir de `finance.budget` : noms, identifiants de personnes, taux, coût d'un élément. */
const NAMES = ['Marie', 'Paul', 'Durand', 'Petit'];

async function world(method = METHOD) {
  env?.cleanup();
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: method });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
  const marie = (await a.call('people.add', { name: 'Marie Durand' })).people.find((p) => p.name === 'Marie Durand')!.id;
  const paul = (await a.call('people.add', { name: 'Paul Petit' })).people.find((p) => p.name === 'Paul Petit')!.id;
  const serveurs = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Marie Durand', charge: 8 } });
  const recette = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Recette', fields: { responsable: 'Paul Petit', charge: 4 } });
  await a.call('items.transition', { id: recette.id, rev: recette.rev, to: 'terminee' });
  const licences = await a.call('items.create', { projectId: alpha.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 2000 } } as never);
  return { a, alpha, marie, paul, serveurs, recette, licences };
}
const rates = async (w: { a: BackendApp; marie: string; paul: string }) => {
  await w.a.call('resources.setRate', { personId: w.marie, amount: 450, currency: '€', unit: 'j' });
  await w.a.call('resources.setRate', { personId: w.paul, amount: 300, currency: '€', unit: 'j' });
};
const budget = (w: { a: BackendApp; alpha: { id: string } }) => w.a.call('finance.budget', { projectId: w.alpha.id });
function expectTotals(s: BudgetSummary) {
  const r = s.outlook!.resources!;
  expect(r.status).toBe('shown');
  expect(r.total).toEqual({ cost: 4800, load: 12, unratedLoad: 0 });
  expect(r.remaining).toEqual({ cost: 3600, load: 8, unratedLoad: 0 });
  expect(r.complete).toBe(6800);
  expect(r.valuedActual.value).toBeNull();
  noPerson(s);
}
function noPerson(s: BudgetSummary) {
  const text = JSON.stringify(s.outlook!.resources);
  for (const n of NAMES) expect(text, n).not.toContain(n);
  // Ni taux (450, 300), ni coût d'un seul élément terminé (1 200).
  for (const n of ['450', '300', '1200', '1 200']) expect(text, n).not.toContain(n);
}
describe('BAO-8 étape 3 — `finance.budget` : coût des ressources en totaux', () => {
  it('mode individuel : coût prévu (terminés compris), coût restant, budget complet ; totaux des lignes et prévision inchangés', async () => {
    const w = await world();
    const without = await budget(w);
    expect(without.outlook!.resources).toMatchObject({ status: 'no_rate', total: null, complete: null });
    expect(without.outlook!.resources!.message).toMatch(/non calculé \(aucun taux\)/);
    await rates(w);
    const s = await budget(w);
    expectTotals(s);
    expect(s.totals).toEqual(without.totals);
    expect(s.alerts).toEqual(without.alerts);
    expect(s.outlook!.totals).toEqual(without.outlook!.totals);
    expect(s.outlook!.totals.forecast).toBe(2000);
    expect(s.explanations).toEqual(without.explanations);
  }, 60_000);
});

describe('BAO-8 étape 3, relance 1 — méthode qui ne configure pas la charge (m1, m5)', () => {
  const NOT_CONFIGURED = 'Coût des ressources non calculé : la méthode de ce projet ne configure pas la charge.';
  function expectNotConfigured(s: BudgetSummary) {
    const r = s.outlook!.resources!;
    expect(r.status).toBe('not_configured');
    expect(r.message).toBe(NOT_CONFIGURED);
    expect([r.total, r.remaining, r.complete, r.unit]).toEqual([null, null, null, null]);
    expect(JSON.stringify(r)).not.toMatch(/\d\s€/);
    noPerson(s);
  }

  it('mode individuel : état `not_configured` par le vrai service, avec ou sans taux saisis ; le budget des lignes reste lu', async () => {
    const w = await world(NO_WORKLOAD_METHOD);
    const direct = await w.a.call('resources.project', { projectId: w.alpha.id });
    expect([direct.configured, direct.rateAccess, direct.cost]).toEqual([false, true, null]);
    expectNotConfigured(await budget(w));
    await rates(w);
    const s = await budget(w);
    expectNotConfigured(s);
    expect(s.totals.planned).toBe(2000);
    expect(s.outlook!.totals.forecast).toBe(2000);
  }, 60_000);
});

describe('BAO-8 étape 3, relance 1 — lecture de `resources.project` en panne (m2)', () => {
  const UNAVAILABLE = 'Coût des ressources non lu : sa lecture a échoué.';
  /** Panne simulée : le gestionnaire lève une erreur dont le texte porte un nom et un taux, qui ne doivent sortir nulle part. */
  const breakResources = (a: BackendApp, error: () => Error = () => new Error('panne Marie Durand 450')) => {
    let calls = 0;
    a.registerHandlers(
      {
        'resources.project': async () => {
          calls++;
          throw error();
        },
      } as never,
      { override: true },
    );
    return () => calls;
  };
  function expectUnavailable(s: BudgetSummary) {
    const r = s.outlook!.resources!;
    expect(r.status).toBe('unavailable');
    expect(r.message).toBe(UNAVAILABLE);
    expect([r.total, r.remaining, r.complete, r.unit]).toEqual([null, null, null, null]);
    expect(JSON.stringify(s.outlook)).not.toMatch(/panne|4\s?800|3\s?600|6\s?800|450/);
    noPerson(s);
    // Le reste du budget est lu.
    expect(s.lines.map((l) => l.title)).toEqual(['Licences']);
    expect(s.outlook!.totals.forecast).toBe(2000);
  }

  it('mode individuel : « non lu : sa lecture a échoué », jamais « (droit) » ; le budget reste lu', async () => {
    const w = await world();
    await rates(w);
    const calls = breakResources(w.a);
    expectUnavailable(await budget(w));
    expect(calls()).toBe(1);
  }, 60_000);
});

/**
 * Sous-étape 4b — nombres écrits à la main (enveloppe du projet : 18 000 €) :
 *
 *   Licences : prévu 10 000 €, commandé 9 000 €                → coût final estimé  9 000 €
 *   Matériel : prévu  2 000 €, commandé 5 000 €, payé 6 000 €  → coût final estimé  6 000 € (son payé)
 *   somme des coûts finaux estimés 15 000 € (total prévu 12 000 €)
 *   Serveurs : à faire, 8 j, Marie ; Recette : terminée, 4 j, Paul
 *   lecture 1 : aucun taux                                      → coût non calculé
 *   lecture 2 : Marie 210 €/j, Paul 105 €/j → 1 680 + 420 = 2 100 € → budget complet 17 100 € : sous l'enveloppe
 *   lecture 3 : Marie 355 €/j, Paul 305 €/j → 2 840 + 1 220 = 4 060 € → budget complet 19 060 € : dépasse de 1 060 €
 *
 * (Taux choisis pour qu'aucun montant des ressources ne s'écrive comme un montant des lignes : l'essai cherche ces nombres.
 * L'exemple de la fiche, 15 000 + 4 000 = 19 000, est rejoué tel quel en mode individuel.)
 */
describe('BAO-8, sous-étape 4b — budget complet et alerte de l’enveloppe', () => {
  const ALERT_19000 = 'Budget complet au-delà de l’enveloppe : le budget complet (19 000 €) dépasse « Enveloppe budgétaire » (18 000 €) de 1 000 €.';
  const norm = (t: string) => t.replace(/\s/g, ' ');
  /** Identifiants (UUID, tirés au hasard) retirés avant la recherche des montants : « 5f3c2100-… » contient parfois « 2100 »
   *  (environ 4 identifiants sur 10 000) et rendait un essai rouge sans fuite (vérification g90 du 2026-12-04). */
  const noIds = (t: string) => t.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, 'ID');
  const RATE_STAGES: ([number, number] | null)[] = [null, [210, 105], [355, 305]];
  const rowsOf = (file: string) => {
    const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
    return readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
  };
  /** Classeur hors date de production : la ligne de pied (« Produit par … le … à … ») est retirée. */
  const sheetOf = (file: string) => rowsOf(file).filter((r) => !r.some((c) => /^Produit par /.test(String(c ?? ''))));

  async function world4b(envelope: number | null = 18000) {
    env?.cleanup();
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    await a.call('methods.importDefinition', { definition: METHOD });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: envelope === null ? {} : { enveloppe_budgetaire: envelope } });
    const marie = (await a.call('people.add', { name: 'Marie Durand' })).people.find((p) => p.name === 'Marie Durand')!.id;
    const paul = (await a.call('people.add', { name: 'Paul Petit' })).people.find((p) => p.name === 'Paul Petit')!.id;
    const serveurs = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Marie Durand', charge: 8 } });
    const recette = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Recette', fields: { responsable: 'Paul Petit', charge: 4 } });
    await a.call('items.transition', { id: recette.id, rev: recette.rev, to: 'terminee' });
    const licences = await a.call('items.create', { projectId: alpha.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 10000, montant_engage: 9000 } } as never);
    const materiel = await a.call('items.create', { projectId: alpha.id, typeKey: 'ligne_budgetaire', title: 'Matériel', fields: { montant_prevu: 2000, montant_engage: 5000, montant_realise: 6000 } } as never);
    /** Taux posés sur l'espace ; `null` : aucun taux encore. */
    const setRates = async (stage: [number, number] | null) => {
      if (!stage) return;
      await a.call('resources.setRate', { personId: marie, amount: stage[0], currency: '€', unit: 'j' });
      await a.call('resources.setRate', { personId: paul, amount: stage[1], currency: '€', unit: 'j' });
    };
    return { a, alpha, setRates, serveurs, recette, licences, materiel };
  }

  it('mode individuel : 15 000 + 4 000 = 19 000, alerte dans `outlook.resources.alerts` seulement ; `summary.alerts` et `outlook.alerts` inchangés', async () => {
    env?.cleanup();
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    await a.call('methods.importDefinition', { definition: METHOD });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: { enveloppe_budgetaire: 18000 } });
    const marie = (await a.call('people.add', { name: 'Marie Durand' })).people.find((p) => p.name === 'Marie Durand')!.id;
    await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Marie Durand', charge: 8 } });
    await a.call('items.create', { projectId: alpha.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 10000, montant_engage: 9000 } } as never);
    await a.call('items.create', { projectId: alpha.id, typeKey: 'ligne_budgetaire', title: 'Matériel', fields: { montant_prevu: 2000, montant_engage: 5000, montant_realise: 6000 } } as never);
    const without = await a.call('finance.budget', { projectId: alpha.id });
    expect(without.outlook!.resources!.status).toBe('no_rate');
    expect('alerts' in without.outlook!.resources!).toBe(false);
    expect(without.totals.planned).toBe(12000);
    expect(without.outlook!.totals.forecast).toBe(15000);
    await a.call('resources.setRate', { personId: marie, amount: 500, currency: '€', unit: 'j' });
    const s = await a.call('finance.budget', { projectId: alpha.id });
    const r = s.outlook!.resources!;
    expect([r.status, r.total!.cost, r.complete]).toEqual(['shown', 4000, 19000]);
    expect(r.alerts!.map((x) => ({ ...x, message: norm(x.message) }))).toEqual([{ level: 'warning', message: ALERT_19000 }]);
    expect(s.alerts).toEqual(without.alerts);
    expect(s.outlook!.alerts).toEqual(without.outlook!.alerts);
    expect(JSON.stringify([s.alerts, s.outlook!.alerts])).not.toMatch(/Budget complet/);
  }, 60_000);

  it('tableau de bord, point d’avancement et portefeuille : égaux sans taux, sous l’enveloppe et au-delà', async () => {
    const w = await world4b();
    const TODAY = '2026-11-26';
    const seen: { dashboard: unknown; portfolio: unknown; report: unknown; latest: unknown }[] = [];
    let n = 0;
    for (const stage of RATE_STAGES) {
      await w.setRates(stage);
      const dash = await (w.a.call('documents.exportDashboard', { projectId: w.alpha.id, today: TODAY, sections: ['budget'], format: 'xlsx', targetPath: join(env!.root, `tdb${++n}.xlsx`) } as never) as Promise<{ path: string }>);
      const row = (await w.a.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === w.alpha.id)!;
      const created = await w.a.call('report.create', { projectId: w.alpha.id, reportDate: `2026-11-2${n}`, weather: 'good', weatherNote: '' } as never);
      const report = await w.a.call('report.get', { id: created.id });
      const latest = await w.a.call('report.latest', { projectId: w.alpha.id, sections: ['budget'] });
      seen.push({ dashboard: sheetOf(dash.path), portfolio: { budget: row.budget, dependencyConflicts: row.dependencyConflicts }, report: { snapshot: report.snapshot, budget: report.budget, baselineId: report.baselineId }, latest: (latest!.context.gaps ?? []).map((g) => g.replace(/\d{2}\/\d{2}\/\d{4}/, 'JJ/MM/AAAA')) });
    }
    expect(seen[0]!.report).toMatchObject({ budget: { planned: 12000, committed: 14000, actual: 6000 } });
    for (const k of ['dashboard', 'portfolio', 'report', 'latest'] as const) {
      expect(seen[1]![k], k).toEqual(seen[0]![k]);
      expect(seen[2]![k], k).toEqual(seen[0]![k]);
    }
    expect(noIds(norm(JSON.stringify(seen)))).not.toMatch(/Budget complet|(?<!\d)(19 ?060|17 ?100|4 ?060|2 ?100)(?!\d)/);
    expect((seen[0]!.latest as string[]).map(norm)).toEqual(['Budget au JJ/MM/AAAA : prévu 12 000 €, commandé 14 000 €, payé 6 000 €']);
    // Contre-épreuve : au même moment, le budget porte bien l'alerte.
    expect((await w.a.call('finance.budget', { projectId: w.alpha.id })).outlook!.resources!.alerts).toHaveLength(1);
  }, 120_000);
});
