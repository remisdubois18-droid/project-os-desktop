/**
 * BAO-7, étape 4, résultat 14 — application construite : depuis un point d'avancement, « Exporter le diaporama » écrit la
 * présentation de comité au chemin choisi (fenêtre d'enregistrement du système remplacée par un chemin, comme
 * `documents-export-vues.spec.ts`) ; le fichier est relu par l'adaptateur des présentations du produit (parties du rapport,
 * aucun contenu actif, aucun repère) et ouvert par LibreOffice **si installé** (conversion en PDF ; sinon annoté).
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { launch, sandbox } from './app';
import { pathToFileURL } from 'node:url';
import { nouveauProjet } from './helpers/espaces';
import { deplierDetailTableauDeBord } from './helpers/blocs-replies';

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

test('diaporama de comité d’un point : écrit, relu, ouvert par LibreOffice si installé', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Comité');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Comite'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet diaporama');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Relancer le fournisseur');
  await dialog.getByLabel('Échéance').fill('2020-01-06');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  await deplierDetailTableauDeBord(page); // ERG-11 (audit du 21/12) : encarts des modules sous « Voir le détail »
  await page.locator('[data-cockpit="meteo"]').getByRole('button', { name: 'Points d’avancement' }).click();
  const tab = page.getByTestId('reports-tab');
  await page.getByRole('button', { name: '+ Point d’avancement' }).click();
  const form = page.getByRole('form', { name: 'Enregistrer le point' });
  await form.getByRole('radio', { name: 'Bon' }).check();
  await form.getByLabel('Commentaire').fill('Lot <2> & "fournisseur"');
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(tab.locator('.report-entry')).toHaveCount(1);

  const dir = mkdtempSync(join(tmpdir(), 'bao7-deck-e2e-'));
  const out = join(dir, 'comite.pptx');
  await stubSaveDialog(app, out);
  await tab.getByRole('button', { name: /Exporter le diaporama de comité du point/ }).click();
  await expect(page.getByText(`Diaporama enregistré : ${out}`)).toBeVisible();
  expect(existsSync(out)).toBe(true);
  const read = pptxAdapter.read(out);
  for (const t of ['Projet diaporama — Rapport d’avancement', '☀ Bon', 'Lot <2> & "fournisseur"', 'Premier point : rien à comparer.', 'Retards', 'Relancer le fournisseur', 'Prochaines échéances']) expect(read.text, t).toContain(t);
  expect(() => read.controls).toThrow(/Aucun repère/);
  expect(pptxAdapter.inspect(out).activeContent).toEqual([]);

  const soffice = ['/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice'].find((c) => existsSync(c));
  if (soffice) {
    const profile = mkdtempSync(join(tmpdir(), 'bao7-lo-'));
    execFileSync(soffice, [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--convert-to', 'pdf', '--outdir', dir, out], { timeout: 120_000, stdio: 'ignore' });
    expect(readdirSync(dir)).toContain('comite.pdf');
  } else {
    test.info().annotations.push({ type: 'LibreOffice', description: 'absent de ce poste : ouverture du diaporama non essayée' });
  }
  expect(erreurs).toEqual([]);
  await app.close();
});
