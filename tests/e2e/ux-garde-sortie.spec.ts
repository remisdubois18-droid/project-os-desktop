/**
 * CH-68 tranche A (UI-02, UI-03, UI-04) — sortie protégée d'une saisie non enregistrée, dans l'application assemblée.
 * Fiche d'un objet (création et modification) : « Annuler », la croix, Échap ou le fond ouvrent le dialogue
 * « Continuer la saisie / Abandonner les modifications / Enregistrer et fermer » quand la saisie diffère de
 * l'enregistré — Échap sur le dialogue n'annule que lui ; sans modification la fermeture est directe. La fiche
 * projet : un changement d'onglet avec une saisie « salie » demande confirmation (fenêtre de l'application, même règle que la
 * garde du Studio) ; enregistrée, le départ est direct. L'assistant « Nouveau projet » : même protection, et un
 * changement de méthode qui perdrait des champs saisis avertit d'abord. Onglets du projet au clavier (UI-04) :
 * flèche droite déplace le focus, Entrée active.
 * Parcours voisin existant (même règle pour le Studio) : `tests/e2e/studio-garde-sortie.spec.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { espaceProjet, ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { enregistrerFicheProjet, fermerFiche, phraseFiche } from './helpers/fiche';

const CONFIRM = (page: Page) => page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
const WIZARD = (page: Page) => page.getByRole('dialog', { name: /Nouveau projet/ });

test('saisie non enregistrée : dialogue de sortie dans les formulaires du projet, onglets au clavier', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  // W5-1 : le changement d'onglet avec une saisie non enregistrée passe par la fenêtre de l'application, jamais par la boîte
  // du système (`page.on('dialog')` fait échouer l'essai). `fenetre` relève la phrase posée et donne la réponse.
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  const seen: string[] = [];
  const fenetre = async (bouton: 'Continuer la saisie' | 'Quitter sans enregistrer') => {
    await expect(CONFIRM(page)).toBeVisible();
    seen.push(await CONFIRM(page).getByRole('paragraph').innerText());
    await CONFIRM(page).getByRole('button', { name: bouton }).click();
    await expect(CONFIRM(page)).toBeHidden();
  };

  await page.getByLabel('Nom de l’Espace de travail').fill('Sortie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Sortie'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Sortie');

  // ---------------------------------------------------------------- Assistant « Nouveau projet »
  // Étape du choix : rien de saisi, « Annuler » ferme directement.
  await nouveauProjet(page);
  await expect(WIZARD(page)).toBeVisible();
  await WIZARD(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(WIZARD(page)).toBeHidden();
  await expect(CONFIRM(page)).toHaveCount(0);

  // Nom et un champ de la fiche renseignés : « Annuler » ouvre le dialogue ; « Continuer la saisie » garde tout.
  await nouveauProjet(page);
  await WIZARD(page).getByRole('button', { name: 'Continuer' }).click();
  await WIZARD(page).getByLabel('Nom du projet').fill('Projet garde');
  await WIZARD(page).getByLabel('Objectif').fill('Vérifier la garde de sortie');
  await WIZARD(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(CONFIRM(page)).toBeVisible();
  await CONFIRM(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(CONFIRM(page)).toBeHidden();
  await expect(WIZARD(page).getByLabel('Nom du projet')).toHaveValue('Projet garde');
  await expect(WIZARD(page).getByLabel('Objectif')).toHaveValue('Vérifier la garde de sortie');
  // « Enregistrer et fermer » proposé (formulaire valide) : ici on abandonne — rien n'est créé.
  await WIZARD(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(CONFIRM(page).getByRole('button', { name: 'Enregistrer et fermer' })).toBeVisible();
  await CONFIRM(page).getByRole('button', { name: 'Abandonner les modifications' }).click();
  await expect(WIZARD(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Projet garde' })).toHaveCount(0);

  // Changement de méthode qui perdrait des champs saisis : averti d'abord ; refus → la méthode ne change pas.
  await nouveauProjet(page);
  await WIZARD(page).getByRole('button', { name: 'Continuer' }).click();
  await WIZARD(page).getByLabel('Objectif').fill('Sera perdu avec une méthode vierge');
  await WIZARD(page).getByRole('button', { name: 'Retour' }).click();
  // W4-4 : l'avertissement est la fenêtre de l'application (pas une boîte du système).
  const CHANGER = page.getByRole('dialog', { name: 'Changer de méthode ?' });
  await WIZARD(page).getByRole('radio', { name: /Méthode vierge/ }).click();
  await expect(CHANGER).toContainText('Changer de méthode');
  await CHANGER.getByRole('button', { name: 'Garder la méthode' }).click();
  await expect(CHANGER).toBeHidden();
  await expect(WIZARD(page).getByRole('radio', { name: /Méthode simple/ })).toBeChecked();
  await WIZARD(page).getByRole('radio', { name: /Méthode vierge/ }).click();
  await CHANGER.getByRole('button', { name: 'Changer de méthode' }).click();
  await expect(CHANGER).toBeHidden();
  await expect(WIZARD(page).getByRole('radio', { name: /Méthode vierge/ })).toBeChecked();
  await WIZARD(page).getByRole('button', { name: 'Continuer' }).click();
  await expect(WIZARD(page).getByLabel('Objectif')).toHaveCount(0);
  // Nom renseigné → saisie non enregistrée : « Annuler » repasse par le dialogue, abandon sans rien créer.
  await WIZARD(page).getByLabel('Nom du projet').fill('Jetable');
  await WIZARD(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(CONFIRM(page)).toBeVisible();
  await CONFIRM(page).getByRole('button', { name: 'Abandonner les modifications' }).click();

  // Un vrai projet pour la suite.
  await nouveauProjet(page);
  await WIZARD(page).getByRole('button', { name: 'Continuer' }).click();
  await WIZARD(page).getByLabel('Nom du projet').fill('Projet garde');
  await WIZARD(page).getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet garde/ })).toBeVisible();

  // ---------------------------------------------------------------- Menu du projet au clavier (UI-04, D-348)
  // Les rubriques du projet sont des boutons dans l'ordre de tabulation : Tab passe à la suivante sans l'ouvrir ; Entrée
  // l'ouvre ; le panneau montre la rubrique ouverte.
  const entrees = page.getByRole('navigation', { name: 'Menu du projet' }).locator('[data-tab]');
  const firstTab = entrees.first();
  const secondTab = entrees.nth(1);
  await expect(firstTab).toHaveAttribute('aria-current', 'page');
  await firstTab.focus();
  // L'étoile de la rubrique ouverte est entre les deux (D-1417).
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Rubrique favorite' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(secondTab).toBeFocused();
  await expect(firstTab).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Enter');
  await expect(secondTab).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-project-panel]')).toHaveAttribute('data-project-panel', (await secondTab.getAttribute('data-tab'))!);

  // ---------------------------------------------------------------- Fiche d'un objet : création
  // Saisie puis « Annuler » : dialogue ; « Continuer la saisie » garde le titre. « + Action » est sur le tableau de bord (D-434).
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await page.getByRole('button', { name: '+ Action' }).click();
  const createDialog = page.getByRole('dialog', { name: 'Ajouter : Action' });
  await createDialog.getByLabel('Titre').fill('Première tâche');
  await createDialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(CONFIRM(page)).toBeVisible();
  await expect(createDialog).toBeVisible(); // la fiche reste ouverte sous le dialogue
  await CONFIRM(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(createDialog.getByLabel('Titre')).toHaveValue('Première tâche');
  // Échap : le dialogue de sortie s'ouvre ; Échap sur lui n'annule que lui, la fiche reste.
  await page.keyboard.press('Escape');
  await expect(CONFIRM(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(CONFIRM(page)).toBeHidden();
  await expect(createDialog.getByLabel('Titre')).toHaveValue('Première tâche');
  // « Abandonner » ne crée rien ; sans saisie, la croix ferme directement, sans dialogue.
  await createDialog.getByRole('button', { name: 'Annuler' }).click();
  await CONFIRM(page).getByRole('button', { name: 'Abandonner les modifications' }).click();
  await expect(createDialog).toBeHidden();
  await page.getByRole('button', { name: '+ Action' }).click();
  await page.getByRole('dialog', { name: 'Ajouter : Action' }).getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Ajouter : Action' })).toBeHidden();
  await expect(CONFIRM(page)).toHaveCount(0);

  // Double clic sur « Créer » : un seul élément enregistré (double soumission empêchée).
  await page.getByRole('button', { name: '+ Action' }).click();
  const singleDialog = page.getByRole('dialog', { name: 'Ajouter : Action' });
  await singleDialog.getByLabel('Titre').fill('Une seule');
  await singleDialog.getByRole('button', { name: 'Créer' }).dblclick();
  await expect(singleDialog).toBeHidden();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('tr', { hasText: 'Une seule' })).toHaveCount(1);

  // ---------------------------------------------------------------- Fiche d'un objet : modification
  await page.getByRole('button', { name: '+ Action' }).click();
  await page.getByRole('dialog', { name: 'Ajouter : Action' }).getByLabel('Titre').fill('Tâche gardée');
  await page.getByRole('dialog', { name: 'Ajouter : Action' }).getByRole('button', { name: 'Créer' }).click();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Tâche gardée' }).click();
  const editDialog = page.getByRole('dialog', { name: /— Tâche gardée/ });
  await expect(phraseFiche(editDialog)).toHaveText('Chaque champ s’enregistre quand vous le quittez.');
  await editDialog.getByLabel('Titre').fill('Tâche renommée');
  // D-478 : « Fermer » enregistre le champ en cours, sans question — la valeur est relue au prochain affichage.
  await fermerFiche(editDialog);
  await expect(CONFIRM(page)).toHaveCount(0);
  await expect(editDialog).toBeHidden();
  await page.getByRole('button', { name: 'Tâche renommée' }).click();
  await expect(page.getByRole('dialog', { name: /— Tâche renommée/ }).getByLabel('Titre')).toHaveValue('Tâche renommée');
  // Saisie qui ne peut pas être enregistrée (titre vide) : la garde le dit ; abandonner garde la valeur enregistrée.
  await page.getByRole('dialog', { name: /— Tâche renommée/ }).getByLabel('Titre').fill('');
  await page.getByRole('dialog', { name: /— Tâche renommée/ }).locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();
  await CONFIRM(page).getByRole('button', { name: 'Abandonner les modifications' }).click();
  await page.getByRole('button', { name: 'Tâche renommée' }).click();
  await expect(page.getByRole('dialog', { name: /— Tâche renommée/ }).getByLabel('Titre')).toHaveValue('Tâche renommée');
  await fermerFiche(page.getByRole('dialog', { name: /— Tâche renommée/ }));

  // ---------------------------------------------------------------- Fiche projet : changement de contexte
  await ongletProjet(page, 'Fiche projet');
  const sheetName = page.getByLabel('Nom du projet');
  const phrase = page.getByTestId('sheet-save-state');
  await expect(phrase).toHaveText('Chaque champ s’enregistre quand vous le quittez.');
  await sheetName.fill('Projet gardé');
  await expect(phrase).toHaveText('Votre saisie s’enregistre en quittant le champ.');
  // UXE-16 : partir enregistre le champ en cours, sans question.
  await espaceProjet(page, 'Tâches').click();
  await expect(rubriqueProjet(page, 'Actions')).toHaveAttribute('aria-current', 'page');
  await expect(CONFIRM(page)).toHaveCount(0);
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByLabel('Nom du projet')).toHaveValue('Projet gardé');
  // Saisie qui ne peut pas être enregistrée (nom vide) : la question vient ; refusée, on reste ; acceptée, la valeur enregistrée revient.
  await page.getByLabel('Nom du projet').fill('');
  await espaceProjet(page, 'Tâches').click();
  await fenetre('Continuer la saisie');
  expect(seen).toHaveLength(1);
  await expect(phrase).toHaveText('Non enregistré : « Nom du projet », à corriger.');
  await expect(rubriqueProjet(page, 'Fiche projet')).toHaveAttribute('aria-current', 'page');
  await espaceProjet(page, 'Tâches').click();
  await fenetre('Quitter sans enregistrer');
  expect(seen).toHaveLength(2);
  await expect(rubriqueProjet(page, 'Actions')).toHaveAttribute('aria-current', 'page');
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByLabel('Nom du projet')).toHaveValue('Projet gardé');
  // Retour en arrière : la valeur d'avant le dernier enregistrement.
  await page.getByLabel('Nom du projet').fill('Projet essai');
  await enregistrerFicheProjet(page);
  await page.getByRole('button', { name: 'Annuler la dernière modification' }).click();
  await expect(page.getByLabel('Nom du projet')).toHaveValue('Projet gardé');
  await enregistrerFicheProjet(page);
  await ongletProjet(page, 'Actions');
  await expect(rubriqueProjet(page, 'Actions')).toHaveAttribute('aria-current', 'page');
  await expect(CONFIRM(page)).toHaveCount(0);
  expect(seen).toHaveLength(2);

  expect(natives, 'aucune boîte du système').toEqual([]);
  expect(seen.every((m) => m === 'Des modifications ne sont pas enregistrées. Que souhaitez-vous faire ?')).toBe(true);
  await app.close();
});
