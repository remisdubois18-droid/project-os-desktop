/**
 * D-595 et D-596, dans l'application assemblée : le Studio règle un champ sous condition, une liste liée et les champs demandés à un
 * changement de statut ; le projet créé avec cette méthode applique ces réglages.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { attendreEnregistre, fermerFiche } from './helpers/fiche';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

async function ajouterChamp(page: Page, libelle: string, type: string) {
  await page.getByLabel('Libellé du nouveau champ').fill(libelle);
  await page.getByLabel('Type du nouveau champ').selectOption({ label: type });
  await page.getByRole('button', { name: 'Ajouter le champ' }).click();
  return page.getByRole('group', { name: `Champ ${libelle}`, exact: true });
}

test('D-595, D-596 : du Studio à la fiche', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Champs');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Champs'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Champs');

  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.2.0' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Suivi des incidents');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();

  // Liste « Domaine », puis liste « Cause » qui en dépend.
  const domaine = await ajouterChamp(page, 'Domaine', 'Liste (un choix)');
  const options = async (champ: typeof domaine, noms: string[]) => {
    for (const nom of noms) {
      await champ.getByPlaceholder('Nouvelle option').fill(nom);
      await champ.getByRole('button', { name: 'Ajouter l’option' }).click();
    }
  };
  await options(domaine, ['Matériel', 'Logiciel']);
  const cause = await ajouterChamp(page, 'Cause', 'Liste (un choix)');
  await options(cause, ['Panne', 'Bogue']);
  await cause.getByLabel('Choix proposés selon').selectOption({ label: 'Domaine' });
  await cause.getByRole('group', { name: 'Cas où Panne est proposé' }).getByLabel('Matériel').check();
  await cause.getByRole('group', { name: 'Cas où Bogue est proposé' }).getByLabel('Logiciel').check();
  await shot(page, 'd595-01-liste-liee');

  // « Coût », en euros, affiché et obligatoire seulement pour le matériel.
  const cout = await ajouterChamp(page, 'Coût', 'Nombre');
  await cout.getByLabel('Présentation').selectOption({ label: 'Montant' });
  await expect(cout.locator('[data-format-sample]')).toHaveText(/Exemple\s: 1\s250,50\s€/u);
  for (const texte of ['Afficher seulement dans certains cas', 'Obligatoire seulement dans certains cas']) await cout.getByLabel(texte).check();
  for (const bloc of await cout.getByRole('group', { name: 'Conditions', exact: true }).all()) {
    await bloc.getByLabel('Champ de la condition 1').selectOption({ label: 'Domaine' });
    await bloc.getByLabel('Opérateur de la condition 1').selectOption({ label: 'est égal à' });
    await bloc.getByLabel('Valeur de la condition 1').selectOption({ label: 'Matériel' });
  }
  await expect(cout.locator('[data-field-summary]')).toHaveText(/obligatoire sous condition · affiché sous condition/);
  await shot(page, 'd595-02-condition');
  await ajouterChamp(page, 'Solution', 'Texte long');
  await ajouterChamp(page, 'Clos le', 'Date');

  // Terminer demande « Solution » et écrit la date du jour.
  await page.getByRole('tab', { name: 'Statuts' }).click();
  await page.getByRole('radio', { name: /^Seulement ceux de la liste/ }).check();
  const passage = page.getByRole('group', { name: /^Passage .*→ Terminée$/ }).first();
  await passage.getByLabel('Demander un champ').selectOption({ label: 'Solution' });
  await passage.getByLabel('Solution : réponse obligatoire').check();
  await passage.getByLabel('Mettre à jour un champ').selectOption({ label: 'Clos le' });
  await expect(passage.getByLabel('Mise à jour de Clos le', { exact: true })).toHaveValue('today');
  await shot(page, 'd596-01-champs-demandes');

  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('article', { name: 'Type Action' })).toContainText('affiché si Domaine est égal à « Matériel »');
  await expect(page.getByRole('main')).toContainText('demande Solution (obligatoire), met à jour : Clos le prend la date du jour');

  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Suivi des incidents/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Poste client');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Écran noir');
  await expect(dialog.getByLabel('Coût')).toHaveCount(0);
  await dialog.getByLabel('Domaine').selectOption({ label: 'Matériel' });
  await expect(dialog.getByLabel('Coût')).toBeVisible();
  await expect(dialog.getByLabel('Cause').locator('option', { hasText: 'Bogue' })).toHaveCount(0);
  await dialog.getByLabel('Cause').selectOption({ label: 'Panne' });
  await dialog.getByLabel('Coût').fill('120');
  await shot(page, 'd595-03-fiche');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Dans la fiche : changer le domaine vide la cause ; terminer demande la solution et date la clôture.
  await ongletProjet(page, 'Actions');
  await page.locator('.view-list tr[data-item-ref="A-1"]').getByRole('button', { name: /Écran noir/ }).first().click();
  await dialog.getByLabel('Domaine').selectOption({ label: 'Logiciel' });
  await attendreEnregistre(dialog);
  await expect(dialog.getByLabel('Cause')).toHaveValue('');
  await dialog.locator('section[aria-label="Statut"]').getByRole('button', { name: 'Terminée', exact: true }).click();
  const saisie = dialog.locator('.comment-box');
  await saisie.getByLabel('Solution').fill('Pilote remis à jour');
  await shot(page, 'd596-02-solution-demandee');
  await saisie.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await expect(dialog.getByLabel('Clos le')).not.toHaveValue('');
  await expect(dialog.getByLabel('Solution')).toHaveValue('Pilote remis à jour');
  await fermerFiche(dialog);

  // Depuis la liste : rouvrir d'une case, puis terminer redemande la solution, et « Annuler » remet celle d'avant.
  const ligne = page.locator('.view-list tr[data-item-ref="A-1"]');
  const statut = ligne.locator('[data-cell$=" state"]');
  await ligne.getByRole('checkbox', { name: /termin/i }).click();
  await expect(statut).not.toContainText('Terminée');
  await ligne.getByRole('checkbox', { name: /termin/i }).click();
  await expect(dialog).toContainText('A-1 : passer à « Terminée »');
  await dialog.getByLabel('Solution').fill('Écran remplacé');
  await shot(page, 'd596-03-depuis-la-liste');
  await dialog.getByRole('button', { name: 'Changer le statut' }).click();
  await expect(statut).toContainText('Terminée');
  await page.getByRole('button', { name: 'Annuler' }).last().click();
  await expect(statut).not.toContainText('Terminée');
  await ligne.getByRole('button', { name: /Écran noir/ }).first().click();
  await expect(dialog.getByLabel('Solution')).toHaveValue('Pilote remis à jour');
  await app.close();
});
