/**
 * D-576 — dans l'application construite, Portefeuille, vue « Choix selon le budget » :
 * un essai créé en un geste, un budget qui change aussitôt les projets retenus, un projet imposé, un second essai comparé au premier,
 * puis la décision enregistrée comme arbitrage avec l'essai joint ; tout est conservé après la relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

async function invoke<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    [method, params] as const,
  ) as Promise<T>;
}

test('essais de budget, comparaison et décision gardée ; relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essais');
  const valeur = await invoke<{ id: string }>(page, 'portfolio.saveCriterion', { name: 'Valeur', weight: 1, direction: 'higher_better', position: 0 });
  for (const [name, planned, score] of [['Portail', 6000, 5], ['Téléphonie', 5000, 4]] as const) {
    const p = await invoke<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple' });
    await invoke(page, 'items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Ligne', fields: { montant_prevu: planned } });
    await invoke(page, 'portfolio.setScore', { projectId: p.id, criterionId: valeur.id, score });
  }
  const demande = await invoke<{ id: string }>(page, 'portfolio.createRequest', { title: 'Archivage', cost: 4000, loadDays: 10 });
  await invoke(page, 'portfolio.setRequestScore', { id: demande.id, criterionId: valeur.id, score: 4 });

  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Choix selon le budget');
  await page.getByRole('button', { name: 'Créer un essai' }).click();
  const row = (name: string) => page.locator(`[data-choix="${name}"]`);
  const result = page.locator('[data-essai-resultat]');
  await expect(result).toContainText('3 retenus sur 3');

  // Un budget illisible n'est pas enregistré ; un budget juste change la liste aussitôt.
  await page.getByLabel('Budget', { exact: true }).fill('beaucoup');
  await page.getByLabel('Budget', { exact: true }).press('Enter');
  await expect(page.locator('#sel-budget')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Budget', { exact: true }).fill('9000');
  await page.getByLabel('Budget', { exact: true }).press('Enter');
  await expect(result).toContainText('2 retenus sur 3');
  await expect(row('Portail')).toHaveAttribute('data-retenu', 'false');
  await expect(row('Portail')).toContainText('Coûte plus que ce qui reste');

  // Second essai : le Portail est imposé, le reste s'ajuste.
  await page.getByRole('button', { name: 'Copier dans un nouvel essai' }).click();
  await expect(page.getByRole('button', { name: 'Essai 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Votre choix pour Portail').selectOption({ label: 'Toujours retenir' });
  await expect(row('Portail')).toHaveAttribute('data-retenu', 'true');
  await expect(result).toContainText('1 retenu sur 3');
  await page.getByLabel('Nom de l’essai').fill('Portail d’abord');
  await page.getByLabel('Nom de l’essai').press('Enter');
  await page.getByRole('button', { name: 'Comparer les essais' }).click();
  const compare = page.getByRole('table', { name: 'Comparaison des essais' });
  await expect(compare.getByRole('columnheader', { name: 'Portail d’abord' })).toBeVisible();
  await expect(compare.locator('[data-comparaison="Portail"]')).toContainText('change selon l’essai');

  // Décision : l'essai est joint à l'arbitrage.
  await page.getByRole('button', { name: 'Portail d’abord', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer la décision…' }).click();
  const form = page.getByRole('dialog', { name: 'Enregistrer un arbitrage' });
  await expect(form.locator('#arb-decision')).toHaveValue(/^1 élément retenu sur 3, pour 6/);
  // Une saisie en plus : une fois enregistrée, la page des arbitrages s'ouvre sans demander « Quitter sans enregistrer ? » (D-1287).
  await form.locator('#arb-decision').fill('Portail retenu, le reste en 2028');
  await form.getByRole('button', { name: 'Enregistrer l’arbitrage' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Arbitrages');
  const arbitrages = await invoke<{ inputs: { selection?: { name: string } } }[]>(page, 'portfolio.arbitrations', {});
  expect(arbitrages.map((a) => a.inputs.selection?.name)).toEqual(['Portail d’abord']);

  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Choix selon le budget');
  await page.getByRole('button', { name: 'Portail d’abord', exact: true }).click();
  await expect(page.getByLabel('Votre choix pour Portail')).toHaveValue('in');
  await app.close();
});
