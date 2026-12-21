/**
 * Tranche 1 — parcours réel dans l'application assemblée :
 * espace local → méthode simple → projet → action → plusieurs vues → fermeture → réouverture.
 * UC couverts (partiellement) : UC-01, UC-02, UC-04, UC-05, UC-10, UC-16, UC-37.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, kanbanSansStatut, launch, sandbox, shot } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { applyHostedDisplay, dragCardToColumn } from './helpers/kanban';
import { tabUntilFocused } from './helpers/keyboard';
import { ongletProjet, ongletsProjet, rubriqueProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { fermerFiche } from './helpers/fiche';

test('parcours complet de la tranche 1 avec redémarrage réel', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace DSI');
  const today = isoToday();

  // 1. Premier lancement : aucun espace, aucun serveur.
  let { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await expect(page.getByRole('heading', { name: 'Créer mon espace' })).toBeVisible();
  await shot(page, '01-accueil');

  // 2. Création de l'espace local.
  await page.getByLabel('Nom de l’espace').fill('Espace DSI');
  await page.getByLabel('Dossier de l’espace').fill(wsDir);
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI');
  await expect(page.getByText('Aucun projet pour l’instant')).toBeVisible();

  // 3. Choix explicite de la méthode simple puis création du projet.
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  // Audit du 2026-12-18 (C5) : le contenu de la méthode est replié sous « Que contient-elle ? ».
  await page.getByTestId('method-details').locator('summary').click();
  await expect(page.getByText(/Contenu :.*Tâches, Décisions, Réunions/)).toBeVisible();
  await shot(page, '02-choix-methode');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Paramètres avancés' }).click();
  await page.getByLabel('Code du projet').fill('INTRA');
  await page.getByLabel('Objectif').fill('Moderniser l’intranet municipal');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.15.0.')).toBeVisible();
  await kanbanSansStatut(page, { name: 'Refonte intranet' }); // le parcours vérifie le rangement libre (K-LIBRE) ; le mode « Oui », par défaut depuis D-321, a ses propres essais
  await expect(rubriqueProjet(page, 'Tableau de bord').and(page.locator('[aria-current="page"]'))).toBeVisible();
  await ongletProjet(page, 'Liste des tâches');

  // 4. Création d'une action.
  await page.getByRole('button', { name: '+ Tâche' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Recenser les besoins');
  await pickPerson(dialog.getByLabel('Responsable', { exact: true }), 'Alex');
  await dialog.getByLabel('Début').fill(today);
  await dialog.getByLabel('Échéance').fill(today);
  await dialog.getByLabel('Priorité').selectOption('haute');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // 5. Vue Liste.
  const listRow = page.locator('.view-list tr[data-item-ref="A-1"]');
  await expect(listRow).toContainText('Recenser les besoins');
  await expect(listRow).toContainText('À faire');
  await expect(listRow).toContainText('Haute');
  await shot(page, '03-liste');

  // 6. Vue Kanban : glisser l'action de « À faire » vers « En cours » (souris réelle, voir helpers/kanban.ts). K-LIBRE : le tableau
  // range la carte, il ne change pas son étape (D-66) ; l'étape se change dans la fiche, volet « Statut ».
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"]')).toContainText('Recenser les besoins');
  await dragCardToColumn(page, 'A-1', { name: 'En cours' });
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « À faire »');
  await ongletProjet(page, 'Liste des tâches');
  await expect(listRow).toContainText('À faire');
  await ongletProjet(page, 'Kanban');
  await page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open').click();
  await dialog.locator('aside[aria-label="Statut et historique"]').getByRole('button', { name: 'En cours', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'A-1 : En cours' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « En cours »');
  await shot(page, '04-kanban');

  // 7. Vue Planning et vue Calendrier : même objet, même référence.
  await ongletProjet(page, 'Planning');
  await expect(page.locator('.timeline-row[data-item-ref="A-1"] .timeline-bar')).toBeVisible();
  await shot(page, '05-planning');
  await ongletProjet(page, 'Calendrier');
  await expect(page.locator(`td[data-date="${today}"] [data-item-ref="A-1"]`)).toContainText('Recenser les besoins');
  await shot(page, '06-calendrier');

  // 8. Retour à la liste : le changement d'étape fait depuis la fiche y apparaît.
  await ongletProjet(page, 'Liste des tâches');
  await expect(listRow).toContainText('En cours');

  // 8 bis. Modification depuis la liste : visible dans le Kanban, le planning et le calendrier, même référence.
  await listRow.getByRole('button', { name: 'Recenser les besoins' }).click();
  await dialog.getByLabel('Titre').fill('Recenser les besoins des services');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await expect(listRow).toContainText('Recenser les besoins des services');
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-1"]')).toContainText('Recenser les besoins des services');
  await ongletProjet(page, 'Planning');
  await expect(page.locator('.timeline-row[data-item-ref="A-1"]')).toContainText('Recenser les besoins des services');
  await ongletProjet(page, 'Calendrier');
  await expect(page.locator(`td[data-date="${today}"] [data-item-ref="A-1"]`)).toContainText('Recenser les besoins des services');
  await ongletProjet(page, 'Liste des tâches');

  // 9. Workflow configurable : une décision ne peut être « prise » sans décideur ni date (explication visible).
  await page.getByRole('button', { name: 'Créer autre chose…' }).click();
  await page.getByRole('menuitem', { name: 'Décision' }).click();
  await dialog.getByLabel('Titre').fill('Choisir l’hébergement');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Registre des décisions');
  await page.getByRole('button', { name: 'Choisir l’hébergement' }).click();
  await expect(dialog.getByRole('button', { name: 'Enregistrer la décision' })).toBeDisabled();
  await expect(dialog.getByText('Le champ « Décideur » doit être renseigné.')).toBeVisible();
  await shot(page, '07-transition-bloquee');
  await fermerFiche(dialog);

  // 10. Fermeture complète de l'application.
  await app.close();

  // 11. Relance : l'espace est rouvert automatiquement avec ses données.
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI');
  await ouvrirProjet(page, 'Refonte intranet');
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.15.0.')).toBeVisible();
  await ongletProjet(page, 'Liste des tâches');
  const rowAfter = page.locator('.view-list tr[data-item-ref="A-1"]');
  await expect(rowAfter).toContainText('Recenser les besoins des services');
  await expect(rowAfter).toContainText('En cours');
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();

  // 12. Historique : auteur, changement de statut, création.
  await ongletProjet(page, 'Historique');
  const history = page.locator('.project-history');
  await expect(history).toContainText('Camille Test');
  await expect(history).toContainText('À faire → En cours');
  await shot(page, '08-historique-apres-redemarrage');

  // 13. Fiche projet : champ avancé conservé.
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByLabel('Objectif')).toHaveValue('Moderniser l’intranet municipal');
  await expect(page.getByLabel('Code')).toHaveValue('INTRA');
  await app.close();
});

test('changer d’espace puis rouvrir depuis la liste des espaces récents ; refus d’un dossier invalide', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Premier');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Premier'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Premier');

  await page.getByRole('button', { name: 'Changer d’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mes espaces' })).toBeVisible();

  await page.getByPlaceholder('Chemin d’un espace existant').fill(s.root);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('ne contient pas d’espace de travail');

  await page.getByRole('button', { name: /Premier/ }).first().click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Premier');
  await app.close();

  // Espace fermé volontairement puis application relancée : pas de réouverture forcée d'un espace absent.
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Premier');
  await app.close();
});

test('méthode vierge : projet utilisable sans configuration (UC-04)', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Vierge');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Vierge'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode vierge/ }).check();
  // Audit du 2026-12-18 (C5) : le contenu de la méthode est replié sous « Que contient-elle ? ».
  await page.getByTestId('method-details').locator('summary').click();
  await expect(page.getByText('Étapes : aucune étape imposée')).toBeVisible();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet minimal');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode vierge, version 1.1.0.')).toBeVisible();
  await kanbanSansStatut(page, { name: 'Projet minimal' }); // le parcours vérifie le rangement libre (K-LIBRE) ; le mode « Oui », par défaut depuis D-321, a ses propres essais
  // Outils offerts à tout projet depuis D-259 (intégration D-260) : Points d'avancement, RAID, Sondages, Schémas ; « Analyses »
  // selon la méthode depuis D-264 (absent d'une méthode fournie sans le bloc, passage borné BAO-22 R-1).
  await expect.poll(async () => ongletsProjet(page)).toEqual([
    // S6 (D-443) : espaces ; D-317 : registre des décisions (visas de documents).
    { famille: 'Tableau de bord', onglets: ['Tableau de bord', 'Points d’avancement'] },
    { famille: 'Tâches', onglets: ['Liste', 'Kanban', 'Calendrier'] },
    { famille: 'Planning', onglets: ['Dépendances'] },
    { famille: 'Risques et décisions', onglets: ['Risques et points ouverts', 'Registre des décisions'] },
    { famille: 'Réunions et communication', onglets: ['Communications', 'Sondages'] },
    { famille: 'Documents', onglets: ['Documents', 'Schémas', 'Imports'] },
    { famille: 'Fiche projet', onglets: ['Fiche projet', 'Historique', 'Éléments supprimés'] },
  ]);
  await page.getByRole('button', { name: '+ Action' }).click();
  await page.getByRole('dialog').getByLabel('Titre').fill('Première action');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
  await ongletProjet(page, 'Kanban');
  await dragCardToColumn(page, 'A-1', { name: 'Fait' });
  await expect(page.locator('.kanban-col[aria-label="Colonne Fait"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card')).toHaveCount(0);
  // K-LIBRE (D-66) : la carte est rangée dans « Fait », son étape reste « À faire » (la Liste le dit).
  await ongletProjet(page, 'Liste');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('À faire');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).not.toContainText('Fait');
  await ongletProjet(page, 'Kanban');

  // Le rangement est écrit par le noyau, pas seulement affiché : il survit à la fermeture complète ; l'étape reste celle de la Liste.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await ouvrirProjet(page, 'Projet minimal');
  await ongletProjet(page, 'Liste');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('À faire');
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col[aria-label="Colonne Fait"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await app.close();
});

/**
 * Changer l'étape d'une carte, sans glisser-déposer (WCAG 2.2, critère 2.5.7 « mouvements de glissement ») : depuis le Kanban,
 * la carte s'ouvre au clavier et la fiche propose un bouton par passage possible. K-LIBRE (D-66) : le tableau ne change plus
 * l'étape, la fiche est le seul chemin ; la carte reste dans sa colonne. Parcours entièrement à Tab, Entrée et Échap — aucun focus
 * donné d'autorité, aucun glisser —, puis relance.
 */
