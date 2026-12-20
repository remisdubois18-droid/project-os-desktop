/**
 * Chantier C9 de l'audit du 18/12/2026, sur l'application construite. Données fictives.
 * - PAR-T12 : « Priorités par projet » — chaque nombre « En retard » sous son titre (bords droits alignés), « Blocages » écrit
 *   en toutes lettres et aligné à gauche sous son titre, texte du tableau à 13 px au moins, « jalon » expliqué, compteur des
 *   filtres en projets.
 * - PAR-T13 : « Mes jours de travail » — les deux parties ont la même marge, un seul « En savoir plus », chaque partie dit ses
 *   changements non enregistrés près de son bouton.
 * - PAR-T18 : Aide ouverte depuis le Studio sans changer de partie, six gestes, recherche dans l'aide, « Choisir le projet ».
 * Captures : `test-results/screens/c9-*`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { partie, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const box = async (page: Page, selector: string) => {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`invisible : ${selector}`);
  return b;
};
/** Fenêtre du navigateur, réduite à ce que l'essai lit (les essais se compilent sans les types du navigateur). */
type Fenetre = {
  document: { createRange(): { selectNodeContents(n: unknown): void; getBoundingClientRect(): { left: number; right: number } } };
  getComputedStyle(n: unknown): { fontSize: string };
};
/** Rectangle du texte d'un élément (sans ses marges intérieures). */
const textBox = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const range = (globalThis as unknown as Fenetre).document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return { left: r.left, right: r.right };
  });
const fontPx = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => parseFloat((globalThis as unknown as Fenetre).getComputedStyle(el).fontSize));

test('C9 : tableau du portefeuille, jours de travail en deux parties nettes, Aide par gestes', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Audit C9');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'AuditC9'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Audit C9');

    // Deux projets : un avec code et une action en retard, l'autre sans code.
    const msg = await api<{ id: string }>(page, 'projects.create', { name: 'Migration de la messagerie du service', code: 'MSG', methodKey: 'builtin.simple', fields: {} });
    await api(page, 'items.create', { projectId: msg.id, typeKey: 'action', title: 'Commander les licences', fields: { echeance: '2020-01-15' } });
    await api(page, 'projects.create', { name: 'Refonte de l’intranet', methodKey: 'builtin.simple', fields: {} });

    // ---------------------------------------------------------------- PAR-T12
    await rubrique(page, 'Portefeuille');
    const table = page.locator('[data-portfolio="priorites"]');
    await expect(table).toBeVisible();
    await expect(page.locator('[data-portfolio="jalon-explique"]')).toContainText('Un jalon est une date clé du projet');
    // Compteur des filtres : des projets.
    await expect(page.locator('.portfolio-filter').filter({ hasText: 'En retard' })).toContainText('(1 projet)');
    // « En retard » : bord droit du titre = bord droit du nombre (à 2 px près).
    const head = await textBox(page, '[data-portfolio="priorites"] thead th:nth-child(3)');
    const num = await textBox(page, '[data-portfolio="priorites"] tbody tr[data-synthese="Migration de la messagerie du service"] td:nth-child(3)');
    expect(Math.abs(head.right - num.right)).toBeLessThanOrEqual(2);
    // « Blocages » : texte aligné à gauche sous son titre (même bord gauche, à 2 px près).
    const headBlocks = await textBox(page, '[data-portfolio="priorites"] thead th:nth-child(4)');
    const blocks = await textBox(page, '[data-portfolio="priorites"] tbody tr[data-synthese="Refonte de l’intranet"] td:nth-child(4)');
    expect(Math.abs(headBlocks.left - blocks.left)).toBeLessThanOrEqual(2);
    await expect(table.locator('tr[data-synthese="Refonte de l’intranet"] td:nth-child(4)')).toHaveText('Aucun');
    // Texte du tableau à 13 px au moins : titres de colonnes, noms de projets, petits textes.
    expect(await fontPx(page, '[data-portfolio="priorites"] thead th')).toBeGreaterThanOrEqual(13);
    expect(await fontPx(page, '[data-portfolio="priorites"] tbody th[scope="row"]')).toBeGreaterThanOrEqual(13);
    expect(await fontPx(page, '[data-portfolio="priorites"] tbody .small')).toBeGreaterThanOrEqual(13);
    await shot(page, 'c9-01-portefeuille', { hideNotifications: true });

    // ---------------------------------------------------------------- PAR-T13
    await rubrique(page, 'Mes jours de travail');
    const mine = page.getByTestId('workdays-page');
    const team = page.getByTestId('workdays-team');
    await expect(team).toBeVisible();
    const h1 = await box(page, '[data-testid="workdays-page"] h1');
    const h2 = await box(page, '[data-testid="workdays-team"] h2');
    expect(Math.abs(h1.x - h2.x)).toBeLessThanOrEqual(1);
    await expect(page.locator('.workdays-screen .more-help-toggle')).toHaveCount(1);
    await expect(page.locator('.workdays-screen .more-help-toggle')).toHaveText('En savoir plus');
    // Changer la partie de l'équipe : seule elle dit « pas encore enregistré », puis l'enregistrement l'efface.
    await team.getByLabel('Jour travaillé par défaut : samedi').check();
    await expect(team.getByTestId('workdays-team-unsaved')).toBeVisible();
    await expect(mine.getByTestId('workdays-unsaved')).toHaveCount(0);
    await shot(page, 'c9-02-jours-de-travail', { hideNotifications: true });
    await team.getByRole('button', { name: 'Enregistrer les jours par défaut' }).click();
    await expect(team.getByTestId('workdays-team-saved')).toBeVisible();
    await expect(team.getByTestId('workdays-team-unsaved')).toHaveCount(0);

    // ---------------------------------------------------------------- PAR-T18
    await partie(page, 'Studio');
    await rubrique(page, 'Aide');
    await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' }).locator('[aria-current="true"]')).toHaveText('Studio');
    // Depuis le Studio, l'Aide s'ouvre sur « Les fonctions principales » (rubrique « Méthodes ») ; la recherche couvre tout.
    await page.getByRole('tab', { name: 'Pour commencer' }).click();
    await expect(page.getByTestId('help-gestures').locator('[data-gesture]')).toHaveCount(6);
    await page.getByTestId('help-search').fill('Comment je note un risque ?');
    const results = page.getByTestId('help-search-results');
    await expect(results).toContainText('1 sujet trouvé');
    await expect(results.locator('[data-gesture="risque"]')).toBeVisible();
    await shot(page, 'c9-03-aide', { hideNotifications: true });
    await results.getByRole('button', { name: 'Choisir le projet : Noter un risque' }).click();
    await expect(page.getByRole('heading', { name: 'Choisir un projet', exact: true })).toBeVisible();
  } finally {
    await app.close();
  }
});
