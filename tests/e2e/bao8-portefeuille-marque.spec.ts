/**
 * BAO-8, seconde moitié du portefeuille (D-271, réponse 21 ; UC-21) — marque du dépassement du payé au-delà du commandé au
 * portefeuille, dans l'application assemblée. Exemple de la question du propriétaire : projet Alpha, ligne « Licences »,
 * commandé 6 000 €, payé 6 500 €, cause facultative, pas encore vue ; projet Bêta, même cas, cause obligatoire.
 * - Alpha porte « Dépassement du commandé », Bêta « Dépassement à expliquer » ; aucun ne porte « Dépassement » (prévu non dépassé) ;
 * - le filtre « Dépassement de budget » ne retient ni l'un ni l'autre ;
 * - « Marquer vu » dans l'onglet Budget d'Alpha : la marque d'Alpha disparaît du portefeuille, celle de Bêta reste.
 * Valeurs écrites à la main.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

const api = async <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;

/** Méthode de l'exemple du budget ; `required` : la méthode rend la cause du dépassement obligatoire. */
async function publishMethod(page: Page, key: string, name: string, required: boolean): Promise<string> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key, name });
  const definition = withRecommendedFinance(draft.definition);
  if (required) for (const t of (definition.modules!.finance as FinanceConfig).budget!.types) t.overrunCauseRequired = true;
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}

const LICENCES = { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 };

test('portefeuille : « Dépassement du commandé » (facultative) et « Dépassement à expliquer » (obligatoire) ; vu : plus de marque', async () => {
  const s = sandbox();
  const { app, page } = (await launch(s)) as { app: ElectronApplication; page: Page };
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Marque');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Marque'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const optional = await publishMethod(page, 'test.bao8.marque.facultative', 'Méthode cause facultative', false);
  const required = await publishMethod(page, 'test.bao8.marque.obligatoire', 'Méthode cause obligatoire', true);
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: optional, fields: {} });
  const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Bêta', methodKey: required, fields: {} });
  for (const p of [alpha, beta]) await api(page, 'items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: LICENCES });

  await page.reload();
  await rubrique(page, 'Portefeuille');
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
  const cell = (name: string) => page.locator(`tr[data-project="${name}"] [data-portfolio-link="budget"]`);
  const flags = (name: string) => cell(name).locator('.portfolio-flag');
  await expect(flags('Alpha')).toHaveText(['Dépassement du commandé']);
  await expect(flags('Bêta')).toHaveText(['Dépassement à expliquer']);
  await expect(flags('Alpha')).toHaveClass(/portfolio-flag-warning/);
  await expect(cell('Alpha')).toHaveAttribute('aria-label', /payé 6\s500\s€, dépassement du commandé — ouvrir le budget du projet Alpha$/);
  await expect(cell('Bêta')).toHaveAttribute('aria-label', /payé 6\s500\s€, dépassement à expliquer — ouvrir le budget du projet Bêta$/);
  await expect(cell('Bêta')).toHaveAttribute('title', /« Licences » : payé 6\s500\s€ au-delà du commandé 6\s000\s€ — dépassement à expliquer \(500\s€\)/);
  await cell('Bêta').scrollIntoViewIfNeeded();
  await shot(page, 'bao8-portefeuille-marque', { hideNotifications: true });

  // Le filtre « Dépassement de budget » ne lit que le dépassement du prévu : aucun des deux projets.
  await page.locator('[data-filter="budgetOverrun"]').check();
  await expect(page.locator('tr[data-project="Alpha"]')).toHaveCount(0);
  await expect(page.locator('tr[data-project="Bêta"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Réinitialiser' }).click();
  await expect(flags('Bêta')).toHaveText(['Dépassement à expliquer']);

  // La cellule ouvre le budget du projet ; « Marquer vu » sur la cause facultative d'Alpha.
  await cell('Alpha').click();
  await ongletProjet(page, 'Budget', { exact: true });
  await page.locator('[data-finance="lignes"] tbody tr', { hasText: 'Licences' }).getByRole('button', { name: 'Marquer vu' }).click();
  await expect(page.locator('[data-finance="lignes"] tbody tr', { hasText: 'Licences' }).locator('[data-finance="depassement-etat"]')).toHaveText('Dépassement vu');

  await rubrique(page, 'Portefeuille');
  await expect(flags('Bêta')).toHaveText(['Dépassement à expliquer']);
  await expect(flags('Alpha')).toHaveCount(0);
  await expect(cell('Alpha')).toHaveAttribute('aria-label', /payé 6\s500\s€ — ouvrir le budget du projet Alpha$/);
  await app.close();
});
