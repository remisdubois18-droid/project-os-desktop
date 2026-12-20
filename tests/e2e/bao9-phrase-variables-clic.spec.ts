/**
 * BAO-9, relance D-268 (UC-25, UC-32) — clic réel d'un bouton du groupe « Insérer une valeur » (`PhraseSettings.tsx`,
 * `data-mailsend-phrase-variables`) dans l'application assemblée : le jeton exact (`{{version_compte_rendu}}`, `{{projet}}`)
 * est inséré à l'endroit du curseur du champ « Phrase », jamais le libellé du bouton. Essai seul : aucun changement du produit.
 * Il n'existe pas de variable `nom` (`MINUTES_MAIL_VARIABLES`) : on clique « Version du compte rendu » et « Projet ».
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { ensureTestVault, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';

test('clic d’un bouton « Insérer une valeur » : le jeton exact est inséré au curseur du champ « Phrase », pas le libellé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace variables');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Variables clic'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace variables');
    await ensureTestVault(page);
    await rubrique(page, 'Connecteurs');

    await autresGestes(page, 'Texte d’envoi des comptes rendus');
    const ws = page.locator('[data-mailsend-phrase="workspace"]');
    // Audit du 18/12/2026 (C3, REG-05) : le champ est replié sous « Modifier la phrase ».
    await ws.locator('details.send-mail-phrase-edit > summary').click();
    const field = ws.getByLabel('Phrase', { exact: true });
    const group = ws.locator('[data-mailsend-phrase-variables]');
    await expect(group).toBeVisible();

    // Curseur au milieu (après « Bonjour »), puis clic « Version du compte rendu ».
    await field.fill('Bonjour, fin.');
    await field.evaluate((el) => (el as unknown as { setSelectionRange(a: number, b: number): void }).setSelectionRange(7, 7));
    await group.getByRole('button', { name: 'Version du compte rendu', exact: true }).click();
    await expect(field).toHaveValue('Bonjour{{version_compte_rendu}}, fin.');
    expect(await field.inputValue()).not.toContain('Version du compte rendu');

    // Curseur au début, puis clic « Projet » : le jeton se place au début, pas à la fin.
    await field.evaluate((el) => (el as unknown as { setSelectionRange(a: number, b: number): void }).setSelectionRange(0, 0));
    await group.getByRole('button', { name: 'Projet', exact: true }).click();
    await expect(field).toHaveValue('{{projet}}Bonjour{{version_compte_rendu}}, fin.');
    expect(await field.inputValue()).not.toMatch(/Projet/);
  } finally {
    await app.close();
  }
});
