/**
 * Date de jalon suggérée par la méthode (décision R-11, écart EC-38) : durée indicative saisie au Studio, date
 * suggérée affichée avec son calcul, jamais appliquée d'office, retenue sur action de l'utilisateur, puis libre ;
 * chaque modification est tracée.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

test('durée indicative au Studio, date suggérée retenue sur action puis modifiée, historique', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Jalons');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Jalons'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Jalons');

  // Studio : copie de la méthode par phases, durée indicative de 20 jours pour le cadrage.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: /^Copier « Méthode par phases » v/ }).last().click(); // plusieurs versions fournies : la plus récente
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByRole('tab', { name: 'Étapes' }).click();
  await expect(page.locator('#studio-phases')).toContainText('sert seulement à suggérer la date d’un jalon');
  await page.getByLabel('Durée indicative de l’étape 1 (jours, facultatif)').fill('0');
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/\d+ problèmes? détectés? : [1-9]\d* bloquants?/);
  await page.getByLabel('Durée indicative de l’étape 1 (jours, facultatif)').fill('20');
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#sv-phases').locator('..')).toContainText('durée indicative : 20 jours');

  // Projet : la date suggérée est affichée, rien n'est planifié d'office.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode par phases \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet jalonné');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const suggested = addDays(isoToday(), 20);
  const row = page.locator('tr[data-phase="cadrage"]');
  const input = page.getByLabel('Date prévue du jalon « Validation du cadrage »');
  await expect(input).toHaveValue('');
  await expect(row.locator('[data-suggestion="cadrage"]')).toContainText(`Date suggérée par la méthode : ${formatDateFr(suggested)} (20 jours après l’entrée dans l’étape (${formatDateFr(isoToday())}))`);
  await expect(page.locator('tr[data-phase="realisation"] [data-suggestion]')).toHaveCount(0);

  // Retenue sur action de l'utilisateur.
  await row.getByRole('button', { name: 'Utiliser la date suggérée pour le jalon « Validation du cadrage »' }).click();
  await expect(input).toHaveValue(suggested);
  await expect(row.locator('[data-suggestion="cadrage"]')).toContainText('— retenue');
  await expect(row.getByRole('button', { name: /Utiliser la date suggérée/ })).toHaveCount(0);
  await shot(page, 'ec38-01-date-suggeree');

  // Puis modifiée librement ; la suggestion reste proposée.
  const moved = addDays(suggested, 5);
  await input.fill(moved);
  await input.press('Enter');
  await expect(row.getByRole('button', { name: /Utiliser la date suggérée/ })).toBeVisible();
  await expect(row.locator('[data-suggestion="cadrage"]')).not.toContainText('retenue');

  // Historique : les deux modifications, la première comme date suggérée.
  await ongletProjet(page, 'Historique');
  const history = page.locator('.project-history');
  await expect(history).toContainText(`Jalon « Validation du cadrage » prévu le ${formatDateFr(suggested)} (date suggérée par la méthode)`);
  await expect(history).toContainText(`Jalon « Validation du cadrage » prévu le ${formatDateFr(moved)} (au lieu du ${formatDateFr(suggested)})`);
  await shot(page, 'ec38-02-historique');
  await app.close();
});
