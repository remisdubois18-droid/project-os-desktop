/**
 * BAO-8 étape 4, sous-étape 4a (D-270, réponses 5, 11 et 12 ; UC-18, UC-15, UC-21) — alerte « dépassement à expliquer »
 * sur l'API réelle, en équipe :
 * - un compte qui ne lit pas la ligne en dépassement ne reçoit l'alerte ni dans `finance.budget`, ni dans l'export du
 *   tableau de bord (refusé en entier à un lecteur partiel), ni au portefeuille (lecteur partiel : alertes du budget vidées, règle en vigueur) ;
 * - un compte qui la lit reçoit l'alerte (`kind: 'paid_overrun'`), nommée « Dépassement à expliquer » dans l'export du
 *   budget et dans celui du tableau de bord ; au portefeuille, la même alerte, sans classer le projet « en dépassement » ;
 * - l'alerte ne lit aucun taux : réponse identique avec et sans taux saisis.
 * Les essais du lecteur partiel sont écrits pour la règle en vigueur (BAO-8-D12 non corrigée) : à reprendre après la
 * correction de la coordination (journal de la fiche).
 * Recalé par la relance 1 de 4a (D-271) : alerte facultative par défaut (`paid_overrun_optional`, « dépassement de 500 € »,
 * libellé « Dépassement du commandé »), cause écrite dans l'outil (clés `BUDGET_LINE_TOOL_FIELDS`) avec la somme gardée.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { BUDGET_LINE_TOOL_FIELDS, type BudgetSummary, type FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { formatAmount } from '../../src/core/finance/format';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-11-23';
const money = (n: number) => `${formatAmount(n)} €`;
const MESSAGE = `B-1 « Licences » : payé ${money(6500)} au-delà du commandé ${money(6000)} — dépassement de ${money(500)}`;

/** Méthode : les champs et les clés de 4a sont posés par l'essai ; second type « Frais », même forme. */
function method(): MethodDefinition {
  const def = pilotageSimpleMethod();
  def.key = 'test.bao8.depassement';
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  for (const f of [
    { key: 'devis', label: 'Montant du devis', type: 'number' as const },
    { key: 'cout_dep', label: 'Coût du dépassement', type: 'number' as const },
    { key: 'cause_dep', label: 'Cause du dépassement', type: 'longtext' as const },
  ]) {
    if (!t.fields.some((x) => x.key === f.key)) t.fields.push(f);
  }
  def.objectTypes.push({ ...structuredClone(t), key: 'frais', label: 'Frais', pluralLabel: 'Frais', refPrefix: 'F' });
  const budget = (def.modules!.finance as FinanceConfig).budget!;
  const cfg = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise', quoteAmountField: 'devis', overrunCostField: 'cout_dep', overrunCauseField: 'cause_dep' };
  budget.types = [cfg, { ...cfg, typeKey: 'frais' }];
  delete budget.warningRatio;
  return def;
}

async function world() {
  env?.cleanup();
  env = testEnv();
  const printer = fakePrinter();
  const a = env.makeApp({ printer });
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const def = method();
  await a.call('methods.importDefinition', { definition: def });
  const p = await a.call('projects.create', { name: 'Alpha', code: 'PRJ', methodKey: def.key, fields: {} });
  const licences = await a.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 } } as never);
  await a.call('items.create', { projectId: p.id, typeKey: 'frais', title: 'Frais', fields: { montant_prevu: 700 } } as never);
  return { a, env: env!, projectId: p.id, licences };
}

type World = Awaited<ReturnType<typeof world>>;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });

async function member(w: World, name: string, permissions: AccessPermission[]) {
  const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  await w.a.call('access.selectAccount', { accountId: admin.id });
  const acc = await w.a.call('access.createAccount', { name });
  const role = await w.a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await w.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await w.a.call('access.selectAccount', { accountId: acc.id });
}

const cellsOf = (file: string) => {
  const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
};
const dashboard = (w: World, name: string) =>
  w.a.call('documents.exportDashboard', { projectId: w.projectId, today: TODAY, sections: ['budget'], format: 'xlsx', targetPath: join(w.env.root, name) } as never) as Promise<{ path: string }>;
const budgetExport = (w: World, name: string) =>
  w.a.call('finance.exportBudget', { projectId: w.projectId, format: 'xlsx', targetPath: join(w.env.root, name) } as never) as Promise<{ path: string }>;
const paidOverruns = (s: BudgetSummary) => s.alerts.filter((a) => a.kind === 'paid_overrun' || a.kind === 'paid_overrun_optional');

