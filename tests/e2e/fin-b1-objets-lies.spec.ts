/**
 * FIN-B1 — UC-10 (SCR-A1) : transition gardée par la condition « objets liés », jouée de bout en bout par les écrans :
 * déclarée au Studio (copie de « Méthode simple », transition « → Terminée » des actions : aucune décision liée ne doit rester
 * « À instruire »), publiée, puis dans un projet : dépendance posée dans l'onglet « Dépendances », passage refusé et expliqué
 * dans la fiche, décision prise, passage accordé, état conservé après relance.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';

test('objets liés : transition refusée et expliquée tant qu’une décision liée reste à instruire, puis accordée', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Objets liés');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Objets liés'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Objets liés');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const dialog = page.getByRole('dialog');

  // Studio : condition « éléments liés » sur « Tout statut → Terminée ».
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: /^Copier « Méthode simple » v/ }).last().click();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Statuts' }).click();
  await page.getByRole('radio', { name: /^Déclarées/ }).check();
  const transition = page.getByRole('group', { name: 'Transition Tout statut → Terminée' });
  await transition.getByRole('button', { name: 'Ajouter une condition sur les éléments liés' }).click();
  const condition = transition.getByRole('group', { name: 'Condition sur les éléments liés 1' });
  await condition.getByLabel('Type d’élément lié').selectOption({ label: 'Décision' });
  await condition.getByLabel('Genre de lien').fill('depends_on');
  await condition.getByRole('group', { name: 'Statuts des éléments liés' }).getByLabel('À instruire').check();
  await condition.getByLabel(/^Message d’explication/).fill('{n} décision(s) liée(s) restent à instruire.');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Projet : une action, une décision, la dépendance.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à décisions');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Déployer');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Créer un autre type d’élément' }).click();
  await page.getByRole('menuitem', { name: 'Décision' }).click();
  await dialog.getByLabel('Titre').fill('Choisir la solution');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Dépendances');
  await page.getByLabel('Élément du projet (aval)').selectOption({ label: 'A-1 — Déployer' });
  await page.getByLabel('Dépend de (amont)').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Ajouter la dépendance' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Dépendance ajoutée' })).toBeVisible();

  // Fiche de l'action : « Terminée » bloquée, explication de la méthode ; « En cours » reste permis (autre transition).
  await ongletProjet(page, 'Actions');
  await page.locator('tr[data-item-ref="A-1"]').getByRole('button', { name: 'Déployer' }).click();
  const statut = dialog.locator('aside[aria-label="Statut et historique"]');
  await expect(statut.getByRole('button', { name: 'Terminée', exact: true })).toBeDisabled();
  await expect(dialog.getByText('1 décision(s) liée(s) restent à instruire.')).toBeVisible();
  await statut.getByRole('button', { name: 'En cours', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'A-1 : En cours' })).toBeVisible();
  await expect(statut.getByRole('button', { name: 'Terminée', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Relance : le refus tient toujours (la condition vient de la version publiée, pas de l'écran).
  await app.close();
  ({ app, page } = await launch(s));
  const dialog2 = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Projet à décisions' }).click();
  await ongletProjet(page, 'Actions');
  await page.locator('tr[data-item-ref="A-1"]').getByRole('button', { name: 'Déployer' }).click();
  const statut2 = dialog2.locator('aside[aria-label="Statut et historique"]');
  await expect(statut2.getByRole('button', { name: 'Terminée', exact: true })).toBeDisabled();
  await expect(dialog2.getByText('1 décision(s) liée(s) restent à instruire.')).toBeVisible();
  await page.keyboard.press('Escape');

  // La décision est prise : la condition est satisfaite, le passage est accordé et tracé.
  await ongletProjet(page, 'Registre des décisions');
  await page.locator('tr[data-item-ref="D-1"]').getByRole('button', { name: 'Choisir la solution' }).click();
  await pickPerson(dialog2.getByLabel('Décideur'), 'Alex');
  await dialog2.getByLabel('Date de décision').fill('2026-11-12');
  await dialog2.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(dialog2).toBeHidden();
  await page.locator('tr[data-item-ref="D-1"]').getByRole('button', { name: 'Choisir la solution' }).click();
  await dialog2.locator('aside[aria-label="Statut et historique"]').getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'D-1 : Prise' })).toBeVisible();
  await page.keyboard.press('Escape');
  await ongletProjet(page, 'Actions');
  await page.locator('tr[data-item-ref="A-1"]').getByRole('button', { name: 'Déployer' }).click();
  await dialog2.locator('aside[aria-label="Statut et historique"]').getByRole('button', { name: 'Terminée', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'A-1 : Terminée' })).toBeVisible();
  await app.close();
});
