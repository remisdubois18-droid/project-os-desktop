/**
 * Audit du 18/12/2026, chantier U1 — « La tâche, geste numéro un ». Parcours réel à 1366 × 768 :
 * - TRV-04, PIL-03 : dans un projet par phases, « Tâches » s'ouvre sur « Liste des tâches », le bouton bleu dit « + Tâche » ; l'en-tête
 *   dit que son nombre compte tout le projet ;
 * - TRV-15, GES-08, PAR-12 : la fiche « Tâche — création » montre Responsable, Échéance, Priorité, Début sous le titre, visibles sans
 *   défiler ; étape, description et durée calculée sous « Plus de détails », replié ;
 * - PAR-01 : une personne ajoutée à la liste puis l'échéance remplie aussitôt, sans pause : le responsable est gardé ;
 * - TRV-15 : « Mon travail » porte « Ajouter une tâche » ; avec deux projets, on choisit le projet, puis la même fiche s'ouvre.
 */
import { expect, test, type Page } from '@playwright/test';
import { isoToday, launch, sandbox } from './app';
import { ouvrirProjet, partie } from './helpers/espaces';
import { espaceProjet, rubriqueProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

/** Ajoute une tâche par « + Tâche » avec une nouvelle personne, puis l'échéance tout de suite après « Ajouter à la liste ». */
async function tacheAvecNouvellePersonne(page: Page, titre: string, personne: string): Promise<void> {
  await page.locator('.project-header').getByRole('button', { name: '+ Tâche' }).click();
  const fiche = page.getByRole('dialog', { name: 'Tâche — création' });
  await fiche.getByLabel('Titre').fill(titre);
  await fiche.getByLabel('Responsable').selectOption({ label: 'Ajouter une personne…' });
  await fiche.getByLabel('Nom de la nouvelle personne').fill(personne);
  await fiche.getByRole('button', { name: 'Ajouter à la liste' }).click();
  // Aucune attente : l'échéance est saisie pendant que la personne s'inscrit (course de PAR-01).
  await fiche.getByLabel('Échéance').fill(isoToday());
  await expect(fiche.getByLabel('Responsable')).toHaveValue(personne);
  await fiche.getByRole('button', { name: 'Créer' }).click();
  await expect(fiche).toHaveCount(0);
}

test('U1 : la tâche, geste numéro un', async () => {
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
  await appelPont(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.phases', fields: {} });
  await appelPont(page, 'projects.create', { name: 'Migration de la messagerie', code: 'MSG', methodKey: 'builtin.simple', fields: {} });
  await page.reload();
  await partie(page, 'Ma journée');
  await ouvrirProjet(page, 'Refonte de l’intranet');

  // TRV-04, PIL-03 : « Tâches » ouvre la liste des tâches, avec « + Tâche » en bleu ; plus de « + Livrable » ni d'« Action ».
  await espaceProjet(page, 'Tâches').click();
  await expect(rubriqueProjet(page, 'Liste des tâches', { exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation', { name: 'Menu du projet' }).locator('[data-tab]')).toHaveText(['Liste des tâches', 'Livrables', 'Kanban', 'Calendrier']);
  const bleu = page.locator('.project-header .btn-primary');
  await expect(bleu).toHaveText('+ Tâche');
  await expect(page.getByTestId('project-item-count')).toHaveText(/dans le projet$/);

  // TRV-15, GES-08, PAR-12 : qui, quand, d'abord ; le reste replié.
  await bleu.click();
  const fiche = page.getByRole('dialog', { name: 'Tâche — création' });
  await expect(fiche.getByTestId('item-quick-fields').locator('label')).toHaveText(['Responsable', 'Échéance', 'Priorité', 'Début']);
  for (const champ of ['Responsable', 'Échéance', 'Priorité', 'Début']) await expect(fiche.getByLabel(champ, { exact: true })).toBeInViewport();
  const plus = fiche.locator('details[data-section="more-details"]');
  await expect(plus.locator('summary')).toHaveText('Plus de détails');
  await expect(plus).not.toHaveAttribute('open');
  await expect(fiche.getByLabel('Étape')).toBeHidden();
  await expect(fiche.getByText('Aucun responsable choisi pour l’instant.')).toBeVisible();
  await plus.locator('summary').click();
  await expect(fiche.getByLabel('Étape')).toBeVisible();
  await expect(plus.getByText('Description', { exact: true })).toBeVisible();
  await fiche.getByRole('button', { name: 'Annuler' }).click();

  // PAR-01 : trois fois de suite, sans pause, la nouvelle personne reste responsable.
  const personnes = ['Sonia Petit', 'Léa Durand', 'Paul Martin'];
  for (const [i, nom] of personnes.entries()) await tacheAvecNouvellePersonne(page, `Tâche ${i + 1}`, nom);
  for (const [i, nom] of personnes.entries()) await expect(page.getByRole('row').filter({ hasText: `Tâche ${i + 1}` })).toContainText(nom);

  // Fiche d'une tâche existante sans description : « Plus de détails » reste replié ; les champs remplis sont en tête.
  await page.getByRole('row').filter({ hasText: 'Tâche 1' }).getByRole('button', { name: /Tâche 1/ }).first().click();
  const existante = page.getByRole('dialog', { name: /Tâche 1/ });
  await expect(existante.getByLabel('Responsable')).toHaveValue('Sonia Petit');
  await expect(existante.locator('details[data-section="more-details"]')).not.toHaveAttribute('open');
  await existante.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();

  // TRV-15 : « Ajouter une tâche » sur « Mon travail », projet choisi dans la fenêtre, même fiche.
  await partie(page, 'Ma journée');
  await page.getByRole('button', { name: 'Ajouter une tâche' }).click();
  const choix = page.getByRole('dialog', { name: 'Ajouter une tâche' });
  await choix.getByLabel('Projet').selectOption({ label: 'Migration de la messagerie' });
  await choix.getByRole('button', { name: 'Continuer' }).click();
  const depuisMonTravail = page.getByRole('dialog', { name: 'Tâche — création' });
  await depuisMonTravail.getByLabel('Titre').fill('Prévenir les services');
  await depuisMonTravail.getByLabel('Responsable').selectOption({ label: 'Paul Martin' });
  await depuisMonTravail.getByLabel('Échéance').fill(isoToday());
  await depuisMonTravail.getByRole('button', { name: 'Créer' }).click();
  await expect(depuisMonTravail).toHaveCount(0);
  const cree = await appelPont<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', {
    projectId: (await appelPont<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Migration de la messagerie')!.id,
  });
  expect(cree.find((i) => i.title === 'Prévenir les services')?.fields).toMatchObject({ responsable: 'Paul Martin', echeance: isoToday() });
  await app.close();
});
