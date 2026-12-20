/**
 * A2-METHODES-DOCUMENT (UC-04, UC-14, UC-23, UC-24, UC-25, UC-27 ; D-59) — une personne seule, dans l'application assemblée :
 * le premier projet (méthode simple proposée par l'assistant « Nouveau projet ») a l'onglet « Documents », elle y ajoute un
 * fichier qu'elle a déjà et le voit dans la visionneuse de B1. Fichiers fabriqués par le dépôt (jamais un vrai fichier de
 * Microsoft Office) ; LibreOffice réel seulement s'il est présent.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { launch, sandbox, shot, type Sandbox } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { absenceDeConvertisseurImpossible, OFFICE_DU_POSTE } from './helpers/office-poste';
import { creerDepuisModele, plusVersion } from './helpers/documents-gestes';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/**
 * LibreOffice du poste (`soffice` du PATH : soffice.com puis soffice.exe sous Windows). Exigé par la seconde passe de la
 * recette Windows (PROJECT_OS_REQUIRE_LIBREOFFICE=1, `scripts/windows/parcours-libreoffice.mjs`) : absent, le parcours
 * échoue au lieu de prendre la branche « sans LibreOffice » (`tests/helpers/exigence-composants.mts`).
 */
function hasSoffice(): boolean {
  let present = true;
  try {
    // 2 min : même borne que le contrôle de version de l'installation (premier lancement sous Windows, profil créé).
    execFileSync('soffice', ['--version'], { stdio: 'ignore', timeout: 120_000 });
  } catch {
    present = false;
  }
  return annoterLibreOffice(exigerLibreOffice(present, 'soffice --version en échec ou introuvable dans le PATH'));
}

/**
 * LibreOffice trouvé pendant un parcours : annotation « libreoffice » relue par la seconde passe (`controlerRapport` de
 * `scripts/windows/parcours-libreoffice-plan.mjs` : un parcours à branche joué sans elle est refusé, la branche « sans
 * LibreOffice » ne passant plus pour une preuve). Appelée pendant un parcours seulement (test.info()).
 */
function annoterLibreOffice(present: boolean): boolean {
  if (present) test.info().annotations.push({ type: 'libreoffice', description: 'LibreOffice trouvé par hasSoffice()' });
  return present;
}

/** Fenêtre « Ouvrir » du système remplacée (modèle : `stubOpenDialog` de `b1-visionneuse.spec.ts`). */
async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

async function firstProject(page: Page, s: Sandbox): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill('Espace seul');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace seul');
  // « Nouveau projet » par l'assistant réel : la méthode simple est présélectionnée, on continue sans la changer.
  await nouveauProjet(page);
  await expect(page.getByRole('radio', { name: /Méthode simple/ })).toBeChecked();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Premier projet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Premier projet/ })).toBeVisible();
}

const viewer = (page: Page): Locator => page.locator('[data-viewer]');
const row = (page: Page, title: string): Locator => page.locator('.documents-row').filter({ hasText: title }).first();

function files(s: Sandbox) {
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  const pdf = join(dir, 'Plan de projet.pdf');
  const png = join(dir, 'schema.png');
  writeFileSync(pdf, makePdf(3));
  writeFileSync(png, makePng(64, 32));
  return { dir, pdf, png };
}

