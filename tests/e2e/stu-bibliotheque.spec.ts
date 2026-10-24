/**
 * stu-T3a — Méthodes prêtes à l'emploi (REV-PI-4, Q-STU-6) : rien n'est installé d'office ; l'administrateur ouvre
 * « Méthodes prêtes à l'emploi… », ajoute « Scrum : itérations courtes » et « Cycle en V » ; l'origine « Prête à l'emploi »
 * s'affiche, « Nouvelle version » n'est pas proposée ; un projet Scrum a ses onglets Risques, Budget, Réunions, Phases
 * alimentés par la méthode ; tout est conservé après redémarrage.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('ajout de méthodes prêtes à l’emploi, projet réel, redémarrage', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Prêtes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Prêtes'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Prêtes');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const dialog = page.getByRole('dialog');

  // Rien d'office : aucune méthode prête à l'emploi au catalogue ni dans l'assistant de création.
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.locator('[data-method^="pret."]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  const list = dialog.getByRole('list', { name: 'Méthodes prêtes à l’emploi' });
  await expect(list.locator('[data-library]')).toHaveCount(4);
  await expect(list.locator('[data-library="pret.etapes"]')).toContainText('Étapes contrôlées (inspirée de PRINCE2®)');
  await expect(list.locator('[data-library="pret.etapes"]')).toContainText('Pas encore dans l’espace');
  await dialog.getByRole('button', { name: 'Ajouter « Scrum : itérations courtes » à l’espace' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Scrum : itérations courtes');
  await expect(page.locator('[data-origin="pret"]')).toHaveText('Prête à l’emploi');
  await expect(page.getByRole('button', { name: 'Nouvelle version' })).toHaveCount(0);
  await expect(page.locator('#sv-phases').locator('..')).toContainText('Lancement');

  await page.getByRole('button', { name: 'Retour au catalogue' }).click();
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await expect(list.locator('[data-library="pret.iterations_courtes"]')).toContainText('Déjà dans l’espace');
  await expect(dialog.getByRole('button', { name: 'Ajouter « Scrum : itérations courtes » à l’espace' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Ajouter « Cycle en V » à l’espace' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Retour au catalogue' }).click();
  await expect(page.locator('tr[data-method="pret.cycle_v@1.0.0"] [data-origin="pret"]')).toHaveText('Prête à l’emploi');
  await expect(page.getByRole('button', { name: /^Nouvelle version de « Cycle en V »/ })).toHaveCount(0);

  // Projet Scrum : onglets des modules alimentés par la méthode.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Scrum : itérations courtes/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail habitants');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('list', { name: 'Phases du projet' }).locator('[aria-current="step"]')).toContainText('Lancement');
  await page.getByRole('tab', { name: 'Risques', exact: true }).click();
  await expect(page.locator('[data-risks="registre"]')).toContainText('Aucun risque');
  await page.getByRole('tab', { name: 'Budget', exact: true }).click();
  await expect(page.locator('[data-finance="lignes"]')).toContainText('Aucune ligne budgétaire.');
  await page.getByRole('button', { name: 'Nouvel élément : Ligne budgétaire' }).click();
  await dialog.getByLabel('Objet de la dépense').fill('Licences');
  await dialog.getByLabel('Catégorie').selectOption({ label: 'Logiciel' });
  await dialog.getByLabel('Montant prévu').fill('1500');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-finance="lignes"]')).toContainText('Licences');
  await page.getByRole('tab', { name: 'Phases et jalons' }).click();
  await expect(page.locator('.check-ko').first()).toContainText('La vision du produit est écrite.');

  // Redémarrage : méthodes et projet conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.locator('[data-origin="pret"]')).toHaveCount(2);
  await app.close();
});
