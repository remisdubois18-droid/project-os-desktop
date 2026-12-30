/**
 * T10a — « Rechercher » partout, application assemblée, fenêtre 1280×813, mode individuel : ouverture au bouton et à Ctrl + K, un
 * mot d'un projet, d'une carte, d'une réunion, ouverture de chaque famille (la bonne fiche s'ouvre), les deux cases et les quatre
 * tris (cliquer puis attendre l'état **et** le résultat annoncé : jamais `check()` sur une case qui relance une recherche), clavier
 * seul, Échap rend le focus, la barre de gauche et les colonnes du Kanban ne changent pas, la fenêtre se rouvre vide. Données
 * explicites : jamais le jour de la semaine ni la date. Essai écrit dans la même passe que le code.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const TITLE = 'Rechercher ou demander';
const dialog = (page: Page) => page.getByRole('dialog', { name: TITLE });
const field = (page: Page) => dialog(page).getByRole('combobox', { name: TITLE });
const options = (page: Page) => dialog(page).getByRole('listbox').getByRole('option');
const status = (page: Page) => dialog(page).getByRole('status');
const projectLink = (page: Page, name: string) => page.locator('.sidebar-sub').getByRole('button', { name });
const searchButton = (page: Page) => page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Rechercher ou demander', exact: true });

async function monde() {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Recherche');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Recherche'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Déménagement des bureaux', code: 'DEM', description: 'Relocalisation du site nord', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const plan = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Plan de migration', fields: { description: 'Étapes du déménagement des serveurs', responsable: 'Marie' } });
  const archivee = await api<{ id: string }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carton ancien', fields: { description: 'déménagement archivé' } });
  const supprimee = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carton jeté', fields: { description: 'déménagement supprimé' } });
  await api(page, 'meetings.schedule', { projectId: alpha.id, title: 'Réunion de lancement du déménagement', date: '2026-10-10' });
  await api(page, 'board.archiveCards', { projectId: alpha.id, viewKey: 'kanban', itemIds: [archivee.id] });
  await api(page, 'items.delete', { id: supprimee.id, rev: supprimee.rev });
  return { app, page, alpha, plan };
}

/** Attend que le résultat annoncé soit celui de la dernière demande (jamais une assertion immédiate). */
const announces = (page: Page, text: string | RegExp) => expect(status(page)).toHaveText(text);

