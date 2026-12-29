/** D-690, D-691, dans l'application assemblée : la charte se règle une fois, un nouveau modèle la prend, un modèle déjà écrit la prend à la demande. */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

/** Un logo de 120 × 40 points, d'une seule couleur. */
function logo(path: string) {
  const bloc = (type: string, data: Buffer) => {
    const corps = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const [taille, somme] = [Buffer.alloc(4), Buffer.alloc(4)];
    taille.writeUInt32BE(data.length);
    somme.writeUInt32BE(crc32(corps));
    return Buffer.concat([taille, corps, somme]);
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(120, 0);
  entete.writeUInt32BE(40, 4);
  entete.set([8, 2], 8);
  const ligne = Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: 120 }, () => Buffer.from([15, 106, 115])))]);
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', entete), bloc('IDAT', deflateSync(Buffer.concat(Array.from({ length: 40 }, () => ligne)))), bloc('IEND', Buffer.alloc(0))]));
}

test('D-1085 : la charte se donne d’un coup à tous les modèles, et un modèle publié attend votre accord', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Charte');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Charte'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Charte');
  const dialog = page.getByRole('dialog');
  for (const [kind, name] of [['docx', 'Note'], ['pptx', 'Point']] as const) {
    await rubrique(page, 'Modèles');
    await page.locator(`[data-create="${kind}"]`).click();
    await dialog.getByLabel('Nom du modèle').fill(name);
    await dialog.getByRole('button', { name: 'Créer et écrire' }).click();
    await page.getByTestId('template-back').click();
  }
  await rubrique(page, 'Charte');
  // Rien à appliquer tant que la charte n'est pas enregistrée.
  await expect(page.getByTestId('charter-apply-all')).toBeDisabled();
  await page.getByRole('button', { name: 'Affirmé' }).click();
  await page.getByRole('button', { name: 'Enregistrer la charte' }).click();
  await page.getByTestId('charter-apply-all').click();
  await dialog.getByRole('button', { name: 'Appliquer à tous' }).click();
  const report = page.getByTestId('charter-report');
  await expect(report).toContainText('2 modèles ont pris la charte.');
  await shot(page, 'd1085-01-bilan');
  await page.getByTestId('charter-apply-all').click();
  await dialog.getByRole('button', { name: 'Appliquer à tous' }).click();
  await expect(report).toContainText('Aucun modèle n’a changé. 2 modèles la portaient déjà.');
  await app.close();
});

test('D-690, D-691 : régler la charte, puis la retrouver dans les modèles', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Charte');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Charte'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Charte');
  const dialog = page.getByRole('dialog');

  // Un modèle écrit avant la charte.
  await rubrique(page, 'Modèles');
  await page.locator('[data-create="pptx"]').click();
  await dialog.getByLabel('Nom du modèle').fill('Avant la charte');
  await expect(dialog.getByTestId('template-with-charter')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Créer et écrire' }).click();
  await expect(page.getByTestId('template-deck')).toBeVisible();
  await expect(page.getByTestId('template-charter')).toHaveCount(0);
  await page.getByTestId('template-back').click();

  await rubrique(page, 'Charte');
  await expect(page.getByRole('heading', { name: 'Charte de vos documents' })).toBeVisible();
  await shot(page, 'd690-01-sans-charte');
  await page.getByRole('button', { name: 'Affirmé' }).click();
  const fichier = join(s.root, 'logo.png');
  logo(fichier);
  await page.getByLabel('Logo de la charte').setInputFiles(fichier);
  await expect(page.getByTestId('charter-preview').locator('img')).toHaveCount(2);
  await page.getByLabel('Description du logo').fill('Emblème du service');
  await page.getByRole('textbox', { name: 'Pied de page À gauche' }).fill('Service Projets');
  await page.getByRole('textbox', { name: 'Pied de page Au centre' }).click();
  await page.getByRole('button', { name: 'Ajouter dans le pied de page' }).click();
  await page.getByRole('menuitem', { name: 'Date du document' }).click();
  await expect(page.getByRole('textbox', { name: 'Pied de page Au centre' })).toHaveValue('‹Date du document›');
  await shot(page, 'd690-02-charte');
  await page.getByRole('button', { name: 'Enregistrer la charte' }).click();
  await expect(page.getByRole('button', { name: 'Retirer la charte…' })).toBeVisible();

  // Le modèle d'avant la prend à la demande.
  await rubrique(page, 'Modèles');
  await shot(page, 'd690-03-accueil');
  await page.getByRole('button', { name: /^Avant la charte/ }).click();
  await page.getByTestId('template-write').click();
  await page.getByTestId('template-charter').click();
  await dialog.getByRole('button', { name: 'Appliquer la charte' }).click();
  await expect(page.getByTestId('template-deck').locator('.template-slide-logo')).toBeVisible();
  await expect(page.getByTestId('template-deck-settings').getByLabel('Pied de page')).toHaveValue(/^Service Projets · /);
  await shot(page, 'd691-01-presentation');
  await page.getByTestId('template-back').click();

  // Un nouveau modèle la prend d'office.
  await rubrique(page, 'Modèles');
  await page.locator('[data-create="docx"]').click();
  await dialog.getByLabel('Nom du modèle').fill('Après la charte');
  await expect(dialog.getByTestId('template-with-charter')).toBeChecked();
  await dialog.getByRole('button', { name: 'Créer et écrire' }).click();
  await expect(page.getByLabel('Pied de page, à gauche')).toHaveValue('Service Projets');
  await expect(page.locator('.template-running-logo')).toBeVisible();
  await shot(page, 'd691-02-word');
  await app.close();
});
