/**
 * D-341 (audit US-040, critère « Sous Windows avec Office, un .pptx joint s'affiche en séance sans LibreOffice ») —
 * application assemblée : la présentation jointe à une réunion est rendue en diapositives par le convertisseur Microsoft
 * Office du poste, sans LibreOffice. Aucun Office sous Linux : Windows PowerShell est remplacé par le lanceur d'essai
 * (`tests/fixtures/formats/fake-office.ts`), qui rend un PDF de deux pages. Prouvé : le chemin du produit jusqu'à
 * l'écran (choix d'Office, copie privée, PDF contrôlé, rendu des diapositives). Non prouvé : PowerPoint réel (recette
 * Windows du propriétaire).
 *
 * D-376 : sur l'application installée (`PROJECT_OS_E2E_EXECUTABLE`), `PROJECT_OS_CONVERTER` est ignoré (SEC-A-2) et le
 * faux Office ne peut pas être imposé. Si le poste a PowerPoint, c'est lui qui rend la présentation : le parcours est
 * joué jusqu'à l'écran, sans le journal du faux Office ni son nombre de pages. Sans Office, il ne peut pas l'être.
 */
import { expect, test } from '@playwright/test';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { writeFakeOffice } from '../fixtures/formats/fake-office';
import { writePptx } from '../fixtures/formats/pptx-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { isoToday, launch, sandbox, shot } from './app';
import { officeDuPoste } from './helpers/office-poste';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

test('séance : .pptx joint rendu en diapositives par PowerPoint du poste, sans LibreOffice', async () => {
  test.setTimeout(180_000);
  const installee = !!process.env.PROJECT_OS_E2E_EXECUTABLE;
  test.skip(installee && !officeDuPoste(), 'application installée sur un poste sans Word, Excel ni PowerPoint : PROJECT_OS_CONVERTER y est ignoré (SEC-A-2), aucun Office ne peut rendre la présentation ; parcours joué sur les sources');
  const dir = mkdtempSync(join(tmpdir(), 'd341-office-e2e-'));
  const pdf = join(dir, 'office.pdf');
  writeFileSync(pdf, makePdf(2));
  const saved = { ...process.env };
  Object.assign(process.env, { PROJECT_OS_CONVERTER: `office:${writeFakeOffice(dir)}`, FAKE_OFFICE_PDF: pdf });
  try {
    const s = sandbox();
    const { app, page } = await launch(s);
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace Office');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace Office'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await nouveauProjet(page);
    await page.getByRole('radio', { name: /Méthode simple/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Comité Office');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    const dialog = page.getByRole('dialog');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    await dialog.getByLabel('Objet').fill('Comité de suivi');
    await expect(dialog.getByLabel('Date de la réunion')).toHaveValue(isoToday());
    await dialog.getByRole('button', { name: 'Planifier' }).click();
    await expect(dialog).toBeHidden();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByLabel('Nouveau point').fill('Hébergement');
    await r1.getByRole('button', { name: 'Ajouter le point' }).click();
    await r1.getByRole('tab', { name: 'Tenue' }).click();
    // PowerPoint réel (application installée) : présentation écrite par python-pptx à partir de son modèle issu de PowerPoint
    // (comite-powerpoint.pptx, deux diapositives). Le .pptx minimal fait à la main était refusé à l'ouverture (« HRESULT
    // E_FAIL », recette du PC du 18/12, déjà vu le 16/12 : D-373) ; le faux Office des sources n'en lit pas le contenu.
    const deck = join(s.root, 'comite.pptx');
    if (installee) copyFileSync(resolve(__dirname, '../fixtures/formats/presentation/comite-powerpoint.pptx'), deck);
    else writePptx(deck, {});
    await r1.getByLabel('Chemin du fichier à joindre').fill(deck);
    await r1.getByRole('button', { name: 'Joindre', exact: true }).click();
    await expect(r1.locator('[data-attachment="comite.pptx"]')).toBeVisible();

    const slides = r1.locator('[data-slides]');
    await slides.locator('[data-slides-open]').click();
    await expect(slides.locator('[data-slide-current]')).toBeVisible({ timeout: 60_000 });
    // PowerPoint réel (application installée) : le nombre de diapositives est celui de la présentation, pas celui du faux PDF.
    await expect(slides.locator('[data-slide-number]')).toHaveText(installee ? /^Diapositive 1 sur \d+$/ : 'Diapositive 1 sur 2');
    expect((await slides.locator('[data-slide-current]').getAttribute('src'))!.startsWith('data:image/jpeg;base64,')).toBe(true);
    await shot(page, 'd341-diapositives-par-office');
    if (installee) {
      await app.close();
      return;
    }
    const calls = readFileSync(join(dir, 'journal.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(calls.some((c) => c.mode === 'convert' && c.family === 'presentation' && c.format === '32' && c.inputExists === true)).toBe(true);
    await app.close();
  } finally {
    for (const k of ['PROJECT_OS_CONVERTER', 'FAKE_OFFICE_PDF']) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  }
});
