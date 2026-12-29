/** D-686, dans l'application assemblée : dans le Studio, les cases des statuts se déplacent à la souris et les flèches se tirent. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

const milieu = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function glisser(page: Page, de: { x: number; y: number }, vers: { x: number; y: number }, avantDeLacher?: () => Promise<void>) {
  await page.mouse.move(de.x, de.y);
  await page.mouse.down();
  await page.mouse.move((de.x + vers.x) / 2, (de.y + vers.y) / 2, { steps: 4 });
  await page.mouse.move(vers.x, vers.y, { steps: 4 });
  await avantDeLacher?.();
  await page.mouse.up();
}
const place = (l: Locator) =>
  l.evaluate((el) => [
    Number.parseInt((el as unknown as { style: { left: string; top: string } }).style.left, 10),
    Number.parseInt((el as unknown as { style: { left: string; top: string } }).style.top, 10),
  ]);

test('D-686 : le parcours des statuts se dessine à la souris', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Dessin');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Dessin'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Dessin');
  await rubrique(page, 'Méthodes');
  await page
    .getByRole('button', { name: /^Copier «\sMéthode simple\s» v/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Suivi dessiné');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Statuts' }).click();
  await page.getByLabel('Nouveaux statuts').fill('Contrôle');
  await page.getByLabel('Modèle de départ').selectOption({ label: 'Double contrôle : préparé puis contrôlé par une autre personne' });
  await page.getByRole('button', { name: 'Ajouter ces statuts' }).click();
  const dessin = page.getByTestId('workflow-drawing');
  await expect(dessin.locator('[data-state]')).toHaveCount(5);
  await dessin.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(page, 'd686-01-avant');

  // Une case se glisse ; un simple clic la choisit toujours.
  const case1 = dessin.locator('[data-state="a_controler"]');
  const ranger = page.getByRole('button', { name: 'Ranger automatiquement' });
  await expect(ranger).toHaveCount(0);
  const [x0, y0] = await place(case1);
  const m = await milieu(case1);
  await glisser(page, m, { x: m.x + 60, y: m.y + 130 }, () => shot(page, 'd686-02-pendant'));
  const [x1, y1] = await place(case1);
  expect([Math.abs(x1! - x0! - 60) <= 10, Math.abs(y1! - y0! - 130) <= 10]).toEqual([true, true]);
  await expect(ranger).toBeVisible();
  await expect(page.getByTestId('workflow-from')).toHaveCount(0);
  await case1.click();
  await expect(page.getByTestId('workflow-from')).toContainText('Depuis');
  await case1.click();

  // Échap rend la case à sa place ; Alt et une flèche la déplacent au clavier ; « Annuler » défait un déplacement.
  const n = await milieu(case1);
  await glisser(page, n, { x: n.x + 100, y: n.y }, () => page.keyboard.press('Escape'));
  expect(await place(case1)).toEqual([x1, y1]);
  await case1.focus();
  await page.keyboard.press('Alt+ArrowDown');
  expect(await place(case1)).toEqual([x1, y1! + 10]);
  await expect(page.locator('.parcours-said')).toContainText('« À contrôler » déplacé');
  await page
    .getByRole('button', { name: /^Annuler la dernière modification|^Annuler$/ })
    .first()
    .click();
  expect(await place(case1)).toEqual([x1, y1]);

  // Une flèche tirée ajoute un passage ; une seconde fois, elle ouvre celui qui existe.
  const cible = dessin.locator('[data-state="controle"]');
  const passage = dessin.locator('[data-passage="a_preparer>controle"]');
  await expect(passage).toHaveCount(0);
  await glisser(page, await milieu(dessin.locator('[data-grip="a_preparer"]')), await milieu(cible), async () => {
    await expect(cible).toHaveAttribute('data-over', 'true');
    await shot(page, 'd686-03-fleche-tiree');
  });
  await expect(passage).toBeVisible();
  await expect(page.locator('.parcours-said')).toContainText('Passage ajouté : À préparer → Contrôlé');
  await dessin.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(page, 'd686-04-fleche-ajoutee');
  await glisser(page, await milieu(dessin.locator('[data-grip="a_preparer"]')), await milieu(cible));
  await expect(page.locator('.parcours-said')).toContainText('existe déjà');

  // Juste après une flèche tirée, le clavier choisit la case du premier coup.
  await case1.focus();
  await page.keyboard.press('Enter');
  await expect(case1).toHaveAttribute('aria-pressed', 'true');

  // Statuts libres : le parcours se dessine d'un geste.
  await page.locator('#studio-workflows-0').click();
  await page.getByRole('button', { name: 'Dessiner le parcours' }).click();
  await expect(dessin.locator('[data-grip]').first()).toBeVisible();
  await dessin.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(page, 'd686-05-libres-dessines');

  // La place reste après l'enregistrement et la publication, sur la page de la version.
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();
  const publiee = page.locator('[data-testid="workflow-drawing"] [data-state="a_controler"]');
  await expect(publiee).toBeVisible();
  expect(await place(publiee)).toEqual([x1, y1]);
  await expect(page.locator('[data-grip]')).toHaveCount(0);
  await publiee.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(page, 'd686-06-version-publiee');
  await app.close();
});
