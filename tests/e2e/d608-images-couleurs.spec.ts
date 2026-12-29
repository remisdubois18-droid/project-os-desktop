/** D-608 — dans l'application assemblée : ajouter une photo, la décrire, la réduire, la centrer ; aligner et colorer du texte ; enregistrer et relire. */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { makeGif, makePng } from '../fixtures/visionneuse/image-builder';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ajouterDocument } from './helpers/documents';

test('images, alignement et couleurs dans une page', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Playwright n'attrape le choix de fichier qu'une fois prévenu : dit dès l'ouverture, sinon la touche Entrée le devance sur un poste lent.
  page.on('filechooser', () => undefined);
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
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await ajouterDocument(page, 'Écrire une page');
  await page.getByRole('dialog').getByLabel('Titre de la page').fill('Visite du hall');
  await page.getByRole('button', { name: 'Créer la page' }).click();
  const input = page.getByTestId('page-input');
  await expect(input).toBeFocused();
  const keys = page.keyboard;
  const menu = async (id: string, entry: string) => {
    await page.getByTestId(id).click();
    await page.getByRole('menuitem', { name: entry, exact: true }).click();
  };

  await keys.type('Porte ouverte');
  await keys.press('Control+Shift+ArrowLeft');
  await menu('page-color', 'Texte rouge');
  await menu('page-color', 'Surligné en jaune');
  await menu('page-align', 'Au centre');
  await expect(page.getByTestId('page-align')).toHaveText(/Au centre/);
  await expect(input.locator('.page-text').first()).toHaveCSS('text-align', 'center');
  await expect(input.locator('[style*="--ink"]')).toHaveCSS('color', 'rgb(192, 0, 0)');
  await keys.press('End');
  await keys.press('Enter');

  // Image choisie sur le poste, par le menu « / ».
  const photo = join(s.workspaces, 'hall.png');
  writeFileSync(photo, makePng(2400, 1200));
  await keys.type('/image');
  await expect(page.locator('.page-slash [aria-selected="true"]')).toContainText('Image');
  const chooser = page.waitForEvent('filechooser');
  await keys.press('Enter');
  await (await chooser).setFiles(photo);
  const picture = input.locator('.page-widget-image');
  await expect(picture.locator('img')).toBeVisible();
  await expect.poll(() => picture.locator('img').evaluate((i) => (i as unknown as { naturalWidth: number }).naturalWidth)).toBe(2000);
  await picture.getByLabel('Description de l’image').fill('Plan du hall');
  await picture.getByLabel(/^Taille de l’image/).selectOption({ label: 'La moitié de la page' });
  await picture.getByLabel(/^Place de l’image/).selectOption({ label: 'Au centre' });
  await shot(page, 'd608-ecriture');

  // Collée depuis le presse-papiers : une capture d'écran n'y met qu'un fichier.
  await input.locator('.page-text').last().click();
  const paste = (bytes: number[], type: string) =>
    page.evaluate(`{
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(${JSON.stringify(bytes)})], 'capture', { type: '${type}' }));
      document.querySelector('.page-input').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    }`);
  await paste([...makePng(96, 48)], 'image/png');
  await expect(picture).toHaveCount(2);
  await paste([...makeGif()], 'image/gif');
  await expect(page.getByText(/L’image n’a pas été ajoutée/)).toBeVisible();
  await expect(picture).toHaveCount(2);
  // Annuler retire l'image collée, rétablir la remet.
  await page.getByRole('button', { name: 'Annuler la dernière modification' }).click();
  await expect(picture).toHaveCount(1);
  await page.getByRole('button', { name: 'Rétablir la modification annulée' }).click();
  await expect(picture).toHaveCount(2);

  // « Insérer » ajoute sous le texte choisi sans l'effacer, et un enregistrement immédiat attend l'image.
  await input.locator('.page-text', { hasText: 'Porte ouverte' }).click();
  await keys.press('Home');
  await keys.press('Shift+End');
  await page.getByTestId('page-picture-file').setInputFiles(photo);
  await page.evaluate(`document.querySelector('[data-testid="native-save"]').click()`);
  const editor = page.getByTestId('native-editor');
  await expect(editor).toHaveAttribute('data-native-mode', 'read');
  const read = page.getByTestId('native-read');
  await expect(read.getByRole('img', { name: 'Plan du hall' })).toBeVisible();
  await expect(read.locator('[style*="--fill"]')).toHaveCSS('color', 'rgb(192, 0, 0)');
  await shot(page, 'd608-lecture');
  await page.evaluate(`document.documentElement.dataset.theme = 'dark'`);
  await expect(read.locator('[style*="--fill"]')).not.toHaveCSS('color', 'rgb(192, 0, 0)');
  await shot(page, 'd608-lecture-sombre');

  const blocks = await page.evaluate(async () => {
    const api = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const call = async (m: string, p: unknown) => { const r = await api.invoke(m as never, p as never); if (!r.ok) throw new Error(r.error.message); return r.data as never; };
    const projects = await call('projects.list', {}) as { id: string }[];
    const list = await call('documents.list', { projectId: projects[0]!.id }) as { item: { id: string } }[];
    return (await call('documents.readNative', { documentId: list[0]!.item.id }) as { blocks: Record<string, unknown>[] }).blocks;
  });
  expect(blocks.filter((b) => b.kind === 'image')).toMatchObject([{ width: 160, height: 80 }, { alt: 'Plan du hall', width: 80, height: 40, align: 'center' }, { width: 25.4, height: 12.7 }]);
  expect(blocks[1]).toMatchObject({ align: 'center', spans: [{ text: 'Porte ' }, { text: 'ouverte', color: 'C00000', fill: 'FFF2AB' }] });
  expect(errors).toEqual([]);
  await app.close();
});
