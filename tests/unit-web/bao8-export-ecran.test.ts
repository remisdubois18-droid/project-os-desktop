/**
 * BAO-8, étape 2 — « Exporter… » de l'onglet Budget. La demande des risques ne part que si elle est cochée **et** que le
 * compte lit le registre au clic (aucun appel « pour voir », aucun refus inscrit, piège D-257) ; la boîte est la boîte
 * commune de BAO-16 (aucune seconde boîte) ; le bouton est monté dans la barre de l'onglet.
 */
import { describe, expect, it } from 'vitest';
import { BUDGET_EXPORT_NOTES, sendBudgetExport, type BudgetExportDeps } from '../../src/renderer/features/finance/BudgetExportButton';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

function deps(risks: 'yes' | 'no' | 'partial', history: 'yes' | 'no' | 'partial' = 'no') {
  const asked: string[] = [];
  const sent: unknown[] = [];
  const d: BudgetExportDeps = {
    permissionFor: async (method) => {
      asked.push(method);
      return method === 'risks.register' ? risks : method === 'history.list' ? history : 'yes';
    },
    call: (async (method: string, params: unknown) => {
      sent.push({ method, params });
      return { path: '/x', format: 'xlsx', tables: 1, truncated: 0, sha256: '', replaced: false };
    }) as BudgetExportDeps['call'],
  };
  return { d, asked, sent };
}
const args = (withRisks: boolean) => ({ format: 'xlsx' as const, targetPath: '/tmp/b.xlsx', overwrite: false, withRisks });

describe('BAO-8 — envoi de l’export du budget', () => {
  it('risques non cochés : le droit des risques n’est pas lu, aucune demande des risques ; sans droit d’historique, aucune demande d’historique', async () => {
    const { d, asked, sent } = deps('yes');
    await sendBudgetExport('p1', args(false), d);
    expect(asked).toEqual(['history.list']);
    expect(sent).toEqual([{ method: 'finance.exportBudget', params: { projectId: 'p1', format: 'xlsx', targetPath: '/tmp/b.xlsx', overwrite: false } }]);
  });

  it('cochés et lus au clic : `risks: true`', async () => {
    const { d, asked, sent } = deps('yes');
    await sendBudgetExport('p1', args(true), d);
    expect(asked).toEqual(['risks.register', 'history.list']);
    expect((sent[0] as { params: { risks?: boolean } }).params.risks).toBe(true);
  });

  it('cochés mais droit retiré (ou partiel) au clic : export sans les risques, aucun appel refusé', async () => {
    for (const p of ['no', 'partial'] as const) {
      const { d, sent } = deps(p);
      await sendBudgetExport('p1', args(true), d);
      expect(sent).toHaveLength(1);
      expect((sent[0] as { params: object }).params).not.toHaveProperty('risks');
    }
  });

  it('étape 4d, relance 1 (réponse 20) : `overrunHistory: true` si l’aperçu du droit history.list, relu au clic, est « yes » ou « partial » ; jamais à « no »', async () => {
    for (const h of ['yes', 'partial'] as const) {
      const x = deps('no', h);
      await sendBudgetExport('p1', args(false), x.d);
      expect((x.sent[0] as { params: object }).params, h).toEqual({ projectId: 'p1', format: 'xlsx', targetPath: '/tmp/b.xlsx', overwrite: false, overrunHistory: true });
    }
    const x = deps('yes', 'no');
    await sendBudgetExport('p1', args(true), x.d);
    expect(x.sent).toHaveLength(1);
    expect((x.sent[0] as { params: object }).params).not.toHaveProperty('overrunHistory');
  });

  it('la boîte dit les cellules typées et le filtre des droits', () => {
    expect(BUDGET_EXPORT_NOTES.join(' ')).toMatch(/un montant est un nombre au format de la devise du budget/);
    expect(BUDGET_EXPORT_NOTES.join(' ')).toMatch(/que les lignes et les risques que votre compte lit/);
  });

  it('source : boîte commune de BAO-16, case des risques après les droits, bouton dans la barre de l’onglet', () => {
    const src = fs.readFileSync('src/renderer/features/finance/BudgetExportButton.tsx', 'utf8');
    expect(src).toContain('<ScreenExportButton');
    expect(src).toContain('method="finance.exportBudget"');
    expect(src).not.toContain('<Modal');
    expect(src).not.toContain('shell.chooseSaveTarget');
    expect(src).toMatch(/permissionFor\('finance\.exportBudget', projectId\)\)\s*===\s*'yes'\s*&&\s*\(await permissionFor\('risks\.register', projectId\)\)\s*===\s*'yes'/);
    expect(src).toMatch(/risksShown\.data === true && \(\s*<label/);
    const tab = fs.readFileSync('src/renderer/features/finance/BudgetTab.tsx', 'utf8');
    const toolbar = tab.slice(tab.indexOf('<div className="finance-toolbar">'), tab.indexOf('<div className="finance-kpis">'));
    expect(toolbar).toContain('<BudgetExportButton projectId={ctx.project.id}');
  });
});