describe('BAO-8 4a — dépassement à expliquer : compte qui lit la ligne', () => {
  it('finance.budget : l’alerte, avec l’itemId de la ligne et kind paid_overrun_optional', async () => {
    const w = await world();
    const s = await w.a.call('finance.budget', { projectId: w.projectId });
    expect(paidOverruns(s)).toEqual([{ level: 'warning', itemId: w.licences.id, kind: 'paid_overrun_optional', message: MESSAGE }]);
  });

  it('exports du budget et du tableau de bord : l’alerte facultative nommée « Dépassement du commandé »', async () => {
    const w = await world();
    const b = cellsOf((await budgetExport(w, 'budget.xlsx')).path);
    expect(b.find((r) => r.includes(MESSAGE))?.[0]).toBe('Dépassement du commandé');
    const d = cellsOf((await dashboard(w, 'tdb.xlsx')).path);
    expect(d.find((r) => r.includes(MESSAGE))?.[0]).toBe('Dépassement du commandé');
  });

  it('cause écrite dans l’outil (somme gardée) : plus d’alerte, ni à l’écran ni dans l’export du tableau de bord', async () => {
    const w = await world();
    const T = BUDGET_LINE_TOOL_FIELDS;
    await w.a.call('items.update', { id: w.licences.id, rev: w.licences.rev, fields: { [T.cause]: 'Supplément de licences', [T.treated]: 500 } } as never);
    expect(paidOverruns(await w.a.call('finance.budget', { projectId: w.projectId }))).toEqual([]);
    expect(cellsOf((await dashboard(w, 'tdb.xlsx')).path).flat().join(' ')).not.toContain('dépassement de');
  });

  it('portefeuille : la même alerte (message), le projet n’est pas classé « en dépassement »', async () => {
    const w = await world();
    const row = (await w.a.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === w.projectId)!;
    expect(row.budget.applicable).toBe(true);
    const b = row.budget as { value: { alerts: string[]; overrun: boolean } };
    expect(b.value.alerts).toContain(MESSAGE);
    expect(b.value.overrun).toBe(false);
    // Une seule façon de compter (CH-12) : les messages du portefeuille sont ceux de `finance.budget`, dans le même ordre
    // (le jeu de `portfolio-bench` n'a aucune ligne payée : cette égalité couvre le dépassement).
    expect(b.value.alerts).toEqual((await w.a.call('finance.budget', { projectId: w.projectId })).alerts.map((a) => a.message));
  });

  it('aucun taux lu : réponse de finance.budget identique avec et sans taux saisis', async () => {
    const w = await world();
    const before = await w.a.call('finance.budget', { projectId: w.projectId });
    const person = (await w.a.call('people.add', { name: 'Marie Durand' })).people.find((x) => x.name === 'Marie Durand')!.id;
    await w.a.call('resources.setRate', { personId: person, amount: 450, currency: '€', unit: 'j' });
    const after = await w.a.call('finance.budget', { projectId: w.projectId });
    expect(after.alerts).toEqual(before.alerts);
    expect(paidOverruns(after)).toHaveLength(1);
    // Tout le reste de la réponse (lignes, dépassement, totaux, prévision) est identique ; seul le coût des ressources
    // (`outlook.resources`, étape 3, 4b) dépend des taux.
    const sansRessources = (s: BudgetSummary) => ({ ...s, outlook: { ...s.outlook!, resources: undefined } });
    expect(sansRessources(after)).toEqual(sansRessources(before));
  });
});

describe('BAO-8 4a — dépassement à expliquer : compte qui ne lit pas la ligne', () => {
  const partial = [group('projects'), group('finance'), group('portfolio'), readType('frais'), capability('documents.exportDashboard')];

  it('finance.budget et export du tableau de bord : aucune alerte de dépassement, aucune trace de la ligne', async () => {
    const w = await world();
    await member(w, 'Frais Seul', partial);
    const s = await w.a.call('finance.budget', { projectId: w.projectId });
    expect(s.lines.map((l) => l.title)).toEqual(['Frais']);
    expect(paidOverruns(s)).toEqual([]);
    expect(JSON.stringify(s)).not.toContain('Licences');
    // Export du tableau de bord : un lecteur partiel est refusé en entier (`items.list`, règle de BAO-16) ; rien ne sort.
    const err = await dashboard(w, 'tdb.xlsx').catch((e: unknown) => e as { code: string });
    expect(err).toMatchObject({ code: 'FORBIDDEN' });
    expect(JSON.stringify(err)).not.toContain('Licences');
    expect(JSON.stringify(err)).not.toContain('dépassement');
  });

  it('portefeuille (lecteur partiel) : aucune alerte de dépassement (règle en vigueur : alertes du budget vidées)', async () => {
    const w = await world();
    await member(w, 'Frais Seul', partial);
    const row = (await w.a.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === w.projectId);
    const alerts = row && row.budget.applicable ? (row.budget as { value: { alerts: string[] } }).value.alerts : [];
    expect(alerts.join(' ')).not.toContain('dépassement de');
  });
});
