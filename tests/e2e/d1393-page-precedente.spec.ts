/**
 * D-1393 (UC-16), dans la vraie application : revenir à la page précédente, d'une rubrique, d'un projet ou d'une partie à l'autre, à la souris et au
 * clavier ; la garde d'une saisie tient ; une fiche ouverte depuis « Toutes les tâches » ne laisse pas de pas ; Alt + flèche garde son sens ailleurs.
 */
import { expect, test, type Page } from '@playwright/test';
import { sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';
import { cocher } from './helpers/cocher';

const retour = (page: Page) => page.getByRole('button', { name: 'Page précédente' });
const suite = (page: Page) => page.getByRole('button', { name: 'Page suivante' });
const ouverte = (page: Page) => page.getByRole('navigation', { name: 'Menu du projet', includeHidden: true }).locator('[aria-current="page"]');
/** Boutons de côté de la souris : Playwright n'en a pas, Chromium oui. */
const cote = (page: Page, button: 3 | 4) => page.locator('main').evaluate((el, b) => el.dispatchEvent(new (el.ownerDocument.defaultView as unknown as { MouseEvent: new (t: string, o: object) => Event }).MouseEvent('mouseup', { bubbles: true, cancelable: true, button: b })), button);

test('page précédente et page suivante, à la souris et au clavier', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Brancher le réseau', fields: { echeance: '2027-03-12' } });
  await api(page, 'projects.create', { name: 'Déménagement', code: 'DM', methodKey: 'builtin.simple', fields: {} });
  const h1 = page.locator('.project-heading h1');

  await test.step('d’une rubrique à l’autre dans un projet', async () => {
    await ongletProjet(page, 'Actions', { exact: true });
    await ongletProjet(page, 'Kanban', { exact: true });
    await expect(suite(page)).toHaveAttribute('aria-disabled', 'true');
    await retour(page).click();
    await expect(ouverte(page)).toHaveAttribute('data-rubrique', 'Actions');
    await suite(page).click();
    await expect(ouverte(page)).toHaveAttribute('data-rubrique', 'Kanban');
    // Au bout du chemin, le clavier reste sur la flèche.
    await expect(suite(page)).toBeFocused();
    await lisibleClairEtSombre(page, 'flèches de la page précédente');
  });
  await test.step('d’un projet et d’une partie à l’autre, à la même rubrique', async () => {
    await ouvrirProjet(page, 'Déménagement');
    await expect(h1).toContainText('Déménagement');
    await partie(page, 'Ma journée');
    await expect(h1).toHaveCount(0);
    await page.locator('body').press('Alt+ArrowLeft');
    await expect(h1).toContainText('Déménagement');
    // « Ma journée », d'où l'on a ouvert le second projet, est une page aussi.
    await expect(async () => {
      await page.locator('body').press('Alt+ArrowLeft');
      await expect(h1).toContainText('Chantier', { timeout: 1_000 });
    }).toPass();
    await expect(ouverte(page)).toHaveAttribute('data-rubrique', 'Kanban');
    await cote(page, 4);
    await expect(h1).toHaveCount(0);
    await cote(page, 3);
    await expect(h1).toContainText('Chantier');
  });
  await test.step('Alt + flèche déplace toujours une carte, et reste au champ où l’on écrit', async () => {
    const carte = page.locator('.kanban-card', { hasText: 'Brancher le réseau' });
    await carte.locator('.kanban-card-open').focus();
    await page.keyboard.press('Alt+ArrowLeft');
    await expect(h1).toContainText('Chantier');
    await expect(ouverte(page)).toHaveAttribute('data-rubrique', 'Kanban');
    await carte.locator('.kanban-card-open').click();
    await page.getByRole('dialog').locator('#item-title').press('Alt+ArrowLeft');
    await cote(page, 3);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(ouverte(page)).toHaveAttribute('data-rubrique', 'Kanban');
  });
  await test.step('une fiche ouverte depuis « Toutes les tâches » ne laisse pas de pas', async () => {
    await rubrique(page, 'Toutes les tâches');
    await ouvrirProjet(page, 'Chantier');
    // La partie se rouvre là où on l'a laissée : un seul pas.
    await partie(page, 'Portefeuille');
    await expect(page.locator('main h1')).toContainText('Toutes les tâches');
    await cocher(page.locator('main').getByRole('radio', { name: 'Liste' }));
    await page.locator('main').getByRole('button', { name: 'Brancher le réseau' }).click();
    await expect(page.getByRole('dialog').locator('#item-title')).toHaveValue('Brancher le réseau');
    await page.keyboard.press('Escape');
    await expect(page.locator('main h1')).toContainText('Toutes les tâches');
    await retour(page).click();
    await expect(h1).toContainText('Chantier');
    await expect(ouverte(page)).toHaveAttribute('data-rubrique', 'Kanban');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await suite(page).click();
    await expect(page.locator('main h1')).toContainText('Toutes les tâches');
  });
  await test.step('une saisie en cours n’est pas perdue : la garde demande d’abord', async () => {
    await ouvrirProjet(page, 'Chantier');
    await ongletProjet(page, 'Fiche projet');
    const nom = page.locator('main').getByLabel('Nom du projet');
    await nom.fill(''); // seule une saisie à corriger reste à enregistrer (D-1513)
    await retour(page).click();
    const garde = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
    await garde.getByRole('button', { name: 'Continuer la saisie' }).click();
    await expect(nom).toHaveValue('');
    await retour(page).click();
    await garde.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
    await expect(nom).toHaveCount(0);
  });
  await app.close();
});
