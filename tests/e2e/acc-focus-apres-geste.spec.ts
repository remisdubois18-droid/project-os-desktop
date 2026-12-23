/**
 * Clavier : on ne perd pas sa place après un geste (D-380, constat ACC-N04 de l'audit du 2026-12-16). Après un changement
 * de statut fait au clavier dans la fiche d'une action, le focus est sur le statut affiché, dans la fiche ; après
 * « Vérifier la sauvegarde » dans « Restaurer une sauvegarde », il est sur le résultat, dans la fenêtre. Jamais sur le
 * corps de la page.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

import { autresGestes } from './helpers/autres-gestes';
test('le focus reste dans la fiche après un changement de statut, et dans la fenêtre après la vérification d’une sauvegarde', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace clavier');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace clavier'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace clavier');
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();

    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet clavier', code: 'CLAV', methodKey: 'builtin.simple', fields: {} });
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Rédiger la note', fields: {} });

    // 1. Fiche : un bouton de statut activé au clavier.
    await ouvrirProjet(page, 'Projet clavier');
    await ongletProjet(page, 'Actions', { exact: true });
    await page.getByText('Rédiger la note', { exact: true }).first().click();
    const statut = page.getByRole('complementary', { name: 'Statut et historique' });
    const avant = await page.getByTestId('item-state-now').innerText();
    const bouton = statut.locator('.transitions button:not([disabled])').first();
    const libelle = (await bouton.innerText()).trim();
    await bouton.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('item-state-now')).not.toHaveText(avant);
    await expect(page.getByTestId('item-state-now')).toBeFocused();
    expect(await page.evaluate('document.activeElement === document.body'), `après « ${libelle} », le focus est sur le corps de la page`).toBe(false);
    // La tabulation suivante reste dans le bloc Statut (et non au début de la page).
    await page.keyboard.press('Tab');
    expect(await page.evaluate(`!!document.activeElement && !!document.activeElement.closest('aside.editor-side')`)).toBe(true);
    await page.keyboard.press('Escape');

    // 2. Restaurer une sauvegarde : « Vérifier la sauvegarde » au clavier.
    const fichier = join(s.root, 'clavier.posbackup');
    await appelPont(page, 'backup.create', { destination: fichier, password: 'mot-de-passe-sauvegarde' });
    await partie(page, 'Paramètres');
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    await page.getByRole('button', { name: /Restaurer une sauvegarde/ }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
    await dialog.getByLabel('Fichier de sauvegarde').fill(fichier);
    const verifier = dialog.getByRole('button', { name: 'Vérifier la sauvegarde' });
    await verifier.focus();
    await page.keyboard.press('Enter');
    const mdp = dialog.getByLabel(/Mot de passe/).first();
    await expect(mdp).toBeVisible();
    await mdp.fill('mot-de-passe-sauvegarde');
    await verifier.focus();
    await page.keyboard.press('Enter');
    await expect(dialog.getByText('Sauvegarde valide.')).toBeVisible();
    await expect(dialog.getByTestId('backup-check-result')).toBeFocused();
    await expect(page.getByRole('region', { name: 'Résultat de la vérification' })).toBeFocused();
  } finally {
    await app.close();
  }
});
