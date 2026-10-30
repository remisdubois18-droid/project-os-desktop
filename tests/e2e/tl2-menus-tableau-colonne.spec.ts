/**
 * TL2 (UC-16, partiel) — menu du tableau et menu de la colonne. Étape 1 : le menu partagé (`components/Menu.tsx`), prouvé au clavier
 * seul et à la souris sur le seul menu visible avant l'étape 3, « Autre… » de l'en-tête du projet. Souris réelle et clavier ;
 * chaque `launch` est suivi de `applyHostedDisplay` (la passe `POS_E2E_WINDOW=1024x700` n'est pas vide : la taille imprimée la prouve).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { tabUntilFocused } from './helpers/keyboard';

async function setup(s: Sandbox, projectName: string) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  const size = await page.evaluate(() => `${(globalThis as unknown as Dom).innerWidth}x${(globalThis as unknown as Dom).innerHeight}`);
  console.log(`[e2e] fenêtre ${size} px (POS_E2E_WINDOW=${process.env.POS_E2E_WINDOW ?? 'non fixée'})`);
  await page.getByLabel('Nom de l’espace').fill('Menus');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Menus'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  return { app, page };
}

// Types du navigateur décrits ici : les essais sont compilés sans la bibliothèque DOM.
type Dom = { document: { activeElement: { textContent: string | null; outerHTML: string } | null; body: unknown }; innerWidth: number; innerHeight: number };
const focusedText = (page: Page) => page.evaluate(() => ((globalThis as unknown as Dom).document.activeElement?.textContent ?? '').trim());
const focusedHtml = (page: Page) => page.evaluate(() => (globalThis as unknown as Dom).document.activeElement?.outerHTML.slice(0, 80));
const focusOnPage = (page: Page) => page.evaluate(() => (globalThis as unknown as Dom).document.activeElement !== (globalThis as unknown as Dom).document.body);

test('menu partagé : clavier seul (ouvrir, flèches, Début, Fin, Échap, Tab, Maj+Tab), clic sur une entrée, focus rendu', async () => {
  const s = sandbox();
  const { app, page } = await setup(s, 'Projet menus');
  const more = page.getByRole('button', { name: 'Créer un autre type d’élément' });
  await expect(more).toHaveAttribute('aria-haspopup', 'menu');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(more).not.toHaveAttribute('aria-controls');

  // Entrée ouvre et place le focus sur la première entrée ; la liste est reliée au bouton.
  await tabUntilFocused(page, more);
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  const controls = await more.getAttribute('aria-controls');
  expect(controls).toBeTruthy();
  expect(await menu.getAttribute('id')).toBe(controls);
  const items = menu.getByRole('menuitem');
  const n = await items.count();
  expect(n).toBeGreaterThan(2);
  await expect(items.first()).toBeFocused();

  // Flèches, circulaire ; Fin et Début vont aux extrémités.
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(items.nth(n - 1)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.nth(n - 1)).toBeFocused();

  // Échap ferme le menu seul et rend le focus au bouton ; la flèche bas le rouvre.
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(more).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu).toBeVisible();
  await expect(items.first()).toBeFocused();

  // Tab ferme et le focus suit l'ordre naturel : il quitte le bouton vers ce qui le suit, pas vers la page.
  await page.keyboard.press('Tab');
  await expect(menu).toBeHidden();
  await expect(more).not.toBeFocused();
  expect(await focusOnPage(page)).toBe(true);
  const afterTab = await focusedHtml(page);
  // Maj+Tab depuis la liste : le focus passe à ce qui précède le bouton, le menu se ferme.
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(menu).toBeHidden();
  await expect(more).not.toBeFocused();
  const afterShiftTab = await focusedHtml(page);
  expect(afterShiftTab).not.toBe(afterTab);
  await page.keyboard.press('Tab');
  await expect(more).toBeFocused(); // ce qui précède le bouton est bien adjacent dans l'ordre : Tab y revient

  // Clic sur une entrée : la liste n'est pas fermée avant le clic ; la fenêtre ouverte rend le focus au bouton à sa fermeture.
  await more.click();
  const choice = await items.nth(1).textContent();
  await items.nth(1).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.textContent()).toContain((choice ?? '').trim().slice(0, 4));
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(more).toBeFocused();

  // Clic ailleurs : ferme, et le focus ne reste pas sur la page.
  await more.click();
  await expect(menu).toBeVisible();
  await page.getByRole('heading', { name: /Projet menus/ }).click();
  await expect(menu).toBeHidden();
  await expect.poll(() => focusedText(page)).not.toBe('');
  await app.close();
});
