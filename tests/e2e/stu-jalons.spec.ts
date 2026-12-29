/**
 * stu-T1 — Jalons au Studio (REV-ST-3 a ; UC-09, UC-12). Une copie de la Méthode simple (sans aucune phase ni
 * aucun prérequis) reçoit au Studio deux phases, des éléments attendus, un prérequis « au moins une action terminée »
 * avec dérogation, et un jalon de clôture ; la simulation signale un prérequis impossible ; la méthode publiée
 * pilote un projet réel : refus tant que le prérequis manque, puis validation ; tout est conservé après redémarrage.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';
import { fermerFiche } from './helpers/fiche';

test('prérequis de jalon écrits au Studio, simulés, publiés puis appliqués à un projet', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Jalons Studio');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Jalons Studio'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Jalons Studio');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const dialog = page.getByRole('dialog');

  // Studio : copie de la Méthode simple, qui n'a ni phase ni prérequis.
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode à jalons');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Étapes' }).click();
  await expect(page.locator('#studio-phases')).not.toContainText('ne se modifient pas encore ici');
  for (const label of ['Cadrage', 'Réalisation']) {
    await page.getByLabel('Libellé de la nouvelle étape').fill(label);
    await page.getByRole('button', { name: 'Ajouter l’étape' }).click();
  }

  const liste = page.getByRole('navigation', { name: 'Étapes et réglages communs' });
  // Phase 1 : actions attendues ; prérequis « au moins une action terminée », dérogation permise.
  await liste.getByRole('button', { name: /^1\. Cadrage/ }).click(); // une seule fiche d'étape est rendue
  const phase1 = page.locator('#studio-phases-0');
  await phase1.getByRole('group', { name: /Éléments attendus dans l’étape 1/ }).getByLabel('Actions').check();
  await phase1.getByLabel('Libellé (jalon de sortie de l’étape 1)').fill('Validation du cadrage');
  await phase1.getByRole('group', { name: 'Ajouter un prérequis (jalon de sortie de l’étape 1)' }).getByRole('button', { name: '+ Au moins N éléments…' }).click();
  await expect(phase1.getByLabel('Nature du prérequis 1, jalon de sortie de l’étape 1')).toHaveValue('min_items');
  await phase1.getByLabel('Texte affiché du prérequis 1, jalon de sortie de l’étape 1').fill('Au moins une action du cadrage est terminée.');
  await phase1.getByLabel(/Exception justifiée permise/).check();

  // Jalon de clôture : « tous les éléments » sur les décisions. Exiger « En cours » est impossible (les décisions de la
  // Méthode simple n'ont aucun état en cours) : la simulation le signale ; « Terminé ou Annulé » est possible.
  await liste.getByRole('button', { name: 'Clôture du projet' }).click(); // le jalon de clôture a sa propre fiche
  const closure = page.locator('#studio-closure-card');
  await closure.getByRole('button', { name: '+ Tous les éléments…' }).click();
  const types = closure.getByRole('group', { name: 'Types d’éléments concernés (prérequis 1, jalon de clôture du projet)' });
  await types.getByLabel('Décisions').check();
  await types.getByLabel('Actions').uncheck();
  await closure.getByLabel('Texte affiché du prérequis 1, jalon de clôture du projet').fill('Aucune décision ne reste à instruire.');
  await closure.getByLabel('Opérateur de la condition 1').selectOption('eq');
  await closure.getByLabel('Valeur de la condition 1').selectOption({ label: 'En cours' });
  // SM-10 relance (constat 5) : le prérequis impossible est un bloquant de la barre de publication, compté comme tel (ARB-I-28) ; la phrase « aucune erreur bloquante » ne s'affiche plus.
  const validation = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(validation).toContainText(': 1 bloquant,');
  await expect(validation).not.toContainText('aucune erreur bloquante');
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(page.locator('.studio-finding-warning')).toContainText('« Aucune décision ne reste à instruire. » (jalon de clôture) ne peut jamais être rempli');
  await expect(page.locator('.studio-finding-warning')).toContainText('aucun statut de catégorie « En cours »');
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Étapes' }).click();
  await liste.getByRole('button', { name: 'Clôture du projet' }).click();
  // De retour dans la partie, le prérequis est replié sur une ligne : on le déplie pour corriger sa condition.
  await closure.getByRole('button', { name: 'Modifier le prérequis 1, jalon de clôture du projet' }).click();
  await closure.getByLabel('Opérateur de la condition 1').selectOption('neq');
  await closure.getByLabel('Valeur de la condition 1').selectOption({ label: 'À faire' });
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(page.locator('.studio-finding-warning')).toHaveCount(0);

  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();
  const viewer = page.locator('section[aria-labelledby="sv-phases"]');
  await expect(viewer).toContainText('Éléments attendus : Actions');
  await expect(viewer).toContainText('« Au moins une action du cadrage est terminée. » — Au moins 1 élément (Actions) de l’étape tels que Catégorie de statut est égal à « Terminé »');
  await expect(viewer).toContainText('exception justifiée permise');
  await expect(viewer).toContainText('« Aucune décision ne reste à instruire. » — Tous les éléments (Décisions) du projet : Catégorie de statut est différent de « À faire »');

  // Projet réel : le prérequis manque → pas de validation, dérogation possible ; refus motivé.
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode à jalons/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet jalonné au Studio');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Rédiger la note de cadrage');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('.check-ko').first()).toContainText('Au moins une action du cadrage est terminée.');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('radio', { name: 'Passage par exception justifiée' })).toBeVisible();
  await dialog.getByRole('radio', { name: 'Refusé' }).check();
  await dialog.getByLabel('Motif du refus').fill('Note de cadrage à terminer');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  const stepper = page.getByRole('list', { name: 'Étapes du projet' });
  await expect(stepper.locator('[aria-current="step"]')).toContainText('Cadrage');

  // L'action est terminée : le prérequis est rempli, validation, passage en réalisation.
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Rédiger la note de cadrage' }).click();
  await dialog.getByRole('button', { name: 'Terminée' }).click();
  await fermerFiche(dialog);
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('.check-ok').first()).toContainText('Au moins une action du cadrage est terminée.');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(stepper.locator('[aria-current="step"]')).toContainText('Réalisation');

  // Redémarrage réel : la méthode publiée garde ses prérequis.
  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: /^Consulter «\sMéthode à jalons\s» v/ }).click();
  await expect(page.locator('section[aria-labelledby="sv-phases"]')).toContainText('« Au moins une action du cadrage est terminée. »');
  await expect(page.locator('section[aria-labelledby="sv-phases"]')).toContainText('Jalon de clôture : 1 prérequis contrôlé avant la décision');
  await app.close();
});
