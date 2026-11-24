/**
 * EC-55 (lot R5 du chantier R) : une référence capture aussi le coût prévu quand la méthode configure un budget
 * (module Finance) ; comparaison du budget avec l'état actuel ; aucun montant inventé.
 *
 * Comparaison par le service (`BaselineService.compareBudget`) et par l'API (`baselines.compare` : `budgetCaptured`,
 * `budget`, contrat ajouté par R, LIV-20260930-1845-R).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
});
afterEach(() => env.cleanup());

const snapshotOf = (baselineId: string) =>
  JSON.parse(app.currentSession!.db.get<{ snapshot: string }>('SELECT snapshot FROM project_baselines WHERE id = ?', baselineId)!.snapshot) as Record<string, unknown>;
const compareBudget = (projectId: string, baselineId: string) => app.currentSession!.baselines.compareBudget(projectId, baselineId);

describe('coût prévu dans les références (EC-55)', () => {
  it('capture les totaux du budget et l’enveloppe, puis compare avec l’état actuel', async () => {
    let project = await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.simple_pilotage', methodVersion: '1.0.0' });
    project = await app.call('projects.update', { id: project.id, rev: project.rev, fields: { enveloppe_budgetaire: 50000 } });
    const l1 = await app.call('items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 12000, montant_engage: 8000 } });
    await app.call('items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 3000.5 } });
    const baseline = await app.call('baselines.capture', { projectId: project.id, label: 'Référence initiale' });

    expect(snapshotOf(baseline.id).budget).toEqual({
      currency: '€',
      planned: 15000.5,
      committed: 8000,
      actual: 0, // la mesure « réalisé » est configurée : total réel 0, pas un montant supposé
      envelope: { label: 'Enveloppe budgétaire', value: 50000 },
    });
    // Aucun changement : comparaison capturée, aucun écart.
    expect(compareBudget(project.id, baseline.id)).toMatchObject({ captured: true, comparison: { currencyChanged: false, changes: [] } });

    await app.call('items.update', { id: l1.id, rev: l1.rev, fields: { montant_prevu: 14000 } });
    await app.call('items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Formation', fields: { montant_prevu: 1000 } });
    const cmp = compareBudget(project.id, baseline.id);
    expect(cmp.captured).toBe(true);
    expect(cmp.comparison!.changes).toEqual([{ measure: 'planned', label: 'Total prévu', baseline: 15000.5, current: 18000.5, delta: 3000 }]);
    expect(cmp.comparison!.current).toMatchObject({ planned: 18000.5, committed: 8000 });
    // Même comparaison par l'API.
    const viaApi = await app.call('baselines.compare', { projectId: project.id, baselineId: baseline.id });
    expect(viaApi).toMatchObject({ budgetCaptured: true, budget: cmp.comparison });
    // L'instantané est immuable : la référence garde ses montants.
    expect((snapshotOf(baseline.id).budget as { planned: number }).planned).toBe(15000.5);
  });

  it('sans budget configuré : rien de capturé ni d’inventé', async () => {
    const project = await app.call('projects.create', { name: 'Sans budget', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'A' });
    const baseline = await app.call('baselines.capture', { projectId: project.id, label: 'Réf.' });
    expect(snapshotOf(baseline.id).budget).toBeNull();
    expect(compareBudget(project.id, baseline.id)).toEqual({ captured: true, comparison: null });
  });

  it('référence antérieure au lot R5 : budget non capturé, aucune comparaison supposée', async () => {
    const project = await app.call('projects.create', { name: 'Ancien', methodKey: 'exemple.simple_pilotage', methodVersion: '1.0.0' });
    await app.call('items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 1000 } });
    const baseline = await app.call('baselines.capture', { projectId: project.id, label: 'Réf.' });
    // Simule un instantané écrit avant EC-55 (les références sont immuables : triggers levés le temps du test).
    const db = app.currentSession!.db;
    const snap = snapshotOf(baseline.id);
    delete snap.budget;
    db.exec('DROP TRIGGER project_baselines_no_update');
    db.run('UPDATE project_baselines SET snapshot = ? WHERE id = ?', JSON.stringify(snap), baseline.id);
    expect(compareBudget(project.id, baseline.id)).toEqual({ captured: false, comparison: null });
    // Même réponse par l'API (mutation M21).
    expect(await app.call('baselines.compare', { projectId: project.id, baselineId: baseline.id })).toMatchObject({ budgetCaptured: false, budget: null });
    // La comparaison existante (périmètre, dates) reste inchangée.
    expect((await app.call('baselines.compare', { projectId: project.id, baselineId: baseline.id })).changed).toEqual([]);
  });

  it('refuse une référence d’un autre projet', async () => {
    const a = await app.call('projects.create', { name: 'A', methodKey: 'exemple.simple_pilotage', methodVersion: '1.0.0' });
    const b = await app.call('projects.create', { name: 'B', methodKey: 'exemple.simple_pilotage', methodVersion: '1.0.0' });
    const baseline = await app.call('baselines.capture', { projectId: a.id, label: 'Réf.' });
    expect(() => compareBudget(b.id, baseline.id)).toThrow();
  });
});

describe('comparaison du budget (fonctions pures)', () => {
  it('devise changée : montants côte à côte, aucun écart calculé ; lecture tolérante des instantanés', async () => {
    const { compareBudgetSnapshots, readBudgetSnapshot } = await import('../../src/core/finance');
    const eur = { currency: '€', planned: 100, committed: null, actual: null, envelope: null };
    const usd = { currency: '$', planned: 120, committed: null, actual: null, envelope: null };
    expect(compareBudgetSnapshots(eur, usd)).toEqual({
      baseline: eur,
      current: usd,
      currencyChanged: true,
      changes: [{ measure: 'planned', label: 'Total prévu', baseline: 100, current: 120 }],
    });
    // Budget retiré de la méthode depuis la référence : écart sans montant supposé.
    expect(compareBudgetSnapshots(eur, null).changes).toEqual([{ measure: 'planned', label: 'Total prévu', baseline: 100, current: null }]);
    expect(readBudgetSnapshot(null)).toBeNull();
    expect(readBudgetSnapshot({ planned: 5 })).toBeNull();
    expect(readBudgetSnapshot({ currency: '€', planned: 'x', committed: 3, envelope: { label: 'E', value: 'y' } })).toEqual({
      currency: '€',
      planned: null,
      committed: 3,
      actual: null,
      envelope: { label: 'E', value: null },
    });
  });
});

describe('coût prévu : droits et mesures absentes (revue MC10)', () => {
  it('MC10-R-6 : en équipe, le budget n’est rendu qu’au compte qui peut lire le budget du projet', async () => {
    const project = await app.call('projects.create', { name: 'Confidentiel', methodKey: 'exemple.simple_pilotage', methodVersion: '1.0.0' });
    await app.call('items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 1000 } });
    const baseline = await app.call('baselines.capture', { projectId: project.id, label: 'Réf.' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect((await app.call('baselines.compare', { projectId: project.id, baselineId: baseline.id })).budget).not.toBeNull();
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', {
      name: 'Références seulement',
      permissions: [{ grant: { kind: 'capability', method: 'baselines.compare' }, scope: { kind: 'workspace' } }],
    });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: project.id } });
    await app.call('access.selectAccount', { accountId: lou.id });
    // MC11-R-1, MC12-R-1 : dès la première consultation, sans appel préalable à `finance.budget` (dont le refus serait
    // absorbé 60 s par la déduplication des traces), aucune ligne n'est ajoutée à l'historique.
    const count = () => app.currentSession!.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const before = count();
    for (let i = 0; i < 3; i++) {
      const cmp = await app.call('baselines.compare', { projectId: project.id, baselineId: baseline.id });
      expect(cmp).toMatchObject({ budgetCaptured: true, budget: null });
    }
    expect(count()).toBe(before);
    // Témoin : un vrai appel refusé à `finance.budget` écrit bien une trace (le comptage détecterait l'ancien code).
    await expect(app.call('finance.budget', { projectId: project.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(count()).toBeGreaterThan(before);
    void owner;
  });

  it('MC12-R-2 : décision au niveau du projet — droit sur le budget d’un projet seulement', async () => {
    const a = await app.call('projects.create', { name: 'A', methodKey: 'exemple.simple_pilotage', methodVersion: '1.0.0' });
    const b = await app.call('projects.create', { name: 'B', methodKey: 'exemple.simple_pilotage', methodVersion: '1.0.0' });
    for (const p of [a, b]) await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 1000 } });
    const refA = await app.call('baselines.capture', { projectId: a.id, label: 'Réf. A' });
    const refB = await app.call('baselines.capture', { projectId: b.id, label: 'Réf. B' });
    await app.call('access.enableTeam', { confirm: true });
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    const compare = await app.call('access.createRole', {
      name: 'Références',
      permissions: [{ grant: { kind: 'capability', method: 'baselines.compare' }, scope: { kind: 'workspace' } }],
    });
    const budget = await app.call('access.createRole', {
      name: 'Budget',
      permissions: [{ grant: { kind: 'capability', method: 'finance.budget' }, scope: { kind: 'workspace' } }],
    });
    // COORD-FUITES-D268, relance 4 (m2 b, CH-204) : le coût prévu n'est rendu qu'à un compte qui lit chaque élément du projet —
    // Zoé lit donc les éléments des deux projets ; seul le droit sur le budget distingue toujours A de B.
    const items = await app.call('access.createRole', {
      name: 'Éléments',
      permissions: [{ grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'workspace' } }],
    });
    await app.call('access.assign', { accountId: zoe.id, roleId: compare.id, scope: { kind: 'workspace' } });
    await app.call('access.assign', { accountId: zoe.id, roleId: items.id, scope: { kind: 'workspace' } });
    await app.call('access.assign', { accountId: zoe.id, roleId: budget.id, scope: { kind: 'project', projectId: a.id } });
    await app.call('access.selectAccount', { accountId: zoe.id });
    expect((await app.call('baselines.compare', { projectId: a.id, baselineId: refA.id })).budget).toMatchObject({ baseline: { planned: 1000 } });
    expect((await app.call('baselines.compare', { projectId: b.id, baselineId: refB.id })).budget).toBeNull();
  });

  it('mesure non configurée : capturée comme absente (null), jamais comme 0 (mutation M12)', async () => {
    const def = pilotageSimpleMethod();
    const finance = def.modules!.finance as {
      budget: { types: { actualField?: string; committedField?: string; overrunCostField?: string; overrunCauseField?: string }[] };
    };
    for (const t of finance.budget.types) {
      delete t.actualField;
      delete t.committedField;
      // BAO-8 étape 4a : les champs du dépassement demandent un type qui suit le commandé et le payé ; retirés avec eux.
      delete t.overrunCostField;
      delete t.overrunCauseField;
    }
    await app.call('methods.importDefinition', { definition: { ...def, key: 'exemple.prevu_seul', name: 'Prévu seul' } });
    const project = await app.call('projects.create', { name: 'Prévu seul', methodKey: 'exemple.prevu_seul', methodVersion: '1.0.0' });
    await app.call('items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 1000 } });
    const baseline = await app.call('baselines.capture', { projectId: project.id, label: 'Réf.' });
    expect(snapshotOf(baseline.id).budget).toMatchObject({ planned: 1000, committed: null, actual: null });
  });
});
