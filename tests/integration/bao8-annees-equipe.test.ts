/**
 * BAO-8 étape 4, sous-étape 4c-2 (D-269 à D-271 ; recalage D-273, R1.7) contre le vrai serveur — montants par année d'une ligne
 * dans `finance.budget` : une année, « Non réparti », « Année non connue ». Nombres écrits à la main :
 *
 *   Licences          : prévu 2 000, commandé 500, payé 100 ; 2026, une seule année, sans répartition
 *   Serveurs          : prévu 9 999, commandé 7 777, payé 333 ; 2028-03-01 → 2029-06-30 ; « 2028 : 4 444 € »
 *                       → 2028 : 4 444 ; Non réparti : 5 555 ; Année non connue : commandé 7 777, payé 333
 *
 * V1 individuelle (D-313) : les cas d'un compte qui ne lit pas une ligne (règle des fuites D-267) sont retirés.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { BudgetSummary, FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const WS = { kind: 'workspace' } as const;
const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

interface World {
  env: TestEnv;
  app: BackendApp;
  printer: FakePrinter;
  projectId: string;
  licences: string;
  hidden: string | null;
  stable: (value: unknown) => string;
}

async function world(withHidden: boolean): Promise<World> {
  const env = testEnv();
  envs.push(env);
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.annees', name: 'Méthode années' });
  const def: MethodDefinition = withRecommendedFinance(draft.definition);
  (def.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key })).id;
  const licences = (
    await app.call('items.create', {
      projectId,
      typeKey: 'ligne_budgetaire',
      title: 'Licences',
      fields: { montant_prevu: 2000, montant_engage: 500, montant_realise: 100, nature: 'fonctionnement', date_commande: '2026-03-12' },
    } as never)
  ).id;
  const hidden = withHidden
    ? (
        await app.call('items.create', {
          projectId,
          typeKey: 'ligne_budgetaire',
          title: 'Serveurs',
          fields: { montant_prevu: 9999, montant_engage: 7777, montant_realise: 333, nature: 'investissement', date_commande: '2028-03-01', fin_ligne: '2029-06-30', repartition_prevue: '2028 : 4 444 €' },
        } as never)
      ).id
    : null;
  const stable = (value: unknown) => {
    let text = JSON.stringify(value).split(projectId).join('<projet>').split(licences).join('<licences>');
    if (hidden) text = text.split(hidden).join('<cachée>');
    return text;
  };
  return { env, app, printer, projectId, licences, hidden, stable };
}

const budget = (w: World): Promise<BudgetSummary> => w.app.call('finance.budget', { projectId: w.projectId });
const yearRows = (s: BudgetSummary) => s.outlook!.byYear.map((g) => [g.label, g.kind ?? null, g.count, g.totals.planned, g.totals.committed, g.totals.actual]);

describe('BAO-8 4c-2 — années d’une ligne', () => {
  it('mode individuel : la ligne « Serveurs » porte 2028, « Non réparti » et « Année non connue »', async () => {
    const w = await world(true);
    const s = await budget(w);
    expect(yearRows(s)).toEqual([
      ['2026', 'year', 1, 2000, 500, 100],
      ['2028', 'year', 0, 4444, 0, 0],
      ['Non réparti', 'unallocated', 0, 5555, 0, 0],
      ['Année non connue', 'unknown_year', 1, 0, 7777, 333],
    ]);
    expect(s.lines.find((l) => l.title === 'Serveurs')).toMatchObject({ endYear: 2029, plannedByYear: [{ year: 2028, amount: 4444 }], plannedUnallocated: 5555 });
  }, 60_000);

});
