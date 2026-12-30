/**
 * Audit du 21/12/2026, chantier « Mots et messages », dans l'application assemblée :
 * 1) NOV-08 : à la création, un mot de passe trop court est compté (« 5 caractères sur 12 »), pas « Refusé » ;
 * 2) NOV-21 : à la réouverture, l'espace est nommé et son chemin est derrière « Détails » ;
 * 3) FSE-14 : il manque un fichier dans le dossier de l'espace → il est nommé et « Restaurer une sauvegarde… » est proposé ;
 * 3 bis) D-1284 : le petit fichier d'identité manque → il se refait d'un clic, et l'espace s'ouvre ;
 * 4) NOV-04 : un mot métier s'explique au clavier (« ? »), et Échap ferme l'explication sans fermer la fenêtre qui la porte.
 */
import { expect, test } from '@playwright/test';
import { existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DB_FILE, MANIFEST_FILE } from '../../src/backend/workspace/layout';
import { BUSINESS_WORDS } from '../../src/core/ui/lexique';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

const PHRASE = 'essai-chiffrement';

test('mots et messages : mot de passe compté, espace nommé, fichier manquant dit, mots métier expliqués', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(10_000);
  const dir = join(s.workspaces, 'Atelier');
  try {
    // 1) Mot de passe trop court : compté pendant la saisie.
    await page.getByLabel('Nom de l’Espace de travail').fill('Atelier');
    await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
    await page.locator('#ws-password').fill('court');
    const indicateur = page.locator('[data-password-strength]');
    await expect(indicateur).toHaveText('5 caractères sur 12');
    await page.locator('#ws-password').fill(PHRASE);
    await expect(indicateur).toContainText('Robustesse');
    await page.locator('#ws-password2').fill(PHRASE);
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Atelier');

    // 4) « Publier » expliqué dans la fenêtre de publication d'une méthode.
    await rubrique(page, 'Méthodes');
    await page.getByRole('button', { name: 'Copier « Méthode simple » v1.2.0' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nom de la méthode').fill('Méthode Atelier');
    await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
    await page.getByRole('button', { name: 'Publier…' }).click();
    const aide = dialog.getByRole('button', { name: 'Que veut dire « Publier » ?' });
    const bulle = dialog.getByRole('tooltip');
    await expect(bulle).toBeHidden();
    await aide.focus();
    await expect(bulle).toHaveText(BUSINESS_WORDS.publier.meaning);
    // Lue entière : la bulle ne dépasse pas de la fenêtre.
    const [b, d] = [(await bulle.boundingBox())!, (await dialog.boundingBox())!];
    expect(b.x).toBeGreaterThanOrEqual(d.x);
    expect(b.x + b.width).toBeLessThanOrEqual(d.x + d.width);
    await shot(page, 'mots-messages-bulle-publier', { hideNotifications: true });
    await page.keyboard.press('Escape');
    await expect(bulle).toBeHidden();
    await expect(dialog).toBeVisible();
    // Ouverte à la souris, le focus dans la note : Échap ferme encore la bulle seule.
    await dialog.getByLabel('Note de version (facultatif)').focus();
    await aide.hover();
    await expect(bulle).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(bulle).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // 2) Réouverture : l'espace est nommé, son chemin est replié.
    await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
    const recent = page.locator('.recent-open', { hasText: 'Atelier' });
    await recent.click();
    const demande = page.locator('[data-workspace-key-prompt]');
    await expect(demande.getByRole('heading', { name: 'Ouvrir « Atelier »' })).toBeVisible();
    await expect(demande.getByText(dir)).toBeHidden();
    await demande.getByText('Détails', { exact: true }).click();
    await expect(demande.getByText(dir)).toBeVisible();
    await shot(page, 'mots-messages-espace-nomme', { hideNotifications: true });
    await demande.getByLabel('Mot de passe de l’Espace de travail').fill(PHRASE);
    await demande.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Atelier');
    await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();

    // D-1284 : le petit fichier d'identité n'est plus là ; il se refait d'ici, avec le mot de passe, et l'espace s'ouvre.
    await expect(recent).toBeVisible();
    rmSync(join(dir, MANIFEST_FILE));
    await page.reload();
    await recent.click();
    await expect(page.locator('.banner-error').first()).toContainText(`« ${MANIFEST_FILE} »`);
    await shot(page, 'mots-messages-fichier-identite', { hideNotifications: true });
    await page.getByRole('button', { name: 'Refaire ce fichier et ouvrir' }).click();
    await demande.getByLabel('Mot de passe de l’Espace de travail').fill(PHRASE);
    await demande.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Atelier');
    expect(existsSync(join(dir, MANIFEST_FILE))).toBe(true);
    await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();

    // 3) Le fichier des données n'est plus là : il est nommé, et la sauvegarde est proposée sous le message.
    await expect(recent).toBeVisible();
    renameSync(join(dir, DB_FILE), join(s.workspaces, 'mis-de-cote'));
    await page.reload();
    await recent.click();
    await expect(page.locator('.banner-error').first()).toContainText(`Il manque le fichier des données de cet Espace de travail : « ${DB_FILE} »`);
    await shot(page, 'mots-messages-fichier-manquant', { hideNotifications: true });
    await page.locator('[data-restore-advice]').getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    await expect(page.getByRole('dialog')).toContainText('sauvegarde');
  } finally {
    await app.close().catch(() => undefined);
  }
});
