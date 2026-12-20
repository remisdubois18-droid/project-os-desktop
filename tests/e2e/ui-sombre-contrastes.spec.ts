/**
 * UI-SOMBRE — thème sombre dans l'application réelle (Electron) : le choix du poste s'applique (clair, sombre, comme le système),
 * est gardé à la réouverture, et le contraste (WCAG AA, instrument `sm29-releves.ts`) est relevé écran par écran dans les deux
 * thèmes. Le choix est posé comme le fait le panneau : par `shell/theme.ts` (stockage local du poste).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, optionsCreation } from './app';
import { deplierGroupes, partie, type Partie } from './helpers/espaces';
import { releveContraste } from './helpers/sm29-releves';

const KEY = 'projectos.ui.theme';
const theme = (page: Page) => page.evaluate(`document.documentElement.getAttribute('data-theme')`) as Promise<string>;
const fond = (page: Page) => page.evaluate(`getComputedStyle(document.body).backgroundColor`) as Promise<string>;

async function choisir(page: Page, valeur: string) {
  await page.evaluate(`localStorage.setItem('${KEY}', '${valeur}')`);
  await page.reload();
  await expect(page.locator('#root')).not.toBeEmpty();
}

test('trois choix de thème, gardés par poste, contrastes AA écran par écran', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  page.on('dialog', (d) => void d.accept());
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));

  // Sans choix enregistré : « Clair », comme avant.
  expect(await theme(page)).toBe('light');
  const fondClair = await fond(page);

  const verifier = async (ecran: string) => {
    const c = await releveContraste(page);
    console.log(`RELEVE | ${await theme(page)} | ${ecran} | contraste : ${c.sous} sous le seuil sur ${c.total}`);
    expect(c.total, `${ecran} : texte relevé`).toBeGreaterThan(0);
    expect(c.pires, `${ecran} : texte sous le contraste AA`).toEqual([]);
  };

  // Accueil, dans les deux thèmes.
  await verifier('accueil');
  await choisir(page, 'sombre');
  expect(await theme(page)).toBe('dark');
  expect(await fond(page), 'le fond change vraiment').not.toBe(fondClair);
  await verifier('accueil');

  // « Comme le système » suit la préférence du système, y compris en direct.
  await choisir(page, 'systeme');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => theme(page)).toBe('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => theme(page)).toBe('light');
  await choisir(page, 'sombre');
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await theme(page), '« Sombre » ignore le système').toBe('dark');

  // Espace, puis chaque rubrique du menu dans chaque thème.
  await page.getByLabel('Nom de l’espace').fill('Sombre');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Sombre'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Sombre');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  // D-348 : les rubriques de chaque partie (la partie « Projet » est éprouvée par les écrans du projet).
  const rubriques: { p: Partie; nom: string }[] = [];
  for (const p of ['Ma journée', 'Portefeuille', 'Studio', 'Paramètres'] as const) {
    await partie(page, p);
    await deplierGroupes(page); // « Avancé » replié (audit du 18/12/2026, C3)
    for (const t of await nav.locator('[data-space-menu] .nav-item .nav-label, .sidebar-bottom .nav-item .nav-label').allInnerTexts()) if (t.trim()) rubriques.push({ p, nom: t.trim() });
  }
  expect(rubriques.length, 'le menu a des rubriques').toBeGreaterThan(3);

  for (const mode of ['sombre', 'clair'] as const) {
    await page.evaluate(`localStorage.setItem('${KEY}', '${mode}')`);
    await page.reload();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Sombre', { timeout: 30_000 });
    for (const { p, nom } of rubriques) {
      await partie(page, p);
      await deplierGroupes(page);
      await nav.locator('[data-space-menu] .nav-item, .sidebar-bottom .nav-item').filter({ hasText: nom }).first().click();
      await expect(page.locator('main, .page').first()).toBeVisible();
      await verifier(`rubrique « ${nom} »`);
    }
  }
  expect(erreurs).toEqual([]);
  await app.close();

  // Gardé par poste : le même poste (profil) rouvre avec le choix.
  const { app: app2, page: page2 } = await launch(s, { depliages: false });
  await page2.evaluate(`localStorage.setItem('${KEY}', 'sombre')`);
  await app2.close();
  const { app: app3, page: page3 } = await launch(s, { depliages: false });
  expect(await theme(page3)).toBe('dark');
  await app3.close();
});
