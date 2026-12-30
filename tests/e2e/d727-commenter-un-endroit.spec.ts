/**
 * D-727 : commenter un endroit précis d'un PDF ou d'une image, dans l'application assemblée. Souris et clavier, repère au bon endroit,
 * retour depuis « Commentaires », commentaire commencé jamais perdu sans question, réouverture de l'application.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { CommentThread } from '../../src/core/contracts/api/comments';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { noteMethod } from '../fixtures/documents/method';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const viewer = (page: Page): Locator => page.locator('[data-viewer]');
const colonne = (page: Page): Locator => viewer(page).locator('[data-comments-scope="endroits"]');
const reperes = (page: Page): Locator => viewer(page).locator('[data-place]');
const champ = (page: Page): Locator => colonne(page).getByLabel('Votre commentaire');

async function ouvrir(page: Page, titre: string): Promise<void> {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Archives');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row').filter({ hasText: titre }).first().click();
}

/** Clic à un endroit de la page montrée, en parts de sa largeur et de sa hauteur. */
async function cliquer(page: Page, x: number, y: number): Promise<void> {
  const cible = viewer(page).getByTestId('place-target');
  await cible.scrollIntoViewIfNeeded();
  // Petit écran : le champ d'écriture, collé en bas, couvre le bas de la page montrée. On fait défiler, comme une personne le ferait.
  await cible.evaluate((e, part) => {
    type El = { parentElement: El | null; scrollHeight: number; clientHeight: number; scrollTop: number; getBoundingClientRect(): { top: number; height: number }; computedStyleMap(): Map<string, unknown> };
    const el = e as unknown as El;
    let cadre = el.parentElement;
    while (cadre && !(cadre.scrollHeight > cadre.clientHeight && /auto|scroll/.test(String(cadre.computedStyleMap().get('overflow-y'))))) cadre = cadre.parentElement;
    if (!cadre) return;
    const page = el.getBoundingClientRect();
    const vue = cadre.getBoundingClientRect();
    cadre.scrollTop += Math.max(0, page.top + page.height * part - (vue.top + vue.height * 0.5));
  }, y);
  const box = (await cible.boundingBox())!;
  await cible.click({ position: { x: box.width * x, y: box.height * y } });
}

/** Écart entre le centre du repère et l'endroit voulu, en pixels. */
async function ecart(page: Page, repere: Locator, x: number, y: number): Promise<number> {
  const feuille = (await viewer(page).locator('.viewer-sheet > img').boundingBox())!;
  const r = (await repere.boundingBox())!;
  return Math.hypot(r.x + r.width / 2 - (feuille.x + feuille.width * x), r.y + r.height / 2 - (feuille.y + feuille.height * y));
}

