/**
 * D-1415 à D-1418, dans l'application assemblée : les points des fonctions nouvelles, « Toutes les fonctions », les gestes de la page dans la
 * recherche, le favori d'un projet et les lignes serrées.
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { espaceProjet, ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { choisirPresentation } from './helpers/presentation';

const chercher = async (page: Page, mots: string) => {
  await page.keyboard.press('Control+k');
  const fenetre = page.getByRole('dialog', { name: 'Rechercher ou demander' });
  await fenetre.getByRole('combobox', { name: 'Rechercher ou demander' }).fill(mots);
  return fenetre;
};

test('trouver une fonction, la garder en favori, serrer les listes', async () => {
  test.setTimeout(180_000);
  const { app, page } = await launch(sandbox());
  try {
    await page.locator('#ws-remember').check();
    await creerMesProjets(page);
    const creer = (name: string) => appelPont<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple', fields: {} });
    const { id: projectId } = await creer('Refonte intranet');
    await creer('Ranger les archives');
    for (const title of ['Cadrer', 'Rédiger', 'Relire']) await appelPont(page, 'items.create', { projectId, typeKey: 'action', title, fields: {} });

    // Un espace neuf ne signale rien ; un poste qui a déjà servi avant ces versions, oui.
    await page.reload();
    await rubrique(page, 'Apparence');
    await expect(page.locator('.new-dot')).toHaveCount(0);
    await page.evaluate(() => localStorage.setItem('projectos.ui.new', JSON.stringify({ base: '0.10.10', seen: [] })));
    await page.reload();
    await partie(page, 'Portefeuille');
    await ouvrirProjet(page, 'Refonte intranet');
    const menu = page.getByRole('navigation', { name: 'Menu du projet' });
    const points = menu.locator('.new-dot');
    await expect(points.first()).toBeVisible();
    await expect(points.first()).toHaveAttribute('title', /^Nouveau : /);
    const planning = espaceProjet(page, 'Planning');
    await expect(planning.locator('.new-dot')).toBeVisible();
    await ongletProjet(page, 'Planning', { exact: true });
    await expect(rubriqueProjet(page, 'Planning', { exact: true }).locator('.new-dot')).toHaveCount(0);

    // La recherche propose le geste de la page, et appuie sur le vrai bouton.
    await ongletProjet(page, 'Actions', { exact: true });
    const recherche = await chercher(page, 'exporter');
    const geste = recherche.getByRole('option').filter({ hasText: 'Sur cette page' }).first();
    await expect(geste).toContainText('Exporter…');
    await geste.click();
    await expect(recherche).toBeHidden();
    const exporter = page.getByRole('dialog', { name: /^Exporter/ });
    await expect(exporter).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(exporter).toBeHidden();

    // L'étoile garde la rubrique de ce projet ; le favori y ramène depuis une autre partie.
    const etoile = menu.getByRole('button', { name: 'Rubrique favorite' });
    await etoile.click();
    await expect(etoile).toHaveAttribute('aria-pressed', 'true');
    await partie(page, 'Paramètres');
    const favori = page.locator('[data-menu-favorites]').getByRole('button', { name: /Actions.*Refonte intranet/ });
    await expect(favori).toBeVisible();
    await favori.click();
    await expect(page.getByRole('link', { name: 'Cadrer' }).or(page.getByRole('button', { name: 'Cadrer' })).first()).toBeVisible();

    // Lignes serrées : plus basses, encore assez hautes pour cliquer, lisibles dans les deux thèmes.
    const ligne = page.locator('.view-list .table tbody tr').filter({ hasText: 'Cadrer' });
    const normale = (await ligne.boundingBox())!.height;
    // Ouvrir « Import » éteint son point ; la case d'« Apparence » éteint tous les autres.
    await partie(page, 'Paramètres');
    const reglages = page.locator('[data-space-menu]');
    const imports = reglages.getByRole('button', { name: /^Import/ });
    await expect(imports.locator('.new-dot')).toBeVisible();
    await imports.click();
    await expect(imports.locator('.new-dot')).toHaveCount(0);
    await reglages.getByRole('button', { name: /^Apparence/ }).click();
    await page.getByRole('checkbox', { name: /^Les signaler d’un point/ }).uncheck();
    await expect(page.locator('.new-dot')).toHaveCount(0);
    await choisirPresentation(page, 'Lignes des listes', 'Serrées');
    await partie(page, 'Paramètres');
    await favori.click();
    await expect(ligne).toBeVisible();
    const serree = (await ligne.boundingBox())!.height;
    expect(serree).toBeLessThan(normale - 8);
    expect(serree).toBeGreaterThanOrEqual(24);
    await lisibleClairEtSombre(page, 'Liste, lignes serrées');

    // Toutes les fonctions : cherchées, puis ouvertes dans le projet choisi.
    await page.getByRole('button', { name: 'Aide', exact: true }).click();
    await page.getByRole('tab', { name: 'Toutes les fonctions' }).click();
    await lisibleClairEtSombre(page, 'Aide, toutes les fonctions');
    await page.getByLabel('Ouvrir les fonctions d’un projet dans').selectOption({ label: 'Ranger les archives' });
    await page.getByLabel('Rechercher une fonction').fill('kanban');
    await page.getByTestId('help-fonctions').getByRole('button', { name: /Kanban/ }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: /Ranger les archives/ })).toBeVisible();
    await expect(rubriqueProjet(page, 'Kanban', { exact: true })).toHaveAttribute('aria-current', 'page');

    // Projet archivé : son favori quitte le menu, « Mes favoris » le montre à part et permet de le retirer.
    const { project } = await appelPont<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
    const { rev } = await appelPont<{ rev: number }>(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Terminé' });
    await appelPont(page, 'projects.archive', { id: projectId, rev });
    await partie(page, 'Paramètres');
    await expect(page.locator('[data-menu-favorites]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Choisir mes favoris' }).click();
    const favoris = page.getByRole('dialog', { name: 'Mes favoris' });
    const cache = favoris.locator('[data-favorites-hidden]').getByRole('checkbox', { name: 'Refonte intranet' });
    await expect(cache).toBeChecked();
    await cache.click();
    await expect(cache).toHaveCount(0);
    await favoris.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(favoris).toBeHidden();
  } finally {
    await app.close();
  }
});