test('premier projet : onglet « Documents », ajout d’un PDF et d’une image, « Voir », relance', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const f = files(s);
  let { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await firstProject(page, s);

  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.getByText('Aucun document pour l’instant').first()).toBeVisible();
  await shot(page, 'a2-01-onglet-vide');

  // PDF : fichier désigné par le champ ; le titre est proposé d'après le nom du fichier.
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajouter un document' });
  await expect(dialog.getByRole('button', { name: 'Ajouter', exact: true })).toBeDisabled();
  await expect(dialog.getByText('Le fichier est copié dans l’espace ; l’original n’est pas modifié.')).toBeVisible();
  await expect(dialog.getByLabel('Type de document')).toHaveCount(0);
  await dialog.getByLabel('Fichier').fill(f.pdf);
  await expect(dialog.getByLabel('Titre du document')).toHaveValue('Plan de projet');
  await shot(page, 'a2-02-fenetre-ajout');
  // Un double clic ne crée qu'un document.
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).dblclick();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.documents-row')).toHaveCount(1);
  await expect(row(page, 'Plan de projet')).toHaveAttribute('aria-current', 'true');

  // « Voir » affiche la première page du PDF dans la visionneuse de B1.
  await page.getByRole('button', { name: 'Voir la version 1 dans l’application' }).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 3', { timeout: 30_000 });
  const image = viewer(page).locator('[data-viewer-page-image]');
  await expect(image).toHaveAttribute('data-page', '1', { timeout: 30_000 });
  await shot(page, 'a2-03-visionneuse-pdf');
  await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();

  // Image : fichier désigné par « Parcourir… » (fenêtre du système remplacée).
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  await stubOpenDialog(app, f.png);
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel('Fichier')).toHaveValue(f.png);
  await expect(dialog.getByLabel('Titre du document')).toHaveValue('schema');
  await dialog.getByLabel('Titre du document').fill('Schéma du réseau');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.documents-row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Voir la version 1 dans l’application' }).click();
  await expect(viewer(page).locator('[data-viewer-image]')).toBeVisible({ timeout: 30_000 });
  await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();

  // Garde d'écran : un programme est refusé dans la fenêtre.
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  await dialog.getByLabel('Fichier').fill(join(f.dir, 'lance.bat'));
  await expect(dialog.getByText('Ce fichier est un programme : l’ouvrir le lancerait. Il ne peut pas être ajouté comme document.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Ajouter', exact: true })).toBeDisabled();
  // Ancien format : la phrase de conversion apparaît.
  await dialog.getByLabel('Fichier').fill(join(f.dir, 'ancien.doc'));
  await expect(dialog.getByText('Ce fichier est dans un ancien format : il est converti avant d’être rangé, ce qui demande LibreOffice.')).toBeVisible();
  // Fichier absent : la phrase du service s'affiche, la fenêtre reste ouverte, la saisie est conservée, rien n'est créé.
  await dialog.getByLabel('Fichier').fill(join(f.dir, 'absent.pdf'));
  await dialog.getByLabel('Titre du document').fill('Absent');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByLabel('Fichier')).toHaveValue(join(f.dir, 'absent.pdf'));
  await expect(dialog.getByLabel('Titre du document')).toHaveValue('Absent');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('.documents-row')).toHaveCount(2);

  // Après relance de l'application, les documents sont là et « Voir » marche encore.
  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Premier projet');
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.locator('.documents-row')).toHaveCount(2);
  await row(page, 'Plan de projet').click();
  await page.getByRole('button', { name: 'Voir la version 1 dans l’application' }).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 3', { timeout: 30_000 });
  expect(problems).toEqual([]);
  await app.close();
});

/** Deux actions avec responsable, échéance et statuts différents, créées par l'API dans le projet affiché. */
async function twoActions(page: Page): Promise<void> {
  const projects = await api<Array<{ id: string; name: string }>>(page, 'projects.list');
  const id = projects.find((p) => p.name === 'Premier projet')!.id;
  await api(page, 'items.create', { projectId: id, typeKey: 'action', title: 'Recenser les besoins', fields: { responsable: 'Alex Durand', echeance: '2026-11-15' } });
  const second = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: id, typeKey: 'action', title: 'Choisir le prestataire', fields: { responsable: 'Lou Martin', echeance: '2026-12-01' } });
  await api(page, 'items.transition', { id: second.id, rev: second.rev, to: 'en_cours' });
}

test('modèle d’exemple : carte, ajout en un geste, génération, « Voir », la carte disparaît une fois le modèle publié', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await firstProject(page, s);
  await twoActions(page);
  await ongletProjet(page, 'Documents', { exact: true });
  const card = page.locator('[data-example-model="offer"]');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Tableau de suivi');
  await card.scrollIntoViewIfNeeded();
  await shot(page, 'a2-04-carte-modele-exemple');
  await card.getByRole('button', { name: 'Ajouter le modèle d’exemple' }).click();

  // La fenêtre « Générer un document » s'ouvre avec ce modèle, déjà choisi.
  const dialog = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Modèle')).toBeDisabled();
  await expect(dialog.getByLabel('Modèle')).toContainText('Tableau de suivi (exemple)');
  await expect(dialog.getByLabel('Titre du document')).toHaveValue('Tableau de suivi (exemple)');
  await dialog.getByLabel('Titre du document').fill('Suivi de novembre');
  await dialog.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(row(page, 'Suivi de novembre')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('.documents-row')).toHaveCount(1);
  await shot(page, 'a2-05-document-genere');

  // « Voir » : page lisible avec LibreOffice réel ; sans lui, l'aide de B1 (constatée par l'essai « sans LibreOffice »).
  await page.getByRole('button', { name: 'Voir la version 1 dans l’application' }).click();
  if (await voirWordGenere(page)) {
    await expect(viewer(page).locator('[data-viewer-page-image]')).toHaveAttribute('data-page', '1', { timeout: 30_000 });
    await shot(page, 'a2-06-visionneuse-word-genere');
  }
  await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();

  // Le modèle est publié : la carte a disparu (onglet rouvert, aucun document sélectionné).
  await ongletProjet(page, 'Liste des tâches', { exact: true });
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.getByText('Sélectionnez un document')).toBeVisible();
  await expect(page.locator('[data-example-model]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ajouter le modèle d’exemple' })).toHaveCount(0);
  await app.close();
});

