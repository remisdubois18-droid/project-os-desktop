/**
 * BAO-6 — graphiques ECharts dans l'application construite (Electron, servie par `app:`) : onglet « Budget »
 * (UC-18), encart « Budget » du tableau de bord (UC-15), avancement du portefeuille (UC-21).
 * Prouve : ECharts chargé à la demande (morceau séparé, absent au démarrage, chargé depuis le disque), dessin SVG, tableau
 * équivalent et description écrits par le produit, thème sombre (couleurs relues sans recharger, contrastes AA relevés par
 * l'instrument `sm29-releves.ts`), impression émulée (tableau ouvert, info-bulle masquée, largeur fixe), libellé hostile
 * affiché en texte. Les tableaux existants restent.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox } from './app';
import { releveContraste } from './helpers/sm29-releves';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { deplierDetailBudget, deplierDetailTableauDeBord } from './helpers/blocs-replies';

const HOSTILE = '<img src=x onerror=alert(1)>';
const THEME_KEY = 'projectos.ui.theme';

async function publishTestMethod(page: Page): Promise<void> {
  const draft = await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.graphiques', name: 'Méthode de test graphiques' });
    if (!r.ok) throw new Error(r.error.message);
    return r.data as { key: string; version: string; definition: MethodDefinition };
  });
  // Relance 1 : une catégorie du budget porte un libellé hostile (axe, info-bulle, tableau, description).
  const definition = JSON.parse(JSON.stringify(withRecommendedFinance(draft.definition)).replace('"label":"Logiciel"', `"label":${JSON.stringify(HOSTILE)}`)) as MethodDefinition;
  if (!JSON.stringify(definition).includes(JSON.stringify(HOSTILE))) throw new Error('catégorie hostile non posée');
  await page.evaluate(
    async ({ key, version, definition }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      for (const [method, params] of [
        ['methods.updateDraft', { key, version, definition }],
        ['methods.publish', { key, version }],
      ] as const) {
        const r = await b.invoke(method, params);
        if (!r.ok) throw new Error(r.error.message);
      }
    },
    { key: draft.key, version: draft.version, definition },
  );
}

async function createProject(page: Page, name: string): Promise<void> {
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test graphiques/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

/** Requêtes de la page vers le morceau d'ECharts, relevées depuis le lancement. */
const requested: string[] = [];
const echartsLoads = async (_page: Page) => requested.filter((n) => n.includes('echarts-setup'));

const ready = (chart: Locator) => expect(chart).toHaveAttribute('data-chart-status', 'ready');
// Code exécuté dans la page, écrit en texte : le typage de ce dossier est celui de Node, sans les types du navigateur.
const svgTextFill = (chart: Locator) => chart.locator('.chart-canvas svg text').first().getAttribute('fill');
/**
 * Contraste WCAG du texte SVG du graphique (attribut `fill`) sur le fond réel de la carte qui le porte : l'instrument
 * `sm29-releves.ts` lit `color`, que le SVG n'emploie pas ; ce relevé le complète pour les textes et l'axe du graphique.
 */
async function svgContrasts(page: Page, chart: string, axisColor: string): Promise<{ text: number; axis: number }> {
  return page.evaluate(`(() => {
    const fig = document.querySelector(${JSON.stringify(`[data-chart="${chart}"]`)});
    const axisColor = ${JSON.stringify(axisColor)};
    const ctx = document.createElement('canvas').getContext('2d');
    const rgb = (css) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lum = (c) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const ratio = (a, b) => {
      const x = lum(rgb(a)), y = lum(rgb(b));
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    };
    let bg = 'rgb(255, 255, 255)';
    for (let e = fig; e; e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break; }
    }
    const texts = [...fig.querySelectorAll('svg text')].map((t) => t.getAttribute('fill')).filter((f) => f && f !== 'none');
    // Trait de l'axe des catégories (la grille, volontairement discrète, n'est pas un repère à lire seul).
    const axis = [...fig.querySelectorAll('svg path[stroke]')].map((p) => p.getAttribute('stroke')).filter((c) => c === axisColor);
    const worst = (list) => (list.length ? Math.min(...list.map((c) => ratio(c, bg))) : 0);
    return { text: worst(texts), axis: worst(axis) };
  })()`);
}

const token = (page: Page, name: string) => page.evaluate(`getComputedStyle(document.documentElement).getPropertyValue(${JSON.stringify(name)}).trim()`) as Promise<string>;
const dataTheme = (page: Page) => page.evaluate(`document.documentElement.getAttribute('data-theme')`) as Promise<string>;
/** Choix du thème posé comme par une autre fenêtre du même poste (événement `storage` suivi par `shell/theme.ts`), sans recharger. */
const chooseTheme = (page: Page, value: string) => page.evaluate(`localStorage.setItem('${THEME_KEY}', '${value}'); window.dispatchEvent(new StorageEvent('storage', { key: '${THEME_KEY}' }))`);

