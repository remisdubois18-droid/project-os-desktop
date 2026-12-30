/**
 * D-1185 à D-1189 : écrans allégés, vus comme les voit une personne (menu de départ, rien n'est déplié d'office). Scénario : créer un
 * espace, un premier projet, une action, puis parcourir sa fiche, les risques et la fiche du projet.
 */
import { expect, test } from '@playwright/test';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

test('un projet simple ne montre que ce qui sert ; le reste est à un clic', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false, menuDeDepart: true });
  try {
    await fenetre(app, 1366, 768, 1);
    await page.getByLabel('Nom de l’Espace de travail').fill('Bureau');
    await page.getByLabel('Votre nom').fill('Agnès Dupont');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau');
    await page.getByRole('button', { name: /premier projet/ }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByText('Autre projet', { exact: true }).first().click();
    await dlg.getByRole('button', { name: 'Continuer' }).click();
    await dlg.getByLabel('Nom du projet').fill('Déménagement');
    await dlg.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(dlg).toHaveCount(0);
    const menu = page.getByRole('navigation', { name: 'Menu du projet' });
    await expect(menu).toBeVisible();

    // D-1185 : dans « Planning », une rubrique et « Voir N de plus » ; le choix reste après un retour.
    await menu.locator('[data-espace="planning"]').click();
    const plus = menu.getByTestId('project-menu-more');
    const total = (JSON.parse((await menu.locator('[data-espace="planning"]').getAttribute('data-rubriques'))!) as unknown[]).length;
    const montrees = menu.locator('.project-space-tab');
    const avant = await montrees.count();
    expect(avant).toBeLessThan(total);
    await expect(plus).toHaveText(`Voir ${total - avant} de plus`);
    await expect(plus).toHaveAttribute('title', /Dépendances/);
    await plus.click();
    await expect(montrees).toHaveCount(total);
    await menu.locator('[data-espace="taches"]').click();
    await menu.locator('[data-espace="planning"]').click();
    await expect(montrees).toHaveCount(total);
    await plus.click();
    await expect(montrees).toHaveCount(avant);
    // La rubrique rangée qu'on ouvre se montre, la corbeille reste en bas du menu.
    await menu.locator('[data-espace="fiche"]').click();
    await expect(menu.getByTestId('project-menu-trash')).toBeVisible();

    // D-1188 : la fiche du projet garde ses réglages rares sous un repli ; le lien d'en haut y mène.
    const regles = page.getByTestId('sheet-more');
    await expect(regles).not.toHaveAttribute('open', '');
    await expect(page.getByRole('heading', { name: 'Version de la méthode' })).toBeHidden();
    await page.getByRole('navigation', { name: 'Aller plus bas dans la fiche' }).getByRole('button', { name: 'Version de la méthode' }).click();
    await expect(page.getByRole('heading', { name: 'Version de la méthode' })).toBeInViewport();

    // D-1187 : les parties vides du RAID tiennent sur leur titre et leur bouton ; la page tient dans la fenêtre.
    await ongletProjet(page, 'RAID', { exact: true });
    const problemes = page.locator('[data-raid-section="problems"]');
    await expect(problemes.getByRole('heading')).toContainText('(0)');
    await expect(problemes.getByRole('table')).toHaveCount(0);
    await expect(page.locator('[data-raid-section="actions"]')).toBeInViewport();

    // D-1186 : la fiche d'une action vide tient en peu de place ; une partie remplie s'ouvre d'elle-même.
    const projet = (await appelPont<{ id: string }[]>(page, 'projects.list'))[0]!;
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Réserver le camion', fields: {} });
    await page.getByRole('button', { name: /Réserver le camion — ouvrir la fiche/ }).click();
    const fiche = page.getByRole('dialog');
    const listes = fiche.locator('[data-testid="checklist-block"] details.section-fold');
    await expect(listes).not.toHaveAttribute('open', '');
    await expect(fiche.locator('details.section-fold[open]')).toHaveCount(0);
    // Tout le contenu d'une fiche vide tient en deux fenêtres (près de trois avant).
    const hauteur = await fiche.locator('.modal-body, .editor').first().evaluate((e) => e.scrollHeight / window.innerHeight);
    expect(hauteur).toBeLessThan(2);
    await listes.locator('summary').click();
    await expect(fiche.getByLabel('Nouvelle case')).toBeVisible();
  } finally {
    await app.close();
  }
});
