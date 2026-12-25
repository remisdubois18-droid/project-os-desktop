/**
 * Chantier I — extensions déclaratives (UC-38) dans l'application assemblée : extension refusée (code exécutable) →
 * installer une extension de test depuis un fichier (dialogue natif simulé) → inspection → confirmation → méthode
 * choisie dans l'assistant de projet → désactivation (plus proposée, projet intact) → désinstallation → projet toujours
 * ouvrable → relance : état conservé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { buildExtension, neutralDocx, neutralMethod } from '../fixtures/extensions/builder';
import { launch, sandbox, shot, choisirFichier, autoriserExtensionsNonSignees } from './app';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

const nav = (page: Page, name: string) => rubrique(page, name);

async function wizard(page: Page) {
  await nav(page, 'Projets');
  await nouveauProjet(page);
  return page.getByRole('dialog');
}

test('extension : inspection, installation confirmée, projet, désactivation, désinstallation, relance', async () => {
  const s = sandbox();
  const good = buildExtension(join(s.root, 'suivi-leger.posext'), { templates: [{ name: 'Fiche de synthèse', docx: neutralDocx(s.root, 'synthese.docx', true) }] });
  const bad = buildExtension(join(s.root, 'avec-code.posext'), {
    id: 'exemple.avec_code',
    mutate: (m) => (m.contributions as unknown[]).push({ id: 'installeur', kind: 'script', file: 'scripts/installer.js', sha256: 'a'.repeat(64) }),
  });

  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Extensions');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Extensions'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);

  await nav(page, 'Extensions');
  await expect(page.getByRole('heading', { name: 'Extensions', exact: true })).toBeVisible();
  await expect(page.getByText('Aucune extension installée')).toBeVisible();

  // Extension qui déclare du code : refusée avec une explication, rien n'est installé.
  await stubOpenDialog(app, bad);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel('Rapport d’inspection')).toContainText('ne peut apporter que du contenu');
  await expect(dialog.getByLabel('Rapport d’inspection')).toContainText('Code exécutable, script ou contenu actif signalé');
  await expect(dialog.getByLabel('Rapport d’inspection')).not.toContainText('Code exécutable : aucun');
  await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
  await shot(page, 'extensions-01-refus-code');
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Modèle à contenu actif (macros) : même mention exacte, installation impossible (NOUVEAU-R2-4).
  const macros = buildExtension(join(s.root, 'avec-macros.posext'), {
    id: 'exemple.avec_macros',
    templates: [{ name: 'Modèle à macros', docx: writeDocx(join(s.root, 'macros.docx'), undefined, 'Titre {{titre}}', [{ name: 'word/vbaProject.bin', text: 'code' }]) }],
  });
  await stubOpenDialog(app, macros);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel('Rapport d’inspection')).toContainText('contenu actif');
  await expect(dialog.getByLabel('Rapport d’inspection')).toContainText('Code exécutable, script ou contenu actif signalé');
  await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByText('Aucune extension installée')).toBeVisible();

  // Extension de contenu : inspection lisible puis installation confirmée.
  await stubOpenDialog(app, good);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const report = dialog.getByLabel('Rapport d’inspection');
  await expect(report).toContainText('Suivi léger (exemple)');
  await expect(report).toContainText('Nouvelle extension');
  await expect(report).toContainText('Permissions demandées : aucune');
  await expect(report).toContainText('Code exécutable : aucun signalé');
  await expect(report.locator('tbody tr')).toHaveCount(2);
  await expect(report.locator('tbody')).toContainText('Méthode « Suivi léger » 1.0.0 ajoutée');
  await expect(report.locator('tbody')).toContainText('bibliothèque générique de l’Espace de travail');
  await shot(page, 'extensions-02-inspection');
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  await expect(dialog).toBeHidden();
  const detail = page.getByRole('region', { name: 'Extension Suivi léger (exemple)' });
  await expect(detail).toContainText('Active');
  await expect(detail).toContainText('Issue de l’extension « Suivi léger (exemple) » 1.0.0');
  await expect(detail).toContainText('Dans la bibliothèque générique');
  await shot(page, 'extensions-03-installee');

  // La méthode apportée est choisie dans l'assistant de projet.
  let w = await wizard(page);
  await w.getByRole('radio', { name: /Suivi léger/ }).check();
  await w.getByRole('button', { name: 'Continuer' }).click();
  await w.getByLabel('Nom du projet').fill('Projet étendu');
  await w.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet étendu/ })).toBeVisible();
  await expect(page.getByTitle('Méthode du projet : Suivi léger, version 1.0.0.')).toBeVisible();

  // Désactivation : la méthode n'est plus proposée, le projet continue de fonctionner.
  await nav(page, 'Extensions');
  await page.getByRole('button', { name: 'Détails de Suivi léger (exemple)' }).click();
  await page.getByRole('button', { name: 'Désactiver…' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motif').fill('Essai terminé');
  await dialog.getByRole('button', { name: 'Désactiver' }).click();
  await expect(dialog).toBeHidden();
  await expect(detail).toContainText('Désactivée');
  // « Archivée » (méthode) contient « Archivé » : la cellule du modèle de document se cible par une correspondance qui exclut le « e » final.
  await expect(detail.getByRole('cell', { name: /^Archivée/ })).toHaveCount(1);
  await expect(detail.getByRole('cell', { name: /^Archivé(?!e)/ })).toHaveCount(1);
  w = await wizard(page);
  await expect(w.getByRole('radio', { name: /Méthode simple/ })).toBeVisible();
  await expect(w.getByRole('radio', { name: /Suivi léger/ })).toHaveCount(0);
  await w.getByRole('button', { name: 'Annuler' }).click();

  // Désinstallation : rien n'est retiré, le projet reste ouvrable.
  await nav(page, 'Extensions');
  await page.getByRole('button', { name: 'Détails de Suivi léger (exemple)' }).click();
  await page.getByRole('button', { name: 'Désinstaller…' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Aucune méthode, version, modèle ni donnée n’est retiré');
  await dialog.getByRole('button', { name: 'Désinstaller' }).click();
  await expect(dialog).toBeHidden();
  await expect(detail).toContainText('Désinstallée');
  await expect(detail).toContainText('restent disponibles');
  await shot(page, 'extensions-04-desinstallee');
  await nav(page, 'Projets');
  await page.getByRole('button', { name: /Projet étendu/ }).first().click();
  await expect(page.getByRole('heading', { name: /Projet étendu/ })).toBeVisible();
  await page.getByRole('button', { name: '+ Action' }).click();
  await page.getByRole('dialog').getByLabel('Titre').fill('Action après désinstallation');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await app.close();

  // Relance : état conservé.
  ({ app, page } = await launch(s));
  await nav(page, 'Extensions');
  const row = page.locator('tbody tr', { hasText: 'Suivi léger (exemple)' });
  await expect(row).toContainText('Désinstallée');
  await expect(row).toContainText('1 méthode, 1 modèle');
  await nav(page, 'Projets');
  await page.getByRole('button', { name: /Projet étendu/ }).first().click();
  await expect(page.getByTitle('Méthode du projet : Suivi léger, version 1.0.0.')).toBeVisible();
  await nav(page, 'Journal');
  // Événements tracés avec des libellés lisibles (réponse I-2 : nature et action « Extension ») ; le résumé de
  // l'opération est dans le détail de l'événement (le plus récent d'abord : la désinstallation).
  const table = page.locator('.history-audit-table');
  await expect(table).not.toContainText('extensions.uninstalled');
  const extensionRows = table.locator('tbody tr', { hasText: 'Extension « Suivi léger (exemple) »' });
  await expect(extensionRows.first()).toContainText('Extension · Extension « Suivi léger (exemple) » désinstallée');
  await extensionRows.first().getByRole('button', { name: /Détail/ }).click();
  await expect(table.locator('.history-audit-detail').first()).toContainText('désinstallée');
  await app.close();
});

test('créer une extension depuis l’espace puis l’inspecter : contributions déjà présentes, aucun doublon', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Partage');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Partage'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
  // Méthode publiée de l'espace (import d'une définition par l'API du noyau).
  await page.evaluate(async (definition) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('methods.importDefinition', { definition } as never);
    if (!r.ok) throw new Error(r.error.message);
  }, neutralMethod('1.0.0', 'partage.suivi', 'Suivi partagé') as unknown);

  // Modèle de l'espace à partager (import par l'API), pour l'aide à la relecture (EC-33).
  const docx = writeDocx(join(s.root, 'a-partager.docx'), '<w:p><w:r><w:t xml:space="preserve">Préparé par Camille Martin</w:t></w:r></w:p>', 'Entête libre');
  await page.evaluate(async (sourcePath) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('documents.importTemplate', { sourcePath, name: 'À partager' } as never);
    if (!r.ok) throw new Error(r.error.message);
  }, docx);

  await nav(page, 'Extensions');
  await autresGestes(page);
  await page.getByRole('button', { name: 'Créer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  // EC-33 : retirer les métadonnées ne rend pas un modèle anonyme.
  await expect(dialog.locator('[data-warning="contenu-visible"]')).toContainText('Retirer les métadonnées ne rend pas un modèle anonyme');
  await expect(dialog).not.toContainText('Anonymiser');
  // Aide à la relecture d'un modèle choisi : lue à la première ouverture, texte visible par partie.
  await dialog.getByRole('checkbox', { name: 'À partager', exact: true }).check();
  const review = dialog.locator('[data-content-review-list]');
  await review.locator('summary').click();
  await expect(review.locator('summary')).toHaveText('Relire le contenu visible de « À partager » : 2 paragraphes, 0 image');
  await expect(review.getByRole('region', { name: 'Corps du document' })).toContainText('Préparé par Camille Martin');
  await expect(review.getByRole('region', { name: 'En-tête' })).toContainText('Entête libre');
  await dialog.getByRole('checkbox', { name: 'À partager', exact: true }).uncheck();
  await dialog.getByLabel('Nom de l’extension').fill('Suivi partagé');
  await dialog.getByLabel('Identifiant').fill('partage.suivi');
  await dialog.getByRole('checkbox', { name: /Suivi partagé 1\.0\.0/ }).check();
  await expect(dialog).not.toContainText('Méthode simple');
  const target = join(s.root, 'partage.posext');
  await choisirFichier(dialog, target, 'save');
  await dialog.getByRole('button', { name: 'Créer le fichier' }).click();
  await expect(dialog).toBeHidden();
  expect(existsSync(target)).toBe(true);

  await stubOpenDialog(app, target);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Parcourir…' }).click();
  const report = page.getByRole('dialog').getByLabel('Rapport d’inspection');
  await expect(report).toContainText('Suivi partagé');
  await expect(report.locator('tbody')).toContainText('Déjà présente');
  await app.close();
});
