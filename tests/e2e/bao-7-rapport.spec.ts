/**
 * BAO-7, étape 2, résultats 9 et 10 (UC-15, UC-29 en partie) — application construite : depuis un point d'avancement,
 * « Préparer le rapport » ouvre l'onglet « Communications » ; le texte fourni « Rapport d'avancement ou de comité », ajouté au
 * projet, montre dans l'aperçu la météo et « fait depuis le dernier point » calculés par le serveur ; « Exporter en Word »
 * écrit le fichier au chemin choisi (fenêtre d'enregistrement du système remplacée par un chemin, comme
 * `documents-export-vues.spec.ts`), relu ici par le lecteur Word du produit.
 * Étape 2 b : « Exporter en PDF » écrit le même rapport en PDF, imprimé par l'imprimeur réel de l'application ; le fichier
 * commence par `%PDF-`, est en A4 portrait et son texte (relu par pdf.js, comme `bao8-export-budget.spec.ts`) est celui du rapport.
 * MANDAT-AUTONOMIE l3-1 : l'onglet s'ouvre sur le point choisi (voir `mandat-l3-1-copil.spec.ts` pour deux points) ; la personne
 * choisit encore le texte (sélection automatique : `CommunicationsTab.tsx`, hors de la tranche).
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { launch, sandbox } from './app';
import { rubriqueProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { deplierDetailTableauDeBord } from './helpers/blocs-replies';

async function pdfText(file: string): Promise<{ text: string; width: number; height: number }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) text += `${(await (await doc.getPage(n)).getTextContent()).items.map((i: any) => i.str).join(' ')}\n`;
  const [, , width, height] = (await doc.getPage(1)).view as number[];
  return { text: text.replace(/[ \t]+/g, ' '), width: width!, height: height! };
}

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

test('rapport d’un point : préparé dans « Communications », exporté en Word et en PDF', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Rapport');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Rapport'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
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
  await deplierDetailTableauDeBord(page); // ERG-11 (audit du 21/12) : encarts des modules sous « Voir le détail »
  await page.locator('[data-cockpit="meteo"]').getByRole('button', { name: 'Points d’avancement' }).click();
  const tab = page.getByTestId('reports-tab');
  await page.getByRole('button', { name: '+ Point d’avancement' }).click();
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

  // Exporter en PDF (étape 2 b) : même rapport, imprimé par l'application ; A4 portrait, texte du rapport (pdf.js rend mal « — » et
  // « ’ » des polices du système : seuls des textes sans ces signes sont comparés).
  const pdf = join(mkdtempSync(join(tmpdir(), 'bao7-e2e-pdf-')), 'rapport-comite.pdf');
  await stubSaveDialog(app, pdf);
  await tab.getByRole('button', { name: /Exporter en PDF le rapport du point/ }).click();
  await expect(page.getByText(`Rapport enregistré : ${pdf}`)).toBeVisible();
  expect(readFileSync(pdf).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const printed = await pdfText(pdf);
  expect(printed.height).toBeGreaterThan(printed.width);
  for (const t of ['Projet comité', 'avancement du projet Projet comité', 'À surveiller', 'Comité jeudi', 'Premier point : rien à comparer.', 'Relancer le fournisseur', 'Fait depuis le dernier point']) expect(printed.text, t).toContain(t);

  // Préparer le rapport : l'onglet « Communications » s'ouvre ; le texte fourni y montre la météo du serveur.
  await tab.getByRole('button', { name: /Préparer le rapport du point/ }).click();
  await expect(rubriqueProjet(page, 'Communications').and(page.locator('[aria-current="page"]'))).toBeVisible();
  await page.getByLabel('Partir d’un modèle').selectOption({ label: 'Rapport d’avancement ou de comité' });
  await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
  const apercu = page.locator('[data-comm="apercu"]');
  await expect(apercu).toContainText('⛅ À surveiller');
  await expect(apercu).toContainText('Comité jeudi');
  await expect(apercu).toContainText('Premier point : rien à comparer.');
  await expect(apercu).toContainText('Relancer le fournisseur');
  expect(erreurs).toEqual([]);
  await app.close();
});