test('méthode vierge : onglet et ajout de fichier, mais pas de carte « modèle d’exemple » ; la phrase le dit', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const f = files(s);
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace vierge');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace vierge'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode vierge/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet minimal');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode vierge, version 1.1.0.')).toBeVisible();
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.locator('[data-example-model="unavailable"]')).toContainText('Pas de modèle d’exemple pour cette méthode');
  await expect(page.locator('[data-example-model="offer"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ajouter le modèle d’exemple' })).toHaveCount(0);
  await shot(page, 'a2-07-vierge-sans-modele');
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajouter un document' });
  await dialog.getByLabel('Fichier').fill(f.pdf);
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.documents-row')).toHaveCount(1);
  await app.close();
});

/**
 * « Voir » d'un document Word généré : page lisible avec LibreOffice réel ; sans lui (poste Windows de la recette hébergée,
 * D-226), l'aide de B1 — même convention que l'étape « Voir » plus haut ; l'essai « sans LibreOffice » en vérifie le détail.
 */
async function voirWordGenere(page: Page): Promise<boolean> {
  const numero = viewer(page).locator('[data-viewer-number]');
  if (hasSoffice()) {
    await expect(numero).toHaveText(/^Page 1 sur \d+$/, { timeout: 90_000 });
    return true;
  }
  // Sans LibreOffice dans le PATH, l'application peut quand même trouver un convertisseur (LibreOffice livré avec
  // l'installateur complet, Word du poste) : la page s'affiche alors au lieu de l'aide (recette du PC du 18/12).
  const aide = viewer(page).getByText('installez LibreOffice', { exact: false });
  await expect(numero.filter({ hasText: /^Page 1 sur \d+$/ }).or(aide)).toBeVisible({ timeout: 90_000 });
  return numero.filter({ hasText: /^Page 1 sur \d+$/ }).isVisible();
}

const closeViewer = async (page: Page) => viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();
const voirV1 = (page: Page) => page.getByRole('button', { name: 'Voir la version 1 dans l’application' });

test('parcours complet d’une personne seule : espace → projet → PDF → « Voir » → modèle d’exemple → document → « Voir » → relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const f = files(s);
  let { app, page } = await launch(s);
  await firstProject(page, s);
  await twoActions(page);
  // La rubrique « Documents » est dans l'espace « Documents » (S6, D-443).
  await expect.poll(async () => (await ongletsProjet(page)).find((f) => f.famille === 'Documents')?.onglets ?? []).toContain('Documents');
  await ongletProjet(page, 'Documents', { exact: true });
  // Audit du 18/12/2026 (MOT-09) : une phrase visible ; le détail (dont « Voir ») est replié sous « En savoir plus ».
  await expect(page.getByText('Rangez ici les fichiers du projet, ou créez un document rempli avec ses données.').first()).toBeVisible();
  await expect(page.getByText('« Voir » affiche tout de suite un PDF ou une image').first()).toBeAttached();
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  const add = page.getByRole('dialog', { name: 'Ajouter un document' });
  await add.getByLabel('Fichier').fill(f.pdf);
  await add.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(add).toBeHidden();
  await voirV1(page).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 3', { timeout: 30_000 });
  await closeViewer(page);
  // Audit du 18/12/2026 (PAR-11) : pour un PDF déposé, « Voir » seul sur la ligne, le reste replié dans « Plus… » ; ni colonne
  // « Absentes », ni écarts, ni bouton PDF grisé ou phrase « pas pris en charge » ; un seul bouton bleu sur la page.
  const doc = page.locator('.documents-document');
  await expect(doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Voir la version 1 dans l’application' })).toBeVisible();
  await expect(doc.getByRole('columnheader', { name: 'Absentes' })).toHaveCount(0);
  await expect(doc.getByRole('button', { name: 'Consulter la version 1' })).toBeHidden();
  const plus = await plusVersion(doc, 1);
  await expect(plus.getByRole('button', { name: 'Consulter la version 1' })).toBeVisible();
  await expect(plus.locator('[data-export-pdf], [data-preview-pdf]')).toHaveCount(0);
  await expect(plus.getByRole('button', { name: /Voir les écarts/ })).toHaveCount(0);
  // Le tableau des versions ne défile plus de côté, même « Plus… » ouvert.
  const largeurs = await doc.locator('.table-wrap').first().evaluate((e) => ({ vue: e.clientWidth, contenu: e.scrollWidth }));
  expect(largeurs.contenu).toBeLessThanOrEqual(largeurs.vue);
  await expect(doc).not.toContainText('pas pris en charge');
  await expect(doc.getByRole('heading', { name: /Écarts avec les données/ })).toHaveCount(0);
  await expect(page.locator('.btn-primary:visible') /* D1 : le bouton bleu est dans l’en-tête */).toHaveCount(1);
  await expect(page.locator('.btn-primary:visible') /* D1 : le bouton bleu est dans l’en-tête */).toHaveText('Ajouter un document…');
  await shot(page, 'c2-01-pdf-depose');
  // Audit du 18/12/2026 (PAR-02) : sans modèle publié, la fenêtre « Générer un document » offre le modèle d'exemple elle-même,
  // au lieu de renvoyer vers une carte de la page cachée tant qu'un document est ouvert.
  await creerDepuisModele(page, 'Générer un document…');
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(gen).toContainText('Aucun modèle publié pour la méthode de ce projet.');
  await expect(gen).not.toContainText('onglet Documents');
  await shot(page, 'c2-02-generer-sans-modele');
  await gen.locator('[data-example-model="offer"]').getByRole('button', { name: 'Ajouter le modèle d’exemple' }).click();
  await expect(gen.getByLabel('Modèle')).toContainText('Tableau de suivi (exemple)');
  await expect(gen.locator('[data-example-model]')).toHaveCount(0);
  await gen.getByLabel('Titre du document').fill('Suivi');
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  await expect(page.locator('.documents-row')).toHaveCount(2);
  await voirV1(page).click();
  await voirWordGenere(page);
  await shot(page, 'a2-08-parcours-complet');
  await app.close();

  ({ app, page } = await launch(s));
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Premier projet');
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.locator('.documents-row')).toHaveCount(2);
  await row(page, 'Suivi').click();
  await voirV1(page).click();
  await voirWordGenere(page);
  await app.close();
});