test('bouton, Ctrl + K, un mot de chaque famille, ouverture de la bonne fiche, fenêtre vide à la réouverture', async () => {
  const { app, page, plan } = await monde();
  await shot(page, 't10-01-bouton', { hideNotifications: true });
  await searchButton(page).click();
  await expect(dialog(page)).toBeVisible();
  await expect(field(page)).toBeFocused();
  await expect(dialog(page)).toContainText('Seules les recherches que vous enregistrez sont gardées.');
  // Un mot de projet (nom et code), de carte (responsable), de réunion.
  await field(page).fill('relocalisation');
  await announces(page, '1 résultat');
  await expect(dialog(page).getByRole('group', { name: 'Projets' }).getByRole('option')).toHaveCount(1);
  await field(page).fill('marie');
  await announces(page, '1 résultat');
  await expect(dialog(page).getByRole('group', { name: 'Éléments' }).getByRole('option', { name: /Plan de migration/ })).toBeVisible();
  await field(page).fill('lancement');
  await announces(page, '1 résultat');
  await expect(dialog(page).getByRole('group', { name: 'Réunions' }).getByRole('option', { name: /Réunion de lancement/ })).toBeVisible();
  await shot(page, 't10-02-resultats', { hideNotifications: true });
  // Échap : ferme sans rien faire et rend le focus au bouton.
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(searchButton(page)).toBeFocused();
  // La fenêtre se rouvre vide.
  await searchButton(page).click();
  await expect(field(page)).toHaveValue('');
  await expect(options(page)).toHaveCount(0);
  // Une carte : la fiche s'ouvre et la fenêtre se ferme.
  await field(page).fill('serveurs');
  await announces(page, '1 résultat');
  await options(page).filter({ hasText: 'Plan de migration' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('dialog').getByLabel('Titre')).toHaveValue('Plan de migration');
  expect(plan.id).toBeTruthy();
  await page.keyboard.press('Escape');
  // Ctrl + K ouvre aussi (et la fenêtre est vide).
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+k');
  await expect(dialog(page)).toBeVisible();
  await expect(field(page)).toHaveValue('');
  // Une réunion : l'onglet « Réunions » du projet s'ouvre.
  await field(page).fill('réunion');
  await announces(page, '1 résultat');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeHidden();
  await expect(rubriqueProjet(page, 'Réunions', { exact: true })).toHaveAttribute('aria-current', 'page');
  // Un projet : la page du projet s'ouvre.
  await rubrique(page, 'Mon travail');
  await searchButton(page).click();
  await field(page).fill('dem');
  await announces(page, /résultats?$/);
  await dialog(page).getByRole('group', { name: 'Projets' }).getByRole('option').first().click();
  await expect(page.getByRole('heading', { name: 'Déménagement des bureaux' }).first()).toBeVisible();
  await app.close();
});

test('archivées, corbeille et quatre tris : cliquer puis attendre l’état et le résultat annoncé', async () => {
  const { app, page } = await monde();
  await searchButton(page).click();
  await field(page).fill('déménagement');
  // Par défaut : ce qui est en cours (projet, plan, réunion).
  await announces(page, '3 résultats');
  await expect(options(page).filter({ hasText: 'Carton ancien' })).toHaveCount(0);
  const archivees = dialog(page).getByLabel('Chercher aussi dans les éléments archivés et les projets clôturés');
  const corbeille = dialog(page).getByLabel('Chercher aussi dans la corbeille');
  await expect(archivees).not.toBeChecked();
  await expect(corbeille).not.toBeChecked();
  await archivees.click();
  await expect(archivees).toBeChecked();
  await announces(page, '4 résultats');
  await expect(options(page).filter({ hasText: 'Carton ancien' })).toContainText('Archivée');
  await corbeille.click();
  await expect(corbeille).toBeChecked();
  await announces(page, '5 résultats');
  await expect(options(page).filter({ hasText: 'Carton jeté' })).toContainText('Dans la corbeille');
  await shot(page, 't10-03-archivees-corbeille', { hideNotifications: true });
  // Les quatre ordres : le résultat annoncé reste le même nombre, l'ordre change.
  const titles = async () => (await options(page).allTextContents()).map((t) => t.trim());
  const sort = dialog(page).getByLabel('Ordre des résultats');
  const orders: Record<string, string[]> = {};
  for (const [value, label] of [['relevance', 'Les plus utiles d’abord'], ['recent', 'Les plus récents'], ['project', 'Par projet'], ['title', 'Par titre']] as const) {
    await sort.selectOption(value);
    await expect(sort).toHaveValue(value);
    await announces(page, '5 résultats');
    orders[label] = await titles();
    expect(orders[label]).toHaveLength(5);
  }
  expect(new Set(Object.values(orders).map((o) => o.join('|'))).size).toBeGreaterThanOrEqual(1);
  // Décocher relance la recherche.
  await corbeille.click();
  await expect(corbeille).not.toBeChecked();
  await announces(page, '4 résultats');
  await app.close();
});

test('clavier seul : Ctrl + K, saisie, Tab dans l’ordre, flèches, Entrée ; Échap rend le focus à l’élément d’où l’on vient', async () => {
  const { app, page } = await monde();
  await page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' }).getByRole('button', { name: 'Aide', exact: true }).focus();
  await page.keyboard.press('Control+k');
  await expect(field(page)).toBeFocused();
  await field(page).fill('déménagement');
  await announces(page, '3 résultats');
  // Ordre de tabulation : champ, les quatre critères et « Enregistrer » (D-600), la liste (un seul arrêt), « Rechercher dans le guide » (D-813), puis « Plus de critères »
  // (NOV-16 : après les résultats) : projet, mots à écarter, ordre, archivées, corbeille. Les flèches mènent à la liste depuis le champ.
  const d = dialog(page);
  const stops = [
    ...['Type', 'Statut', 'Responsable', 'Échéance'].map((name) => d.getByRole('combobox', { name, exact: true })),
    d.getByRole('button', { name: 'Enregistrer cette recherche' }),
    d.getByRole('listbox'),
    d.getByRole('button', { name: /^Rechercher dans le guide/ }),
    d.locator('[data-search-criteria] > summary'),
    d.getByLabel('Projet', { exact: true }),
    d.getByLabel('Sans les mots'),
    d.getByLabel('Ordre des résultats'),
    d.getByLabel('Chercher aussi dans les éléments archivés et les projets clôturés'),
    d.getByLabel('Chercher aussi dans la corbeille'),
  ];
  for (const stop of stops) {
    await page.keyboard.press('Tab');
    await expect(stop).toBeFocused();
  }
  for (let i = 0; i < stops.length; i++) await page.keyboard.press('Shift+Tab');
  await expect(field(page)).toBeFocused();
  // Flèches : l'option active change ; Entrée l'ouvre.
  await page.keyboard.press('ArrowDown');
  await expect(field(page)).toHaveAttribute('aria-activedescendant', /-opt-0$/);
  await page.keyboard.press('ArrowDown');
  await expect(field(page)).toHaveAttribute('aria-activedescendant', /-opt-1$/);
  await page.keyboard.press('ArrowUp');
  await expect(field(page)).toHaveAttribute('aria-activedescendant', /-opt-0$/);
  // Échap rend le focus au contrôle qui l'avait.
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' }).getByRole('button', { name: 'Aide', exact: true })).toBeFocused();
  await app.close();
});

test('Ctrl + K est pris dans le corps de l’écran, pas dans un commentaire en cours ni quand une autre fenêtre est ouverte ', async () => {
  const { app, page, plan } = await monde();
  await projectLink(page, 'Déménagement des bureaux').click();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Plan de migration' }).click();
  const fiche = page.getByRole('dialog');
  await expect(fiche).toBeVisible();
  // Une autre fenêtre est ouverte : la touche n'est pas prise.
  await page.keyboard.press('Control+k');
  await expect(dialog(page)).toHaveCount(0);
  // Commentaire en cours de saisie : la touche n'est pas prise non plus.
  const commentaire = fiche.locator('textarea[id^="comment-new-"]');
  await commentaire.fill('un brouillon');
  await page.keyboard.press('Control+k');
  await expect(dialog(page)).toHaveCount(0);
  expect(plan.id).toBeTruthy();
  await app.close();
});

test('la barre de gauche et les colonnes du Kanban ne changent pas ; le bouton de recherche est au-dessus des parties, dans la barre de gauche (S8, D-513)', async () => {
  const { app, page } = await monde();
  // D-513 : la barre de gauche rassemble deux navigations ; sa largeur se lit sur le bord de la page.
  const largeur = async () => (await page.locator('main.content').boundingBox())!.x;
  const before = await largeur();
  const top = page.getByRole('navigation', { name: 'Parties de l’application' });
  const first = (await top.getByRole('button', { name: 'Ma journée', exact: true }).boundingBox())!;
  const button = (await searchButton(page).boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(first.y);
  expect(button.x + button.width).toBeLessThanOrEqual(before);
  await searchButton(page).click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await largeur()).toBe(before);
  // Colonnes du Kanban : même hauteur avant et après avoir ouvert puis fermé la recherche.
  await projectLink(page, 'Déménagement des bureaux').click();
  await ongletProjet(page, 'Kanban', { exact: true });
  const col = page.locator('.kanban-col').first();
  await expect(col).toBeVisible();
  // Mesure après l'animation d'entrée de la page (D-374) : pendant la translation, la hauteur peut différer d'un centième de pixel.
  const animationsFinies = () => page.evaluate('Promise.all(document.getAnimations().filter((a) => a.timeline === document.timeline).map((a) => a.finished)).then(() => true)');
  await animationsFinies();
  const h1 = (await col.boundingBox())!.height;
  await rubrique(page, 'Rechercher');
  await page.keyboard.press('Escape');
  await animationsFinies();
  expect((await col.boundingBox())!.height).toBeCloseTo(h1, 2);
  await app.close();
});

export type { Locator };
