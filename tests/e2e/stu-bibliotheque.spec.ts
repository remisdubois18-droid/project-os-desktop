/**
 * stu-T3a — Méthodes prêtes à l'emploi (REV-PI-4, Q-STU-6) : rien n'est installé d'office ; l'administrateur ouvre
 * « Méthodes prêtes à l'emploi… », ajoute « Scrum : itérations courtes » et « Cycle en V » ; l'origine « Prête à l'emploi »
 * s'affiche, « Nouvelle version » n'est pas proposée ; un projet Scrum a ses onglets Risques, Budget, Réunions, Phases
 * alimentés par la méthode ; un projet Cycle en V démarre aux Exigences ; tout est conservé après redémarrage ; un compte
 * observateur (Olga) consulte la bibliothèque sans pouvoir ajouter.
 */
import { expect, test, type Locator } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, passerEnEquipe, creerCompte } from './app';
import { ongletProjet } from './helpers/onglets-projet';

/** Carte d'une version précise de la fenêtre « Méthodes prêtes à l'emploi » : un seul élément (mode strict). */
const carte = (list: Locator, cle: string, version: string) =>
  list.locator(`[data-library="${cle}"]`).filter({ has: list.page().getByRole('heading', { name: new RegExp(`v${version.replace(/\./g, '\\.')}$`) }) });

