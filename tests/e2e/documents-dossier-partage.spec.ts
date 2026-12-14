/**
 * F7c (UC-02, UC-23) — réglage « Dossier des documents » (P4B) par l'écran, dans l'application assemblée :
 * section d'espace → dossier refusé (dans l'espace) → dossier « partage » réglé (copie vérifiée du modèle) → document
 * généré : le fichier est sur le disque dans le partage et pas dans l'espace → l'écran le dit → partage coupé :
 * « dossier injoignable », écriture refusée en français, rien écrit dans l'espace → partage rétabli → retour à la copie
 * locale. Le dialogue natif est simulé comme dans documents.spec.ts (`dialog.showOpenDialog`) ; il n'est pas éprouvé ici,
 * pas plus que Windows (UNC, droits d'un vrai partage réseau).
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

/** Fichiers .docx sous un dossier (chemins relatifs), vide si le dossier n'existe pas. */
function docxUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name));
      else if (e.name.endsWith('.docx')) out.push(relative(dir, join(d, e.name)));
    }
  };
  walk(dir);
  return out;
}

test('dossier des documents : réglage, document dans le partage, partage coupé, retour à la copie locale', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace partage');
  const share = join(s.root, 'partage');
  mkdirSync(share, { recursive: true });
  const template = writeDocx(join(s.root, 'Compte rendu.docx'), [p('Projet : {{projet}}')].join(''));

  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace partage');
    await page.getByLabel('Dossier de l’espace').fill(wsDir);
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace partage');
    await page.evaluate(async (definition) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('methods.importDefinition', { definition });
      if (!r.ok) throw new Error(r.error.message);
    }, documentsSimpleMethod());
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await page.getByRole('radio', { name: /exemple documentaire/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Refonte intranet');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Documents');

    // Modèle publié avant le réglage : il sera copié (copie vérifiée) dans le partage.
    const dialog = page.getByRole('dialog');
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Modèles de documents', exact: true }).click();
    await stubChoose(app, template);
    await page.getByRole('button', { name: 'Importer un modèle…' }).click();
    await dialog.getByRole('button', { name: 'Parcourir…' }).click();
    await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode simple — exemple documentaire (1.0.0)' });
    await dialog.getByRole('button', { name: 'Importer' }).click();
    await expect(dialog).toBeHidden();
    const tpl = page.locator('.documents-template[data-template="Compte rendu"]');
    await tpl.getByLabel('Donnée pour « projet »').selectOption({ label: 'Projet — Nom' });
    await tpl.getByLabel('Donnée pour « reference »').selectOption({ label: 'Document — Référence' });
    await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
    await expect(tpl.locator('.documents-ok')).toContainText('Tous les champs sont reliés à des données de la méthode');
    await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
    await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');
    expect(docxUnder(join(wsDir, 'files', 'documents'))).toHaveLength(1);

    // 1. Écran de réglage : état par défaut = copie locale.
    await nav.getByRole('button', { name: 'Dossier des documents', exact: true }).click();
    const screen = page.locator('.documents-folder');
    await expect(screen.getByRole('heading', { name: 'Dossier des documents' })).toBeVisible();
    await expect(screen).toContainText('Les documents sont rangés dans l’espace (réglage par défaut).');
    await expect(screen.getByRole('button', { name: 'Ranger de nouveau les documents dans l’espace' })).toHaveCount(0);

    // 2. Un dossier situé dans l'espace est refusé, message en français, réglage inchangé.
    await stubChoose(app, join(wsDir, 'files'));
    await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
    await expect(screen.getByRole('alert')).toContainText('en dehors du dossier de l’espace');
    await expect(screen).toContainText('Les documents sont rangés dans l’espace (réglage par défaut).');

    // 3. Dossier « partage » : réglé, copie vérifiée du modèle, état joignable.
    await stubChoose(app, share);
    await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
    await expect(screen.getByRole('status')).toContainText('Réglage enregistré : 1 fichier copié (empreinte vérifiée)');
    await expect(screen).toContainText('Dossier réglé :');
    await expect(screen.locator('code')).toHaveText(share);
    await expect(screen.locator('.badge', { hasText: 'joignable' })).toBeVisible();
    expect(docxUnder(share)).toHaveLength(1);

    // 4. Document généré : le fichier est dans le partage, pas dans l'espace.
    const before = docxUnder(join(wsDir, 'files', 'documents')).length;
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(page, 'Documents', { exact: true });
    await page.getByRole('button', { name: 'Générer un document' }).click();
    await dialog.getByRole('button', { name: 'Générer' }).click();
    await expect(dialog).toBeHidden();
    const doc = page.locator('.documents-document[data-document-ref="DOC-1"]');
    await expect(doc.locator('.documents-header')).toContainText('Version 1');
    expect(docxUnder(share).filter((f) => f.includes('DOC-1'))).toHaveLength(2); // copie de travail + version 1
    expect(docxUnder(join(wsDir, 'files', 'documents')).filter((f) => f.includes('DOC-1'))).toHaveLength(0);
    expect(docxUnder(join(wsDir, 'files', 'documents'))).toHaveLength(before);

    // L'écran le dit : fichiers rangés dans le dossier, non inclus aux sauvegardes.
    await nav.getByRole('button', { name: 'Dossier des documents', exact: true }).click();
    await expect(screen).toContainText('pas inclus dans les sauvegardes de ProjectOS');

    // 5. Partage coupé : « dossier injoignable », contrôle à la demande, écriture refusée sans repli local.
    const coupe = `${share}-coupe`;
    renameSync(share, coupe);
    await screen.getByRole('button', { name: 'Contrôler le dossier' }).click();
    await expect(screen.locator('.badge', { hasText: 'dossier injoignable' })).toBeVisible();
    await expect(screen.getByRole('alert')).toContainText('rien n’est écrit dans l’espace à la place');
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(page, 'Documents', { exact: true });
    await page.getByRole('button', { name: 'Générer un document' }).click();
    await dialog.getByRole('button', { name: 'Générer' }).click();
    await expect(dialog.getByRole('alert')).toContainText('dans le dossier des documents, qui est injoignable');
    await expect(page.locator('.documents-row[data-item-ref="DOC-1"]')).toHaveCount(1);
    await expect(page.locator('.documents-row[data-item-ref="DOC-2"]')).toHaveCount(0); // la génération a échoué : aucun second document
    expect(docxUnder(join(wsDir, 'files', 'documents'))).toHaveLength(before);
    expect(existsSync(share)).toBe(false);

    // 6. Partage rétabli puis retrait du réglage : retour à la copie locale, fichiers à nouveau dans l'espace.
    renameSync(coupe, share);
    await dialog.getByRole('button', { name: /Annuler|Fermer/ }).first().click();
    await expect(dialog).toBeHidden();
    await nav.getByRole('button', { name: 'Dossier des documents', exact: true }).click();
    await screen.getByRole('button', { name: 'Contrôler le dossier' }).click();
    await expect(screen.locator('.badge', { hasText: 'joignable' })).toBeVisible();
    await screen.getByRole('button', { name: 'Ranger de nouveau les documents dans l’espace' }).click();
    await expect(screen).toContainText('Les documents sont rangés dans l’espace (réglage par défaut).');
    await expect(screen.getByRole('button', { name: 'Choisir un dossier…' })).toBeVisible();
    expect(docxUnder(join(wsDir, 'files', 'documents')).filter((f) => f.includes('DOC-1'))).toHaveLength(2);
    expect(docxUnder(share).length).toBeGreaterThan(0); // aucune suppression dans le partage
  } finally {
    await app.close();
  }
});