test('Kanban : changer l’étape d’une carte au clavier seul par la fiche, sans glisser-déposer ; la carte reste dans sa colonne', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Clavier');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Clavier'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode vierge/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet clavier');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode vierge, version 1.1.0.')).toBeVisible();
  await kanbanSansStatut(page, { name: 'Projet clavier' }); // le parcours vérifie le rangement libre (K-LIBRE) ; le mode « Oui », par défaut depuis D-321, a ses propres essais
  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Action au clavier');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();

  // 1. La carte s'atteint à Tab (bouton natif de la carte) et s'ouvre à Entrée.
  await tabUntilFocused(page, page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open'));
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('A-1');

  // 2. Le bouton de la transition « Fait » s'atteint à Tab dans la fiche et s'active à Entrée.
  const toDone = dialog.locator('aside[aria-label="Statut et historique"]').getByRole('button', { name: 'Fait', exact: true });
  await tabUntilFocused(page, toDone);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'A-1 : Fait' })).toBeVisible();
  await expect(dialog.locator('[data-state="fait"]')).toBeVisible();

  // 3. Échap ferme la fiche : la carte a changé d'étape (le texte sur la carte le dit), pas de colonne.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « Fait »');
  await expect(page.locator('.kanban-col[aria-label="Colonne Fait"] .kanban-card')).toHaveCount(0);

  // 4. Persistance : après fermeture complète et relance, état et historique sont conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await ouvrirProjet(page, 'Projet clavier');
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « Fait »');
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('À faire → Fait');
  await app.close();
});
