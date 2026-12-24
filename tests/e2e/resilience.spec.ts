/**
 * Chantier A — parcours « Résilience » dans l'application assemblée (UC-03, UC-37) :
 * données → sauvegarde depuis l'écran (dialogue natif simulé) → vérification → fermeture →
 * nouvelle installation → restauration dans un nouveau dossier → ouverture → données visibles →
 * journal filtré par projet et par auteur → relance.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
import { enregistrerEtFermer } from './helpers/fiche';
/** Remplace les dialogues natifs du processus principal (enregistrement, ouverture de fichier ou dossier). */
async function stubDialogs(app: ElectronApplication, paths: { save?: string; open?: string }): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    const d = dialog as unknown as Record<string, unknown>;
    if (p.save) d.showSaveDialog = async () => ({ canceled: false, filePath: p.save });
    if (p.open) d.showOpenDialog = async () => ({ canceled: false, filePaths: [p.open] });
  }, paths);
}

test('sauvegarde, restauration sur une nouvelle installation et journal filtré', async () => {
  const poste1 = sandbox();
  const poste2 = sandbox();
  const sorties = join(poste1.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  const archive = join(sorties, 'Espace DSI.posbackup');

  // ---------------------------------------------------------------- Poste 1 : données puis sauvegarde
  let { app, page } = await launch(poste1);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace DSI');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(poste1.workspaces, 'Espace DSI'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI');

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Recenser les besoins');
  await pickPerson(dialog.getByLabel('Responsable', { exact: true }), 'Alex');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const row = page.locator('.view-list tr[data-item-ref="A-1"]');
  await row.getByRole('button', { name: 'Recenser les besoins' }).click();
  await dialog.getByLabel('Titre').fill('Recenser les besoins des services');
  await enregistrerEtFermer(dialog);
  await expect(dialog).toBeHidden();
  await expect(row).toContainText('Recenser les besoins des services');

  // Sauvegarde depuis l'écran, avec le dialogue d'enregistrement simulé : mot de passe + confirmation (SEC-01).
  const PW = 'mot-de-passe-e2e';
  await rubrique(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  await expect(page.getByRole('heading', { name: 'Sauvegarde et restauration', level: 1 })).toBeVisible();
  await stubDialogs(app, { save: archive });
  const saveCard = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Sauvegarder cet Espace de travail' }) });
  await saveCard.getByLabel('Mot de passe de la sauvegarde').fill(PW);
  await saveCard.getByLabel('Confirmation').fill(PW);
  await saveCard.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
  await expect(page.getByRole('heading', { name: 'Sauvegarde créée et vérifiée' })).toBeVisible();
  await expect(page.locator('.backup-result')).toContainText(archive);
  await expect(page.locator('.backup-result')).toContainText('1 projet, 1 élément');
  expect(existsSync(archive)).toBe(true);
  expect(readdirSync(sorties)).toEqual(['Espace DSI.posbackup']);
  // Faite à la main, sans programmation : la page le dit en tête, et l'avancement a disparu.
  await expect(page.getByTestId('backup-last')).toContainText('Dernière sauvegarde il y a moins d’un jour');
  await expect(page.getByRole('group', { name: 'Opération en cours' })).toHaveCount(0);
  await shot(page, 'a-01-sauvegarde');

  // Vérification d'une archive valide : l'enveloppe chiffrée demande son mot de passe, puis s'ouvre.
  await stubDialogs(app, { open: archive });
  await page.getByRole('button', { name: 'Vérifier une sauvegarde…' }).click();
  const pwCard = page.getByRole('heading', { name: 'Mot de passe requis' });
  await expect(pwCard).toBeVisible();
  await page.getByLabel('Mot de passe du fichier chiffré').fill(PW);
  await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sauvegarde valide' })).toBeVisible();
  // UX-N09 (D-423) : le détail des contrôles est replié derrière « Détails des contrôles ».
  await page.getByRole('button', { name: 'Détails des contrôles' }).first().click();
  await expect(page.getByRole('list', { name: 'Contrôles réalisés' })).toContainText('Empreintes des fichiers conformes');
  const garbage = join(sorties, 'faux.posbackup');
  writeFileSync(garbage, 'pas une archive');
  await stubDialogs(app, { open: garbage });
  await page.getByRole('button', { name: 'Vérifier une sauvegarde…' }).click();
  await expect(page.getByRole('alert')).toContainText('n’est pas une sauvegarde Project OS');

  // Le journal trace la sauvegarde et la modification (avant/après).
  await rubrique(page, 'Journal');
  await expect(page.getByRole('heading', { name: 'Journal', level: 1 })).toBeVisible();
  await expect(page.getByText('Intégrité vérifiée')).toBeVisible();
  const journal = page.locator('.history-audit-table');
  await expect(journal).toContainText('Sauvegarde');
  await app.close();

  // ---------------------------------------------------------------- Poste 2 : nouvelle installation
  ({ app, page } = await launch(poste2));
  await expect(page.getByRole('heading', { name: 'Créer mon Espace de travail' })).toBeVisible();
  // Restauration directement depuis l'accueil, sans créer d'espace au préalable.
  await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
  const restore = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
  await stubDialogs(app, { open: archive });
  await restore.getByRole('button', { name: 'Parcourir…' }).first().click();
  // Enveloppe chiffrée : le mot de passe est exigé avant la vérification.
  await restore.getByLabel('Mot de passe de la sauvegarde').fill(PW);
  await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
  await expect(restore.getByText('Sauvegarde valide.')).toBeVisible();
  await expect(restore).toContainText('Camille Test');
  const target = join(poste2.root, 'restaurations', 'Espace DSI');
  await restore.getByLabel('Dossier du nouvel Espace de travail').fill(target);
  // Nouveau poste sans espace (FSE-15, audit du 21/12/2026) : « À l'identique » est présélectionné ; la copie reste possible (R-14).
  await expect(restore.getByRole('radio', { name: 'À l’identique' })).toBeChecked();
  await restore.getByRole('radio', { name: 'Comme copie' }).check();
  await expect(restore.getByLabel('Nom de la copie')).toHaveValue('Espace DSI (copie)');
  await restore.getByRole('radio', { name: 'À l’identique' }).check();
  await expect(restore.getByLabel('Nom de la copie')).toBeHidden();
  await shot(page, 'a-02-restauration');
  await restore.getByRole('button', { name: 'Restaurer', exact: true }).click();
  const done = page.getByRole('dialog', { name: 'Espace de travail restauré' });
  await expect(done).toContainText(target);
  await expect(done).toContainText('restauré à l’identique');
  await done.getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI');
  // La personne du poste 2 indique son nom (utilisé dans l'historique).
  await page.getByRole('button', { name: 'Modifier mon nom' }).click();
  await page.getByLabel('Nom affiché dans l’historique').fill('Dominique Test');
  await page.getByRole('dialog', { name: 'Votre nom' }).getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('.sidebar-footer')).toContainText('Dominique Test');

  // Données visibles dans les vues.
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Actions');
  const restoredRow = page.locator('.view-list tr[data-item-ref="A-1"]');
  await expect(restoredRow).toContainText('Recenser les besoins des services');
  await expect(restoredRow).toContainText('À faire');
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await ongletProjet(page, 'Actions');

  // Nouvelle écriture par la personne du poste 2.
  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog2 = page.getByRole('dialog');
  await dialog2.getByLabel('Titre').fill('Action de Dominique');
  await dialog2.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog2).toBeHidden();
  await expect(page.locator('.view-list tr[data-item-ref="A-2"]')).toContainText('Action de Dominique');

  // Journal : filtre par projet puis par auteur ; détail avant/après.
  await rubrique(page, 'Journal');
  const journal2 = page.locator('.history-audit-table');
  await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte intranet' });
  await expect(page.getByText('4 événements', { exact: true })).toBeVisible();
  await expect(journal2).not.toContainText('Sauvegarde');
  await page.getByLabel('Auteur').selectOption({ label: 'Camille Test' });
  await expect(page.getByText('3 événements', { exact: true })).toBeVisible();
  await expect(journal2).not.toContainText('Action de Dominique');
  await expect(journal2).toContainText('Recenser les besoins des services');
  const updated = journal2.locator('tr', { hasText: 'Modification' });
  await updated.getByRole('button', { name: /Détail/ }).click();
  const detail = journal2.locator('.history-audit-detail');
  await expect(detail).toContainText('Titre');
  await expect(detail).toContainText('Recenser les besoins');
  await expect(detail).toContainText('Recenser les besoins des services');
  await shot(page, 'a-03-journal-filtre');
  await page.getByLabel('Auteur').selectOption({ label: 'Dominique Test' });
  await expect(page.getByText('1 événement', { exact: true })).toBeVisible();
  await expect(journal2).toContainText('Action de Dominique');

  // Export CSV du journal filtré (dialogue simulé).
  const csv = join(poste2.root, 'journal2.csv');
  await stubDialogs(app, { save: csv });
  await page.getByRole('button', { name: 'Exporter en CSV…' }).click();
  // Export CSV toujours chiffré (SEC-01) : mot de passe + confirmation demandés avant l'écriture.
  await page.getByLabel('Mot de passe de l’export', { exact: true }).fill(PW);
  await page.getByLabel('Confirmation', { exact: true }).fill(PW);
  await page.getByRole('button', { name: 'Exporter', exact: true }).click();
  await expect(page.getByText('Journal exporté (chiffré) : 1 événement')).toBeVisible();
  expect(existsSync(csv)).toBe(true);
  await app.close();

  // ---------------------------------------------------------------- Relance du poste 2 : espace restauré rouvert
  ({ app, page } = await launch(poste2));
  // D-315 : restauré sans cocher « Se souvenir sur ce poste » : relancé, l'espace demande son mot de passe ; cette fois
  // le poste s'en souvient.
  const keyPrompt = page.locator('[data-workspace-key-prompt]');
  await expect(keyPrompt).toBeVisible();
  await keyPrompt.getByLabel('Mot de passe de l’Espace de travail').fill('essai-chiffrement');
  await keyPrompt.getByLabel('Se souvenir sur ce poste').check();
  await keyPrompt.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tr[data-item-ref="A-2"]')).toContainText('Action de Dominique');

  // Restauration comme copie (R-14, EC-35) de la même sauvegarde, l'espace restauré restant connu du poste :
  // nom choisi, nouvel identifiant, historique conservé et copie inscrite au journal.
  await rubrique(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
  const restoreCopy = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
  await stubDialogs(app, { open: archive });
  await restoreCopy.getByRole('button', { name: 'Parcourir…' }).first().click();
  await restoreCopy.getByLabel('Mot de passe de la sauvegarde').fill(PW);
  await restoreCopy.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
  await expect(restoreCopy.getByText('Sauvegarde valide.')).toBeVisible();
  const copyTarget = join(poste2.root, 'restaurations', 'Espace DSI copie');
  await restoreCopy.getByLabel('Dossier du nouvel Espace de travail').fill(copyTarget);
  await expect(restoreCopy.getByRole('radio', { name: 'Comme copie' })).toBeChecked();
  await restoreCopy.getByLabel('Nom de la copie').fill('Espace DSI — essai');
  await restoreCopy.getByRole('button', { name: 'Restaurer', exact: true }).click();
  const copyDone = page.getByRole('dialog', { name: 'Espace de travail restauré' });
  await expect(copyDone).toContainText('Copie « Espace DSI — essai » de l’Espace de travail « Espace DSI »');
  await expect(copyDone).toContainText(copyTarget);
  await copyDone.getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI — essai');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Recenser les besoins des services');
  await expect(page.locator('.view-list tr[data-item-ref="A-2"]')).toHaveCount(0);
  await rubrique(page, 'Journal');
  const journal3 = page.locator('.history-audit-table');
  const copied = journal3.locator('tr', { hasText: 'Restauration comme copie' });
  await expect(copied).toContainText('Dominique Test');
  await copied.getByRole('button', { name: /Détail/ }).click();
  await expect(journal3.locator('.history-audit-detail')).toContainText('Espace DSI — essai');
  await expect(journal3).toContainText('Recenser les besoins des services');
  await shot(page, 'a-04-restauration-copie');
  await app.close();
});
