/**
 * stu-T4 — Changer la méthode d'un projet vers une copie (REV-ST-1, UC-14), dans l'application réelle : « Travaux » sur la
 * Méthode simple ; copie « Méthode Maison » faite et publiée au Studio ; la fiche du projet propose « Changer pour une copie
 * de cette méthode » ; examen (avertissement sur les modèles de documents), passage, historique qui nomme les deux méthodes,
 * annulation qui rend la méthode d'origine ; conservé après redémarrage. stu-T4-c : la disposition personnelle du tableau de
 * bord (« Dernières modifications » masqué) est annoncée à l'examen et reprise pour la copie, sans quitter la méthode d'origine ;
 * une copie déjà utilisée par un projet n'est pas touchée (aucune annonce, son tableau de bord reste le sien).
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { gesteEncart } from './helpers/encarts';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { deplierDetailTableauDeBord } from './helpers/blocs-replies';

test('passage d’un projet à une copie de sa méthode, puis annulation', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Maison');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Maison'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Maison');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const dialog = page.getByRole('dialog');

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Travaux');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.17.0.')).toBeVisible();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Commander les fournitures');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Tableau de bord personnel sur la méthode d'origine.
  await ongletProjet(page, 'Tableau de bord');
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  await gesteEncart(page, 'Dernières modifications', 'Retirer');
  await page.getByRole('button', { name: 'Autres gestes sur le tableau de bord' }).click();
  await page.getByRole('menuitem', { name: 'Enregistrer pour tous mes projets de cette méthode' }).click();
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);

  // Copie publiée au Studio.
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode Maison');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Fiche du projet : copie proposée, examen, passage.
  await rubrique(nav, 'Projets');
  await page.getByRole('button', { name: /Travaux/ }).first().click();
  await ongletProjet(page, 'Fiche projet');
  const copies = page.getByRole('list', { name: 'Copies de la méthode du projet' });
  await expect(copies).toContainText('Méthode Maison');
  await copies.getByRole('button', { name: 'Examiner le passage à « Méthode Maison »' }).click();
  await expect(dialog.getByRole('heading', { name: 'Changement de méthode vers « Méthode Maison » v1.0.0' })).toBeVisible();
  await expect(dialog.locator('[data-migration="modeles"]')).toContainText('ne pourront plus servir à ce projet');
  await expect(dialog.locator('[data-migration="tableau-de-bord"]')).toContainText('sera reprise pour « Méthode Maison »');
  // Le responsable, rempli à la création du projet, n'a pas le même champ dans la version copiée : le retrait se dit et s'accepte.
  await expect(dialog).toContainText('Projet — Responsable du projet');
  await dialog.getByRole('checkbox', { name: /J’accepte le retrait de cette valeur/ }).check();
  await dialog.getByRole('button', { name: 'Passer à « Méthode Maison » v1.0.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTitle('Méthode du projet : Méthode Maison, version 1.0.0.')).toBeVisible();
  await expect(page.locator('.migration-history')).toContainText('« Méthode simple » v1.17.0 → « Méthode Maison » v1.0.0');
  await expect(page.getByRole('list', { name: 'Copies de la méthode du projet' })).toHaveCount(0);
  // Disposition reprise : l'encart masqué le reste sur la copie ; la mention invite à revoir le tableau de bord.
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.getByTestId('dashboard-method-changed')).toBeVisible();
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  await ongletProjet(page, 'Fiche projet');

  // Annulation : retour à la méthode d'origine.
  await page.getByRole('button', { name: 'Annuler le changement de version' }).click();
  await page.getByRole('dialog', { name: 'Annuler le changement de version ?' }).getByRole('button', { name: 'Annuler le changement de version' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.17.0.')).toBeVisible();
  await expect(page.locator('.migration-history')).toContainText('annulée le');
  // Copiée, jamais déplacée : la disposition de la méthode d'origine est intacte (encart masqué, aucune mention).
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  await expect(page.getByTestId('dashboard-method-changed')).toHaveCount(0);

  // Redémarrage : état conservé, l'action est toujours là.
  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: /Travaux/ }).first().click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.17.0.')).toBeVisible();
  await ongletProjet(page, 'Actions');
  await expect(page.getByRole('button', { name: 'Commander les fournitures' })).toBeVisible();
  await app.close();
});

test('copie déjà utilisée par un projet : disposition non reprise, tableau de bord de ce projet inchangé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Maison');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Maison'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Maison');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const dialog = page.getByRole('dialog');

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Travaux');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.17.0.')).toBeVisible();
  await ongletProjet(page, 'Tableau de bord');
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  await gesteEncart(page, 'Dernières modifications', 'Retirer');
  await page.getByRole('button', { name: 'Autres gestes sur le tableau de bord' }).click();
  await page.getByRole('menuitem', { name: 'Enregistrer pour tous mes projets de cette méthode' }).click();
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);

  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode Maison');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Un projet utilise déjà la copie, avec le tableau de bord de la méthode.
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode Maison/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Voirie');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode Maison, version 1.0.0.')).toBeVisible();

  await rubrique(nav, 'Projets');
  await page.getByRole('button', { name: /Travaux/ }).first().click();
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('list', { name: 'Copies de la méthode du projet' }).getByRole('button', { name: 'Examiner le passage à « Méthode Maison »' }).click();
  await expect(dialog.locator('[data-migration="modeles"]')).toBeVisible();
  await expect(dialog.locator('[data-migration="tableau-de-bord"]')).toHaveCount(0);
  // Le responsable, rempli à la création du projet, n'a pas le même champ dans la version copiée : le retrait se dit et s'accepte.
  await expect(dialog).toContainText('Projet — Responsable du projet');
  await dialog.getByRole('checkbox', { name: /J’accepte le retrait de cette valeur/ }).check();
  await dialog.getByRole('button', { name: 'Passer à « Méthode Maison » v1.0.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTitle('Méthode du projet : Méthode Maison, version 1.0.0.')).toBeVisible();

  // Voirie garde le tableau de bord de la méthode : l'encart n'a pas été masqué par la disposition de Travaux.
  await rubrique(nav, 'Projets');
  await page.getByRole('button', { name: /Voirie/ }).first().click();
  await ongletProjet(page, 'Tableau de bord');
  await deplierDetailTableauDeBord(page); // ERG-11 (audit du 21/12) : encarts des modules sous « Voir le détail »
  await expect(page.locator('[data-cockpit="activite"]')).toBeVisible();
  await expect(page.getByTestId('dashboard-method-changed')).toHaveCount(0);
  await app.close();
});
