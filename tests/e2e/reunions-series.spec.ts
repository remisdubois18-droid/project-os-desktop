/**
 * D-565 et D-566 dans l'application assemblée : une réunion hebdomadaire planifiée d'un coup, l'ordre du jour chronométré, le minuteur
 * qui décompte, un point traité et l'autre repris à la réunion suivante, un changement repris dans les suivantes, la série arrêtée,
 * les suites de toutes les réunions, puis un redémarrage.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { nouveauProjet, ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { deplier } from './helpers/blocs-replies';

test('réunion qui se répète, ordre du jour chronométré, points repris et suites', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace réunions');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace réunions'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  const dialog = page.getByRole('dialog');

  // 1. Une seule planification crée les quatre réunions.
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Point d’équipe');
  await dialog.getByLabel('Heure de début').fill('09:00');
  await dialog.getByLabel('Heure de fin').fill('09:30');
  await dialog.getByLabel('Répétition').selectOption('week-1');
  await dialog.getByLabel('Nombre de réunions').fill('1');
  await expect(dialog.getByRole('button', { name: 'Planifier' })).toBeDisabled();
  await dialog.getByLabel('Nombre de réunions').fill('4');
  await expect(dialog.locator('[data-repeat-summary]')).toContainText('4 réunions, du');
  await shot(page, 'reunions-serie-planifier');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.meetings-row')).toHaveCount(4);
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  const points = r1.locator('.meetings-agenda > li');

  // 2. Ordre du jour chronométré ; trop long pour trente minutes, c'est dit.
  for (const [title, minutes] of [['Tour de table', '10'], ['Budget', '30'], ['Divers', '']] as const) {
    await r1.getByLabel('Nouveau point').fill(title);
    await r1.getByLabel('Minutes').fill(minutes);
    await r1.getByRole('button', { name: 'Ajouter le point' }).click();
    await expect(points.filter({ hasText: title })).toBeVisible();
  }
  await expect(r1.locator('[data-agenda-total]')).toContainText('10 min de trop pour cette réunion');
  await r1.getByRole('button', { name: 'Modifier le point « Budget »' }).click();
  await r1.getByLabel('Durée (minutes)').fill('15');
  await r1.getByLabel('But', { exact: true }).selectOption('decide');
  await r1.getByLabel('Intervenant').fill('Camille Test');
  await r1.locator('[data-agenda-form]').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(points.nth(1).locator('[data-agenda-plan]')).toHaveText('15 min, Décider, Camille Test');
  await expect(points.nth(1)).toContainText('09 h 10');
  await points.nth(2).dragTo(points.nth(0));
  await expect(points.first()).toContainText('Divers');
  await r1.getByRole('button', { name: 'Descendre le point « Divers »' }).click();
  await expect(points.first()).toContainText('Tour de table');
  await shot(page, 'reunions-ordre-du-jour');
  // La copie arrive dans le presse-papiers du poste : l'écran, lui, n'y a pas accès (D-582).
  await app.evaluate(({ clipboard }) => clipboard.writeText(''));
  await r1.getByRole('button', { name: 'Copier l’ordre du jour' }).click();
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toMatch(/Tour de table[\s\S]*Budget/);

  // 3. Changement repris dans les suivantes.
  await deplier(r1.locator('[data-meeting-series]'));
  await r1.getByRole('button', { name: 'Reprendre dans les suivantes…' }).click();
  await dialog.getByRole('button', { name: 'Mettre à jour les 3 suivantes' }).click();
  await expect(dialog).toBeHidden();
  await shot(page, 'reunions-serie');

  // 4. Séance : temps restant, puis un point traité.
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await expect(r1.locator('.meetings-console-time')).toHaveText('10:00');
  await r1.getByRole('button', { name: 'Démarrer', exact: true }).click();
  await expect(r1.locator('.meetings-console-time')).toHaveText(/^9:5\d$/);
  await r1.locator('[data-point-outcome="done"]').click();
  await expect(r1.locator('.console-point[data-outcome="done"]')).toContainText('Tour de table');
  await r1.locator('.console-point', { hasText: 'Budget' }).click();
  await expect(r1.locator('[data-console-current]')).toHaveText('Budget');
  await expect(r1.locator('.meetings-console-time')).toHaveText(/^1[45]:/);
  await shot(page, 'reunions-tenue');

  // 5. La réunion suivante propose les points laissés : repris une fois.
  await page.locator('.meetings-row').nth(1).click();
  const r2 = page.locator('.meetings-meeting[data-meeting-ref="R-2"]');
  await expect(r2.locator('[data-agenda-carry]')).toContainText('2 points non traités');
  await shot(page, 'reunions-points-repris');
  await r2.getByRole('button', { name: 'Reprendre ces points' }).click();
  await expect(r2.locator('[data-agenda-carry]')).toHaveCount(0);
  await expect(r2.locator('.meetings-agenda > li').filter({ hasText: 'Repris de la réunion précédente' })).toHaveCount(2);

  // 6. Arrêter la série : les suivantes sans rien d'écrit partent à la corbeille.
  await deplier(r2.locator('[data-meeting-series]'));
  await r2.getByRole('button', { name: 'Arrêter la série…' }).click();
  await dialog.getByRole('button', { name: 'Mettre à la corbeille' }).click();
  await expect(page.locator('.meetings-row')).toHaveCount(2);

  // 7. Suites : une action proposée et acceptée se retrouve avec sa réunion.
  await r2.getByRole('tab', { name: 'Tenue' }).click();
  await r2.getByRole('button', { name: /Proposer une action ou une décision/ }).first().click();
  await dialog.getByLabel('Nature de l’élément proposé').selectOption('action');
  await dialog.getByLabel('Intitulé').fill('Commander les écrans');
  await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog).toBeHidden();
  await r2.getByRole('tab', { name: /^Propositions/ }).click();
  await r2.locator('li.meetings-proposal').getByRole('button', { name: 'Accepter', exact: true }).click();
  await expect(r2.locator('li.meetings-proposal')).toHaveCount(0);
  await page.getByRole('button', { name: 'Suites des réunions' }).click();
  const suites = page.getByTestId('meeting-follow-ups');
  await expect(suites.locator('tbody tr')).toHaveCount(1);
  await expect(suites).toContainText('Commander les écrans');
  await shot(page, 'reunions-suites');
  await suites.getByRole('button', { name: /^Ouvrir la réunion R-2/ }).click();
  await expect(r2).toBeVisible();

  // 8. Tout est gardé après un redémarrage.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row').first().click();
  const again = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(again.locator('.meetings-agenda > li').filter({ hasText: 'Budget' }).locator('[data-agenda-plan]')).toHaveText('15 min, Décider, Camille Test');
  await app.close();
});
