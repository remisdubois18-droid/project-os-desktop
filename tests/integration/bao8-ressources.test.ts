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
 *
 * Sous-étape 4b (D-269, D-270, D-271 ; règle des fuites D-267) — dernier bloc : budget complet = somme des coûts finaux
 * estimés + coût prévu des ressources ; alerte « Budget complet au-delà de l’enveloppe » lue par les seuls comptes qui lisent
 * les ressources du projet et les taux. **Essai de non-fuite** : le même projet lu sans taux, avec des taux qui laissent le
 * budget complet sous l'enveloppe, avec des taux qui le font dépasser — un compte sans l'un des deux droits reçoit trois
 * réponses égales et trois classeurs égaux.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import { PosError } from '../../src/core/contracts/errors';
import { ratesReadable, resourcesReadable } from '../../src/core/finance';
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
  it('lecteur partiel (relance 1, m3 ; 4b) : les coûts finaux estimés ne comptent que les lignes lues, le coût seulement les éléments lus — comme le dit l’explication', async () => {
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
    expect(text('budget_complete')).toContain('2 000 € + 3 600 € = 5 600 €. Les coûts finaux estimés ne comptent que les lignes du budget que votre compte lit ; le coût des ressources ne compte que les éléments que votre compte lit.');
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
describe('BAO-8, sous-étape 4b — budget complet et alerte réservée au droit des taux (non-fuite, D-267)', () => {
  const ALERT_19000 = 'Budget complet au-delà de l’enveloppe : le budget complet (19 000 €) dépasse « Enveloppe budgétaire » (18 000 €) de 1 000 €.';
  const ALERT = 'Budget complet au-delà de l’enveloppe : le budget complet (19 060 €) dépasse « Enveloppe budgétaire » (18 000 €) de 1 060 €.';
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
    const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
    const as = (accountId: string) => a.call('access.selectAccount', { accountId });
    const account = async (name: string, role: Role, scope: Scope = WS) => {
      await as(admin.id);
      const acc = await a.call('access.createAccount', { name });
      const r = await a.call('access.createRole', { name: `Rôle de ${name}`, ...role });
      await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
      return acc.id;
    };
    /** Taux posés par l'administrateur (ils sont sur l'espace) ; `null` : aucun taux encore. */
    const setRates = async (stage: [number, number] | null) => {
      if (!stage) return;
      await as(admin.id);
      await a.call('resources.setRate', { personId: marie, amount: stage[0], currency: '€', unit: 'j' });
      await a.call('resources.setRate', { personId: paul, amount: stage[1], currency: '€', unit: 'j' });
    };
    return { a, alpha, admin, as, account, setRates, serveurs, recette, licences, materiel };
  }
  type W = Awaited<ReturnType<typeof world4b>>;
  let file = 0;
  const exported = async (w: W) => sheetOf((await w.a.call('finance.exportBudget', { projectId: w.alpha.id, format: 'xlsx', targetPath: join(env!.root, `b${++file}.xlsx`) })).path);
  const BUDGET_SEUL: Role = { permissions: [group('projects'), group('items'), capability('finance.budget'), capability('finance.exportBudget')] };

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

  it('non-fuite : sans `resources.setRate` (observateur, responsable limité au projet) ou sans `resources.project` — trois réponses de `finance.budget` égales, trois classeurs égaux, aucun refus inscrit ; avec le droit : l’alerte à la troisième lecture seulement', async () => {
    const w = await world4b();
    const accounts = {
      sam: await w.account('Sam Lecteur', { fromPreset: 'observateur' }),
      lea: await w.account('Léa Limitée', { fromPreset: 'responsable-projet' }, { kind: 'project', projectId: w.alpha.id }),
      seul: await w.account('Budget Seul', BUDGET_SEUL),
      rose: await w.account('Rose Pilote', { fromPreset: 'responsable-projet' }),
      admin: w.admin.id,
    };
    type Name = keyof typeof accounts;
    const WITHOUT: Name[] = ['sam', 'lea', 'seul'];
    const WITH: Name[] = ['rose', 'admin'];
    const read: Record<string, { budget: BudgetSummary; sheet: unknown[][] }[]> = {};
    for (const stage of RATE_STAGES) {
      await w.setRates(stage);
      for (const name of [...WITHOUT, ...WITH]) {
        await w.as(accounts[name]);
        const before = denials(w.a);
        const b = await w.a.call('finance.budget', { projectId: w.alpha.id });
        const sheet = await exported(w);
        expect(denials(w.a), `${name} : aucun refus inscrit`).toBe(before);
        (read[name] ??= []).push({ budget: b, sheet });
      }
    }
    /* Comptes sans le droit : rien ne distingue les trois lectures. */
    for (const name of WITHOUT) {
      const [r1, r2, r3] = read[name]!;
      expect(r2!.budget, name).toEqual(r1!.budget);
      expect(r3!.budget, name).toEqual(r1!.budget);
      expect(r2!.sheet, name).toEqual(r1!.sheet);
      expect(r3!.sheet, name).toEqual(r1!.sheet);
      for (const r of [r1!, r2!, r3!]) {
        expectHiddenResources(r.budget);
        expect('alerts' in r.budget.outlook!.resources!, name).toBe(false);
        // Ni le budget complet, ni son alerte, ni un coût, ni un taux — dans la réponse comme dans le classeur.
        const text = noIds(norm(JSON.stringify({ ...r.budget, lines: [] }) + JSON.stringify(r.sheet)));
        expect(text, name).not.toMatch(/Budget complet au-delà|Alerte du budget complet|(?<!\d)(19 ?060|17 ?100|4 ?060|2 ?100|2 ?840|1 ?680|1 ?220|1 ?060)(?!\d)/);
        expect(text, name).toContain('Coût des ressources non montré (droit)');
      }
    }
    /* Comptes avec les deux droits : non calculé, puis 17 100 € sans alerte, puis 19 060 € avec l'alerte. */
    for (const name of WITH) {
      const [r1, r2, r3] = read[name]!.map((r) => r.budget.outlook!.resources!);
      expect([r1!.status, r1!.complete, 'alerts' in r1!], name).toEqual(['no_rate', null, false]);
      expect([r2!.status, r2!.total!.cost, r2!.complete, r2!.alerts], name).toEqual(['shown', 2100, 17100, []]);
      expect([r3!.status, r3!.total!.cost, r3!.complete], name).toEqual(['shown', 4060, 19060]);
      expect(r3!.alerts!.map((x) => ({ ...x, message: norm(x.message) })), name).toEqual([{ level: 'warning', message: ALERT }]);
      const sheets = read[name]!.map((r) => norm(JSON.stringify(r.sheet)));
      expect(sheets[0], name).not.toMatch(/Budget complet au-delà/);
      expect(sheets[1], name).not.toMatch(/Budget complet au-delà/);
      expect(sheets[2], name).toContain(ALERT);
      expect(read[name]![2]!.sheet.find((row) => row[0] === 'Alerte du budget complet')!.map((c) => norm(String(c ?? ''))).at(-1)).toBe(ALERT);
      expect(sheets[2], name).toContain('Somme des coûts finaux estimés des lignes + coût prévu des ressources : 15 000 € + 4 060 € = 19 060 €.');
    }
    /* Pour tous les comptes : `summary.alerts` et `outlook.alerts` égaux dans les trois lectures, jamais l'alerte du budget complet. */
    for (const name of [...WITHOUT, ...WITH]) {
      const [r1, r2, r3] = read[name]!.map((r) => r.budget);
      for (const r of [r2!, r3!]) {
        expect(r.alerts, name).toEqual(r1!.alerts);
        expect(r.outlook!.alerts, name).toEqual(r1!.outlook!.alerts);
        const { resources: _r, ...outlook } = r.outlook!;
        const { resources: _r1, ...outlook1 } = r1!.outlook!;
        expect({ ...r, outlook }, name).toEqual({ ...r1!, outlook: outlook1 });
      }
      expect(JSON.stringify(read[name]!.map((r) => [r.budget.alerts, r.budget.outlook!.alerts])), name).not.toMatch(/Budget complet/);
    }
    /* Les comptes sans le droit reçoivent tous le même `outlook.resources`, quel que soit le droit qui manque. */
    for (const name of WITHOUT) expect(read[name]![2]!.budget.outlook!.resources, name).toEqual(read.sam![0]!.budget.outlook!.resources);
  }, 240_000);

  it('tableau de bord, point d’avancement et portefeuille : égaux sans taux, sous l’enveloppe et au-delà — même pour l’administrateur', async () => {
    const w = await world4b();
    const TODAY = '2026-11-26';
    const seen: { dashboard: unknown; portfolio: unknown; report: unknown; latest: unknown }[] = [];
    let n = 0;
    for (const stage of RATE_STAGES) {
      await w.setRates(stage);
      await w.as(w.admin.id);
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
    // Contre-épreuve : au même moment, le budget lu par l'administrateur porte bien l'alerte.
    expect((await w.a.call('finance.budget', { projectId: w.alpha.id })).outlook!.resources!.alerts).toHaveLength(1);
  }, 120_000);

  it('lecteur partiel avec le droit des taux : budget complet égal à celui d’un projet qui n’aurait que ses lignes lues (6 000 + 2 840 = 8 840 €), jamais celui du projet entier', async () => {
    /* Enveloppe 18 000 : le projet entier (19 060) dépasse, les lignes lues (8 840) non → aucune alerte pour ce compte. */
    for (const [envelope, alerts] of [
      [18000, []],
      [8000, ['Budget complet au-delà de l’enveloppe : le budget complet (8 840 €) dépasse « Enveloppe budgétaire » (8 000 €) de 840 €.']],
    ] as [number, string[]][]) {
      const w = await world4b(envelope);
      await w.setRates([355, 305]);
      const basile = await w.account('Basile Partiel', { permissions: [group('projects'), group('finance'), group('access'), capability('resources.setRate'), object(w.serveurs.id), object(w.materiel.id)] });
      await w.as(basile);
      const before = denials(w.a);
      const s = await w.a.call('finance.budget', { projectId: w.alpha.id });
      expect(s.lines.map((l) => l.title)).toEqual(['Matériel']);
      expect(s.outlook!.totals.forecast).toBe(6000);
      const r = s.outlook!.resources!;
      expect([r.status, r.total!.cost, r.complete]).toEqual(['shown', 2840, 8840]);
      expect(r.alerts!.map((x) => norm(x.message)), String(envelope)).toEqual(alerts);
      expect(norm(r.explanations.find((e) => e.key === 'budget_complete')!.text)).toMatch(/^Somme des coûts finaux estimés des lignes \+ coût prévu des ressources : 6 000 € \+ 2 840 € = 8 840 €\./);
      // Rien du projet entier : ni 19 060, ni 15 000, ni 4 060, ni 1 220, ni la ligne et l'action cachées.
      expect(noIds(norm(JSON.stringify({ ...s, lines: [] })))).not.toMatch(/(?<!\d)(19 ?060|15 ?000|4 ?060|1 ?220)(?!\d)/);
      expect(JSON.stringify(s)).not.toMatch(/Licences|Recette/);
      expect(denials(w.a)).toBe(before);
      // Même réponse qu'un projet qui n'aurait que la ligne et l'action lues (lu par l'administrateur, sans filtre).
      await w.as(w.admin.id);
      for (const it of [w.licences, w.recette]) await w.a.call('items.delete', { id: it.id, rev: (await w.a.call('items.get', { id: it.id })).rev });
      const alone = (await w.a.call('finance.budget', { projectId: w.alpha.id })).outlook!.resources!;
      expect(alone).toEqual(r);
    }
  }, 120_000);

  /*
   * Réserve m1 de 4b (D-273 ; règle des fuites D-267) — enveloppe 8 000 €, comptes qui ne lisent que « Matériel » (coût final
   * estimé 6 000 €) et « Serveurs » (8 j, Marie) ; trois lectures : aucun taux ; Marie 210 €/j → 1 680 € → 7 680 € (sous
   * l'enveloppe) ; Marie 355 €/j → 2 840 € → 8 840 € (dépasse de 840 €). Sans le droit des taux, ou sans `resources.project`,
   * rien ne distingue les trois lectures. Un compte aux deux droits qui ne lit aucune ligne du budget lit le coût de l'élément
   * qu'il lit, et le budget complet d'un projet sans ligne — jamais 8 840 € ni 19 060 €.
   */
  it('non-fuite d’un lecteur partiel (m1, enveloppe 8 000 €) : sans `resources.setRate`, sans `resources.project`, ou avec le droit des taux sans `resources.project` — trois réponses égales, trois classeurs égaux, aucun refus inscrit ; les deux droits sans aucune ligne lue : budget complet d’un projet sans ligne', async () => {
    const w = await world4b(8000);
    const READS = [object(w.serveurs.id), object(w.materiel.id)];
    const BUDGET_ONLY = [group('projects'), capability('finance.budget'), capability('finance.exportBudget')];
    const accounts = {
      pia: await w.account('Pia Partielle', { permissions: [group('projects'), group('finance'), group('access'), ...READS] }),
      noe: await w.account('Noé Sans Ressources', { permissions: [...BUDGET_ONLY, group('access'), ...READS] }),
      tom: await w.account('Tom Taux Seuls', { permissions: [...BUDGET_ONLY, group('access'), capability('resources.setRate'), ...READS] }),
      zoe: await w.account('Zoé Sans Ligne', { permissions: [group('projects'), group('finance'), group('access'), capability('resources.setRate'), object(w.serveurs.id)] }),
    };
    type Name = keyof typeof accounts;
    const WITHOUT: Name[] = ['pia', 'noe', 'tom'];
    /* Contre-épreuve des droits : chaque compte a bien le droit dit, et lui seul. */
    const rights: Record<string, [boolean, boolean]> = {};
    for (const name of Object.keys(accounts) as Name[]) {
      await w.as(accounts[name]);
      rights[name] = [resourcesReadable(await w.a.call('access.myPermissions', { projectId: w.alpha.id })), ratesReadable(await w.a.call('access.myPermissions'))];
    }
    expect(rights).toEqual({ pia: [true, false], noe: [false, false], tom: [false, true], zoe: [true, true] });

    const read: Record<string, { budget: BudgetSummary; sheet: unknown[][] }[]> = {};
    for (const stage of RATE_STAGES) {
      await w.setRates(stage);
      for (const name of Object.keys(accounts) as Name[]) {
        await w.as(accounts[name]);
        const before = denials(w.a);
        const b = await w.a.call('finance.budget', { projectId: w.alpha.id });
        const sheet = await exported(w);
        expect(denials(w.a), `${name} : aucun refus inscrit`).toBe(before);
        (read[name] ??= []).push({ budget: b, sheet });
      }
    }
    /* Lecteurs partiels sans l'un des deux droits : rien ne distingue les trois lectures. */
    for (const name of WITHOUT) {
      const [r1, r2, r3] = read[name]!;
      expect(r2!.budget, name).toEqual(r1!.budget);
      expect(r3!.budget, name).toEqual(r1!.budget);
      expect(r2!.sheet, name).toEqual(r1!.sheet);
      expect(r3!.sheet, name).toEqual(r1!.sheet);
      for (const r of [r1!, r2!, r3!]) {
        expect(r.budget.lines.map((l) => l.title), name).toEqual(['Matériel']);
        expect(r.budget.outlook!.totals.forecast, name).toBe(6000);
        expectHiddenResources(r.budget);
        expect('alerts' in r.budget.outlook!.resources!, name).toBe(false);
        // (« 840 » n'est pas cherché après un point : millisecondes d'une heure.)
        // Ni budget complet (du compte comme du projet entier), ni alerte, ni dépassement, ni coût, ni taux, ni ligne ou action cachée.
        const text = noIds(norm(JSON.stringify({ ...r.budget, lines: [] }) + JSON.stringify(r.sheet)));
        expect(text, name).not.toMatch(/Budget complet au-delà|Alerte du budget complet|(?<!\d)(19 ?060|17 ?100|15 ?000|4 ?060|2 ?100|2 ?840|1 ?680|1 ?220|1 ?060|7 ?680|8 ?840|(?<!\.)840)(?!\d)/);
        expect(text, name).not.toMatch(/Licences|Recette/);
        expect(text, name).toContain('Coût des ressources non montré (droit)');
      }
    }
    /* Tous reçoivent le même `outlook.resources`, quel que soit le droit qui manque. */
    for (const name of WITHOUT) expect(read[name]![2]!.budget.outlook!.resources, name).toEqual(read.pia![0]!.budget.outlook!.resources);

    /* Les deux droits, aucune ligne du budget lue : coût de « Serveurs » seul, budget complet d'un projet sans ligne. */
    const [z1, z2, z3] = read.zoe!;
    for (const r of [z1!, z2!, z3!]) expect(r.budget.lines, 'zoe').toEqual([]);
    const [c1, c2, c3] = read.zoe!.map((r) => r.budget.outlook!.resources!);
    expect([c1!.status, c1!.complete, 'alerts' in c1!]).toEqual(['no_rate', null, false]);
    expect([c2!.status, c2!.total!.cost, c2!.complete, c2!.alerts]).toEqual(['shown', 1680, 1680, []]);
    expect([c3!.status, c3!.total!.cost, c3!.complete, c3!.alerts]).toEqual(['shown', 2840, 2840, []]);
    expect(norm(c3!.explanations.find((e) => e.key === 'budget_complete')!.text)).toMatch(/^Somme des coûts finaux estimés des lignes \+ coût prévu des ressources : 0 € \+ 2 840 € = 2 840 €\./);
    const all = noIds(norm(JSON.stringify(read.zoe)));
    expect(all).not.toMatch(/Budget complet au-delà|(?<!\d)(19 ?060|17 ?100|15 ?000|4 ?060|2 ?100|1 ?220|1 ?060|7 ?680|8 ?840)(?!\d)/);
    expect(all).not.toMatch(/Licences|Matériel|Recette/);
    /* Même réponse et même classeur, à chaque lecture, qu'un projet qui n'aurait aucune ligne (ni l'action cachée), lu par l'administrateur. */
    await w.as(w.admin.id);
    for (const it of [w.licences, w.materiel, w.recette]) await w.a.call('items.delete', { id: it.id, rev: (await w.a.call('items.get', { id: it.id })).rev });
    const alone = await w.a.call('finance.budget', { projectId: w.alpha.id });
    expect(z3!.budget).toEqual(alone);
    expect(z3!.sheet).toEqual(await exported(w));
  }, 240_000);
});

/** Compte sans le droit (4b) : état `hidden`, aucun montant des ressources ; les totaux des lignes, eux, sont lus. */
function expectHiddenResources(s: BudgetSummary) {
  const r = s.outlook!.resources!;
  expect(r.status).toBe('hidden');
  expect(r.message).toMatch(/^Coût des ressources non montré \(droit\)/);
  expect([r.total, r.remaining, r.complete, r.unit]).toEqual([null, null, null, null]);
  for (const n of NAMES) expect(JSON.stringify(s), n).not.toContain(n);
}
