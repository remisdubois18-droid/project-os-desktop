/**
 * Modèles de workflow prédéfinis au Studio (décision R-06, écart EC-37) : choisir un modèle à la création d'un
 * workflow, le copier dans la méthode, le modifier librement (copies indépendantes), l'appliquer à un type, publier,
 * puis l'utiliser dans un projet.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';

test('modèle de workflow copié dans la méthode, modifié, puis utilisé dans un projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Modèles');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Modèles'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Modèles');

  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.2.0' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();

  // Modèle de départ : « Simple » par défaut ; le modèle choisi est décrit.
  await page.getByRole('tab', { name: 'Workflows' }).click();
  const model = page.getByLabel('Modèle de départ');
  await expect(model).toHaveValue('simple');
  await model.selectOption({ label: 'Rédaction et relecture' });
  await expect(page.locator('#studio-new-workflow-model-hint')).toContainText('l’abandon demande un commentaire. Copié dans la méthode, puis librement modifiable.');
  await page.getByLabel('Nouveau workflow').fill('Relecture des livrables');
  await page.getByRole('button', { name: 'Ajouter le workflow' }).click();
  const editor = page.getByRole('region', { name: 'Workflow Relecture des livrables' });
  await expect(editor.getByLabel('Libellé de l’état 1')).toHaveValue('Brouillon');
  await expect(editor.getByLabel('Libellé de l’état 5')).toHaveValue('Abandonné');
  await expect(editor.getByRole('group', { name: 'Transition Brouillon, À corriger → En relecture' })).toBeVisible();
  await expect(editor.getByRole('group', { name: 'Transition Tout état → Abandonné' })).toBeVisible();
  // Copie librement modifiable.
  await editor.getByLabel('Libellé de l’état 1').fill('Premier jet');
  await shot(page, 'ec37-01-modele-copie');

  // Seconde copie du même modèle : indépendante de la première (libellé d'origine, clé distincte).
  await page.getByLabel('Modèle de départ').selectOption({ label: 'Rédaction et relecture' });
  await page.getByLabel('Nouveau workflow').fill('Relecture des notes');
  await page.getByRole('button', { name: 'Ajouter le workflow' }).click();
  await expect(page.getByRole('region', { name: 'Workflow Relecture des notes' }).getByLabel('Libellé de l’état 1')).toHaveValue('Brouillon');
  await page.getByRole('navigation', { name: 'Workflows' }).getByRole('button', { name: 'Relecture des livrables' }).click();
  await expect(editor.getByLabel('Libellé de l’état 1')).toHaveValue('Premier jet');

  // Appliquer la copie modifiée au type « Action », enregistrer et publier.
  await page.getByRole('tab', { name: 'Types d’objets' }).click();
  await expect(page.getByRole('button', { name: /^Action/ })).toHaveAttribute('aria-current', 'true');
  await page.getByLabel('Workflow', { exact: true }).selectOption({ label: 'Relecture des livrables' });
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('article', { name: 'Workflow Relecture des livrables' })).toContainText('Premier jet');

  // Projet : une action commence à l'état initial de la copie, et la suit.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet relu');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Rédiger le rapport');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('tab', { name: 'Actions' }).click();
  const row = page.locator('.view-list tr[data-item-ref="A-1"]');
  await expect(row).toContainText('Rédiger le rapport');
  await expect(row).toContainText('Premier jet');
  await shot(page, 'ec37-02-projet');
  await app.close();
});