test('commenter un endroit d’un PDF puis d’une image, à la souris et au clavier', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'plan.pdf'), makePdf(4));
  writeFileSync(join(dir, 'plan-2.pdf'), makePdf(2));
  writeFileSync(join(dir, 'photo.png'), makePng(900, 600));

  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Endroits');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Endroits'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Archives', code: 'ARC', methodKey: 'test.documents' });
  const importer = async (titre: string, fichier: string) => (await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'note', sourcePath: join(dir, fichier), title: titre })).item.id;
  const plan = await importer('Plan du site', 'plan.pdf');
  await importer('Photo du hall', 'photo.png');

  await test.step('PDF, souris : le repère est sous le clic, le texte dans la colonne', async () => {
    await ouvrir(page, 'Plan du site');
    await page.getByRole('button', { name: 'Voir ici', exact: true }).click();
    await expect(viewer(page).locator('[data-viewer-page-image]')).toBeVisible();
    await viewer(page).getByRole('button', { name: 'Page suivante' }).click();
    await expect(viewer(page).locator('[data-viewer-page-image][data-page="2"]')).toBeVisible();
    await viewer(page).getByRole('button', { name: 'Commenter un endroit' }).click();
    await cliquer(page, 0.7, 0.3);
    await expect(champ(page)).toBeFocused();
    await champ(page).fill('Le chiffre 2 est faux : voir le relevé de lundi.');
    // Thème sombre : le cadre d'écriture, collé en bas d'une fenêtre étroite, n'est pas une feuille claire.
    const racine = page.locator('html');
    const theme = await racine.getAttribute('data-theme');
    await racine.evaluate((e) => e.setAttribute('data-theme', 'dark'));
    const fond = await colonne(page).locator('.viewer-places-write').evaluate((e) => String((e as unknown as { computedStyleMap(): Map<string, unknown> }).computedStyleMap().get('background-color')));
    await racine.evaluate((e, t) => (t === null ? e.removeAttribute('data-theme') : e.setAttribute('data-theme', t)), theme);
    expect(fond).not.toBe('rgb(255, 255, 255)');
    await colonne(page).getByRole('button', { name: 'Publier' }).click();
    await expect(reperes(page)).toHaveCount(1);
    await expect(champ(page)).toHaveCount(0);
    expect(await ecart(page, reperes(page).first(), 0.7, 0.3)).toBeLessThan(3);
    await expect(colonne(page)).toContainText('Page 2');
  });

  await test.step('PDF, clavier : flèches puis Entrée ; les flèches ne tournent pas la page', async () => {
    await expect(viewer(page).getByTestId('place-target')).toBeFocused();
    for (const k of ['Shift+ArrowUp', 'Shift+ArrowUp', 'ArrowLeft']) await page.keyboard.press(k);
    await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 2 sur 4');
    await page.keyboard.press('Enter');
    await expect(champ(page)).toBeFocused();
    await page.keyboard.type('Titre à raccourcir.');
    await page.keyboard.press('Control+Enter');
    await expect(reperes(page)).toHaveCount(2);
  });

  await test.step('un clic ailleurs déplace le repère sans perdre le texte ; « Terminer » pose la question', async () => {
    await cliquer(page, 0.2, 0.8);
    await champ(page).fill('À garder');
    // Tourner la page au clavier laisse le clavier au bouton : une seconde Entrée tourne encore, sans déplacer le repère.
    await viewer(page).getByRole('button', { name: 'Page suivante' }).focus();
    for (const n of [3, 4]) {
      await page.keyboard.press('Enter');
      await expect(viewer(page).locator(`[data-viewer-page-image][data-page="${n}"]`)).toBeVisible();
      await expect(viewer(page).getByTestId('place-draft')).toHaveCount(0);
    }
    await viewer(page).locator('[data-thumb="2"]').click();
    await expect(viewer(page).getByTestId('place-draft')).toHaveCount(1);
    await cliquer(page, 0.3, 0.8);
    await expect(champ(page)).toHaveValue('À garder');
    await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();
    await page.getByRole('button', { name: 'Continuer la saisie' }).click();
    await expect(champ(page)).toHaveValue('À garder');
    await viewer(page).getByRole('button', { name: 'Terminer' }).click();
    await page.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
    await expect(viewer(page).getByTestId('place-target')).toHaveCount(0);
    await expect(viewer(page).getByRole('button', { name: 'Commenter un endroit' })).toBeFocused();
    await expect(reperes(page)).toHaveCount(2);
  });

  await test.step('repère et texte se répondent, d’une page à l’autre', async () => {
    await reperes(page).first().click();
    await expect(colonne(page).locator('[data-active]')).toContainText('Le chiffre 2 est faux');
    await shot(page, 'd727-01-pdf');
    // Fenêtre large : la colonne tient à côté de la page, sans défilement en largeur.
    await page.setViewportSize({ width: 1680, height: 950 });
    await expect.poll(() => colonne(page).evaluate((e) => (e as unknown as { computedStyleMap(): Map<string, unknown> }).computedStyleMap().get('display')?.toString())).toBe('grid');
    await viewer(page).getByRole('button', { name: 'Commenter un endroit' }).click();
    await cliquer(page, 0.5, 0.5);
    expect(await colonne(page).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    await shot(page, 'd727-03-large');
    await viewer(page).getByRole('button', { name: 'Terminer' }).click();
    await page.setViewportSize({ width: 1280, height: 813 });
    await viewer(page).locator('[data-thumb="4"]').click();
    await expect(viewer(page).locator('[data-viewer-page-image][data-page="4"]')).toBeVisible();
    await expect(reperes(page)).toHaveCount(0);
    await colonne(page).getByRole('button', { name: 'Montrer le repère 2' }).click();
    await expect(viewer(page).locator('[data-viewer-page-image][data-page="2"]')).toBeVisible();
    await expect(reperes(page).nth(1)).toBeInViewport();
    await expect(reperes(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
  });

  await test.step('image : le repère suit la taille affichée', async () => {
    await page.locator('.documents-row').filter({ hasText: 'Photo du hall' }).first().click();
    await page.getByRole('button', { name: 'Voir ici', exact: true }).click();
    await expect(viewer(page).locator('[data-viewer-image]')).toBeVisible();
    await viewer(page).getByRole('button', { name: 'Commenter un endroit' }).click();
    await cliquer(page, 0.25, 0.75);
    await champ(page).fill('Fissure ici.');
    await colonne(page).getByRole('button', { name: 'Publier' }).click();
    await viewer(page).getByRole('button', { name: 'Terminer' }).click();
    for (const taille of ['Taille réelle', 'Ajuster à la fenêtre']) {
      await viewer(page).getByRole('button', { name: taille }).click();
      expect(await ecart(page, reperes(page).first(), 0.25, 0.75), taille).toBeLessThan(3);
    }
    await shot(page, 'd727-02-image');
  });

  await test.step('après réouverture et une nouvelle version : « Voir l’endroit » ouvre la bonne version à la bonne page', async () => {
    await api(page, 'documents.importVersion', { documentId: plan, sourcePath: join(dir, 'plan-2.pdf') });
    await app.close();
    ({ app, page } = await launch(s));
    await ouvrir(page, 'Plan du site');
    const fil = page.locator('[data-comments-scope="document"]');
    await expect(fil).toContainText('Page 2 de la version 1');
    await fil.getByRole('button', { name: /^Voir l’endroit/ }).first().click();
    await expect(viewer(page)).toContainText('version 1');
    await expect(viewer(page).locator('[data-viewer-page-image][data-page="2"]')).toBeVisible();
    await expect(reperes(page).first()).toBeInViewport();
    const { comments } = await api<CommentThread>(page, 'comment.list', { itemId: plan });
    expect(comments.map((c) => c.place?.page)).toEqual([2, 2]);
    expect(Math.abs(comments[0]!.place!.x - 7000)).toBeLessThan(50);
  });
  await app.close();
});
