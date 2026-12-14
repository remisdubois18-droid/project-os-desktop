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
import { ongletProjet } from './helpers/onglets-projet';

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

  await page.getByLabel('Nom de l’espace').fill('Sortie');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Sortie'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Sortie');

  // ---------------------------------------------------------------- Assistant « Nouveau projet »
  // Étape du choix : rien de saisi, « Annuler » ferme directement.
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await expect(WIZARD(page)).toBeVisible();
  await WIZARD(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(WIZARD(page)).toBeHidden();
  await expect(CONFIRM(page)).toHaveCount(0);

  // Nom et un champ de la fiche renseignés : « Annuler » ouvre le dialogue ; « Continuer la saisie » garde tout.
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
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
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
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
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await WIZARD(page).getByRole('button', { name: 'Continuer' }).click();
  await WIZARD(page).getByLabel('Nom du projet').fill('Projet garde');
  await WIZARD(page).getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet garde/ })).toBeVisible();

  // ---------------------------------------------------------------- Onglets du projet au clavier (UI-04)
  // Flèche droite : le focus passe à l'onglet suivant de la liste sans l'activer ; Entrée l'active (activation manuelle).
  const firstTab = page.locator('[role="tablist"] [data-tab]').first();
  const secondTab = page.locator('[role="tablist"] [data-tab]').nth(1);
  await firstTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(secondTab).toBeFocused();
  await expect(firstTab).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(secondTab).toHaveAttribute('aria-selected', 'true');
  // Fin va au dernier ; un seul onglet dans la séquence Tab ; le panneau est relié à l'onglet actif.
  await page.keyboard.press('End');
  await expect(page.locator('[role="tablist"] [data-tab]').last()).toBeFocused();
  await expect(firstTab).toHaveAttribute('tabindex', '-1');
  const secondId = await secondTab.getAttribute('id');
  expect(secondId).toBeTruthy();
  await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', secondId!);

  // ---------------------------------------------------------------- Fiche d'un objet : création
  // Saisie puis « Annuler » : dialogue ; « Continuer la saisie » garde le titre.
  await page.getByRole('button', { name: '+ Action' }).click();
  const createDialog = page.getByRole('dialog', { name: 'Action — création' });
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
  await page.getByRole('dialog', { name: 'Action — création' }).getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Action — création' })).toBeHidden();
  await expect(CONFIRM(page)).toHaveCount(0);

  // Double clic sur « Créer » : un seul élément enregistré (double soumission empêchée).
  await page.getByRole('button', { name: '+ Action' }).click();
  const singleDialog = page.getByRole('dialog', { name: 'Action — création' });
  await singleDialog.getByLabel('Titre').fill('Une seule');
  await singleDialog.getByRole('button', { name: 'Créer' }).dblclick();
  await expect(singleDialog).toBeHidden();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('tr', { hasText: 'Une seule' })).toHaveCount(1);

  // ---------------------------------------------------------------- Fiche d'un objet : modification
  await page.getByRole('button', { name: '+ Action' }).click();
  await page.getByRole('dialog', { name: 'Action — création' }).getByLabel('Titre').fill('Tâche gardée');
  await page.getByRole('dialog', { name: 'Action — création' }).getByRole('button', { name: 'Créer' }).click();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Tâche gardée' }).click();
  const editDialog = page.getByRole('dialog', { name: /— Tâche gardée/ });
  await expect(editDialog.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await editDialog.getByLabel('Titre').fill('Tâche renommée');
  await expect(editDialog.getByText('Modifications non enregistrées')).toBeVisible();
  await editDialog.getByRole('button', { name: 'Annuler' }).click();
  // « Enregistrer et fermer » : enregistre, puis ferme — la valeur est relue au prochain affichage.
  await CONFIRM(page).getByRole('button', { name: 'Enregistrer et fermer' }).click();
  await expect(CONFIRM(page)).toBeHidden();
  await expect(editDialog).toBeHidden();
  await page.getByRole('button', { name: 'Tâche renommée' }).click();
  await expect(page.getByRole('dialog', { name: /— Tâche renommée/ }).getByLabel('Titre')).toHaveValue('Tâche renommée');
  // Abandonner en modification : la valeur enregistrée reste.
  await page.getByRole('dialog', { name: /— Tâche renommée/ }).getByLabel('Titre').fill('Tâche perdue');
  await page.getByRole('dialog', { name: /— Tâche renommée/ }).getByRole('button', { name: 'Annuler' }).click();
  await CONFIRM(page).getByRole('button', { name: 'Abandonner les modifications' }).click();
  await page.getByRole('button', { name: 'Tâche renommée' }).click();
  await expect(page.getByRole('dialog', { name: /— Tâche renommée/ }).getByLabel('Titre')).toHaveValue('Tâche renommée');
  await page.getByRole('dialog', { name: /— Tâche renommée/ }).getByRole('button', { name: 'Fermer', exact: true }).click();

  // ---------------------------------------------------------------- Fiche projet : changement de contexte
  await ongletProjet(page, 'Fiche projet');
  const sheetName = page.getByLabel('Nom du projet');
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await sheetName.fill('Projet gardé');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  // Autre onglet refusé : on reste, saisie gardée ; accepté : on part, rien n'est enregistré.
  await page.getByRole('tab', { name: 'Actions' }).click();
  await fenetre('Continuer la saisie');
  expect(seen).toHaveLength(1);
  await expect(page.getByRole('tab', { name: 'Fiche projet' })).toHaveAttribute('aria-selected', 'true');
  await expect(sheetName).toHaveValue('Projet gardé');
  await page.getByRole('tab', { name: 'Actions' }).click();
  await fenetre('Quitter sans enregistrer');
  expect(seen).toHaveLength(2);
  await expect(page.getByRole('tab', { name: 'Actions' })).toHaveAttribute('aria-selected', 'true');
  // La saisie n'a pas été enregistrée au passage (jamais d'enregistrement automatique).
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByLabel('Nom du projet')).toHaveValue('Projet garde');
  // Enregistrée : départ direct, sans dialogue.
  await page.getByLabel('Nom du projet').fill('Projet gardé');
  await page.getByRole('button', { name: 'Enregistrer la fiche' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await ongletProjet(page, 'Actions');
  await expect(page.getByRole('tab', { name: 'Actions' })).toHaveAttribute('aria-selected', 'true');
  await expect(CONFIRM(page)).toHaveCount(0);
  expect(seen).toHaveLength(2);

  expect(natives, 'aucune boîte du système').toEqual([]);
  expect(seen.every((m) => m === 'Des modifications ne sont pas enregistrées. Quitter sans les enregistrer ?')).toBe(true);
  await app.close();
});
