/** D-591 — classer les documents dans l'application assemblée : dossiers, glisser, tri, recherche avec dossier dit, documents liés. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { autresGestes } from './helpers/autres-gestes';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('ranger, retrouver et lier des documents', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace seul');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Portail/ })).toBeVisible();
  const projectId = (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
  for (const title of ['Zones de test', 'Cahier des charges', 'Étude de prix']) await api(page, 'documents.createPage', { projectId, typeKey: 'document', title });
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  const titles = page.locator('.documents-row-title');
  await expect(titles).toHaveCount(3);

  // Tri par titre, accents compris.
  await page.getByLabel('Trier par').selectOption({ label: 'Titre' });
  await expect(titles).toHaveText([/Cahier des charges/, /Étude de prix/, /Zones de test/]);

  // Dossier, puis dossier dedans par son menu.
  await autresGestes(page);
  await page.getByRole('button', { name: 'Nouveau dossier…' }).click();
  await page.getByLabel('Nom du dossier').fill('Marchés');
  await page.getByRole('button', { name: 'Créer le dossier' }).click();
  const marches = page.locator('[data-folder="Marchés"]');
  await marches.getByRole('button', { name: 'Gestes du dossier Marchés' }).click();
  await page.getByRole('menuitem', { name: 'Nouveau dossier dedans' }).click();
  await page.getByLabel('Nom du dossier').fill('Lot 2');
  await page.getByRole('button', { name: 'Créer le dossier' }).click();
  const lot = marches.locator('[data-folder="Lot 2"]');
  await expect(lot).toBeVisible();

  // Glisser un document sur le dossier ; l'autre se range par le choix de sa page.
  await page.locator('.documents-row', { hasText: 'Étude de prix' }).dragTo(lot.locator('.documents-folder-name'));
  await expect(lot.locator('.documents-row-title')).toHaveText([/Étude de prix/]);
  await shot(page, 'd591-dossiers');
  await page.locator('.documents-row', { hasText: 'Cahier des charges' }).click();
  await page.getByRole('button', { name: 'Ranger dans un dossier…' }).click();
  await page.getByRole('dialog').getByLabel('Dossier').selectOption({ label: 'Marchés' });
  await page.getByRole('button', { name: 'Ranger', exact: true }).click();
  await expect(marches.locator('.documents-row-title')).toHaveText([/Étude de prix/, /Cahier des charges/]);

  // Lien et retour.
  const related = page.getByTestId('documents-related');
  await related.getByRole('button', { name: 'Lier un document…' }).click();
  await page.getByLabel('Titre ou référence').fill('etude');
  await page.getByRole('dialog').getByRole('button', { name: /Étude de prix/ }).click();
  await expect(related.locator('[data-related="to"]')).toContainText('Étude de prix');
  await related.scrollIntoViewIfNeeded();
  await shot(page, 'd591-liens');
  await related.getByRole('button', { name: /Étude de prix/ }).first().click();
  await expect(page.locator('.documents-header h2')).toContainText('Étude de prix');
  await expect(related.locator('[data-related="from"]')).toContainText('Cahier des charges');

  // La recherche dit où est le document ; écrire dans un dossier y range la page.
  await page.getByLabel(/^Rechercher/).fill('etude');
  // Première recherche : l'index se construit, plus lentement sur un poste chargé.
  await expect(page.locator('.documents-row')).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator('.documents-row')).toContainText('Marchés › Lot 2');
  await page.getByLabel(/^Rechercher/).fill('');
  await lot.getByRole('button', { name: 'Gestes du dossier Lot 2' }).click();
  await page.getByRole('menuitem', { name: 'Écrire une page ici' }).click();
  await page.getByLabel('Titre de la page').fill('Notes du lot');
  await page.getByRole('button', { name: 'Créer la page' }).click();
  await expect(page.getByTestId('page-input')).toBeFocused();
  await page.getByTestId('native-editor').getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(lot.locator('.documents-row-title')).toHaveCount(2);

  // Sortir un document de son dossier, à la souris.
  const cahier = page.locator('.documents-row', { hasText: 'Cahier des charges' });
  await cahier.hover();
  await page.mouse.down();
  await lot.hover();
  await page.locator('.documents-folder-out').hover();
  await page.mouse.up();
  await expect(marches.locator('.documents-row', { hasText: 'Cahier des charges' })).toHaveCount(0);

  // Supprimer un dossier garde tout.
  await marches.getByRole('button', { name: 'Gestes du dossier Marchés' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer le dossier' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer le dossier' }).click();
  await expect(marches).toHaveCount(0);
  await expect(page.locator('.documents-row')).toHaveCount(4);
  await app.close();
});
