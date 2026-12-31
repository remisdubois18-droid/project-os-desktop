/**
 * D-1550, D-1551 (UC-16), dans l'application construite : courbe du travail fait et prévu d'une version, éléments créés et terminés par mois, dans
 * le suivi des sprints puis dans les mesures du Kanban. L'horloge de la partie locale part quatre-vingt-dix jours en arrière, puis revient.
 */
import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { iterationsCourtes_2_7_0 } from '../../src/core/methods/library/iterations-courtes-2.7.0';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { chooseBoardEntry } from './helpers/tl2-menus';

test.skip(Boolean(process.env.PROJECT_OS_E2E_EXECUTABLE), 'Horloge décalée : sources seulement');

const DAY = 24 * 60 * 60 * 1000;
const fr = (offset: number) => new Date(Date.now() + offset * DAY).toLocaleDateString('fr-FR');

test('travail fait et prévu d’une version ; créés et terminés par mois', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const horloge = join(s.root, 'horloge.txt');
  const jour = async (offset: number) => {
    writeFileSync(horloge, String(offset * DAY));
    await expect.poll(() => readFileSync(`${horloge}.lu`, 'utf8')).toBe(String(offset * DAY));
  };
  writeFileSync(horloge, String(-90 * DAY));
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: horloge } });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await appelPont(page, 'methods.importDefinition', { definition: iterationsCourtes_2_7_0 });
  const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', methodKey: 'pret.iterations_courtes' });
  type Lite = { id: string; ref: string; rev: number };
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => appelPont<Lite>(page, 'items.create', { projectId, typeKey, title, fields });
  const story = (title: string, estimation: number, version: string) => mk('histoire', title, { criteres_acceptation: 'Vérifié', estimation, version });
  const finish = async (i: Lite) => {
    for (const to of ['prete', 'en_cours', 'terminee']) await appelPont(page, 'items.transition', { id: i.id, rev: (await appelPont<Lite>(page, 'items.get', { id: i.id })).rev, to });
  };
  const v1 = await mk('version_produit', 'Ouverture du site');
  const accueil = await story('Page d’accueil', 8, v1.id);
  const compte = await story('Créer un compte', 5, v1.id);
  await story('Rechercher un article', 5, v1.id);
  await jour(-60);
  await finish(accueil);
  await story('Payer en ligne', 8, v1.id);
  await jour(-20);
  await finish(compte);
  await mk('anomalie', 'Le lien du pied de page est coupé', { version: v1.id });
  await jour(0);
  const v2 = await mk('version_produit', 'Seconde version');

  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Nouveau site');
  await ongletProjet(page, 'Suivi des sprints', { exact: true });
  const burnup = page.locator('[data-agile="burnup"]');
  // Repliée au départ : l'écran ne s'alourdit pas, et l'historique n'est pas lu.
  await expect(burnup.locator('p')).toHaveCount(0);
  await burnup.locator('summary').click();
  const chart = burnup.locator('[data-chart="agile-burnup"]');
  await expect(chart).toHaveAttribute('data-chart-status', 'ready');
  await expect(burnup.getByLabel('Version de la courbe')).toHaveValue(v1.id);
  await expect(burnup.locator('[data-agile="burnup-phrase"]')).toHaveText(`Fait au ${fr(0)} : 13 points sur 26 points. Reste : 13 points. Le ${fr(-90)}, le travail prévu était de 18 points. 1 élément sans points n’est pas compté.`);
  const rows = chart.locator('table.chart-table tbody tr');
  // Un point par semaine, et le premier jour.
  await expect(rows).toHaveCount(14);
  await expect(rows.first()).toContainText(fr(-90));
  await expect(rows.first().locator('td')).toHaveText(['0 points', '18 points']);
  await expect(rows.last().locator('td')).toHaveText(['13 points', '26 points']);
  await burnup.scrollIntoViewIfNeeded();
  await shot(page, 'd1550-courbe');
  await burnup.getByLabel('Version de la courbe').selectOption(v2.id);
  await expect(burnup.locator('[data-agile="burnup-phrase"]')).toHaveText('Rien à dessiner : aucun élément de cette version n’a de points.');
  await expect(chart).toHaveCount(0);

  const mois = page.locator('[data-agile="mois"]');
  await mois.locator('summary').click();
  await expect(mois.locator('[data-chart="agile-mois"]')).toHaveAttribute('data-chart-status', 'ready');
  await expect(mois.locator('[data-agile="mois-phrase"]')).toContainText('5 éléments créés, 2 terminés. Il en reste 3 à finir aujourd’hui.');
  await mois.scrollIntoViewIfNeeded();
  await shot(page, 'd1551-mois');
  await mois.getByLabel('Éléments comptés').selectOption({ label: 'Anomalies' });
  await expect(mois.locator('[data-agile="mois-phrase"]')).toContainText('1 élément créé, 0 terminé. Il en reste 1 à finir aujourd’hui.');
  await lisibleClairEtSombre(page, 'Courbes du suivi des sprints');

  await ongletProjet(page, 'Tableau du carnet', { exact: true });
  await chooseBoardEntry(page, 'Mesures du tableau…');
  const cartes = page.getByTestId('kanban-flow').locator('[data-chart="kanban-months"]');
  await expect(cartes).toHaveAttribute('data-chart-status', 'ready');
  await cartes.scrollIntoViewIfNeeded();
  await shot(page, 'd1551-kanban');
  expect(erreurs).toEqual([]);
  await app.close();
});
