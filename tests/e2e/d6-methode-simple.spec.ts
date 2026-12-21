/**
 * Audit du 18/12/2026, chantier D6 — « Méthode simple vraiment simple » (REG-01, PIL-01, REG-06, MOT-17 ; D-479). Parcours réel à
 * 1366 × 768, projet « Méthode simple » neuf (1.15.0) :
 * - REG-01 : le menu ne montre que Risques, Registre des décisions, Réunions, Budget, Documents et la fiche ; « Afficher les outils
 *   avancés », en bas du menu, éteint, dit combien de rubriques sont rangées ; coché, tout revient (et reste coché après rechargement) ;
 * - la page « Risques » montre la liste des risques seule (ni matrice, ni hypothèses, problèmes, dépendances vides) ;
 * - PIL-01 : le Planning montre Début · Fin · Responsable · Avancement ; chemin critique, référence, « Autres commandes », durée et
 *   prédécesseurs sont sous « Planification avancée » ;
 * - REG-06, MOT-17 : la fiche dit « à jour », sans bouton de migration ni « révision N » ; « Enregistrer la fiche » n'apparaît qu'après
 *   une modification ; un seul bouton bleu par page (D-434).
 */
import { expect, test } from '@playwright/test';
import { isoToday, launch, sandbox } from './app';
import { ouvrirProjet, partie } from './helpers/espaces';
import { espaceProjet, rubriqueProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

test('D6 : méthode simple vraiment simple', async () => {
  test.setTimeout(240_000);
  const { app, page } = await launch(sandbox());
  await fenetre(app, 1366, 768, 1);
  await page.getByLabel('Nom de l’espace').fill('Bureau Projets');
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  const plusTard = page.getByRole('button', { name: 'Plus tard' });
  if (await plusTard.count()) await plusTard.first().click();
  const projet = (await appelPont(page, 'projects.create', { name: 'Migration de la messagerie', code: 'MSG', methodKey: 'builtin.simple', fields: {} })) as { id: string; methodVersion: string };
  expect(projet.methodVersion).toBe('1.15.0');
  await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Préparer les comptes', fields: { responsable: 'Camille Martin', debut: isoToday(), echeance: isoToday() } });
  await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'risque', title: 'Coupure pendant la bascule', fields: { probabilite: 'possible', impact: 'fort' } });
  await page.reload();
  await partie(page, 'Ma journée');
  await ouvrirProjet(page, 'Migration de la messagerie');
  const menu = page.getByRole('navigation', { name: 'Menu du projet' });
  const caseOutils = page.getByTestId('advanced-tools-toggle');

  // REG-01 : l'essentiel seulement, les huit espaces gardés.
  await expect(menu.locator('[data-espace]')).toHaveCount(8);
  await expect(caseOutils).not.toBeChecked();
  await expect(page.getByTestId('advanced-tools-note')).toHaveText('6 rubriques rangées (outils avancés).');
  const rubriques = async (espace: string) => {
    await espaceProjet(page, espace).click();
    return menu.locator('.project-space.open [data-tab]').allTextContents();
  };
  expect(await rubriques('Risques et décisions')).toEqual(['Risques', 'Registre des décisions']);
  await expect(espaceProjet(page, 'Réunions et communication')).toHaveAttribute('data-tab', 'tab:meetings');
  await expect(espaceProjet(page, 'Documents')).toHaveAttribute('data-tab', 'tab:documents');
  await expect(espaceProjet(page, 'Budget et achats')).toHaveAttribute('data-tab', 'tab:finance');

  // Page « Risques » : la liste seule.
  await espaceProjet(page, 'Risques et décisions').click();
  await rubriqueProjet(page, 'Risques', { exact: true }).click();
  await expect(page.locator('[data-raid="intro"]')).toContainText('Ce qui pourrait mal tourner dans le projet');
  await expect(page.locator('[data-raid-section="risks"]')).toContainText('Coupure pendant la bascule');
  for (const s of ['assumptions', 'problems', 'dependencies', 'decisions']) await expect(page.locator(`[data-raid-section="${s}"]`)).toHaveCount(0);
  await expect(page.locator('[data-raid="matrice-repliee"]')).toHaveCount(0);
  await expect(page.locator('.page-project .btn-primary')).toHaveCount(1);

  // PIL-01 : Planning sans mots d'expert ; « Planification avancée » rouvre tout.
  await espaceProjet(page, 'Planning').click();
  await rubriqueProjet(page, 'Planning', { exact: true }).click();
  await page.getByTestId('planning-switch').getByText('Gantt', { exact: true }).click();
  const tableau = page.getByTestId('gantt-table');
  await expect(tableau.locator('thead th')).toHaveText(['Élément', 'Début', 'Fin', 'Responsable', 'Avancement']);
  await expect(tableau.getByTestId('gantt-assignee')).toHaveText(['Camille Martin']);
  for (const id of ['gantt-critical-only', 'gantt-more', 'gantt-all-columns']) await expect(page.getByTestId(id)).toHaveCount(0);
  await expect(page.getByTestId('gantt-plan-finish')).toHaveText(/^Fin prévue du planning : /);
  const avance = page.getByTestId('gantt-advanced-toggle');
  await expect(avance).toHaveAttribute('aria-expanded', 'false');
  await avance.click();
  await expect(avance).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('gantt-critical-only')).toBeVisible();
  await expect(page.getByTestId('gantt-more')).toBeVisible();
  await expect(tableau.locator('thead th')).toHaveText(['Élément', 'Début', 'Fin', 'Responsable', 'Durée (jours de travail)', 'Prédécesseurs', 'Avancement']);
  // « Jours comptés » : dit une fois au-dessus du tableau, plus répété sur chaque ligne.
  await page.getByTestId('gantt-all-columns').check();
  await expect(page.getByTestId('gantt-days-once')).toContainText('Jours comptés : ');
  await expect(tableau.getByTestId('gantt-days')).toHaveCount(1);
  await page.getByTestId('gantt-critical-only').check();
  await avance.click();
  await expect(page.getByTestId('gantt-all-columns')).toHaveCount(0);
  // Revenu à la version simple : rien de caché ne reste actif (colonnes savantes, chemin critique seul).
  await expect(tableau.locator('thead th')).toHaveText(['Élément', 'Début', 'Fin', 'Responsable', 'Avancement']);
  await expect(tableau.getByTestId('gantt-row')).toHaveCount(1);
  await avance.click();
  await expect(page.getByTestId('gantt-critical-only')).not.toBeChecked();
  await expect(page.getByTestId('gantt-all-columns')).not.toBeChecked();
  await avance.click();

  // REG-06, MOT-17 : fiche sans maintenance visible.
  await espaceProjet(page, 'Fiche projet').click();
  await rubriqueProjet(page, 'Fiche projet', { exact: true }).click();
  const version = page.locator('.migration-panel');
  await expect(version.locator('[data-migration="etat"]')).toHaveText(/Méthode simple\s*v1\.15\.0\s*· à jour/);
  await expect(version.getByRole('button', { name: /Examiner la migration/ })).toHaveCount(0);
  await expect(version.locator('details[data-migration="details"]')).not.toHaveAttribute('open');
  await expect(page.getByText(/révision \d/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enregistrer la fiche' })).toHaveCount(0);
  await expect(page.getByTestId('sheet-save-state')).toHaveText('Toutes les modifications sont enregistrées');
  await page.getByLabel('Description').fill('Passage à la nouvelle messagerie.');
  await expect(page.getByRole('button', { name: 'Enregistrer la fiche' })).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer la fiche' }).click();
  await expect(page.getByRole('button', { name: 'Enregistrer la fiche' })).toHaveCount(0);
  // Versions antérieures : sous « Détails et autres versions », replié.
  await version.getByText('Détails et autres versions').click();
  await expect(version.getByRole('list', { name: 'Versions antérieures' }).getByRole('button', { name: 'Examiner la migration vers 1.14.0' })).toBeVisible();

  // « Afficher les outils avancés » : tout revient, sous les noms d'avant ; le réglage est gardé.
  await caseOutils.check();
  await expect(page.getByTestId('advanced-tools-note')).toHaveText('Toutes les rubriques de la méthode sont affichées.');
  expect(await rubriques('Réunions et communication')).toEqual(['Réunions', 'Parties prenantes', 'Communications', 'Sondages']);
  expect(await rubriques('Documents')).toEqual(['Documents', 'Schémas', 'Imports', 'Mises en production']);
  expect(await rubriques('Risques et décisions')).toEqual(['Risques et points ouverts', 'Registre des décisions']);
  await expect.poll(async () => ((await appelPont(page, 'ui.getPreferences', undefined)) as { entries: { scope: string; data: { advanced?: boolean } }[] }).entries.find((e) => e.scope === 'tools')?.data.advanced).toBe(true);
  await page.reload();
  await ouvrirProjet(page, 'Migration de la messagerie');
  await expect(page.getByTestId('advanced-tools-toggle')).toBeChecked();
  await page.getByTestId('advanced-tools-toggle').uncheck();
  await expect(page.getByTestId('advanced-tools-note')).toHaveText('6 rubriques rangées (outils avancés).');
  await app.close();
});
