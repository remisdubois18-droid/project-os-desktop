/** UC-30 — séance : préparation, console, écran public (2e fenêtre), diapositives (LibreOffice + pdf.js), écran noir, notes, compte rendu. */
import { test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { writePptx } from '../../../../tests/fixtures/formats/pptx-builder';
import { isoToday, sandbox } from '../../../../tests/e2e/app';
import { createSpace, fit, launch, log, snap, snapAt, step } from './lib';

async function project(app: ElectronApplication, r1: Locator): Promise<Page> {
  const opened = app.waitForEvent('window');
  await r1.locator('[data-public-start]').click();
  const pub = await opened;
  await pub.waitForLoadState('domcontentloaded');
  await fit(app);
  return pub;
}

test('UC-30 : séance', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  let r1!: Locator, pub!: Page;
  try {
    await step('espace, projet, réunion R-1', async () => {
      await createSpace(page, s, 'Espace séance');
      await page.getByRole('button', { name: 'Nouveau projet' }).click();
      await page.getByRole('radio', { name: /Méthode simple/ }).check();
      await page.getByRole('button', { name: 'Continuer' }).click();
      await page.getByLabel('Nom du projet').fill('Refonte intranet');
      await page.getByRole('button', { name: 'Créer le projet' }).click();
      await page.getByRole('heading', { name: /Refonte intranet/ }).waitFor();
      const dialog = page.getByRole('dialog');
      await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
      await snap(page, 'uc30-01-onglet-reunions-vide');
      await page.getByRole('button', { name: 'Planifier une réunion' }).click();
      await snap(page, 'uc30-02-dialogue-planifier');
      await dialog.getByLabel('Objet').fill('Comité de suivi');
      await dialog.getByRole('button', { name: 'Planifier' }).click();
      await dialog.waitFor({ state: 'hidden' });
      r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
      await r1.waitFor();
      for (const point of ['Hébergement', 'Planning de déploiement']) {
        await r1.getByLabel('Nouveau point').fill(point);
        await r1.getByRole('button', { name: 'Ajouter le point' }).click();
      }
      await snapAt(page, 'uc30-03-preparation', r1, 'start');
    }, page, 'uc30-03-echec');
    await step('tenue : participants, console', async () => {
      await r1.getByRole('tab', { name: 'Tenue' }).click();
      await r1.getByLabel('Nom du participant').fill('Alex');
      await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
      await r1.getByLabel('Nom du participant').fill('Dominique');
      await r1.getByLabel('Présence', { exact: true }).selectOption('excused');
      await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
      await r1.locator('li.meetings-point').nth(0).getByRole('textbox').fill('Hébergement interne privilégié ; à confirmer avec le prestataire.');
      await r1.locator('li.meetings-point').nth(0).getByRole('button', { name: 'Enregistrer les notes' }).click();
      await snapAt(page, 'uc30-04-console-tenue-haut', r1, 'start');
      await snapAt(page, 'uc30-05-console-tenue-bas', r1.locator('li.meetings-point').first(), 'center');
    }, page, 'uc30-04-echec');
    await step('écran public : ouverture, chrono, suivant, noir', async () => {
      pub = await project(app, r1);
      await page.bringToFront();
      await snapAt(page, 'uc30-06-console-projection-active', r1.locator('[data-public-stop]'), 'center');
      await snap(pub, 'uc30-07-ecran-public-titre');
      await r1.getByRole('button', { name: 'Démarrer', exact: true }).click();
      await pub.waitForTimeout(2500);
      await snap(pub, 'uc30-08-ecran-public-chrono');
      await r1.getByRole('button', { name: 'Suivant', exact: true }).click();
      await snap(pub, 'uc30-09-ecran-public-point-suivant');
      await r1.locator('[data-public-black]').click();
      await snap(pub, 'uc30-10-ecran-public-noir');
      await snapAt(page, 'uc30-11-console-noir-actif', r1.locator('[data-public-black]'), 'center');
      await r1.locator('[data-public-black]').click();
    }, page, 'uc30-07-echec');
    await step('diapositives : pptx joint, rendu', async () => {
      const deck = writePptx(join(s.root, 'comite.pptx'), { notesSlide: { slide: 2, file: 1 } });
      await r1.getByLabel('Chemin du fichier à joindre').fill(deck);
      await r1.getByRole('button', { name: 'Joindre', exact: true }).click();
      await r1.locator('[data-attachment="comite.pptx"]').waitFor();
      const slides = r1.locator('[data-slides]');
      await snapAt(page, 'uc30-12-piece-jointe-pptx', slides, 'center');
      await slides.locator('[data-slides-open]').click();
      await slides.locator('[data-slide-current]').waitFor({ timeout: 90_000 });
      await slides.locator('[data-slide-next]').waitFor({ timeout: 30_000 });
      await snapAt(page, 'uc30-13-diapo-1-console', slides, 'start');
      await snap(pub, 'uc30-14-diapo-1-ecran-public');
      await slides.getByRole('button', { name: 'Diapositive suivante' }).click();
      await slides.locator('[data-slide-notes]').waitFor();
      await snapAt(page, 'uc30-15-diapo-2-notes-console', slides, 'start');
      await snap(pub, 'uc30-16-diapo-2-ecran-public');
      await r1.locator('[data-public-black]').click();
      await snap(pub, 'uc30-17-diapo-noir-public');
      await r1.locator('[data-public-black]').click();
      await slides.locator('[data-slides-close]').click();
      await snap(pub, 'uc30-18-apres-fermeture-diapos-public');
    }, page, 'uc30-13-echec');
    await step('diapositives (présentation riche produite par LibreOffice)', async () => {
      copyFileSync(join(__dirname, 'deck-comite.fodp'), join(s.root, 'Comite-riche.fodp'));
      execFileSync('soffice', ['--headless', '--convert-to', 'pptx', '--outdir', s.root, join(s.root, 'Comite-riche.fodp')], { stdio: 'ignore' });
      await r1.getByLabel('Chemin du fichier à joindre').fill(join(s.root, 'Comite-riche.pptx'));
      await r1.getByRole('button', { name: 'Joindre', exact: true }).click();
      await r1.locator('[data-attachment="Comite-riche.pptx"]').waitFor();
      const slides = r1.locator('[data-slides]');
      await slides.locator('select').first().selectOption({ label: 'Comite-riche.pptx' });
      await slides.locator('[data-slides-open]').click();
      await slides.locator('[data-slide-current]').waitFor({ timeout: 90_000 });
      await slides.locator('[data-slide-next]').waitFor({ timeout: 30_000 });
      await snapAt(page, 'uc30-22-riche-diapo-1-console', slides, 'start');
      await snap(pub, 'uc30-23-riche-diapo-1-ecran-public');
      await slides.getByRole('button', { name: 'Diapositive suivante' }).click();
      await slides.locator('[data-slide-number]').getByText('Diapositive 2 sur 3').waitFor();
      await snapAt(page, 'uc30-24-riche-diapo-2-notes-console', slides, 'start');
      await snap(pub, 'uc30-25-riche-diapo-2-ecran-public');
      await slides.getByRole('button', { name: 'Diapositive suivante' }).click();
      await snapAt(page, 'uc30-26-riche-diapo-3-derniere', slides, 'start');
      await snap(pub, 'uc30-27-riche-diapo-3-ecran-public');
      await slides.locator('[data-slides-close]').click();
    }, page, 'uc30-22-echec');
    await step('proposition et compte rendu', async () => {
      const dialog = page.getByRole('dialog');
      const point1 = r1.locator('li.meetings-point').nth(0);
      await r1.getByRole('button', { name: 'Précédent', exact: true }).click();
      await point1.getByRole('button', { name: /Proposer une action ou une décision/ }).click();
      await dialog.getByLabel('Nature de l’élément proposé').selectOption('action');
      await dialog.getByLabel('Intitulé').fill('Confirmer l’hébergement');
      await dialog.getByLabel('Responsable', { exact: true }).fill('Alex');
      await snap(page, 'uc30-19-dialogue-proposition');
      await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
      await dialog.waitFor({ state: 'hidden' });
      const stop = pub.waitForEvent('close');
      await r1.locator('[data-public-stop]').click();
      await stop;
      await r1.getByRole('tab', { name: 'Compte rendu' }).click();
      await snapAt(page, 'uc30-20-compte-rendu-vide', r1.getByRole('button', { name: 'Générer le brouillon' }), 'center');
      await r1.getByRole('button', { name: 'Générer le brouillon' }).click();
      await r1.getByLabel('Faits et échanges').waitFor();
      await snapAt(page, 'uc30-21-compte-rendu-brouillon', r1.getByLabel('Faits et échanges'), 'start');
      await snapAt(page, 'uc30-21b-compte-rendu-brouillon-bas', r1.getByRole('button', { name: /Publier la version/ }), 'end');
      await r1.getByRole('button', { name: /Publier la version/ }).click();
      await r1.locator('details[data-version="1"]').waitFor();
      await snapAt(page, 'uc30-21c-compte-rendu-publie', r1.locator('details[data-version="1"]'), 'center');
    }, page, 'uc30-20-echec');
  } finally { await app.close(); }
});
