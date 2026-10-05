/**
 * Chantier U, U1 — gains rapides de l'audit d'ergonomie (R-50 Q0), sur l'application réelle :
 * R4 méthode simple présélectionnée et champs de la fiche visibles ; R11 tableau de bord vide guidé ; R10 mot doublé
 * retiré ; R1 retard visible (liste, Kanban, planning, carte du projet) ; R8 menu « Autre… » fermé par Échap et clic
 * ailleurs ; R2 décision enregistrée sans fermer la fiche ; R3 « Marquer la réunion comme tenue » et participants de la
 * tenue affichés dans la fiche ; R12 retour au catalogue des méthodes. Captures « après » : `test-results/screens/u1-*`.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';

test('gains rapides U1 : retard visible, décision, réunion tenue, menu, tableau de bord vide, méthodes', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Ergonomie');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Ergonomie'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // R4 : la méthode simple est proposée d'abord ; Objectif et Responsable visibles sans « Paramètres avancés ».
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: /Méthode simple/ })).toBeChecked();
  await shot(page, 'u1-r4-choix-methode');
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await expect(dialog.getByLabel('Objectif')).toBeVisible();
  await expect(dialog.getByLabel('Code du projet')).toBeHidden();
  await dialog.getByLabel('Nom du projet').fill('Projet de démonstration');
  await dialog.getByLabel('Objectif').fill('Montrer les gains rapides');
  await shot(page, 'u1-r4-informations');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet de démonstration/ })).toBeVisible();

  // R11 : tableau de bord vide guidé ; R10 : plus de « Méthode Méthode ».
  const start = page.getByTestId('cockpit-start');
  await expect(start).toContainText('Commencez par');
  await shot(page, 'u1-r11-tableau-de-bord-vide');
  await start.getByRole('button', { name: 'compléter la fiche du projet' }).click();
  await expect(page.getByRole('tab', { name: 'Fiche projet' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText(/Méthode : Méthode simple, version 1\.3\.0/)).toBeVisible();
  await expect(page.getByText('Méthode Méthode')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Tableau de bord' }).click();
  await start.getByRole('button', { name: /ajouter un élément « Action »/ }).click();
  await dialog.getByLabel('Titre').fill('Relancer le fournisseur');
  await dialog.getByLabel('Échéance').fill(addDays(today, -3));
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(start).toBeHidden();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Préparer la recette');
  await dialog.getByLabel('Échéance').fill(addDays(today, 5));
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // R1 : retard visible dans la liste, le Kanban et le planning.
  await page.getByRole('tab', { name: 'Actions' }).click();
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('En retard');
  await expect(page.locator('tr[data-item-ref="A-2"]')).not.toContainText('En retard');
  await expect(page.locator('.view-list .view-toolbar')).toContainText('2 éléments');
  await shot(page, 'u1-r1-liste', { hideNotifications: true });
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-overdue="true"]')).toBeVisible();
  await expect(page.locator('.kanban-card[data-item-ref="A-2"] [data-overdue="true"]')).toHaveCount(0);
  await shot(page, 'u1-r1-kanban', { hideNotifications: true });
  await page.getByRole('tab', { name: 'Planning' }).click();
  await expect(page.locator('.timeline-row[data-item-ref="A-1"]')).toContainText('En retard');

  // R8 : le menu « Autre… » se ferme avec Échap et par un clic ailleurs.
  const more = page.getByRole('button', { name: 'Créer un autre type d’élément' });
  await expect(more).toContainText('Autre…');
  await more.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(more).toBeFocused();
  await more.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.getByRole('heading', { name: /Projet de démonstration/ }).click();
  await expect(page.getByRole('menu')).toBeHidden();

  // R2 : la décision s'enregistre sans fermer ni rouvrir la fiche.
  await more.click();
  await page.getByRole('menuitem', { name: 'Décision' }).click();
  await dialog.getByLabel('Titre').fill('Choisir le prestataire');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('tab', { name: 'Décisions' }).click();
  await page.getByRole('button', { name: 'Choisir le prestataire' }).click();
  await expect(dialog.getByRole('button', { name: 'Enregistrer la décision' })).toBeDisabled();
  await dialog.getByLabel('Décideur').fill('Alex Durand');
  await dialog.getByLabel('Date de décision').fill(today);
  await expect(dialog.getByTestId('transition-dirty-hint')).toBeVisible();
  await expect(dialog.getByText('Le champ « Décideur » doit être renseigné.')).toBeHidden();
  await expect(dialog.getByRole('button', { name: 'Enregistrer la décision' })).toBeEnabled();
  await shot(page, 'u1-r2-decision-saisie', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(dialog.locator('[data-state="prise"]')).toBeVisible();
  await expect(dialog).toBeVisible();
  await shot(page, 'u1-r2-decision-prise', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // R3 : compte rendu publié → « Marquer la réunion comme tenue » ; participants de la tenue dans la fiche.
  await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.getByLabel('Nom du participant').fill('Alex Durand');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await expect(r1.locator('tr[data-participant="Alex Durand"]')).toBeVisible();
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await r1.getByRole('button', { name: 'Générer le brouillon' }).click();
  await r1.getByRole('button', { name: 'Publier la version 1' }).click();
  const markHeld = r1.getByTestId('mark-held');
  await expect(markHeld).toContainText('Le compte rendu est publié');
  await markHeld.scrollIntoViewIfNeeded();
  await shot(page, 'u1-r3-proposer-tenue', { hideNotifications: true });
  await markHeld.getByRole('button', { name: 'Marquer la réunion comme tenue' }).click();
  await expect(r1.locator('[data-meeting-state="held"]')).toBeVisible();
  await expect(markHeld).toBeHidden();
  await r1.getByRole('button', { name: 'Fiche et statut' }).click();
  await expect(dialog.getByTestId('held-participants')).toContainText('Alex Durand');
  await shot(page, 'u1-r3-fiche-participants', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // R1 : la carte du projet signale le retard.
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card [data-overdue="true"]')).toContainText('1 élément en retard');
  await shot(page, 'u1-r1-carte-projet', { hideNotifications: true });

  // R12 : un clic sur « Méthodes » pendant la consultation d'une méthode ramène au catalogue.
  await page.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: 'Consulter « Méthode simple » v1.3.0' }).click();
  await expect(page.getByRole('button', { name: 'Retour au catalogue' })).toBeVisible();
  await page.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retour au catalogue' })).toBeHidden();
  await app.close();
});
