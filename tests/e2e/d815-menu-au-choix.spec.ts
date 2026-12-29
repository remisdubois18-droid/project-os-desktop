/**
 * D-815 — la personne choisit son menu de gauche dans Paramètres › Apparence, dans l'application assemblée : liste courte, groupes à ouvrir, deux
 * colonnes. Hors du menu complet, « Enregistrements », « Suivi des changements » et « Suivi des livrables » s'ouvrent depuis leur jumelle.
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { choisirPresentation } from './helpers/presentation';

const menu = (page: Page) => page.locator('[data-space-menu="portefeuille"]');
const entree = (page: Page, nom: string) => menu(page).getByRole('button', { name: nom, exact: true });

test('menu : groupes à ouvrir au départ (D-885), puis complet, liste courte, groupes à ouvrir et deux colonnes', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await launch(s, { menuDeDepart: true });
  try {
    await page.locator('#ws-remember').check();
    await creerMesProjets(page);
    for (const name of ['Paie', 'Archives', 'Déménagement', 'Support', 'Nouveau site']) await appelPont(page, 'projects.create', { name, methodKey: 'builtin.phases', fields: {} });
    await page.reload();

    // Sans choix : les groupes, un seul ouvert.
    await partie(page, 'Portefeuille');
    await expect(page.locator('.layout')).toHaveAttribute('data-menu-style', 'groups');
    await expect(menu(page).locator('.sidebar-group-toggle[aria-expanded="true"]')).toHaveCount(1);
    await shot(page, 'd885-01-menu-de-depart');

    await choisirPresentation(page, 'Menu de gauche', 'Complet');
    await partie(page, 'Portefeuille');
    await expect(entree(page, 'Enregistrements')).toBeVisible();
    await ouvrirProjet(page, 'Paie', { exact: true });
    await ongletProjet(page, 'Suivi des changements');
    await expect(rubriqueProjet(page, 'Changements', { exact: true })).toBeVisible();
    await expect(page.locator('.twin-choice')).toHaveCount(0);

    // Liste courte : pas de nom de projet, tout tient dans la hauteur.
    await choisirPresentation(page, 'Menu de gauche', 'Liste courte');
    await partie(page, 'Portefeuille');
    await expect(menu(page).locator('.nav-sub')).toHaveCount(0);
    await expect(entree(page, 'Enregistrements')).toHaveCount(0);
    expect(await menu(page).evaluate((e) => (e as unknown as { scrollHeight: number; clientHeight: number }).scrollHeight - (e as unknown as { clientHeight: number }).clientHeight)).toBeLessThanOrEqual(1);
    await lisibleClairEtSombre(page, 'Menu, liste courte');
    await shot(page, 'd815-01-liste-courte');

    // Réunions et enregistrements : une rubrique, deux affichages.
    await entree(page, 'Réunions').click();
    const reunies = page.getByRole('group', { name: 'Rubriques réunies' });
    await reunies.getByRole('button', { name: 'Enregistrements' }).click();
    await expect(page.getByRole('heading', { name: 'Enregistrements', level: 1 })).toBeVisible();
    await expect(entree(page, 'Réunions')).toHaveAttribute('aria-current', 'page');
    await expect(reunies.getByRole('button', { name: 'Enregistrements' })).toBeFocused();
    await shot(page, 'd815-02-reunions-enregistrements');

    // Changements et livrables d'un projet : une rubrique chacun, les deux affichages gardés.
    await partie(page, 'Ma journée');
    await ouvrirProjet(page, 'Paie', { exact: true });
    for (const [nom, premier] of [['Changements', 'À décider et effets'], ['Livrables', 'À valider et à produire']] as const) {
      await ongletProjet(page, nom, { exact: true });
      const choix = page.getByRole('group', { name: `Affichage de « ${nom} »` });
      await expect(choix.getByRole('button', { name: premier })).toHaveAttribute('aria-pressed', 'true');
      await shot(page, `d815-03-${nom.toLowerCase()}`);
      await choix.getByRole('button', { name: 'Liste complète' }).click();
      await expect(page.locator('[data-project-panel^="view:"]')).toBeVisible();
      await expect(rubriqueProjet(page, nom, { exact: true })).toHaveAttribute('aria-current', 'page');
      await expect(page.getByTestId('project-tab-title')).toHaveText(nom);
    }
    await expect(rubriqueProjet(page, 'Suivi des', {})).toHaveCount(0);

    // Groupes à ouvrir : un seul à la fois, celui de la rubrique affichée au départ.
    await choisirPresentation(page, 'Menu de gauche', 'Groupes à ouvrir');
    await partie(page, 'Portefeuille');
    const groupe = (nom: string) => menu(page).locator('.sidebar-group-toggle').filter({ hasText: nom });
    // On revient aux réunions, dont le groupe n'a qu'une rubrique : les autres sont fermés.
    await expect(groupe('Projets')).toHaveAttribute('aria-expanded', 'false');
    await groupe('Projets').click();
    await rubriqueDirecte(page, 'Vue d’ensemble');
    await expect(groupe('Projets')).toHaveAttribute('aria-expanded', 'true');
    await expect(menu(page).locator('.nav-sub:not(.nav-sub-more)')).toHaveCount(3);
    await lisibleClairEtSombre(page, 'Menu, groupes à ouvrir');
    await shot(page, 'd815-04-groupes');
    await menu(page).getByRole('button', { name: /^Voir les \d+ autres$/ }).click();
    expect(await menu(page).locator('.nav-sub').count()).toBeGreaterThan(3);
    await expect(menu(page).locator('.nav-sub').nth(3)).toBeFocused();
    await groupe('Suivi commun').click();
    await expect(groupe('Projets')).toHaveAttribute('aria-current', 'true');
    await expect(groupe('Projets')).toHaveAttribute('aria-expanded', 'false');
    await entree(page, 'Risques et problèmes').click();
    await expect(entree(page, 'Risques et problèmes')).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: 'Aide', exact: true }).click();
    await expect(groupe('Suivi commun')).toHaveAttribute('aria-expanded', 'true');

    // Deux colonnes, retrouvées après un nouveau lancement.
    await partie(page, 'Paramètres');
    await expect(page.locator('.sidebar-group-toggle').filter({ hasText: 'Application' })).toHaveAttribute('aria-expanded', 'true');
    await choisirPresentation(page, 'Menu de gauche', 'Deux colonnes');
    await app.close();
    ({ app, page } = await launch(s, { menuDeDepart: true }));
    await partie(page, 'Portefeuille');
    await expect(page.locator('.layout')).toHaveAttribute('data-menu-style', 'columns');
    const bande = (await page.locator('.space-tab[data-space="portefeuille"]').boundingBox())!;
    const liste = (await entree(page, 'Vue d’ensemble').boundingBox())!;
    expect(bande.x + bande.width).toBeLessThanOrEqual(liste.x);
    const [rappels, projet] = [(await page.locator('.reminders-button').boundingBox())!, (await page.locator('.space-tab[data-space="projet"]').boundingBox())!];
    expect([rappels.x, rappels.width]).toEqual([projet.x, projet.width]);
    // Toutes les rubriques se voient sans défiler, de la plus petite hauteur admise à celle de départ ; les noms des projets quand la place y est.
    for (const [hauteur, noms] of [[700, 0], [775, 0], [830, 3]] as const) {
      await app.evaluate(({ BrowserWindow }, h) => BrowserWindow.getAllWindows()[0]!.setContentSize(1264, h), hauteur);
      await expect.poll(() => page.evaluate('innerHeight')).toBe(hauteur);
      await expect(menu(page).locator('.nav-sub:not(.nav-sub-more):visible')).toHaveCount(noms);
      await expect(entree(page, 'Réunions')).toBeInViewport({ ratio: 1 });
    }
    await lisibleClairEtSombre(page, 'Menu, deux colonnes');
    await shot(page, 'd815-05-deux-colonnes');
    await page.getByRole('button', { name: /^Rappels/ }).first().click();
    await shot(page, 'd815-06-deux-colonnes-rappels');
    await page.keyboard.press('Escape');
    await rubrique(page, 'Réunions');
    await partie(page, 'Ma journée');
    await ouvrirProjet(page, 'Paie', { exact: true });
    await shot(page, 'd815-07-deux-colonnes-projet');
  } finally {
    await app.close();
  }
});

const rubriqueDirecte = async (page: Page, nom: string) => {
  await entree(page, nom).click();
  await expect(entree(page, nom)).toHaveAttribute('aria-current', 'page');
};
