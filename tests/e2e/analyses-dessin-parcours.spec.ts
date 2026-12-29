/**
 * ANALYSES-DESSIN — parcours dans l'application assemblée (projet sur la méthode `pret.hybride` de la bibliothèque, R-1) :
 * Ishikawa en « Dessin » (image du SVG du noyau, plan textuel dessous) ; bascule au clavier ; matrice de décision en
 * « Barres des scores » puis en « Grille colorée » ; relance de l'application : choix retrouvés ; le contenu et la révision des
 * analyses ne changent pas ; aucune requête hors du poste ; aucune violation de la politique de contenu ; aucune erreur.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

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

/** Relève toute requête de la fenêtre, toute violation de la politique de contenu et toute erreur de console. */
async function watch(page: Page): Promise<{ requests: string[]; errors: string[]; violations(): Promise<string[]> }> {
  const requests: string[] = [];
  const errors: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.evaluate(() => {
    const g = globalThis as unknown as { __csp: string[]; document: { addEventListener(t: string, f: (e: { blockedURI: string; violatedDirective: string }) => void): void } };
    g.__csp = [];
    g.document.addEventListener('securitypolicyviolation', (e) => g.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  return { requests, errors, violations: () => page.evaluate(() => (globalThis as unknown as { __csp: string[] }).__csp) };
}

async function checkClean(_page: Page, seen: Awaited<ReturnType<typeof watch>>): Promise<void> {
  const outside = seen.requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(await seen.violations()).toEqual([]);
  expect(seen.errors).toEqual([]);
}

type Rec = { id: string; rev: number; data: unknown };
const ISHIKAWA = { effect: 'Retards de livraison', families: [{ label: 'Méthodes', causes: ['Procédure floue', '<script>alert(1)</script>'] }, { label: 'Matériel', causes: ['Serveur lent'] }] };
const MATRIX = {
  criteria: [
    { id: 'c1', label: 'Coût', weight: 3, direction: 'higher_worse' },
    { id: 'c2', label: 'Qualité', weight: 2, direction: 'higher_better' },
  ],
  options: [
    { id: 'o1', label: 'Logiciel A', scores: { c1: 2, c2: 5 } },
    { id: 'o2', label: 'Logiciel B', scores: { c1: 4, c2: 3 } },
    { id: 'o3', label: 'Logiciel C', scores: { c1: 1 } },
  ],
};

async function openAnalysis(page: Page, title: string): Promise<void> {
  await ongletProjet(page, 'Analyses', { exact: true });
  await page.locator('[data-analyses="racine"]').waitFor();
  await page.locator('[data-analyses="liste"]').getByRole('button', { name: new RegExp(title) }).click();
}

test('analyses dessinées : Ishikawa en dessin, matrice en barres puis en grille, choix retrouvés après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  let seen = await watch(page);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Dessins');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Dessins'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: hybride_1_0_0 });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Hybride\s: jalons et itérations/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet dessiné');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: 'Passer cette étape' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();
  const projectId = (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
  const make = async (kind: string, title: string, data: unknown) => {
    const r = await api<Rec>(page, 'analysis.create', { projectId, kind, title });
    return api<Rec>(page, 'analysis.update', { projectId, id: r.id, rev: r.rev, title, data });
  };
  const ishikawa = await make('ishikawa', 'Causes des retards', ISHIKAWA);
  const matrix = await make('decision_matrix', 'Choix du logiciel', MATRIX);

  // Ishikawa : tableau par défaut (le formulaire en saisie) ; « Dessin » : image et plan textuel.
  await openAnalysis(page, 'Causes des retards');
  const editor = page.locator('[data-analyses="editeur"]');
  await expect(editor).toHaveAttribute('data-kind', 'ishikawa');
  const toggle = editor.getByRole('group', { name: 'Affichage de l’Ishikawa' });
  await expect(toggle.getByRole('button', { name: 'Tableau' })).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.locator('[data-ishikawa="dessin"]')).toHaveCount(0);
  await toggle.getByRole('button', { name: 'Dessin' }).click();
  await expect(toggle.getByRole('button', { name: 'Dessin' })).toHaveAttribute('aria-pressed', 'true');
  const img = editor.locator('[data-ishikawa="dessin"] img');
  await expect(img).toHaveAttribute('alt', 'Dessin de l’Ishikawa : effet « Retards de livraison », 2 familles, 3 causes. Plan textuel sous l’image.');
  expect(await img.evaluate((el) => (el as unknown as { complete: boolean; naturalWidth: number }).naturalWidth)).toBeGreaterThan(0);
  expect(await img.getAttribute('src')).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
  await expect(editor.locator('[data-ishikawa="plan"]')).toHaveText('- Retards de livraison\n  - Méthodes\n    - Procédure floue\n    - <script>alert(1)</script>\n  - Matériel\n    - Serveur lent');
  await expect(editor.locator('[data-analyses-vue-avis]')).toHaveCount(0);
  await shot(page, 'analyses-dessin-01-ishikawa');
  await editor.locator('[data-ishikawa="dessin"]').screenshot({ path: 'test-results/screens/analyses-dessin-01b-ishikawa-dessin.png' });
  // Au clavier : « Tableau » par Tab puis Entrée ; le dessin disparaît, le choix est gardé.
  await toggle.getByRole('button', { name: 'Dessin' }).focus();
  await page.keyboard.press('Shift+Tab');
  await expect(toggle.getByRole('button', { name: 'Tableau' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(toggle.getByRole('button', { name: 'Tableau' })).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.locator('[data-ishikawa="dessin"]')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(editor.locator('[data-ishikawa="dessin"] img')).toBeVisible();

  // Matrice : « Dessin » → barres (par défaut), puis « Grille colorée ».
  await page.locator('[data-analyses="liste"]').getByRole('button', { name: /Choix du logiciel/ }).click();
  await expect(editor).toHaveAttribute('data-kind', 'decision_matrix');
  const mToggle = editor.getByRole('group', { name: 'Affichage de la matrice de décision' });
  await expect(mToggle.getByRole('button', { name: 'Tableau' })).toHaveAttribute('aria-pressed', 'true');
  await mToggle.getByRole('button', { name: 'Dessin' }).click();
  const second = editor.getByRole('group', { name: 'Dessin de la matrice' });
  await expect(second.getByRole('button', { name: 'Barres des scores' })).toHaveAttribute('aria-pressed', 'true');
  await expect(editor.locator('[data-chart="matrice-scores"]')).toBeVisible();
  await expect(editor.locator('[data-matrice="aide-barres"]')).toHaveText('Ce score aide à comparer ; il ne décide pas.');
  await expect(editor.locator('[data-matrice="score"]')).toHaveCount(0);
  await editor.locator('[data-chart="matrice-scores"] summary').click();
  await expect(editor.locator('[data-chart="matrice-scores"] table')).toContainText('Logiciel C');
  await expect(editor.locator('[data-chart="matrice-scores"] table tbody tr').nth(2)).toContainText('—');
  await shot(page, 'analyses-dessin-02-barres');
  await editor.locator('[data-matrice="barres"]').screenshot({ path: 'test-results/screens/analyses-dessin-02b-barres.png' });
  await second.getByRole('button', { name: 'Grille colorée' }).click();
  await expect(second.getByRole('button', { name: 'Grille colorée' })).toHaveAttribute('aria-pressed', 'true');
  const grid = editor.locator('[data-matrice="grille"]');
  await expect(grid).toBeVisible();
  await expect(grid.locator('td[data-teinte="4"]').first()).toHaveText('2');
  await expect(grid.locator('td[data-teinte="0"]')).toHaveText('—');
  await expect(editor.locator('[data-matrice="score"]')).toBeVisible();
  await shot(page, 'analyses-dessin-03-grille');
  await grid.screenshot({ path: 'test-results/screens/analyses-dessin-03b-grille.png' });

  // Préférence gardée pour la personne ; le contenu des analyses n'a pas bougé.
  const prefs = await api<{ entries: { scope: string; data: unknown }[] }>(page, 'ui.getPreferences');
  expect(prefs.entries.find((e) => e.scope === 'analyses')?.data).toEqual({ format: 'project-os/ui-analyses', version: 1, views: { ishikawa: 'drawing', decision_matrix: 'drawing' }, matrixDrawing: 'grid' });
  for (const r of [ishikawa, matrix]) expect(await api<Rec>(page, 'analysis.get', { projectId, id: r.id })).toMatchObject({ rev: r.rev, data: r.data });
  await checkClean(page, seen);

  // Relance : choix retrouvés.
  await app.close();
  ({ app, page } = await launch(s));
  seen = await watch(page);
  await ouvrirProjet(page, 'Projet dessiné');
  await openAnalysis(page, 'Causes des retards');
  await expect(page.locator('[data-analyses="editeur"] [data-ishikawa="dessin"] img')).toBeVisible();
  await page.locator('[data-analyses="liste"]').getByRole('button', { name: /Choix du logiciel/ }).click();
  await expect(page.locator('[data-analyses="editeur"] [data-matrice="grille"]')).toBeVisible();
  await expect(page.locator('[data-analyses="editeur"]').getByRole('group', { name: 'Dessin de la matrice' }).getByRole('button', { name: 'Grille colorée' })).toHaveAttribute('aria-pressed', 'true');
  for (const r of [ishikawa, matrix]) expect(await api<Rec>(page, 'analysis.get', { projectId, id: r.id })).toMatchObject({ rev: r.rev, data: r.data });
  await checkClean(page, seen);
  await app.close();
});
