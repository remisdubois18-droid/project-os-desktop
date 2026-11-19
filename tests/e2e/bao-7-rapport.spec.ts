/**
 * BAO-7, étape 2, résultats 9 et 10 (UC-15, UC-29 en partie) — application construite : depuis un point d'avancement,
 * « Préparer le rapport » ouvre l'onglet « Communications » ; le texte fourni « Rapport d'avancement ou de comité », ajouté au
 * projet, montre dans l'aperçu la météo et « fait depuis le dernier point » calculés par le serveur ; « Exporter en Word »
 * écrit le fichier au chemin choisi (fenêtre d'enregistrement du système remplacée par un chemin, comme
 * `documents-export-vues.spec.ts`), relu ici par le lecteur Word du produit.
 * Limite (Demande BAO-7-D6) : l'onglet s'ouvre, la personne choisit le texte ; l'ouverture directe sur ce texte attend un
 * paramètre de `showTab` (zone COORD).
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { launch, sandbox } from './app';

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

test('rapport d’un point : préparé dans « Communications », exporté en Word', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Rapport');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Rapport'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet comité');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Relancer le fournisseur');
  await dialog.getByLabel('Échéance').fill('2020-01-06');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Un point d'avancement.
  await page.locator('[data-cockpit="meteo"]').getByRole('button', { name: 'Points d’avancement' }).click();
  const tab = page.getByTestId('reports-tab');
  await tab.getByRole('button', { name: 'Nouveau point' }).click();
  const form = page.getByRole('form', { name: 'Enregistrer le point' });
  await form.getByRole('radio', { name: 'À surveiller' }).check();
  await form.getByLabel('Commentaire').fill('Comité jeudi');
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(tab.locator('.report-entry')).toHaveCount(1);

  // Exporter en Word : fichier écrit au chemin choisi, relu par le lecteur Word du produit.
  const out = join(mkdtempSync(join(tmpdir(), 'bao7-e2e-')), 'rapport-comite.docx');
  await stubSaveDialog(app, out);
  await tab.getByRole('button', { name: /Exporter en Word le rapport du point/ }).click();
  await expect(page.getByText(`Rapport enregistré : ${out}`)).toBeVisible();
  expect(existsSync(out)).toBe(true);
  const text = docxAdapter.read(out).text;
  for (const t of ['Projet comité — Rapport d’avancement du', '⛅ À surveiller', 'Comité jeudi', 'Premier point : rien à comparer.', 'Relancer le fournisseur']) expect(text, t).toContain(t);

  // Préparer le rapport : l'onglet « Communications » s'ouvre ; le texte fourni y montre la météo du serveur.
  await tab.getByRole('button', { name: /Préparer le rapport du point/ }).click();
  await expect(page.getByRole('tab', { name: 'Communications', selected: true })).toBeVisible();
  await page.getByLabel('Modèle standard').selectOption({ label: 'Rapport d’avancement ou de comité' });
  await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
  const apercu = page.locator('[data-comm="apercu"]');
  await expect(apercu).toContainText('⛅ À surveiller');
  await expect(apercu).toContainText('Comité jeudi');
  await expect(apercu).toContainText('Premier point : rien à comparer.');
  await expect(apercu).toContainText('Relancer le fournisseur');
  expect(erreurs).toEqual([]);
  await app.close();
});