test('ajout de méthodes prêtes à l’emploi, projet réel, redémarrage', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Prêtes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Prêtes'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Prêtes');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const dialog = page.getByRole('dialog');

  // Rien d'office : aucune méthode prête à l'emploi au catalogue ni dans l'assistant de création.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await expect(page.getByRole('radio', { name: /Méthode simple/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Scrum : itérations courtes|Kanban : flux continu|Cycle en V|Étapes contrôlées/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.locator('[data-method^="pret."]')).toHaveCount(0);
  // SM-12 : le tableau reste sans ligne de méthode prête à l'emploi ; la galerie montre les six méthodes de référence, pas encore dans l'espace.
  await expect(page.locator('[data-gallery-card]').filter({ hasText: 'Pas encore dans l’espace' })).toHaveCount(6);
  await expect(page.getByRole('button', { name: /^Utiliser la version 1\.0\.0 de « (Scrum : itérations courtes|Cycle en V) »/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  const list = dialog.getByRole('list', { name: 'Méthodes prêtes à l’emploi' });
  await expect(list.locator('[data-library]')).toHaveCount(46); // huit 1.0.0, six 2.0.0 (SM-31, SM-32), AgilePM et SAFe (SM-36), dix versions « Registre des documents » (D-265), dix versions « mots du budget » (D-271, METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) et dix versions « Réserve » (D-294) : les assertions par clé visent la carte de la 1.0.0
  await expect(carte(list, 'pret.services', '1.0.0')).toContainText('Services et changements (inspirée d’ITIL®)');
  await expect(carte(list, 'pret.etapes', '1.0.0')).toContainText('Étapes contrôlées (inspirée de PRINCE2®)');
  await expect(carte(list, 'pret.etapes', '1.0.0')).toContainText('Pas encore dans l’espace');
  await dialog.getByRole('button', { name: 'Ajouter à l’espace « Scrum : itérations courtes » v1.0.0', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Scrum : itérations courtes');
  await expect(page.locator('[data-origin="pret"]')).toHaveText('Prête à l’emploi');
  await expect(page.getByRole('button', { name: 'Nouvelle version' })).toHaveCount(0);
  await expect(page.locator('#sv-phases').locator('..')).toContainText('Lancement');

  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await expect(carte(list, 'pret.iterations_courtes', '1.0.0')).toContainText('Déjà dans l’espace');
  // Seule la 1.0.0 est ajoutée : la 2.0.0 et la 2.1.0 (D-265) de même nom restent proposées.
  await expect(dialog.getByRole('button', { name: 'Ajouter à l’espace « Scrum : itérations courtes » v1.0.0', exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Ajouter à l’espace « Scrum : itérations courtes » v2.0.0', exact: true })).toHaveCount(1);
  await expect(dialog.getByRole('button', { name: 'Ajouter à l’espace « Scrum : itérations courtes » v2.1.0', exact: true })).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Ajouter à l’espace « Cycle en V » v1.0.0', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await expect(page.locator('tr[data-method="pret.cycle_v@1.0.0"] [data-origin="pret"]')).toHaveText('Prête à l’emploi');
  await expect(page.getByRole('button', { name: /^Nouvelle version de « Cycle en V »/ })).toHaveCount(0);
  // SM-12 : la carte non plus n'offre pas « Nouvelle version » (son nom, sous « Plus ▾ », serait « Nouvelle version depuis la version … »).
  await page.getByRole('button', { name: 'Plus d’actions pour « Cycle en V »', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Nouvelle version depuis la version 1\.0\.0 de « Cycle en V »/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Exporter la version 1.0.0 de « Cycle en V »', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await dialog.getByRole('button', { name: 'Ajouter à l’espace « Hybride : jalons et itérations » v1.0.0', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();

  // Projet Scrum : onglets des modules alimentés par la méthode.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Scrum : itérations courtes/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail habitants');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer cette étape' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Lancement');
  await ongletProjet(page, 'Risques', { exact: true });
  await expect(page.locator('[data-risks="registre"]')).toContainText('Aucun risque');
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.locator('[data-finance="lignes"]')).toContainText('Aucune ligne budgétaire.');
  await page.getByRole('button', { name: 'Nouvel élément : Ligne budgétaire' }).click();
  await dialog.getByLabel('Objet de la dépense').fill('Licences');
  await dialog.getByLabel('Catégorie').selectOption({ label: 'Logiciel' });
  await dialog.getByLabel('Montant prévu').fill('1500');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-finance="lignes"]')).toContainText('Licences');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await expect(dialog.getByLabel('Type de réunion')).toContainText('Revue du sprint');
  await dialog.getByLabel('Objet').fill('Rétrospective du sprint 1');
  await dialog.getByLabel('Date de la réunion').fill('2026-11-13');
  await dialog.getByLabel('Type de réunion').selectOption({ label: 'Rétrospective' });
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Réunions du projet' })).toContainText('Rétrospective');
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('.check-ko').first()).toContainText('La vision du produit est écrite.');

  // Projet Cycle en V : première phase Exigences, prérequis de la méthode.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Cycle en V/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte de la billetterie');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer cette étape' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Exigences');
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('.check-ko').first()).toContainText('Au moins une exigence est validée.');

  // Projet Hybride (stu-T3b) : cadrage par jalon, prérequis de la méthode.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Hybride : jalons et itérations/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail des associations');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer cette étape' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Cadrage');
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('.check-ko').first()).toContainText('Objectifs et périmètre sont écrits.');

  // Redémarrage : méthodes et projet conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.locator('[data-origin="pret"]')).toHaveCount(3);

  // Olga, observatrice : consulte la bibliothèque, sans bouton d'ajout (droit réglé dans la grille).
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Membres et rôles', exact: true }).click();
  await passerEnEquipe(page);
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await creerCompte(page, 'Olga');
  await expect(page.getByRole('table', { name: 'Comptes' })).toContainText('Olga');
  await page.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau rôle…' }).click();
  await page.getByRole('dialog').getByLabel('Nom du rôle').fill('Observation');
  await page.getByRole('dialog').getByLabel('Partir de').selectOption('preset:observateur');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer le rôle' }).click();
  const roleDialog = page.getByRole('dialog', { name: 'Rôle « Observation »' });
  await roleDialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(roleDialog).toBeHidden();
  await page.getByRole('tab', { name: 'Attributions' }).click();
  await page.getByLabel('Compte', { exact: true }).selectOption({ label: 'Olga' });
  await page.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Observation' });
  await page.getByLabel('Portée', { exact: true }).selectOption({ label: 'Tout l’espace' });
  await page.getByRole('button', { name: 'Attribuer' }).click();
  await page.getByLabel('Choisir mon compte').selectOption({ label: 'Olga' });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Olga');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  const olgaList = page.getByRole('dialog').getByRole('list', { name: 'Méthodes prêtes à l’emploi' });
  await expect(carte(olgaList, 'pret.cycle_v', '1.0.0')).toContainText('Déjà dans l’espace');
  await expect(page.getByRole('dialog')).toContainText('il n’a pas le droit de les ajouter');
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Ajouter à l’espace/ })).toHaveCount(0);
  await app.close();
});
