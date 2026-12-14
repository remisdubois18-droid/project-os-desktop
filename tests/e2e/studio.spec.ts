/**
 * Chantier B — Studio de méthodes, parcours réels dans l'application assemblée.
 * Parcours 2 « Méthode personnalisée » : UC-07, UC-08 (vues), UC-10, UC-12, UC-13 (publication, versions).
 * Parcours packs : UC-13 (export, import dans un autre espace, réimport identique, persistance).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { kanbanSansStatut, launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { applyHostedDisplay, dragCardToColumn } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';

async function createWorkspace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

async function openMethods(page: Page) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

test('parcours 2 : méthode personnalisée, de la copie à la nouvelle version', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await createWorkspace(page, join(s.workspaces, 'Studio'), 'Studio');

  // 1. Catalogue : méthodes fournies, publiées, sans projet.
  await openMethods(page);
  const simpleRow = page.locator('tr[data-method="builtin.simple@1.2.0"]');
  await expect(simpleRow).toContainText('Publiée');
  await expect(simpleRow).toContainText('Fournie');
  await shot(page, 'studio-01-catalogue');

  // 2. Copier « Méthode simple » : nouvelle clé user.*.
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.2.0' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Nom de la méthode')).toHaveValue('Méthode simple (copie)');
  await expect(dialog.getByLabel('Nom court de la méthode')).toHaveValue('user.methode_simple_copie');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode simple \(copie\)/ })).toBeVisible();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();

  // 3. Erreur de validation cliquable : elle ramène au champ fautif.
  await ouvrirReglagesDetailles(page);
  await page.getByLabel('Nom de la méthode').fill('');
  const validation = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(validation).toContainText(/\d+ problèmes? détectés? : [1-9]\d* bloquants?/);
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Statuts' }).click();
  await validation.getByRole('button', { name: 'Libellé obligatoire.' }).click();
  await expect(page.getByLabel('Nom de la méthode')).toBeFocused();
  await page.getByLabel('Nom de la méthode').fill('Méthode simple (copie)');
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();

  // 4. Ajouter à « Action » le champ « Charge (j) », nombre ≥ 0.
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await expect(page.getByRole('button', { name: /^Action/ })).toHaveAttribute('aria-current', 'true');
  await page.getByLabel('Libellé du nouveau champ').fill('Charge (j)');
  await page.getByLabel('Type du nouveau champ').selectOption({ label: 'Nombre' });
  await page.getByRole('button', { name: 'Ajouter le champ' }).click();
  const charge = page.getByRole('group', { name: 'Champ Charge (j)' });
  await expect(charge).toContainText('charge_j');
  await charge.getByLabel('Minimum').fill('0');
  await shot(page, 'studio-02-champ');

  // 5. Workflow des actions : transitions déclarées, état « En validation », transition conditionnée.
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Statuts' }).click();
  await page.getByRole('radio', { name: /^Déclarées/ }).check();
  await page.getByLabel('Libellé du nouveau statut').fill('En validation');
  await page.getByLabel('Catégorie du nouveau statut').selectOption('active');
  await page.getByRole('button', { name: 'Ajouter le statut' }).click();
  // Réordonnancement au clavier : « En validation » juste après « En cours ».
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Monter le statut En validation' }).press('Enter');
  await expect(page.getByLabel('Libellé du statut 3')).toHaveValue('En validation');
  await page.getByLabel('Depuis', { exact: true }).selectOption({ label: 'En cours' });
  await page.getByLabel('Vers', { exact: true }).selectOption({ label: 'En validation' });
  await page.getByRole('button', { name: 'Ajouter la transition' }).click();
  const transition = page.getByRole('group', { name: 'Transition En cours → En validation' });
  await transition.getByRole('button', { name: 'Ajouter une condition', exact: true }).click();
  await transition.getByLabel('Champ de la condition 1').selectOption({ label: 'Responsable' });
  await expect(transition.getByLabel('Opérateur de la condition 1')).toHaveValue('filled');
  await expect(transition).toContainText('Résumé : Responsable est renseigné.');
  await shot(page, 'studio-03-transition');

  // 6. Simulation : aucune alerte ; simulateur interactif fondé sur le moteur du noyau.
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(page.getByText(/Aucune alerte : aucun statut inaccessible/)).toBeVisible();
  await page.getByLabel('Statut actuel de l’exemple').selectOption({ label: 'En cours' });
  const results = page.getByRole('list', { name: 'Résultat de la simulation interactive' });
  await expect(results.locator('[data-target="en_validation"]')).toContainText('bloquée');
  await expect(results.locator('[data-target="en_validation"]')).toContainText('Le champ « Responsable » doit être renseigné.');
  await page.getByLabel('Responsable (exemple)').fill('Alex');
  await expect(results.locator('[data-target="en_validation"]')).toContainText('autorisée');
  await shot(page, 'studio-04-simulation');

  // 7. Enregistrer puis publier après confirmation explicite.
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await expect(dialog).toContainText('irréversible');
  await expect(dialog).toContainText('Simulation : aucune alerte.');
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: /Méthode simple \(copie\) v1\.0\.0/ })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Statuts Suivi des actions' })).toContainText('En cours → En validation : Responsable est renseigné');
  // Les propriétés UC-11 et UC-15 de la méthode copiée (formule, contrôles, blocage) sont conservées.
  const actionType = page.getByRole('article', { name: 'Type Action' });
  await expect(actionType).toContainText('calculé : (jours entre Début et Échéance + 1)');
  await expect(actionType).toContainText('L’échéance ne peut pas précéder la date de début.');
  await expect(page.getByRole('article', { name: 'Statuts Suivi des actions' })).toContainText('signale un blocage');
  await shot(page, 'studio-05-publiee');

  // 8. Créer un projet avec cette méthode, puis une action avec une charge.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet personnalisé');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('Méthode simple (copie) · v1.0.0')).toBeVisible();
  await kanbanSansStatut(page, { name: 'Projet personnalisé' }); // le parcours vérifie le rangement libre du tableau (K-LIBRE)
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Chiffrer la solution');
  await dialog.getByLabel('Charge (j)').fill('2.5');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Chiffrer la solution');

  // 9. Kanban : la colonne « En validation » existe ; K-LIBRE (D-66) : le tableau range les cartes, il ne passe aucune règle de la
  // méthode et ne change pas l'étape ; le passage sans responsable est bloqué et expliqué dans la fiche (volet « Statut »).
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col[aria-label="Colonne En validation"]')).toContainText('En validation');
  // Glisser à la souris réelle (helpers/kanban.ts) : le dépôt doit atteindre la colonne, le résultat est vérifié ici.
  await dragCardToColumn(page, 'A-1', { name: 'En cours' });
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'A-1 → En cours' })).toBeVisible();
  await dragCardToColumn(page, 'A-1', { name: 'En validation' });
  await expect(page.locator('.kanban-col[aria-label="Colonne En validation"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0); // rien n'est refusé : la carte est seulement rangée
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « À faire »');
  // Les règles de la méthode se jouent dans la fiche : « À faire » → « En cours » passe, puis « En validation » exige un responsable.
  await page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open').click();
  const status = dialog.locator('aside[aria-label="Statut et historique"]');
  await status.getByRole('button', { name: 'En cours', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'A-1 : En cours' })).toBeVisible();
  await expect(status.getByRole('button', { name: 'En validation', exact: true })).toBeDisabled();
  await expect(dialog.getByText('Le champ « Responsable » doit être renseigné.')).toBeVisible();
  await shot(page, 'studio-06-kanban-bloque');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.kanban-col[aria-label="Colonne En validation"] .kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « En cours »');

  // 10. Nouvelle version 1.1.0 modifiée et publiée ; le projet existant reste en 1.0.0.
  await openMethods(page);
  await expect(page.locator('tr[data-method="user.methode_simple_copie@1.0.0"] td').nth(4)).toHaveText('1');
  await page.getByRole('button', { name: 'Nouvelle version de « Méthode simple (copie) » v1.0.0' }).click();
  await expect(dialog.getByLabel('Version')).toHaveValue('1.1.0');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /v1\.1\.0/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByLabel('Description').fill('Version 1.1 : ajout d’une étape de recette.');
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Étapes' }).click();
  // Ajout au clavier : saisie puis Entrée.
  await page.getByLabel('Libellé de la nouvelle étape').fill('Recette');
  await page.getByLabel('Libellé de la nouvelle étape').press('Enter');
  await expect(page.getByLabel('Étape 1', { exact: true })).toHaveValue('Recette');
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.1.0' }).click();
  await expect(page.getByRole('heading', { name: /v1\.1\.0/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Étapes' })).toContainText('Recette');

  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projet personnalisé' }).click();
  await expect(page.getByText('Méthode simple (copie) · v1.0.0')).toBeVisible();
  await openMethods(page);
  await expect(page.locator('tr[data-method="user.methode_simple_copie@1.1.0"]')).toContainText('Publiée');
  await expect(page.locator('tr[data-method="user.methode_simple_copie@1.1.0"] td').nth(4)).toHaveText('0');
  await expect(page.locator('tr[data-method="user.methode_simple_copie@1.0.0"] td').nth(4)).toHaveText('1');
  await shot(page, 'studio-07-versions');
  await app.close();
});

test('packs : export, import dans un autre espace sans remplacement, persistance après redémarrage', async () => {
  const s = sandbox();
  const packFile = join(s.root, 'methode-partagee.json');
  let { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Source'), 'Source');

  // Méthode de l'espace publiée puis exportée vers un fichier choisi.
  await openMethods(page);
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode partagée');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode partagée v1\.0\.0/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await page.getByLabel('Nouveau type d’élément').fill('Tâche');
  await page.getByRole('button', { name: 'Ajouter le type' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Vues' }).click();
  await page.getByLabel('Libellé de la nouvelle vue').fill('Tableau');
  await page.getByLabel('Genre de la nouvelle vue').selectOption('kanban');
  await page.getByRole('button', { name: 'Ajouter la vue' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(page.getByRole('heading', { name: /Méthode partagée v1\.0\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Exporter…' }).click();
  await dialog.getByLabel('Fichier de destination').fill(packFile);
  await dialog.getByRole('button', { name: 'Exporter' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`Pack exporté : ${packFile}`)).toBeVisible();

  // Autre espace : aperçu, import, réimport identique sans effet.
  await page.getByRole('button', { name: 'Changer d’espace' }).click();
  await createWorkspace(page, join(s.workspaces, 'Cible'), 'Cible');
  await openMethods(page);
  await page.getByRole('button', { name: 'Importer un fichier' }).click();
  await dialog.getByLabel('Fichier du pack').fill(packFile);
  await dialog.getByRole('button', { name: 'Lire le pack' }).click();
  await expect(dialog.getByLabel('Aperçu du pack')).toContainText('Méthode partagée');
  await expect(dialog.getByLabel('Aperçu du pack')).toContainText('Types d’éléments : Tâche');
  await expect(dialog).toContainText('Nouvelle version');
  await shot(page, 'studio-08-apercu-import');
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: /Méthode partagée v1\.0\.0/ })).toBeVisible();
  await expect(page.getByText('Importée', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await page.getByRole('button', { name: 'Importer un fichier' }).click();
  await dialog.getByLabel('Fichier du pack').fill(packFile);
  await dialog.getByRole('button', { name: 'Lire le pack' }).click();
  await expect(dialog).toContainText('Déjà présente');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await app.close();

  // Redémarrage : la méthode importée est toujours là, utilisable pour un projet.
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Cible');
  await openMethods(page);
  await expect(page.locator('tr[data-method="user.methode_partagee@1.0.0"]')).toContainText('Importée');
  await app.close();
});

test('formules (UC-11) : concevoir, contrôler, prévisualiser, publier, utiliser dans un projet, redémarrer', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Formules'), 'Formules');
  let dialog = page.getByRole('dialog');

  // 1. Copie de la dernière « Méthode simple » ; trois champs pour Action dont un calculé.
  await openMethods(page);
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode chiffrée');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode chiffrée/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  for (const label of ['Charge (j)', 'Taux journalier', 'Coût (€)']) {
    await page.getByLabel('Libellé du nouveau champ').fill(label);
    await page.getByLabel('Type du nouveau champ').selectOption({ label: 'Nombre' });
    await page.getByRole('button', { name: 'Ajouter le champ' }).click();
  }
  const cout = page.getByRole('group', { name: 'Champ Coût (€)' });
  await cout.getByLabel('Champ calculé (formule)').check();
  await expect(cout.getByLabel('Obligatoire')).toHaveCount(0);

  // 2. Conception guidée : Multiplication de deux champs choisis dans des listes (aucun code saisi).
  await cout.getByLabel('Opération — Formule', { exact: true }).selectOption({ label: 'Multiplication' });
  await cout.getByLabel('Champ — Formule › valeur 1', { exact: true }).selectOption({ label: 'Charge (j) — nombre' });
  // Erreur compréhensible immédiate : un texte ne se multiplie pas.
  await cout.getByLabel('Champ — Formule › valeur 2', { exact: true }).selectOption({ label: 'Titre — texte' });
  await expect(cout).toContainText('La valeur 2 de « Multiplication » doit être un nombre : « Titre » est un texte.');
  await expect(cout.getByRole('status', { name: 'Contrôle de la formule de Coût (€)' })).toContainText('1 erreur');
  await cout.getByLabel('Champ — Formule › valeur 2', { exact: true }).selectOption({ label: 'Taux journalier — nombre' });
  await expect(cout.getByRole('status', { name: 'Contrôle de la formule de Coût (€)' })).toHaveText('Formule cohérente.');

  // 3. Aperçu sur des valeurs d'exemple, calculé par le moteur du noyau.
  const preview = cout.getByRole('region', { name: 'Aperçu de la formule de Coût (€)' });
  await expect(preview).toContainText('Résultat vide : « Charge (j) », « Taux journalier » ne sont pas renseignés');
  await preview.getByLabel('Charge (j) (exemple)').fill('2.5');
  await preview.getByLabel('Taux journalier (exemple)').fill('450');
  await expect(preview.getByRole('status')).toContainText('Résultat : 1125');
  await shot(page, 'studio-09-formule');

  // 4. Colonne « Coût (€) » dans la liste des actions, puis publication (simulation sans alerte).
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Vues' }).click();
  await page.getByLabel('Colonne à ajouter à la vue Actions').selectOption({ label: 'Coût (€)' });
  await page.getByRole('group', { name: 'Vue Actions' }).getByRole('button', { name: 'Ajouter la colonne' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante. Simulation : aucune alerte')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await expect(dialog).toContainText('Simulation : aucune alerte.');
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(page.getByRole('article', { name: 'Type Action' })).toContainText('calculé : (Charge (j) × Taux journalier)');

  // 5. Utilisation dans un projet : le coût est calculé à l'enregistrement.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode chiffrée/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet chiffré');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Développer le connecteur');
  await dialog.getByLabel('Charge (j)', { exact: true }).fill('2.5');
  await dialog.getByLabel('Taux journalier', { exact: true }).fill('450');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('1125');
  await app.close();

  // 6. Redémarrage : valeur conservée, puis recalculée après modification.
  ({ app, page } = await launch(s));
  dialog = page.getByRole('dialog');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projet chiffré' }).click();
  await ongletProjet(page, 'Actions');
  const row = page.locator('.view-list tr[data-item-ref="A-1"]');
  await expect(row).toContainText('1125');
  await row.getByRole('button', { name: 'Développer le connecteur' }).click();
  // Dans la fiche, le champ calculé est affiché en lecture seule (non saisissable).
  await expect(dialog.locator('output.computed-value').filter({ hasText: '1125' })).toContainText('calculé');
  await dialog.getByLabel('Charge (j)', { exact: true }).fill('3');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText('1350');
  await shot(page, 'studio-10-formule-projet');
  await app.close();
});
