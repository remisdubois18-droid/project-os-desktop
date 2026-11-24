/**
 * BAO-8, étape 3 (UC-18 ; D-268) contre le vrai serveur — coût des ressources dans `finance.budget` : totaux seulement, et
 * **seulement** pour un compte qui lit les ressources du projet (`resources.project`) et les taux (`resources.setRate` sur
 * l'espace). Le service lit d'abord `access.myPermissions` : sans `resources.project`, aucun appel (donc aucun refus inscrit) ;
 * avec, mais sans le droit des taux : « non montré (droit) », aucun montant. Nombres écrits à la main :
 *
 *   Serveurs : à faire, 8 j, Marie (450 €/j) → 3 600 €     Recette : terminée, 4 j, Paul (300 €/j) → 1 200 €
 *   coût prévu 4 800 € (12 j) ; coût restant 3 600 € (8 j) ; ligne « Licences » prévue 2 000 € → budget complet 6 800 €
 *
 * (Nombres choisis pour qu'aucun total ne contienne l'écriture d'un taux : l'essai cherche « 450 », « 300 » et « 1200 ».)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import { PosError } from '../../src/core/contracts/errors';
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
const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };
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
async function team(method = METHOD, withRates = true) {
  const w = await world(method);
  if (withRates) await rates(w);
  const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  const member = async (name: string, role: { fromPreset: string } | { permissions: AccessPermission[] }, scope: Scope = WS) => {
    await w.a.call('access.selectAccount', { accountId: admin.id });
    const acc = await w.a.call('access.createAccount', { name });
    const r = await w.a.call('access.createRole', { name: `Rôle de ${name}`, ...role });
    await w.a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    await w.a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { ...w, admin, member };
}
const denials = (a: BackendApp) => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
const budget = (w: { a: BackendApp; alpha: { id: string } }) => w.a.call('finance.budget', { projectId: w.alpha.id });
type Role = { fromPreset: string } | { permissions: AccessPermission[] };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });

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
function expectHidden(s: BudgetSummary) {
  const r = s.outlook!.resources!;
  expect(r.status).toBe('hidden');
  expect(r.message).toMatch(/^Coût des ressources non montré \(droit\)/);
  expect([r.total, r.remaining, r.complete, r.unit]).toEqual([null, null, null, null]);
  // Aucun montant tiré des taux, nulle part dans la réponse (hors lignes : identifiants et heures tirés au hasard) ; aucun nom.
  const { lines: _lines, alerts, ...rest } = s;
  const text = JSON.stringify({ ...rest, alerts: alerts.map((a) => a.message) });
  expect(text).not.toMatch(/4\s?800|3\s?600|6\s?800|450|1\s?200/);
  for (const n of NAMES) expect(JSON.stringify(s), n).not.toContain(n);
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

  it('équipe, compte avec `resources.project` et le droit des taux (Administrateur, Responsable de projet de l’espace) : totaux', async () => {
    const t = await team();
    expectTotals(await budget(t));
    await t.member('Rose Pilote', { fromPreset: 'responsable-projet' });
    const before = denials(t.a);
    expectTotals(await budget(t));
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('compte sans `resources.project` : aucun appel, aucun refus inscrit, « non montré (droit) »', async () => {
    const t = await team();
    await t.member('Budget Seul', { permissions: [group('projects'), group('items'), capability('finance.budget')] });
    // Le droit manque : lu dans l'aperçu (sans trace). Aucun appel direct à `resources.project` avant la mesure : un refus
    // identique déjà inscrit ne serait pas réinscrit (`DENIAL_REPEAT_MS`) et cacherait un appel fait par le budget.
    const mine = await t.a.call('access.myPermissions', { projectId: t.alpha.id });
    expect(mine.capabilities.find((c) => c.method === 'resources.project')!.decision).toBe('denied');
    expect(mine.capabilities.find((c) => c.method === 'finance.budget')!.decision).toBe('granted');
    const before = denials(t.a);
    const called: string[] = [];
    const real = t.a.call.bind(t.a);
    (t.a as { call: unknown }).call = (method: string, params: unknown) => {
      called.push(method);
      return (real as (m: string, p: unknown) => Promise<unknown>)(method, params);
    };
    const s = await budget(t);
    (t.a as { call: unknown }).call = real;
    // Le droit est lu, puis rien : `resources.project` n'est jamais appelée.
    expect(called).toEqual(['finance.budget', 'access.myPermissions']);
    expect(s.lines.map((l) => l.title)).toEqual(['Licences']);
    expectHidden(s);
    expect(denials(t.a)).toBe(before);
    // Contre-épreuve : l'appel direct, lui, est refusé et inscrit (la mesure ci-dessus voit donc bien un appel refusé).
    await expect(t.a.call('resources.project', { projectId: t.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(denials(t.a)).toBe(before + 1);
  }, 60_000);

  it.each(['observateur', 'contributeur', 'valideur'])('%s : lit `resources.project` sans le droit des taux → non montré, aucun montant, aucun refus', async (preset) => {
    const t = await team();
    await t.member('Sam Lecteur', { fromPreset: preset });
    expect((await t.a.call('resources.project', { projectId: t.alpha.id })).cost).toBeNull();
    const before = denials(t.a);
    expectHidden(await budget(t));
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('Responsable limité à un projet (pas de droit des taux sur l’espace) : non montré', async () => {
    const t = await team();
    await t.member('Léa Limitée', { fromPreset: 'responsable-projet' }, { kind: 'project', projectId: t.alpha.id });
    const before = denials(t.a);
    expectHidden(await budget(t));
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('lecteur partiel avec les deux droits (m7) : totaux des seuls éléments lus (3 600 €, 8 j), non faussés par le filtre du budget', async () => {
    const t = await team();
    await t.member('Basile Partiel', { permissions: [group('projects'), group('finance'), group('access'), capability('resources.setRate'), object(t.serveurs.id), object(t.licences.id)] });
    await expect(t.a.call('items.get', { id: t.recette.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const before = denials(t.a);
    const s = await budget(t);
    const direct = await t.a.call('resources.project', { projectId: t.alpha.id });
    expect(direct.cost!.total).toEqual({ load: 8, cost: 3600, unratedLoad: 0 });
    const r = s.outlook!.resources!;
    expect(r.status).toBe('shown');
    // « Recette » (terminée, 4 j, 1 200 €) n'est pas lue : ni comptée ni révélée.
    expect(r.total).toEqual({ cost: 3600, load: 8, unratedLoad: 0 });
    expect(r.remaining).toEqual({ cost: 3600, load: 8, unratedLoad: 0 });
    expect(r.complete).toBe(5600);
    expect(JSON.stringify(s.outlook)).not.toMatch(/4\s?800|1\s?200/);
    expect(JSON.stringify(s)).not.toContain('Recette');
    expect(s.lines.map((l) => l.title)).toEqual(['Licences']);
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  // COORD-FUITES-D268, relance 2, D12 (passage CH-182) : le budget d'un lecteur partiel est recalculé sur les seules lignes lues ;
  // le total prévu ne compte donc plus la ligne cachée (avant : 3 000 € et 6 600 €), et l'explication le dit.
  it('lecteur partiel (relance 1, m3) : le total prévu ne compte que les lignes lues, le coût seulement les éléments lus — comme le dit l’explication', async () => {
    const t = await team();
    // Ligne du budget que le compte ne lit pas : 1 000 € ; lignes du projet 3 000 €, dont 2 000 € lus.
    await t.a.call('items.create', { projectId: t.alpha.id, typeKey: 'ligne_budgetaire', title: 'Matériel', fields: { montant_prevu: 1000 } } as never);
    await t.member('Basile Partiel', { permissions: [group('projects'), group('finance'), group('access'), capability('resources.setRate'), object(t.serveurs.id), object(t.licences.id)] });
    const s = await budget(t);
    expect(s.lines.map((l) => l.title)).toEqual(['Licences']);
    expect(s.totals.planned).toBe(2000);
    const r = s.outlook!.resources!;
    expect(r.total).toEqual({ cost: 3600, load: 8, unratedLoad: 0 });
    expect(r.complete).toBe(5600);
    const text = (key: string) => r.explanations.find((e) => e.key === key)!.text.replace(/\s/g, ' ');
    expect(text('resources_cost')).toContain('Ce coût ne compte que les éléments que votre compte lit.');
    expect(text('resources_cost')).not.toContain('total du projet seulement');
    expect(text('budget_complete')).toContain('2 000 € + 3 600 € = 5 600 €. Le total prévu ne compte que les lignes du budget que votre compte lit ; le coût des ressources ne compte que les éléments que votre compte lit.');
    // Rien du projet entier (3 000 €, 6 600 €), ni la ligne cachée.
    expect(JSON.stringify(s)).not.toMatch(/3\s?000|6\s?600|Matériel/);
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

  it('équipe : l’administrateur et un responsable de projet de l’espace (droit des taux) lisent `not_configured`, aucun refus', async () => {
    const t = await team(NO_WORKLOAD_METHOD);
    expectNotConfigured(await budget(t));
    await t.member('Rose Pilote', { fromPreset: 'responsable-projet' });
    const before = denials(t.a);
    expectNotConfigured(await budget(t));
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('contre-épreuve : sans le droit des taux (observateur) ou sans `resources.project`, `hidden` dans le même cas, aucun refus', async () => {
    const t = await team(NO_WORKLOAD_METHOD);
    await t.member('Sam Lecteur', { fromPreset: 'observateur' });
    let before = denials(t.a);
    expectHidden(await budget(t));
    expect(denials(t.a)).toBe(before);
    await t.member('Budget Seul', { permissions: [group('projects'), group('items'), capability('finance.budget')] });
    before = denials(t.a);
    expectHidden(await budget(t));
    expect(denials(t.a)).toBe(before);
    await t.member('Léa Limitée', { fromPreset: 'responsable-projet' }, { kind: 'project', projectId: t.alpha.id });
    expectHidden(await budget(t));
  }, 60_000);

  it('un compte sans le droit ne distingue pas « non configuré », « aucun taux », « aucune charge » et « coût calculé » : même `outlook.resources`', async () => {
    const seen: unknown[] = [];
    const worlds: (() => Promise<Awaited<ReturnType<typeof team>>>)[] = [
      () => team(), // charge, taux : coût calculé
      () => team(METHOD, false), // charge, aucun taux
      () => team(NO_WORKLOAD_METHOD), // charge non configurée
      async () => {
        // charge configurée, aucune charge saisie
        const t = await team();
        for (const it of [t.serveurs, t.recette]) await t.a.call('items.delete', { id: it.id, rev: (await t.a.call('items.get', { id: it.id })).rev });
        expect((await budget(t)).outlook!.resources!.status).toBe('no_load');
        return t;
      },
    ];
    for (const make of worlds) {
      const t = await make();
      for (const [name, role] of [['Sam Lecteur', { fromPreset: 'observateur' }], ['Budget Seul', { permissions: [group('projects'), group('items'), capability('finance.budget')] }]] as [string, Role][]) {
        await t.member(name, role);
        const s = await budget(t);
        expectHidden(s);
        seen.push(s.outlook!.resources);
      }
    }
    expect(seen).toHaveLength(8);
    for (const r of seen) expect(r).toEqual(seen[0]);
  }, 180_000);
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

  it('mode individuel et administrateur : « non lu : sa lecture a échoué », jamais « (droit) » ; le budget reste lu', async () => {
    const w = await world();
    await rates(w);
    breakResources(w.a);
    expectUnavailable(await budget(w));
    const t = await team();
    const calls = breakResources(t.a);
    expectUnavailable(await budget(t));
    expect(calls()).toBe(1);
  }, 60_000);

  it('sans le droit des taux, ou sans `resources.project` : toujours `hidden`, même pendant la panne ; aucun refus', async () => {
    const t = await team();
    const calls = breakResources(t.a);
    await t.member('Rose Pilote', { fromPreset: 'responsable-projet' });
    expectUnavailable(await budget(t));
    for (const [name, role, scope, called] of [
      ['Sam Lecteur', { fromPreset: 'observateur' }, WS, 1],
      ['Léa Limitée', { fromPreset: 'responsable-projet' }, { kind: 'project', projectId: t.alpha.id }, 1],
      ['Budget Seul', { permissions: [group('projects'), group('items'), capability('finance.budget')] }, WS, 0],
    ] as [string, Role, Scope, number][]) {
      await t.member(name, role, scope);
      const before = denials(t.a);
      const n = calls();
      expectHidden(await budget(t));
      expect(calls() - n, name).toBe(called);
      expect(denials(t.a), name).toBe(before);
    }
  }, 60_000);

  it('`resources.project` refusée pendant l’appel (droit retiré entre-temps) : `hidden`, pas « lecture échouée »', async () => {
    const t = await team();
    breakResources(t.a, () => new PosError('FORBIDDEN', 'refus'));
    expectHidden(await budget(t));
  }, 60_000);
});

describe('BAO-8 étape 3 — budget lu au sein d’une autre opération', () => {
  it('aucun coût des ressources, aucun appel imbriqué à `resources.project` (une écriture captée qui lit le budget reste captée)', async () => {
    const w = await world();
    await rates(w);
    const called: string[] = [];
    const real = w.a.call.bind(w.a);
    (w.a as { call: unknown }).call = (method: string, params: unknown) => {
      called.push(method);
      return (real as (m: string, p: unknown) => Promise<unknown>)(method, params);
    };
    let seen: BudgetSummary | undefined;
    w.a.registerHandlers(
      {
        'links.create': async (p: { projectId: string }) => {
          seen = await w.a.call('finance.budget', { projectId: p.projectId });
          return null as never;
        },
      },
      { override: true },
    );
    await w.a.call('links.create', { projectId: w.alpha.id, fromId: w.alpha.id, toId: w.alpha.id, kind: 'depends_on' } as never);
    expect(seen!.configured).toBe(true);
    expect(seen!.outlook!.resources).toBeUndefined();
    expect(seen!.outlook!.totals.forecast).toBe(2000);
    expect(called).toEqual(['links.create', 'finance.budget']);
    // Lu directement : le coût y est, par les deux lectures prévues, dans cet ordre.
    called.length = 0;
    expectTotals(await budget(w));
    expect(called).toEqual(['finance.budget', 'access.myPermissions', 'resources.project']);
  }, 60_000);
});

describe('BAO-8 étape 3 — export du budget', () => {
  const rowsOf = (file: string) => {
    const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
    return readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
  };
  it('avec le droit : bloc « Coût des ressources » (4 800, 3 600, 6 800) ; sans le droit : la phrase, aucun montant, aucun refus', async () => {
    const t = await team();
    const full = await t.a.call('finance.exportBudget', { projectId: t.alpha.id, format: 'xlsx', targetPath: join(env!.root, 'admin.xlsx') });
    const rows = rowsOf(full.path);
    const at = rows.findIndex((r) => r[0] === 'Coût des ressources');
    expect(rows.slice(at + 2, at + 5).map((r) => [r[0], Number(r[1])])).toEqual([
      ['Coût prévu des ressources', 4800],
      ['Coût restant des ressources', 3600],
      ['Budget complet (lignes + ressources)', 6800],
    ]);
    for (const n of NAMES) expect(JSON.stringify(rows), n).not.toContain(n);

    await t.member('Sam Lecteur', { fromPreset: 'observateur' });
    const before = denials(t.a);
    const seen = await t.a.call('finance.exportBudget', { projectId: t.alpha.id, format: 'xlsx', targetPath: join(env!.root, 'sam.xlsx') });
    const text = JSON.stringify(rowsOf(seen.path));
    expect(text).toContain('Coût des ressources non montré (droit)');
    expect(text).not.toMatch(/4\s?800|3\s?600|6\s?800/);
    expect(denials(t.a)).toBe(before);
  }, 60_000);
});
