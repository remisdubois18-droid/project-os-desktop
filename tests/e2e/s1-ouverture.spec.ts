/**
 * S1 (D-431, audit de simplicité du 17/12/2026) — application de bureau assemblée, blocs repliés laissés tels quels
 * (`depliages: false`) : chaque écran de l'ouverture ne montre qu'un chemin.
 * 1) premier lancement : la seule carte « Créer mon espace » ; dossier, « Se souvenir » et votre nom repliés ; ouvrir un
 *    espace existant replié ;
 * 2) espace tout neuf : un seul bouton, « Créer mon premier projet » ; ni « Nouveau projet », ni « Personnaliser », ni
 *    proposition de copie ;
 * 3) réouverture (clé non gardée sur le poste) : le mot de passe seul, titré du nom de l'espace ; le reste replié ;
 * 4) Assistant IA non branché : le choix de la façon de brancher, sans champ ; l'explication de la clé repliée.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { partie } from './helpers/espaces';

test('ouverture : un seul chemin par écran, le reste replié', async () => {
  const s = sandbox();
  let { app, page } = await launch(s, { depliages: false });
  try {
    // 1) Premier lancement.
    const creer = page.locator('[data-create-card]');
    await expect(creer.getByRole('heading', { name: 'Créer mon Espace de travail' })).toBeVisible();
    await expect(page.locator('[data-open-card]')).toBeHidden();
    await expect(page.locator('[data-recent-card]')).toHaveCount(0);
    await expect(page.getByLabel('Dossier de l’Espace de travail')).toBeHidden();
    // NOV-10 (audit du 21/12/2026, choix du propriétaire) : « Votre nom » est visible à la création ; le dossier reste replié.
    await expect(page.getByLabel('Votre nom')).toBeVisible();
    await expect(page.locator('#ws-remember')).toBeHidden();
    await expect(page.getByText('J’ai déjà un Espace de travail', { exact: true })).toBeVisible();
    // Un seul bouton bleu à l'écran.
    await expect(page.locator('main.welcome .btn-primary:visible')).toHaveCount(1);
    // D-519 : une fenêtre ouverte depuis l'accueil couvre toute la page, pas seulement la feuille blanche.
    await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    const fond = (await page.locator('.modal-backdrop').boundingBox())!;
    expect(fond.x).toBe(0);
    expect(fond.width).toBe(await page.evaluate('document.documentElement.clientWidth'));
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal-backdrop')).toHaveCount(0);
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace simple');
    await page.getByText('Changer l’emplacement', { exact: true }).click();
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace simple'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace simple');

    // 2) Espace tout neuf.
    await expect(page.getByRole('button', { name: 'Créer mon premier projet' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nouveau projet' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Personnaliser', exact: true })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Où garder une copie de cet Espace de travail ?' })).toHaveCount(0);

    // 4) Assistant IA non branché.
    await partie(page, 'Ma journée');
    await page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' }).getByRole('button', { name: 'Assistant IA', exact: true }).click();
    // Rien de branché : le choix de la façon de brancher (D-430), sans champ ; la clé n'apparaît qu'une fois la façon choisie.
    await expect(page.getByLabel('Clé API Anthropic')).toHaveCount(0);
    await page.locator('[data-assistant-ways]').getByLabel(/Une clé API/).check();
    const setup = page.locator('[data-key-setup]');
    await expect(setup.getByLabel('Clé API Anthropic')).toBeVisible();
    // L'explication abonnement / clé API est repliée derrière « Pourquoi ? ».
    await expect(setup.locator('[data-subscription-note] .more-help-body')).toBeHidden();
    await app.close();

    // 3) Réouverture : la clé n'est pas gardée sur ce poste, le mot de passe seul.
    ({ app, page } = await launch(s, { depliages: false }));
    const invite = page.locator('[data-workspace-key-prompt]');
    await expect(invite.getByRole('heading', { name: 'Ouvrir « Espace simple »' })).toBeVisible();
    await expect(page.locator('[data-create-card]')).toBeHidden();
    await expect(page.locator('[data-recent-card]')).toBeHidden();
    await expect(page.getByText('Ouvrir un autre Espace de travail ou en créer un')).toBeVisible();
    await invite.getByLabel('Mot de passe de l’Espace de travail').fill('essai-chiffrement');
    await invite.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace simple');
  } finally {
    await app.close();
  }
});

test('dossier proposé : il attend quand le curseur est déjà dans le champ, puis suit le nom', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    const dossier = page.getByLabel('Dossier de l’Espace de travail');
    await expect(dossier).toHaveValue(/./);
    const avant = await dossier.inputValue();
    // Nom écrit, puis champ du dossier pris aussitôt : la réponse arrive après (poste lent, recette Windows du 27/12/2026).
    await page.evaluate(`{
      const nom = document.querySelector('#ws-name');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(nom, 'Espace rapide');
      nom.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#ws-dir').focus();
    }`);
    // La demande de l'écran est partie avant celle-ci : quand celle-ci revient, l'autre est revenue et affichée.
    await page.evaluate(`window.projectOs.invoke('workspace.suggestDirectory', { name: 'Espace rapide' })
      .then(() => new Promise((fini) => requestAnimationFrame(() => requestAnimationFrame(() => fini(true)))))`);
    await expect(dossier).toBeFocused();
    expect(await dossier.inputValue()).toBe(avant);
    await page.getByLabel('Nom de l’Espace de travail').focus();
    await expect(dossier).toHaveValue(/Espace rapide$/);
  } finally {
    await app.close();
  }
});
