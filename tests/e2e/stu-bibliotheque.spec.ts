/**
 * stu-T3a — Méthodes prêtes à l'emploi (REV-PI-4, Q-STU-6) : rien n'est installé d'office ; l'administrateur ouvre
 * « Méthodes prêtes à l'emploi… », ajoute « Scrum : itérations courtes » et « Cycle en V » ; l'origine « Prête à l'emploi »
 * s'affiche, « Nouvelle version » n'est pas proposée ; un projet Scrum a ses onglets Risques, Budget, Réunions, Phases
 * alimentés par la méthode ; un projet Cycle en V démarre aux Exigences ; tout est conservé après redémarrage. Le cas du compte
 * observateur (Olga) a été retiré avec le travail en équipe (D-313).
 */
import { expect, test, type Locator } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { escapeRegExp } from '../helpers/texte-html';

/** Carte d'une version précise de la fenêtre « Méthodes prêtes à l'emploi » : un seul élément (mode strict). */
const carte = (list: Locator, cle: string, version: string) =>
  list.locator(`[data-library="${cle}"]`).filter({ has: list.page().getByRole('heading', { name: new RegExp(`v${escapeRegExp(version)}$`) }) });

test('ajout de méthodes prêtes à l’emploi, projet réel, redémarrage', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Prêtes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Prêtes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Prêtes');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const dialog = page.getByRole('dialog');

  // Rien d'office : aucune méthode prête à l'emploi au catalogue ni dans l'assistant de création.
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await expect(page.getByRole('radio', { name: /Méthode simple/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Scrum\s: itérations courtes|Kanban\s: flux continu|Cycle en V|Étapes contrôlées/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await rubrique(nav, 'Méthodes');
  await expect(page.locator('[data-method^="pret."]')).toHaveCount(0);
  // SM-12 : le tableau reste sans ligne de méthode prête à l'emploi ; la galerie montre les six méthodes de référence, pas encore dans l'espace.
  await expect(page.locator('[data-gallery-card]').filter({ hasText: 'Pas encore dans l’Espace de travail' })).toHaveCount(6);
  await expect(page.getByRole('button', { name: /^Utiliser la version 1\.0\.0 de «\s(Scrum\s: itérations courtes|Cycle en V)\s»/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  // Une carte par méthode, la plus récente (G-studio-1) ; les versions plus anciennes sont repliées dessous.
  await expect(dialog.getByRole('list', { name: 'Méthodes prêtes à l’emploi' }).locator('[data-library]')).toHaveCount(10);
  const list = dialog;
  await expect(list.locator('[data-library]')).toHaveCount(93); // + pret.flux 2.7.0 ; + une version avec le journal de chantier ; + trois versions de D-1231 et D-1232 ; + quatre avec « Invités et programme » (D-1112) ; + dix versions corrigées (D-870 à D-873) ; + cinq méthodes par type de projet (D-809), cinq versions « enseignements » (D-811), trois « anomalies » (D-803) ; trois versions « suivi des sprints » (D-709) ; dix versions de la suite de STU-08, huit 1.0.0, six 2.0.0 (SM-31, SM-32), AgilePM et SAFe (SM-36), dix versions « Registre des documents » (D-265), dix versions « mots du budget » (D-271, METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS) et dix versions « Réserve » (D-294) : les assertions par clé visent la carte de la 1.0.0
  await expect(carte(list, 'pret.services', '1.0.0')).toContainText('Services et changements (inspirée d’ITIL®)');
  await expect(carte(list, 'pret.etapes', '1.0.0')).toContainText('Étapes contrôlées (inspirée de PRINCE2®)');
  await expect(carte(list, 'pret.etapes', '1.0.0')).toContainText('Pas encore dans l’Espace de travail');
  await dialog.getByRole('button', { name: 'Ajouter à l’Espace de travail « Scrum : itérations courtes » v1.0.0', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Scrum : itérations courtes');
  await expect(page.locator('[data-origin="pret"]')).toHaveText('Prête à l’emploi');
  await expect(page.getByRole('button', { name: 'Nouvelle version' })).toHaveCount(0);
  await expect(page.locator('section[aria-labelledby="sv-phases"]')).toContainText('Lancement');

  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await expect(carte(list, 'pret.iterations_courtes', '1.0.0')).toContainText('Déjà dans l’Espace de travail');
  // Seule la 1.0.0 est ajoutée : la 2.0.0 et la 2.1.0 (D-265) de même nom restent proposées.
  await expect(dialog.getByRole('button', { name: 'Ajouter à l’Espace de travail « Scrum : itérations courtes » v1.0.0', exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Ajouter à l’Espace de travail « Scrum : itérations courtes » v2.0.0', exact: true })).toHaveCount(1);
  await expect(dialog.getByRole('button', { name: 'Ajouter à l’Espace de travail « Scrum : itérations courtes » v2.1.0', exact: true })).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Ajouter à l’Espace de travail « Cycle en V » v1.0.0', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await expect(page.locator('tr[data-method="pret.cycle_v@1.0.0"] [data-origin="pret"]')).toHaveText('Prête à l’emploi');
  await expect(page.getByRole('button', { name: /^Nouvelle version de «\sCycle en V\s»/ })).toHaveCount(0);
  // SM-12 : la carte non plus n'offre pas « Nouvelle version » (son nom, sous « Plus ▾ », serait « Nouvelle version depuis la version … »).
  await page.getByRole('button', { name: 'Plus d’actions pour « Cycle en V »', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Nouvelle version depuis la version 1\.0\.0 de «\sCycle en V\s»/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Exporter la version 1.0.0 de « Cycle en V »', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await dialog.getByRole('button', { name: 'Ajouter à l’Espace de travail « Hybride : jalons et itérations » v1.0.0', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();

  // Projet Scrum : onglets des modules alimentés par la méthode.
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Scrum\s: itérations courtes/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail habitants');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer cette étape' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Lancement');
  await ongletProjet(page, 'RAID', { exact: true });
  await expect(page.locator('[data-raid-section="risks"]')).toContainText('Aucun élément dans cette sélection');
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.locator('[data-finance="lignes"]')).toContainText('Aucune ligne budgétaire');
  await page.getByRole('button', { name: '+ Ligne budgétaire' }).click();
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
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Cycle en V/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte de la billetterie');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer cette étape' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Exigences');
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('.check-ko').first()).toContainText('Au moins une exigence est validée.');

  // Projet Hybride (stu-T3b) : cadrage par jalon, prérequis de la méthode.
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Hybride\s: jalons et itérations/ }).check();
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
  await rubrique(page, 'Méthodes');
  await expect(page.locator('[data-origin="pret"]')).toHaveCount(3);

  await app.close();
});
