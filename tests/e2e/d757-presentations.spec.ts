/**
 * D-757 — la personne choisit la présentation des écrans dans Paramètres › Apparence, dans l'application assemblée : chaque présentation s'affiche,
 * se lit en clair et en sombre, garde les mêmes gestes, et le choix tient après un nouveau lancement.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { Item } from '../../src/core/contracts/entities';
import { noteMethod } from '../fixtures/documents/method';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { choisirPresentation } from './helpers/presentation';

const enregistrerSous = (app: ElectronApplication, chemin: string) =>
  app.evaluate(({ dialog }, path) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: path });
  }, chemin);

test('réseau des tâches : carte, compacte, détaillée ; le choix tient après un nouveau lancement', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    await page.locator('#ws-remember').check();
    await creerMesProjets(page);
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple', fields: {} })).id;
    const tache = (title: string, debut: string, echeance: string) => appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance } });
    const cadrer = await tache('Cadrer', '2026-10-12', '2026-10-16');
    const rediger = await tache('Rédiger une page au titre assez long pour être coupé', '2031-10-20', '2031-10-24');
    const relire = await tache('Relire', '2031-10-20', '2031-10-21');
    for (const suivante of [rediger, relire]) await appelPont(page, 'links.create', { projectId, fromId: suivante.id, toId: cadrer.id, kind: 'depends_on' });
    await page.reload();
    await rubrique(page, 'Apparence');
    await expect(page.locator('[data-look-choice] input:checked')).toHaveCount(7);
    await lisibleClairEtSombre(page, 'Paramètres, Apparence');
    await shot(page, 'd757-01-reglages');

    const cases = () => page.getByRole('region', { name: 'Réseau des tâches' }).locator('[data-network-box]');
    const voir = async () => {
      await rubrique(page, 'Projets');
      await ouvrirProjet(page, 'Refonte intranet');
      await ongletProjet(page, 'Planning', { exact: true });
      await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Réseau' }).check();
      await expect(cases()).toHaveCount(3);
    };
    await voir();
    const hauteur = async () => (await cases().first().boundingBox())!.height / (await cases().first().boundingBox())!.width;
    const carte = await hauteur();

    await choisirPresentation(page, 'Cases du réseau des tâches', 'Compacte');
    await voir();
    expect(await hauteur()).toBeLessThan(carte * 0.6);
    await expect(cases().filter({ hasText: 'Cadrer' })).toContainText('En retard');
    await lisibleClairEtSombre(page, 'Réseau, cases compactes');
    await shot(page, 'd757-02-reseau-compact');

    await choisirPresentation(page, 'Cases du réseau des tâches', 'Détaillée, avec les marges');
    await app.close();
    ({ app, page } = await launch(s));
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await voir();
    // Relire finit trois jours de travail avant Rédiger : sa marge se lit dans la case.
    await expect(cases().filter({ hasText: 'Relire' })).toContainText('3 j');
    await expect(cases().filter({ hasText: 'Relire' })).toContainText('Fin tard 24/10');
    await lisibleClairEtSombre(page, 'Réseau, cases détaillées');
    await shot(page, 'd757-03-reseau-detail');
    await cases().filter({ hasText: 'Relire' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  } finally {
    await app.close();
  }
});

test('page « Modèles » et éditeur : chaque présentation garde les mêmes gestes', async () => {
  test.setTimeout(200_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await creerMesProjets(page);
    await appelPont(page, 'projects.create', { name: 'Accueil des nouveaux', code: 'ACC', methodKey: 'builtin.simple' });
    const dialog = page.getByRole('dialog');
    const hub = page.getByTestId('templates-hub');
    const image = join(s.root, 'plan.png');
    writeFileSync(image, makePng(400, 200));

    // Rangée par sorte : une sorte vide se montre, et son bouton crée cette sorte.
    await choisirPresentation(page, 'Page « Modèles »', 'Rangée par sorte');
    await rubrique(page, 'Modèles');
    await expect(hub.locator('[data-create]')).toHaveCount(0);
    await hub.locator('[data-kind="task"]').click();
    await hub.getByTestId('template-create-kind').click();
    await dialog.getByLabel('Nom du modèle').fill('Accueillir un nouvel arrivant');
    await dialog.getByRole('button', { name: /^Créer et / }).click();
    await expect(page.getByRole('heading', { name: 'Accueillir un nouvel arrivant', level: 1 })).toBeVisible();
    await rubrique(page, 'Modèles');
    await hub.locator('[data-kind="task"]').click();
    await expect(hub.locator('[data-template="Accueillir un nouvel arrivant"]')).toBeVisible();
    await lisibleClairEtSombre(page, 'Modèles par sorte');
    await shot(page, 'd757-04-modeles-par-sorte');
    await hub.locator('[data-kind="pptx"]').click();
    await expect(hub).toContainText('Aucun modèle de cette sorte');

    // Vitrine : une tuile s'ouvre, ses gestes restent, « Créer un modèle » propose toutes les sortes.
    await choisirPresentation(page, 'Page « Modèles »', 'Vitrine');
    await rubrique(page, 'Modèles');
    const tuile = hub.locator('.studio-home-tiles [data-template="Accueillir un nouvel arrivant"]');
    await tuile.getByRole('button', { name: /^Actions pour/ }).click();
    await page.getByRole('menuitem', { name: 'Dupliquer' }).click();
    await expect(hub.locator('.studio-home-tiles > li')).toHaveCount(2);
    await lisibleClairEtSombre(page, 'Modèles en vitrine');
    await shot(page, 'd757-05-modeles-vitrine');

    // Éditeur, outils en haut.
    await choisirPresentation(page, 'Éditeur de modèles', 'Outils en haut');
    await rubrique(page, 'Modèles');
    const creer = async (sorte: string, nom: string, depart: RegExp) => {
      await hub.getByTestId('template-create').click();
      await page.getByTestId(`template-create-${sorte}`).click();
      const fenetre = page.getByRole('dialog', { name: /^Créer un modèle/ });
      await fenetre.getByLabel(/^Nom du modèle/).fill(nom);
      await fenetre.getByRole('radio', { name: depart }).first().check();
      await expect(fenetre.getByLabel('Type de document')).not.toHaveValue('');
      await fenetre.getByRole('button', { name: 'Créer et écrire' }).click();
      await expect(page.getByTestId('template-editor').getByRole('heading', { name: nom, level: 1 })).toBeVisible();
    };
    const poserImage = async () => {
      await page.locator('.page-input p').last().click();
      const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('template-palette').getByRole('button', { name: 'Image' }).click()]);
      await choix.setFiles(image);
      await page.locator('.page-input img').click();
      await expect(page.getByTestId('template-image-settings')).toBeVisible();
    };
    const finir = async () => {
      await page.getByTestId('template-finish').click();
      await expect(page.getByTestId('template-editor')).toHaveCount(0);
    };
    await creer('docx', 'Fiche en ruban', /^Page vide/);
    const ruban = page.getByTestId('template-ribbon');
    await expect(ruban.getByTestId('template-palette')).toBeVisible();
    await ruban.getByRole('tab', { name: 'Réglages' }).click();
    await ruban.getByRole('button', { name: 'Paysage' }).click();
    await expect(ruban.getByRole('button', { name: 'Paysage' })).toHaveAttribute('aria-pressed', 'true');
    await ruban.getByRole('tab', { name: 'Insérer' }).click();
    // L'image choisie montre d'elle-même ses réglages.
    await poserImage();
    await expect(ruban.getByRole('tab', { name: 'Réglages' })).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('template-data').getByRole('button', { name: 'Placer : Projet — Nom' }).dragTo(page.locator('.page-input p').last());
    await expect(page.locator('.page-input')).toContainText('‹Projet — Nom›');
    await lisibleClairEtSombre(page, 'Éditeur, outils en haut');
    await shot(page, 'd757-06-editeur-ruban');
    await finir();

    // Éditeur, page seule : les panneaux s'ouvrent au besoin.
    await choisirPresentation(page, 'Éditeur de modèles', 'Page seule');
    await rubrique(page, 'Modèles');
    await creer('docx', 'Fiche page seule', /^Page vide/);
    await expect(page.getByTestId('template-palette')).toBeHidden();
    const ajouter = page.getByRole('button', { name: 'Ajouter un bloc ou une donnée' });
    await ajouter.click();
    await poserImage();
    await lisibleClairEtSombre(page, 'Éditeur, page seule');
    await shot(page, 'd757-07-editeur-page-seule');
    await page.getByTestId('template-palette').getByRole('button', { name: 'Texte' }).focus();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('template-palette')).toBeHidden();
    await expect(ajouter).toBeFocused();
    await finir();
    await rubrique(page, 'Modèles');
    await creer('pptx', 'Point en page seule', /./);
    await ajouter.click();
    await expect(page.getByTestId('template-palette')).toBeVisible();
    await page.getByTestId('template-palette').getByRole('button', { name: 'Forme' }).click();
    await expect(page.getByTestId('free-block-settings')).toBeVisible();
    await shot(page, 'd757-08-diapositives-page-seule');
    await finir();
    await choisirPresentation(page, 'Éditeur de modèles', 'Outils en haut');
    await rubrique(page, 'Modèles');
    await creer('xlsx', 'Suivi en ruban', /./);
    await ruban.getByRole('tab', { name: 'Réglages' }).click();
    await expect(page.getByTestId('template-cell-settings')).toBeVisible();
    await shot(page, 'd757-09-classeur-ruban');
  } finally {
    await app.close();
  }
});

test('commentaire en bulle sur un PDF, et page d’un formulaire en cartes puis en deux colonnes', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    const dir = join(s.root, 'fichiers');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'plan.pdf'), makePdf(3));
    await appelPont(page, 'methods.importDefinition', { definition: noteMethod() });
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Archives', code: 'ARC', methodKey: 'test.documents' })).id;
    await appelPont<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'note', sourcePath: join(dir, 'plan.pdf'), title: 'Plan du site' });
    await page.reload();
    await choisirPresentation(page, 'Commentaires sur un PDF ou une image', 'En bulle, sur la page');
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Archives');
    await ongletProjet(page, 'Documents', { exact: true });
    await page.locator('.documents-row').filter({ hasText: 'Plan du site' }).first().click();
    await page.getByRole('button', { name: 'Voir ici', exact: true }).click();
    const viewer = page.locator('[data-viewer]');
    const bulle = page.getByTestId('place-bubble');
    await expect(viewer.locator('[data-viewer-page-image]')).toBeVisible();
    await viewer.getByRole('button', { name: 'Commenter un endroit' }).click();
    const cible = viewer.getByTestId('place-target');
    const poser = async (x: number, y: number, texte: string) => {
      const box = (await cible.boundingBox())!;
      await cible.click({ position: { x: box.width * x, y: box.height * y } });
      await bulle.getByLabel('Votre commentaire').fill(texte);
      await verifierPlace(page);
      await bulle.getByRole('button', { name: 'Publier' }).click();
      await expect(bulle).toHaveCount(0);
    };
    await poser(0.3, 0.2, 'Premier point');
    await poser(0.95, 0.5, 'Second point, au bord');
    await viewer.getByTestId('place-stop').click();
    await expect(viewer.locator('.viewer-places-list')).toHaveCount(0);
    await viewer.locator('[data-place]').first().click();
    await expect(bulle).toContainText('Premier point');
    await expect(bulle).toBeFocused();
    await verifierPlace(page);
    await lisibleClairEtSombre(page, 'Commentaire en bulle');
    await shot(page, 'd757-10-bulle');
    // Une correction commencée reste montrée quand on touche un autre repère.
    await bulle.getByRole('button', { name: /^Modifier/ }).click();
    await bulle.getByRole('textbox').fill('Premier point, corrigé');
    await viewer.getByRole('button', { name: /^Repère 2/ }).click();
    await expect(bulle.getByRole('textbox')).toHaveValue('Premier point, corrigé');
    await bulle.getByRole('button', { name: 'Enregistrer' }).click();
    // Un nouveau commentaire commencé n'empêche pas de lire celui d'un autre repère.
    await viewer.getByRole('button', { name: 'Commenter un endroit' }).click();
    const zone = (await cible.boundingBox())!;
    // Posée au bord droit, la bulle du repère 2 s'ouvre vers la gauche, à sa pleine largeur (D-1390) : le clic se fait à côté d'elle.
    expect((await bulle.boundingBox())!.width).toBeGreaterThanOrEqual(200);
    await cible.click({ position: { x: zone.width * 0.2, y: zone.height * 0.7 } });
    await bulle.getByLabel('Votre commentaire').fill('Commencé');
    await viewer.getByRole('button', { name: /^Repère 2/ }).click();
    await expect(bulle).toContainText('Second point, au bord');
    await expect(bulle.getByLabel('Votre commentaire')).toHaveValue('Commencé');
    await verifierPlace(page);
    await bulle.getByRole('button', { name: 'Publier' }).click();
    await viewer.getByTestId('place-stop').click();
    // Page tournée : la bulle passe sous la page, rien ne se perd.
    await viewer.locator('[data-place]').first().click();
    await viewer.getByRole('button', { name: 'Page suivante' }).click();
    await expect(viewer.locator('[data-viewer-page-image][data-page="2"]')).toBeVisible();
    await expect(bulle).toContainText('Premier point, corrigé');
    await bulle.getByRole('button', { name: 'Fermer' }).click();
    await expect(bulle).toHaveCount(0);
    await viewer.getByRole('button', { name: /^Repère 1/ }).click();
    await expect(viewer.locator('[data-viewer-page-image][data-page="1"]')).toBeVisible();
    await expect(bulle).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(bulle).toHaveCount(0);

    // Le fichier du formulaire suit le choix en cours, dit sous le bouton d'envoi.
    await appelPont(page, 'projects.create', { name: 'Chantier', code: 'CHA', methodKey: 'builtin.simple' });
    for (const [nom, repere] of [['Cartes', /header\{padding:2rem/], ['Deux colonnes', /grid-template-columns:minmax\(0,17rem\)/]] as const) {
      await choisirPresentation(page, 'Page d’un formulaire à remplir', nom);
      await rubrique(page, 'Projets');
      await ouvrirProjet(page, 'Chantier');
      await ongletProjet(page, 'Formulaires', { exact: true });
      await page.getByRole('button', { name: 'Nouveau formulaire' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Titre du formulaire').fill(nom);
      await dialog.getByRole('button', { name: 'Enregistrer le formulaire' }).click();
      await page.locator(`[data-form="${nom}"]`).getByRole('button', { name: /^Envoyer/ }).click();
      await expect(dialog).toContainText(`Présentation de la page : ${nom}`);
      const fichier = join(dir, `${nom}.html`);
      await enregistrerSous(app, fichier);
      await dialog.getByRole('button', { name: 'Enregistrer le fichier' }).click();
      await expect(page.locator(`[data-form="${nom}"]`)).toContainText('enregistré pour l’envoi');
      expect(readFileSync(fichier, 'utf8')).toMatch(repere);
      await dialog.getByRole('button', { name: 'Fermer' }).last().click();
    }
  } finally {
    await app.close();
  }
});

/** La bulle touche son repère (à 60 px près) et reste dans la largeur de la visionneuse. */
async function verifierPlace(page: Page): Promise<void> {
  const bulle = (await page.getByTestId('place-bubble').boundingBox())!;
  const cadre = (await page.getByTestId('placed-comments').boundingBox())!;
  const repere = (await page.locator('.place-pin-draft, .place-pin[aria-pressed="true"]').first().boundingBox())!;
  const x = repere.x + repere.width / 2;
  const y = repere.y + repere.height / 2;
  expect(Math.max(bulle.x - x, x - bulle.x - bulle.width, 0)).toBeLessThan(60);
  expect(Math.max(bulle.y - y, y - bulle.y - bulle.height, 0)).toBeLessThan(60);
  expect(bulle.x).toBeGreaterThanOrEqual(cadre.x - 1);
  expect(bulle.x + bulle.width).toBeLessThanOrEqual(cadre.x + cadre.width + 1);
}
