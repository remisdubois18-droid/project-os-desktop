/**
 * BAO-8, étape 2 — « Exporter… » de l'onglet Budget. La demande des risques ne part que si elle est cochée (V1 locale sans
 * droits, D-428) ; la boîte est la boîte
 * commune de BAO-16 (aucune seconde boîte) ; le bouton est monté dans la barre de l'onglet.
 */
import { describe, expect, it } from 'vitest';
import { BUDGET_EXPORT_NOTES, sendBudgetExport, type BudgetExportDeps } from '../../src/renderer/features/finance/BudgetExportButton';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

function deps() {
  const sent: unknown[] = [];
  const d: BudgetExportDeps = {
    call: (async (method: string, params: unknown) => {
      sent.push({ method, params });
      return { path: '/x', format: 'xlsx', tables: 1, truncated: 0, sha256: '', replaced: false };
    }) as BudgetExportDeps['call'],
  };
  return { d, sent };
}
const args = (withRisks: boolean) => ({ format: 'xlsx' as const, targetPath: '/tmp/b.xlsx', overwrite: false, withRisks });

describe('BAO-8 — envoi de l’export du budget', () => {
  it('risques non cochés : aucune demande des risques ; l’historique des dépassements est toujours demandé (V1 locale sans droits, D-428)', async () => {
    const { d, sent } = deps();
    await sendBudgetExport('p1', args(false), d);
    expect(sent).toEqual([{ method: 'finance.exportBudget', params: { projectId: 'p1', format: 'xlsx', targetPath: '/tmp/b.xlsx', overwrite: false, overrunHistory: true } }]);
  });

  it('cochés : `risks: true`', async () => {
    const { d, sent } = deps();
    await sendBudgetExport('p1', args(true), d);
    expect((sent[0] as { params: { risks?: boolean } }).params.risks).toBe(true);
  });

  it('la boîte dit les cellules typées et le filtre des droits', () => {
    expect(BUDGET_EXPORT_NOTES.join(' ')).toMatch(/un montant est un nombre au format de la devise du budget/);
    expect(BUDGET_EXPORT_NOTES.join(' ')).toMatch(/que les lignes et les risques que votre compte lit/);
  });

  it('source : boîte commune de BAO-16, case des risques sans lecture de droit (D-428), bouton dans la barre de l’onglet', () => {
    const src = fs.readFileSync('src/renderer/features/finance/BudgetExportButton.tsx', 'utf8');
    expect(src).toContain('<ScreenExportButton');
    expect(src).toContain('method="finance.exportBudget"');
    expect(src).not.toContain('<Modal');
    expect(src).not.toContain('shell.chooseSaveTarget');
    expect(src).not.toContain('permissionFor');
    expect(src).toContain('data-finance-export-risks=""');
    const tab = fs.readFileSync('src/renderer/features/finance/BudgetTab.tsx', 'utf8');
    const toolbar = tab.slice(tab.indexOf('<div className="finance-toolbar">'), tab.indexOf('<div className="finance-kpis">'));
    expect(toolbar).toContain('<BudgetExportButton projectId={ctx.project.id}');
  });
});
