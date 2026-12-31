/**
 * BAO-15, étape 4 (UC-19, UC-18) — produit construit : une demande approuvée à la main (transition existante, geste humain) avec un impact sur le coût
 * de 1 000 € ; dans l'onglet « Suivi des changements », le coût est montré dans la devise du budget, l'aperçu propose une ligne nouvelle
 * (« Changement C-1 : … », prévu 1 000 €, aucun autre montant) et l'enveloppe relevée (« Enveloppe : 10 000 € → 11 000 € », relance 1, D-274
 * réponse 14), la personne confirme, « Ligne budgétaire créée : prévu 1 000 € ; enveloppe relevée à 11 000 € » ; l'onglet « Budget » montre la
 * ligne, l'autre ligne inchangée ; un seul « Annuler » met la ligne à la corbeille, retire la trace et remet l'enveloppe à 10 000 € ; une
 * économie (−500 €) est montrée, jamais reportée ; reportée de nouveau, la trace survit à la relance et le second report est refusé.
 * Le réglage des impacts dans le Studio est couvert par `changements.spec.ts` (ici : par l'API). Valeurs écrites à la main.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

type Budget = { envelope: { value: number | null } | null; totals: { planned: number }; lines: { ref: string; title: string; planned: number | null; committed: number | null; actual: number | null }[] };

test('report d’une demande approuvée au budget : aperçu, ligne créée, budget relu, annulation, économie jamais reportée, trace après relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Report au budget');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Report au budget'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Report au budget');

  // Méthode : copie de la méthode par phases, budget recommandé (devise €) et bloc `modules.changes` (impact sur le coût).
  const phases = (await api<{ key: string; version: string }[]>(page, 'methods.list')).find((m) => m.key === 'builtin.phases')!;
  const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', { from: { key: phases.key, version: phases.version } });
  const stored = await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version });
  const fin = withRecommendedFinance(stored.definition);
  const definition = { ...fin, modules: { ...(fin.modules ?? {}), changes: { types: [{ typeKey: 'changement', costField: 'impact_cout' }] } } };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  const created = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Médiathèque', methodKey: draft.key, methodVersion: draft.version });
  await api(page, 'projects.update', { id: created.id, rev: created.rev, fields: { enveloppe_budgetaire: 10000 } });
  const projectId = created.id;
  const other = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 2000 } });
  const c = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'changement', title: 'Mobilier en plus', fields: { impact_cout: 1000, justification: 'Salle agrandie' } });
  await api(page, 'items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
  // Économie approuvée par l'API (le geste humain est fait ci-dessous sur C-1).
  let saving = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'changement', title: 'Marché renégocié', fields: { impact_cout: -500 } });
  saving = await api(page, 'items.transition', { id: saving.id, rev: saving.rev, to: 'en_instruction' });
  await api(page, 'items.transition', { id: saving.id, rev: saving.rev, to: 'approuvee', comment: 'Accord' });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Médiathèque');

  // Approbation : la transition existante, faite par la personne, avec son commentaire.
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Changements', { exact: true });
  await page.locator('tr[data-item-ref="C-1"]').getByRole('button', { name: 'Mobilier en plus' }).click();
  await dialog.getByRole('button', { name: 'Approuver' }).click();
  await dialog.getByLabel('Commentaire pour « Approuver »').fill('Accord du comité');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect(dialog.getByRole('button', { name: 'Approuver' })).toHaveCount(0);
  await fermerFiche(dialog);

  await ongletProjet(page, 'Suivi des changements', { exact: true });
  // Devise du budget dans l'onglet (demande 4 réglée).
  await expect(page.locator('tr[data-change-ref="C-1"] [data-col="cout"]')).toHaveText('+1 000,00 €');
  const section = page.locator('[data-changes="budget"]');
  await expect(section.locator('[data-budget-report="C-2"]')).toContainText('Impact sur le coût négatif (économie) : montré, jamais reporté.');
  await expect(section.getByRole('button', { name: 'Aperçu du report au budget de C-2' })).toHaveCount(0);
  await expect(section.locator('[data-budget-report="C-1"]')).toContainText('+1 000,00 €');
  await section.getByRole('button', { name: 'Aperçu du report au budget de C-1' }).click();
  const preview = section.locator('[data-changes="budget-apercu"]');
  await expect(preview.locator('[data-budget-titre]')).toHaveText('Ligne budgétaire : Changement C-1 : Mobilier en plus');
  await expect(preview.locator('[data-budget-prevu]')).toHaveText('Montant prévu : 1 000,00 €');
  await expect(preview.locator('[data-budget-enveloppe]')).toHaveText('Enveloppe : 10 000,00 € → 11 000,00 €');
  // Rien n'est écrit avant la confirmation.
  expect((await api<Budget>(page, 'finance.budget', { projectId })).lines.map((l) => l.title)).toEqual(['Licences']);
  await shot(page, 'bao15-05-apercu-report-budget');

  const message = section.locator('[data-changes="budget-message"]');
  await preview.getByRole('button', { name: 'Confirmer le report au budget' }).click();
  await expect(message).toContainText('Ligne budgétaire créée : prévu 1 000,00 € ; enveloppe relevée à 11 000,00 €.');
  await expect(section.locator('[data-budget-report="C-1"] [data-budget-done]')).toContainText('Déjà reportée au budget (B-2)');
  let budget = await api<Budget>(page, 'finance.budget', { projectId });
  expect(budget.envelope?.value).toBe(11000);
  expect(budget.lines.map((l) => [l.ref, l.title, l.planned, l.committed, l.actual])).toEqual([
    ['B-1', 'Licences', 2000, null, null],
    ['B-2', 'Changement C-1 : Mobilier en plus', 1000, null, null],
  ]);
  expect((await api<{ rev: number }>(page, 'items.get', { id: other.id })).rev).toBe(other.rev);
  expect((await api<{ state: string }>(page, 'items.get', { id: c.id })).state).toBe('approuvee');

  // Un seul « Annuler », sur la page qui a reporté : ligne à la corbeille (restaurable), trace retirée, report de nouveau offert.
  await section.getByTestId('changes-budget-undo').click();
  await expect(message).toContainText('Report au budget annulé : ligne B-2 mise à la corbeille (restaurable). Trace du report retirée. Enveloppe remise à 10 000,00 €.');
  budget = await api<Budget>(page, 'finance.budget', { projectId });
  expect(budget.lines.map((l) => l.title)).toEqual(['Licences']);
  expect(budget.envelope?.value).toBe(10000);
  expect(await api<unknown[]>(page, 'links.list', { projectId, kind: 'changes.reported' })).toEqual([]);
  const all = await api<{ ref: string; deletedAt: string | null }[]>(page, 'items.list', { projectId, includeDeleted: true });
  expect(all.find((i) => i.ref === 'B-2')?.deletedAt).not.toBeNull();

  // Reportée de nouveau ; l'onglet « Budget » montre la ligne.
  await section.getByRole('button', { name: 'Aperçu du report au budget de C-1' }).click();
  await expect(preview.locator('[data-budget-enveloppe]')).toHaveText('Enveloppe : 10\u00a0000,00\u00a0€ → 11\u00a0000,00\u00a0€');
  await preview.getByRole('button', { name: 'Confirmer le report au budget' }).click();
  await expect(message).toContainText('Ligne budgétaire créée : prévu 1\u00a0000,00\u00a0€ ; enveloppe relevée à 11\u00a0000,00\u00a0€.');
  expect((await api<Budget>(page, 'finance.budget', { projectId })).envelope?.value).toBe(11000);
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.getByText('Changement C-1 : Mobilier en plus').first()).toBeVisible();
  await shot(page, 'bao15-06-budget-ligne-reportee');
  await app.close();

  ({ app, page } = await launch(s));
  try {
    await ouvrirProjet(page, 'Médiathèque');
    await ongletProjet(page, 'Suivi des changements', { exact: true });
    const again = page.locator('[data-changes="budget"] [data-budget-report="C-1"]');
    await expect(again.locator('[data-budget-done]')).toContainText('Déjà reportée au budget (B-3)');
    await expect(again.getByRole('button', { name: 'Aperçu du report au budget de C-1' })).toHaveCount(0);
    // La trace du budget ne bloque pas le report au planning (aucun impact sur le délai réglé ici : la phrase le dit).
    await expect(page.locator('[data-changes="report"] [data-report="C-1"]')).not.toContainText('Déjà reportée');
  } finally {
    await app.close();
  }
});
