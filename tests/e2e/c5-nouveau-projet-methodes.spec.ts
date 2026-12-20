/**
 * Audit du 2026-12-18, chantier C5 (GES-05, PAR-T06, MOT-07), dans l'application assemblée : la fenêtre « Nouveau projet »
 * présente chaque méthode par une phrase courte, sans numéro de version ni jargon ; la Méthode simple est en tête, cochée et
 * marquée « Conseillée si vous débutez » ; le détail est replié sous « Que contient-elle ? » ; l'encart des enseignements
 * n'apparaît pas tant qu'aucun projet clos n'en a ; la fenêtre tient dans l'écran.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';

test('« Nouveau projet » : une phrase par méthode, la Méthode simple conseillée en tête, sans numéro de version', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Essai C5');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Essai C5'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await nouveauProjet(page);
    const dialog = page.getByRole('dialog', { name: 'Nouveau projet — choisir une méthode' });
    const choix = dialog.locator('fieldset.method-choices').first();
    const radios = choix.getByRole('radio');
    await expect(radios.first()).toBeChecked();
    await expect(choix.locator('[data-method-choice]').first()).toHaveAttribute('data-method-choice', 'builtin.simple');
    await expect(choix.locator('[data-method-choice="builtin.simple"]')).toContainText('Conseillée si vous débutez');
    await expect(choix.locator('[data-method-choice="builtin.simple"]')).toContainText('Pour démarrer vite');
    await expect(choix.locator('[data-method-choice="builtin.phases"]')).toContainText('trois étapes');

    // Aucun numéro de version, aucun mot technique dans ce qui est visible.
    const visible = await dialog.innerText();
    expect(visible).not.toMatch(/\bv\d+\.\d+/);
    expect(visible).not.toMatch(/RAID|Kanban|check-list de bascule|période de garantie|huit espaces/);
    // L'encart des enseignements n'apparaît pas : aucun projet clos.
    await expect(page.getByTestId('closed-lessons')).toHaveCount(0);

    // Détail replié, sous la méthode choisie seulement.
    const details = dialog.getByTestId('method-details');
    await expect(details).toHaveCount(1);
    await expect(details.locator('summary')).toHaveText('Que contient-elle ?');
    await expect(details.getByText('Contenu :')).toBeHidden();
    await details.locator('summary').click();
    await expect(details.getByText('Contenu :')).toBeVisible();
    // Ouvrir le détail ne change pas la méthode choisie.
    await expect(radios.first()).toBeChecked();

    // Changer de méthode : le détail suit la méthode choisie.
    await choix.getByRole('radio', { name: /Méthode par phases/ }).check();
    await expect(dialog.getByTestId('method-details')).toHaveCount(1);
    await expect(dialog.locator('.method-choice-item').filter({ has: page.locator('[data-method-choice="builtin.phases"]') }).getByTestId('method-details')).toHaveCount(1);
    await choix.getByRole('radio', { name: /Méthode simple/ }).check();
    await shot(page, 'c5-nouveau-projet-methodes');

    // Revenue sur une méthode, son détail est de nouveau replié : toute la fenêtre se lit sans défiler (l'audit relevait 1,57).
    await expect(dialog.getByText('Contenu :')).toBeHidden();
    const sansDefiler = await dialog.locator('.modal-body').evaluate((b) => b.scrollHeight <= b.clientHeight + 1);
    expect(sansDefiler).toBe(true);

    // Étape 2 : le nom de la méthode, sans numéro de version.
    await dialog.getByRole('button', { name: 'Continuer', exact: true }).click();
    const infos = page.getByRole('dialog', { name: 'Nouveau projet — informations' });
    await expect(infos).toContainText('Méthode : Méthode simple. Seul le nom du projet est obligatoire.');
    await expect(infos.getByTestId('np-old-version')).toHaveCount(0);
    // Une version plus ancienne choisie dans « Paramètres avancés » est dite, elle seule.
    await infos.getByRole('button', { name: /Paramètres avancés/ }).click();
    const select = infos.getByLabel('Version de la méthode');
    const plusAncienne = (await select.locator('option').allTextContents())[1]!;
    await select.selectOption(plusAncienne);
    await expect(infos.getByTestId('np-old-version')).toHaveText(` (version ${plusAncienne}, pas la plus récente)`);
  } finally {
    await app.close();
  }
});
