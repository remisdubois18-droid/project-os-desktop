/**
 * stu-T4 — Changer la méthode d'un projet vers une copie (REV-ST-1, UC-14), dans l'application réelle : « Travaux » sur la
 * Méthode simple ; copie « Méthode Structure » faite et publiée au Studio ; la fiche du projet propose « Changer pour une copie
 * de cette méthode » ; examen (avertissement sur les modèles de documents), passage, historique qui nomme les deux méthodes,
 * annulation qui rend la méthode d'origine ; conservé après redémarrage. stu-T4-c : la disposition personnelle du tableau de
 * bord (« Dernières modifications » masqué) est annoncée à l'examen et reprise pour la copie, sans quitter la méthode d'origine ;
 * une copie déjà utilisée par un projet n'est pas touchée (aucune annonce, son tableau de bord reste le sien).
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

test('passage d’un projet à une copie de sa méthode, puis annulation', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Structure');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Structure'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Structure');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Travaux');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('Méthode simple · v1.9.0')).toBeVisible();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Commander les fournitures');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Tableau de bord personnel sur la méthode d'origine.
  await ongletProjet(page, 'Tableau de bord');
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  await page.getByTestId('dashboard-customize').getByRole('checkbox', { name: 'Dernières modifications' }).uncheck();
  await page.getByRole('button', { name: 'Enregistrer le tableau de bord' }).click();
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);

  // Copie publiée au Studio.
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode Structure');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Fiche du projet : copie proposée, examen, passage.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Travaux/ }).first().click();
  await ongletProjet(page, 'Fiche projet');
  const copies = page.getByRole('list', { name: 'Copies de la méthode du projet' });
  await expect(copies).toContainText('Méthode Structure');
  await copies.getByRole('button', { name: 'Examiner le passage à « Méthode Structure »' }).click();
  await expect(dialog.getByRole('heading', { name: 'Changement de méthode vers « Méthode Structure » v1.0.0' })).toBeVisible();
  await expect(dialog.locator('[data-migration="modeles"]')).toContainText('ne pourront plus servir à ce projet');
  await expect(dialog.locator('[data-migration="tableau-de-bord"]')).toContainText('sera reprise pour « Méthode Structure »');
  await dialog.getByRole('button', { name: 'Passer à « Méthode Structure » v1.0.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Méthode Structure · v1.0.0')).toBeVisible();
  await expect(page.locator('.migration-history')).toContainText('« Méthode simple » v1.9.0 → « Méthode Structure » v1.0.0');
  await expect(page.getByRole('list', { name: 'Copies de la méthode du projet' })).toHaveCount(0);
  // Disposition reprise : l'encart masqué le reste sur la copie ; la mention invite à revoir le tableau de bord.
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.getByTestId('dashboard-method-changed')).toBeVisible();
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  await ongletProjet(page, 'Fiche projet');

  // Annulation : retour à la méthode d'origine.
  await page.getByRole('button', { name: 'Annuler la migration' }).click();
  await page.getByRole('dialog', { name: 'Annuler la migration ?' }).getByRole('button', { name: 'Annuler la migration' }).click();
  await expect(page.getByText('Méthode simple · v1.9.0')).toBeVisible();
  await expect(page.locator('.migration-history')).toContainText('annulée le');
  // Copiée, jamais déplacée : la disposition de la méthode d'origine est intacte (encart masqué, aucune mention).
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  await expect(page.getByTestId('dashboard-method-changed')).toHaveCount(0);

  // Redémarrage : état conservé, l'action est toujours là.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Travaux/ }).first().click();
  await expect(page.getByText('Méthode simple · v1.9.0')).toBeVisible();
  await ongletProjet(page, 'Actions');
  await expect(page.getByRole('button', { name: 'Commander les fournitures' })).toBeVisible();
  await app.close();
});

test('copie déjà utilisée par un projet : disposition non reprise, tableau de bord de ce projet inchangé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Structure');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Structure'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Structure');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Travaux');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('Méthode simple · v1.9.0')).toBeVisible();
  await ongletProjet(page, 'Tableau de bord');
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  await page.getByTestId('dashboard-customize').getByRole('checkbox', { name: 'Dernières modifications' }).uncheck();
  await page.getByRole('button', { name: 'Enregistrer le tableau de bord' }).click();
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);

  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode Structure');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Un projet utilise déjà la copie, avec le tableau de bord de la méthode.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode Structure/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Voirie');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('Méthode Structure · v1.0.0')).toBeVisible();

  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Travaux/ }).first().click();
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('list', { name: 'Copies de la méthode du projet' }).getByRole('button', { name: 'Examiner le passage à « Méthode Structure »' }).click();
  await expect(dialog.locator('[data-migration="modeles"]')).toBeVisible();
  await expect(dialog.locator('[data-migration="tableau-de-bord"]')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Passer à « Méthode Structure » v1.0.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Méthode Structure · v1.0.0')).toBeVisible();

  // Voirie garde le tableau de bord de la méthode : l'encart n'a pas été masqué par la disposition de Travaux.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Voirie/ }).first().click();
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="activite"]')).toBeVisible();
  await expect(page.getByTestId('dashboard-method-changed')).toHaveCount(0);
  await app.close();
});