test('sans LibreOffice : le Word généré dit quoi faire ; le PDF et l’image s’affichent quand même', async () => {
  test.skip(absenceDeConvertisseurImpossible(), OFFICE_DU_POSTE);
  test.setTimeout(240_000);
  const saved = process.env['PROJECT_OS_CONVERTER'];
  process.env['PROJECT_OS_CONVERTER'] = 'none';
  const s = sandbox();
  const f = files(s);
  try {
    const { app, page } = await launch(s);
    await firstProject(page, s);
    await twoActions(page);
    await ongletProjet(page, 'Documents', { exact: true });
    await page.locator('[data-example-model="offer"]').getByRole('button', { name: 'Ajouter le modèle d’exemple' }).click();
    const gen = page.getByRole('dialog', { name: 'Générer un document' });
    await gen.getByLabel('Titre du document').fill('Suivi');
    await gen.getByRole('button', { name: 'Générer', exact: true }).click();
    await expect(gen).toBeHidden();
    await voirV1(page).click();
    const help = viewer(page).locator('[data-libreoffice-help]');
    await expect(help).toBeVisible({ timeout: 30_000 });
    await expect(help.getByRole('heading', { level: 4 })).toHaveText('Pour voir ce fichier dans l’application, installez LibreOffice (gratuit).');
    await shot(page, 'a2-09-word-sans-libreoffice');
    await closeViewer(page);
    for (const [path, title] of [[f.pdf, 'Plan'], [f.png, 'Schéma']] as const) {
      await page.getByRole('button', { name: 'Ajouter un document…' }).click();
      const add = page.getByRole('dialog', { name: 'Ajouter un document' });
      await add.getByLabel('Fichier').fill(path);
      await add.getByLabel('Titre du document').fill(title);
      await add.getByRole('button', { name: 'Ajouter', exact: true }).click();
      await expect(add).toBeHidden();
      await voirV1(page).click();
      if (title === 'Plan') await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 3', { timeout: 30_000 });
      else await expect(viewer(page).locator('[data-viewer-image]')).toBeVisible({ timeout: 30_000 });
      await closeViewer(page);
    }
    await app.close();
  } finally {
    if (saved === undefined) delete process.env['PROJECT_OS_CONVERTER'];
    else process.env['PROJECT_OS_CONVERTER'] = saved;
  }
});

test('projet resté en 1.3.0 : pas d’onglet « Documents » ; la migration de la fiche l’ajoute, les actions sont intactes', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Ancien projet');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Ancien projet'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet ancien');
  await page.getByRole('button', { name: 'Paramètres avancés' }).click();
  await page.getByLabel('Version de la méthode').selectOption('1.3.0');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.3.0.')).toBeVisible();
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Documents');

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Préparer le marché');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Examiner la migration vers 1.6.0' }).click();
  await expect(dialog).toContainText('1.6.0');
  await shot(page, 'a2-10-migration-1-6-0');
  await dialog.getByRole('button', { name: 'Migrer vers la version 1.6.0' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.6.0.')).toBeVisible();
  await shot(page, 'a2-11-fiche-projet-migre');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Documents');
  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.getByRole('button', { name: 'Préparer le marché' })).toBeVisible();
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.getByRole('button', { name: 'Ajouter un document…' })).toBeVisible();
  await app.close();
});
