/**
 * W3-4 (D-220), moment A (suite) — les refus de la restauration vus par l’écran : sauvegarde tronquée, mauvais mot de passe,
 * dossier de destination non vide ; Échap ferme la fenêtre et rend le focus au bouton d’ouverture ; rien n’est créé ni modifié.
 * Dit : la copie tronquée est fabriquée sur le disque (impossible à l’écran) ; dialogues natifs remplacés ; ni Windows ni
 * personne devant l’écran.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { controlerEcran } from './helpers/w3-4-controles';
import { rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
async function stub(app: ElectronApplication, p: { save?: string; open?: string }): Promise<void> {
  await app.evaluate(({ dialog }, q) => {
    const d = dialog as unknown as Record<string, unknown>;
    if (q.save) d.showSaveDialog = async () => ({ canceled: false, filePath: q.save });
    if (q.open) d.showOpenDialog = async () => ({ canceled: false, filePaths: [q.open] });
  }, p);
}

test('restauration : sauvegarde tronquée et dossier non vide refusés avec un message vrai ; Échap rend le focus', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const sorties = join(s.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  const archive = join(sorties, 'Espace.posbackup');
  const tronquee = join(sorties, 'Tronquée.posbackup');
  const PW = 'mot-de-passe-w3-4-a2';
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace');
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    await stub(app, { save: archive });
    const carte = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Sauvegarder cet Espace de travail' }) });
    await carte.getByLabel('Mot de passe de la sauvegarde').fill(PW);
    await carte.getByLabel('Confirmation').fill(PW);
    await carte.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
    await expect(page.getByRole('heading', { name: 'Sauvegarde créée et vérifiée' })).toBeVisible();
    // Copie tronquée au tiers : fabriquée sur le disque.
    const brut = readFileSync(archive);
    writeFileSync(tronquee, brut.subarray(0, Math.floor(brut.length / 3)));
    copyFileSync(archive, join(sorties, 'Copie.posbackup'));

    const ouvrir = page.getByRole('button', { name: 'Restaurer une sauvegarde…' });
    await ouvrir.click();
    const restore = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
    await controlerEcran(page, 'Restaurer une sauvegarde (ouverte)');
    // Échap : fermée, focus rendu au bouton qui l’a ouverte.
    await page.keyboard.press('Escape');
    await expect(restore).toBeHidden();
    await expect(ouvrir).toBeFocused();
    await ouvrir.click();

    // Sauvegarde tronquée : refus expliqué en français, aucun dossier créé.
    await stub(app, { open: tronquee });
    // E2E-INSTABLES (D-274, intégration) : attendre que le champ porte le chemin choisi avant le mot de passe ; le choix du fichier vide
    // le mot de passe à sa réponse, et un mot de passe saisi avant serait effacé (bouton « Vérifier » resté désactivé, g79).
    const fichier = restore.getByLabel('Fichier de sauvegarde');
    await restore.getByRole('button', { name: 'Parcourir…' }).first().click();
    await expect(fichier).toHaveValue(tronquee);
    await restore.getByLabel('Mot de passe de la sauvegarde').fill(PW);
    await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    const refus = restore.getByRole('alert');
    await expect(refus).toBeVisible();
    await expect(refus).not.toContainText(/ENOENT|EPERM|Error|undefined|zlib|ERR_/);
    await expect(restore.getByText('Sauvegarde valide.')).toHaveCount(0);
    await controlerEcran(page, 'Restaurer une sauvegarde (tronquée)');
    await shot(page, 'w3-4-a2-sauvegarde-tronquee');

    // Bonne sauvegarde, dossier de destination non vide : refus, le fichier déjà présent est intact.
    await stub(app, { open: join(sorties, 'Copie.posbackup') });
    await restore.getByRole('button', { name: 'Parcourir…' }).first().click();
    await expect(fichier).toHaveValue(join(sorties, 'Copie.posbackup'));
    await restore.getByLabel('Mot de passe de la sauvegarde').fill(PW);
    await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await expect(restore.getByText('Sauvegarde valide.')).toBeVisible();
    const occupe = join(s.root, 'dossier-occupe');
    mkdirSync(occupe, { recursive: true });
    writeFileSync(join(occupe, 'important.txt'), 'à garder');
    // Le dossier suggéré arrive après l'inspection : l'attendre, sinon il écraserait le dossier saisi.
    const dossier = restore.getByLabel('Dossier du nouvel Espace de travail');
    await expect(dossier).not.toHaveValue('');
    await dossier.fill(occupe);
    await expect(dossier).toHaveValue(occupe);
    await restore.getByRole('button', { name: 'Restaurer', exact: true }).click();
    await expect(restore.getByRole('alert')).toBeVisible();
    await expect(restore.getByRole('alert')).not.toContainText(/ENOENT|EPERM|Error|undefined|ERR_/);
    expect(readdirSync(occupe)).toEqual(['important.txt']);
    expect(readFileSync(join(occupe, 'important.txt'), 'utf8')).toBe('à garder');
    await controlerEcran(page, 'Restaurer une sauvegarde (dossier non vide)');
    await shot(page, 'w3-4-a2-dossier-non-vide');
    // Seul l’espace d’origine existe encore : rien n’a été créé.
    expect(readdirSync(s.workspaces)).toEqual(['Espace']);
  } finally {
    await app.close();
  }
});