test('graphiques du budget, du tableau de bord et du portefeuille : à la demande, accessibles, thème sombre, impression', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('request', (r) => requested.push(r.url()));
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('dialog', (d) => {
    erreurs.push(`boîte de dialogue inattendue : ${d.message()}`);
    void d.dismiss();
  });
  await page.getByLabel('Nom de l’Espace de travail').fill('Graphiques');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Graphiques'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await publishTestMethod(page);

  // Au démarrage : aucun graphique affiché, ECharts pas chargé.
  expect(await echartsLoads(page)).toEqual([]);

  await createProject(page, 'Projet chiffré');
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Budget', { exact: true });
  const createLine = async (title: string, category: string, planned: string, committed?: string) => {
    await page.getByRole('button', { name: '+ Ligne budgétaire' }).click();
    await dialog.getByLabel('Objet de la dépense').fill(title);
    await dialog.getByLabel('Catégorie').selectOption({ label: category });
    await dialog.getByLabel('Montant prévu').fill(planned);
    if (committed) await dialog.getByLabel('Montant commandé').fill(committed);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  };
  await createLine('Serveurs', 'Matériel', '10000', '12500');
  await createLine('Licences', HOSTILE, '3000');
  await ongletProjet(page, 'Fiche projet');
  await page.getByLabel('Enveloppe budgétaire').fill('20000');
  await page.getByRole('button', { name: 'Enregistrer la fiche' }).click();
  // Enregistrement terminé avant de partir : sinon la garde « Quitter sans enregistrer ? » retient le changement de rubrique.
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await ongletProjet(page, 'Budget', { exact: true });

  // --- Onglet « Budget » : les graphiques sont sous « Détail des calculs » (NOV-12, audit du 21/12).
  await deplierDetailBudget(page);
  const budget = page.locator('[data-chart="budget"]');
  await ready(budget);
  const loads = await echartsLoads(page);
  expect(loads.length, 'morceau ECharts chargé une fois').toBe(1);
  expect(loads[0]).toMatch(/^app:\/\/project-os\/assets\/echarts-setup-[\w-]+\.js$/);
  const canvas = budget.locator('.chart-canvas');
  await expect(canvas).toHaveAttribute('role', 'img');
  await expect(canvas).toHaveAttribute('aria-label', 'Graphique : Budget par catégorie');
  await expect(canvas.locator('svg')).toHaveCount(1);
  await expect(canvas.locator('svg')).toContainText('Matériel');
  await expect(canvas.locator('svg')).toContainText('Enveloppe budgétaire : 20');
  // Aucune description générée par ECharts : seul le texte du produit.
  expect(await canvas.locator('[aria-label]').count()).toBe(0);
  const descId = await canvas.getAttribute('aria-describedby');
  const desc = page.locator(`[id="${descId}"]`);
  await expect(desc).toHaveText(/^Budget par catégorie\s: 2 catégories\. .*Matériel\s: montant prévu 10\s000,00\s€, montant commandé 12\s500,00\s€, montant payé 0,00\s€\s; dépassement\..* Enveloppe budgétaire\s: 20\s000,00\s€\.$/);
  // Tableau équivalent : replié, puis ouvert.
  const table = budget.locator('table');
  await expect(table).toBeHidden();
  await budget.getByText('Voir les données du graphique').click();
  await expect(table).toBeVisible();
  await expect(table.locator('caption')).toHaveText('Budget par catégorie');
  await expect(table.getByRole('row', { name: /Matériel/ })).toContainText('dépassement');
  await expect(table.locator('tfoot')).toContainText('Enveloppe budgétaire');
  // Les tableaux existants restent.
  await expect(page.locator('[data-finance="par-categorie"]')).toContainText('Matériel');
  await expect(page.locator('[data-finance="lignes"]')).toContainText('Serveurs');
  // Ordre (NOV-12) : alertes, lignes, puis le graphique sous « Détail des calculs ».
  const order = (await page.evaluate(`(() => {
    const all = [...document.querySelectorAll('*')];
    return ['[data-finance="alertes"]', '[data-finance="lignes"]', '[data-chart="budget"]'].map((sel) => all.indexOf(document.querySelector(sel)));
  })()`)) as number[];
  expect(order[0]).toBeLessThan(order[1]!);
  expect(order[1]).toBeLessThan(order[2]!);
  // Info-bulle au survol : ce qui est affiché (catégorie, montants avec devise), en texte ; aucun élément créé.
  await expect(canvas.locator('svg')).toContainText(HOSTILE);
  const budgetTip = budget.locator('.chart-tooltip');
  await canvas.hover({ position: { x: 120, y: 120 } });
  await expect(budgetTip).toBeVisible();
  await expect(budgetTip).toContainText('Matériel');
  await expect(budgetTip).toContainText(/Montant prévu\s*10\s000,00\s€/);
  await expect(budgetTip).toContainText(/Montant commandé\s*12\s500,00\s€/);
  const canvasWidth = (await canvas.boundingBox())!.width;
  await canvas.hover({ position: { x: Math.round(canvasWidth * 0.75), y: 120 } });
  await expect(budgetTip).toBeVisible();
  await expect(budgetTip).toContainText(HOSTILE); // libellé en clair : échappé, pas interprété
  await expect(budgetTip).toContainText(/Montant prévu\s*3\s000,00\s€/);
  expect(await page.locator('img[src="x"]').count(), 'aucun élément créé par la catégorie hostile').toBe(0);
  await expect(page.locator('[data-finance="par-categorie"]')).toContainText(HOSTILE);

  // --- Impression émulée : repli ouvert, info-bulle masquée, largeur fixe.
  await budget.locator('summary').click(); // referme le repli
  await expect(table).toBeHidden();
  // Info-bulle rendue visible juste avant l'impression : sinon ECharts l'a déjà cachée (souris partie sur le résumé) et
  // le masquage par la feuille d'impression n'est pas essayé (mutation « règle retirée » survivante sans cela).
  await canvas.hover({ position: { x: 120, y: 120 } });
  await expect(budgetTip).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(table).toBeVisible();
  await expect(budget.locator('summary')).toBeHidden();
  const tooltips = page.locator('.chart-tooltip');
  expect(await tooltips.count(), 'info-bulle présente dans la page avant de la juger cachée').toBeGreaterThanOrEqual(1);
  for (let i = 0; i < (await tooltips.count()); i++) await expect(tooltips.nth(i)).toBeHidden();
  await expect(budgetTip).toBeHidden();
  // Relance 1 : un long tableau n'est pas coupé à l'impression (ni hauteur bornée, ni défilement).
  expect(await page.evaluate(`(() => { const c = getComputedStyle(document.querySelector('[data-chart="budget"] .table-wrap')); return [c.maxHeight, c.overflowY]; })()`)).toEqual(['none', 'visible']);
  const printWidth = await canvas.evaluate((el) => el.getBoundingClientRect().width);
  expect(Math.round(printWidth)).toBe(Math.round((17 / 2.54) * 96));
  await expect.poll(() => canvas.locator('svg').evaluate((svg) => Math.round(svg.getBoundingClientRect().width))).toBe(Math.round((17 / 2.54) * 96));
  await page.emulateMedia({ media: 'screen' });
  await expect(table).toBeHidden();

  // --- Thème sombre, sans recharger : couleurs relues, contrastes AA.
  const svgLight = await svgContrasts(page, 'budget', await token(page, '--chart-axis'));
  console.log(`RELEVE | light | budget | texte SVG ${svgLight.text.toFixed(2)} | axe ${svgLight.axis.toFixed(2)}`);
  expect(svgLight.text, 'texte du graphique, thème clair').toBeGreaterThanOrEqual(4.5);
  expect(svgLight.axis, 'axe du graphique, thème clair').toBeGreaterThanOrEqual(3);
  const lightFill = await svgTextFill(budget);
  expect(lightFill).toBe(await token(page, '--chart-text'));
  await chooseTheme(page, 'sombre');
  await expect.poll(() => dataTheme(page)).toBe('dark');
  const darkText = await token(page, '--chart-text');
  expect(darkText).not.toBe(lightFill);
  await expect.poll(() => svgTextFill(budget)).toBe(darkText);
  expect(await echartsLoads(page), 'pas de rechargement du morceau').toHaveLength(1);
  await budget.locator('summary').click();
  const svgDark = await svgContrasts(page, 'budget', await token(page, '--chart-axis'));
  console.log(`RELEVE | dark | budget | texte SVG ${svgDark.text.toFixed(2)} | axe ${svgDark.axis.toFixed(2)}`);
  expect(svgDark.text, 'texte du graphique, thème sombre').toBeGreaterThanOrEqual(4.5);
  expect(svgDark.axis, 'axe du graphique, thème sombre').toBeGreaterThanOrEqual(3);
  const sombre = await releveContraste(page);
  expect(sombre.pires, 'onglet Budget, thème sombre').toEqual([]);

  // --- Encart « Budget » du tableau de bord.
  await ongletProjet(page, 'Tableau de bord');
  const cockpit = page.locator('[data-chart="budget-tableau-de-bord"]');
  await ready(cockpit);
  await expect(cockpit.locator('.chart-canvas svg')).toContainText('13');
  await expect(page.locator('.cockpit-figures [data-measure="planned"]')).toContainText('13');
  await expect(cockpit.locator('[data-chart-description]')).toHaveText(/^Totaux du budget\s: 4 montants\. Montant prévu\s: 13\s000,00\s€\. Montant commandé\s: 12\s500,00\s€\. Montant payé\s: 0,00\s€\. Enveloppe budgétaire\s: 20\s000,00\s€\.$/);
  await deplierDetailTableauDeBord(page); // ERG-11 (audit du 21/12) : encarts des modules sous « Voir le détail »
  await cockpit.getByText('Voir les données du graphique').click();
  await expect(cockpit.locator('table')).toContainText('Enveloppe budgétaire');
  const sombreCockpit = await releveContraste(page);
  expect(sombreCockpit.pires, 'tableau de bord, thème sombre').toEqual([]);

  // --- Retour au thème clair (contrastes AA aussi), puis le portefeuille avec un nom de projet hostile.
  await chooseTheme(page, 'clair');
  await expect.poll(() => dataTheme(page)).toBe('light');
  await expect.poll(() => svgTextFill(cockpit)).toBe(lightFill);
  expect((await releveContraste(page)).pires, 'tableau de bord, thème clair').toEqual([]);

  await createProject(page, HOSTILE);
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Première action');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  // L'action terminée : avancement de 100 % (une barre à cliquer).
  await page.evaluate(async (name) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const call = async <T,>(m: string, p: unknown): Promise<T> => {
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    };
    const project = (await call<{ id: string; name: string }[]>('projects.list', undefined)).find((x) => x.name === name)!;
    const item = (await call<{ id: string }[]>('items.list', { projectId: project.id }))[0]!;
    for (const to of ['en_cours', 'terminee']) await call('items.transition', { id: item.id, rev: (await call<{ rev: number }>('items.get', { id: item.id })).rev, to });
  }, HOSTILE);

  await rubrique(page, 'Vue d’ensemble');
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
  const progress = page.locator('[data-chart="avancement"]');
  await ready(progress);
  await expect(progress.locator('.chart-canvas svg')).toContainText('<img src=x onerror=alert('); // tronqué à la largeur des libellés
  await progress.getByText('Voir les données du graphique').click();
  const rows = progress.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(progress.locator('tbody')).toContainText(HOSTILE);
  await expect(progress.locator('tbody')).toContainText('Projet chiffré');
  await expect(progress.locator('tbody')).not.toContainText('€');
  expect(await page.locator('img[src="x"]').count(), 'aucun élément créé par le libellé').toBe(0);
  // Survol de la barre du projet hostile : info-bulle visible, nom en clair (échappé), aucun élément créé.
  const progressFill = await token(page, '--chart-progress');
  // Le clic sur « Voir les données » peut avoir fait défiler le graphique hors de la fenêtre : Playwright change l'alignement du
  // défilement à chaque nouvel essai de clic, et l'entrée de page (D-374, 0,18 s) en provoque. On le ramène avant de mesurer la barre.
  await progress.locator('.chart-canvas').scrollIntoViewIfNeeded();
  const hostileBar = (await progress.locator(`.chart-canvas svg path[fill="${progressFill}"]`).first().boundingBox())!;
  await page.mouse.move(hostileBar.x + hostileBar.width / 2, hostileBar.y + hostileBar.height / 2);
  const progressTip = progress.locator('.chart-tooltip');
  await expect(progressTip).toBeVisible();
  await expect(progressTip).toContainText(HOSTILE);
  await expect(progressTip).toContainText('100 %');
  expect(await page.locator('img[src="x"]').count()).toBe(0);
  expect((await releveContraste(page)).pires, 'portefeuille, thème clair').toEqual([]);

  // Même recherche que la synthèse.
  await page.getByLabel('Rechercher un projet par nom ou code').fill('chiffré');
  await expect(rows).toHaveCount(1);
  await expect(progress.locator('[data-chart-description]')).toHaveText(/^Avancement par projet\s: 1 projet\. Projet chiffré\s: /);
  await expect(page.locator('[data-portfolio="priorites"] tbody tr')).toHaveCount(1);

  // Un clic sur la barre ouvre le projet (le clavier passe par le lien de la synthèse).
  await page.getByLabel('Rechercher un projet par nom ou code').fill('');
  await expect(rows).toHaveCount(2);
  await expect(progress.locator('[data-chart-description]')).toContainText(`${HOSTILE} : 100 %`);
  const fill = await token(page, '--chart-progress');
  const bar = progress.locator(`.chart-canvas svg path[fill="${fill}"]`).first();
  const box = (await bar.boundingBox())!;
  expect(box.width).toBeGreaterThan(100);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole('heading', { level: 1, name: HOSTILE })).toBeVisible();

  expect(erreurs).toEqual([]);
  await app.close();
});
