/**
 * D-875 à D-877, dans l'application assemblée : l'assistant crée une méthode où un document n'est demandé qu'au niveau le plus haut ;
 * le réglage « Dans le projet » le dit dans l'éditeur ; deux projets de niveaux différents n'ont pas les mêmes documents.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, optionsCreation, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { nouvelleMethode } from './helpers/studio-galerie';

test('un document ajouté par une règle manque au départ, puis arrive au niveau choisi', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  try {
    const dialog = page.getByRole('dialog');
    await page.getByLabel('Nom de l’Espace de travail').fill('Règles');
    await optionsCreation(page);
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Règles'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Règles');

    // L'assistant : deux étapes, un document, trois niveaux, une règle « est ajouté » à partir de « Fort ».
    await rubrique(page, 'Méthodes');
    await nouvelleMethode(page);
    await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
    const next = () => dialog.getByRole('button', { name: 'Suivant' }).click();
    await dialog.getByLabel('Nom de la méthode').fill('Selon le niveau');
    await next();
    await dialog.getByLabel('Vos étapes, une par ligne').fill('Étude\nTravaux');
    await next();
    await dialog.getByRole('checkbox').first().check();
    await expect(dialog.getByLabel('Nom du point')).toHaveValue('Validation : Étude');
    await next();
    await dialog.getByRole('button', { name: 'Ajouter un document' }).click();
    await dialog.getByLabel('Nom du document 1').fill('Analyse de sécurité');
    await next();
    await next();
    await dialog.getByLabel(/^Vos niveaux/).fill('Faible\nMoyen\nFort');
    await next();
    await dialog.getByRole('checkbox', { name: /Criticité/ }).check();
    await expect(dialog.getByLabel('À partir du niveau').locator('option')).toHaveText(['Moyen', 'Fort']);
    await dialog.getByLabel('À partir du niveau').selectOption({ label: 'Fort' });
    await dialog.getByLabel('Élément visé').selectOption({ index: 1 });
    await dialog.getByLabel('Ce qui change').selectOption({ label: 'est ajouté' });
    await dialog.getByRole('button', { name: 'Préciser davantage' }).click();

    // L'éditeur : le document n'est pas là au départ.
    await expect(page.getByLabel('Présence du document « Analyse de sécurité » dans le projet')).toHaveValue('rule');
    await page.getByRole('button', { name: 'Publier…' }).click();
    await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
    await expect(dialog).toBeHidden();

    for (const [name, level, there] of [['Grand', 'Fort', true], ['Petit', 'Moyen', false]] as const) {
      await rubrique(page, 'Projets');
      await nouveauProjet(page);
      await page.getByRole('radio', { name: /Selon le niveau/ }).check();
      await page.getByRole('button', { name: 'Continuer' }).click();
      await page.getByLabel('Nom du projet').fill(name);
      await page.getByLabel(/^Criticité/).selectOption({ label: level });
      await page.getByRole('button', { name: 'Créer le projet' }).click();
      await expect(dialog).toBeHidden();
      await ongletProjet(page, 'Jalons');
      await expect(page.getByRole('heading', { name: 'Étape en cours : Étude' })).toBeVisible();
      const papers = page.getByRole('region', { name: 'Documents à fournir' });
      if (there) await expect(papers).toContainText('Analyse de sécurité');
      else await expect(papers).toHaveCount(0);
    }
  } finally {
    await app.close();
  }
});
