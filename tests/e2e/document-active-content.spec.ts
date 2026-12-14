/**
 * Écart EC-31 : un modèle DOCX qui contient du contenu actif (macros, ressource externe chargée à l'ouverture) est
 * signalé avant l'import ; l'import exige une confirmation explicite ; les constats restent visibles sur le modèle.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox } from './app';

const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

test('modèle avec contenu actif : signalé, import sur confirmation explicite, constats visibles (EC-31)', async () => {
  const s = sandbox();
  const file = writeDocx(join(s.root, 'Modèle actif.docx'), undefined, 'Référence {{reference}}', [
    { name: 'word/vbaProject.bin', text: 'code' },
    {
      name: 'word/_rels/settings.xml.rels',
      text: `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/attachedTemplate" Target="http://exemple.invalid/modele.dotm" TargetMode="External"/></Relationships>`,
    },
  ]);
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Contenu actif');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Contenu actif'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Contenu actif');

  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  await page.getByRole('button', { name: 'Importer un modèle…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Fichier modèle/).fill(file);
  await dialog.getByLabel('Nom du modèle').fill('Modèle actif');
  const warning = dialog.locator('[data-import-active]');
  await expect(warning).toContainText('Contenu actif détecté');
  await expect(warning).toContainText('Macros (word/vbaProject.bin)');
  await expect(warning).toContainText('modèle attaché : http://exemple.invalid/modele.dotm');
  const importButton = dialog.getByRole('button', { name: 'Importer', exact: true });
  await expect(importButton).toBeDisabled();
  await warning.getByRole('checkbox', { name: /Je connais l’origine de ce fichier/ }).check();
  await importButton.click();
  await expect(dialog).toBeHidden();

  // Les constats restent visibles sur la fiche du modèle.
  const notices = page.locator('[data-notices]');
  await expect(notices).toContainText('Contenu actif : Macros (word/vbaProject.bin)');
  await expect(notices).toContainText('Contenu actif : Ressource externe chargée à l’ouverture');
  await app.close();
});
