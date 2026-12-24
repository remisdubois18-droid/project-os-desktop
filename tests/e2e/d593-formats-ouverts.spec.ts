/** D-593 — dans l'application assemblée : une page part d'un fichier Markdown, puis sort en OpenDocument. */
import { expect, test } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

test('partir d’un fichier Markdown, enregistrer dans un autre format', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace seul');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Portail/ })).toBeVisible();

  const source = join(s.workspaces, 'accueil.md');
  const target = join(s.workspaces, 'accueil.odt');
  writeFileSync(source, '# Guide d’accueil\n\n![Plan](plan.png)\n\n## Étapes\n\n1. Ouvrir\n2. Entrer\n');
  await app.evaluate(({ dialog }, [open, save]) => {
    Object.assign(dialog, { showOpenDialog: async () => ({ canceled: false, filePaths: [open] }), showSaveDialog: async () => ({ canceled: false, filePath: save }) });
  }, [source, target] as const);

  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.getByRole('button', { name: 'Écrire une page' }).click();
  await page.getByRole('button', { name: 'Partir d’un fichier Markdown ou texte…' }).click();
  await expect(page.getByLabel('Titre de la page')).toHaveValue('Guide d’accueil');
  await expect(page.getByRole('radio', { name: /accueil\.md/ })).toBeChecked();
  await expect(page.getByRole('dialog')).toContainText('les images sont remplacées par leur description');
  await shot(page, 'd593-fichier');
  await page.getByRole('button', { name: 'Créer la page' }).click();
  await expect(page.getByTestId('native-edit')).toContainText('Entrer');

  await page.getByTestId('native-editor').getByRole('button', { name: 'Fermer', exact: true }).click();
  await page.getByRole('button', { name: /Lire|Modifier dans Project OS/ }).first().click();
  const editor = page.getByTestId('native-editor');
  if ((await editor.getAttribute('data-native-mode')) === 'edit') await page.getByRole('button', { name: 'Fermer', exact: true }).click();
  await editor.getByRole('button', { name: 'Autre format' }).click();
  await shot(page, 'd593-formats');
  await page.getByRole('menuitem', { name: 'OpenDocument (.odt)' }).click();
  await expect(page.getByText(/Version 1 exportée en ODT/).first()).toBeVisible();
  expect(existsSync(target)).toBe(true);
  await app.close();
});
