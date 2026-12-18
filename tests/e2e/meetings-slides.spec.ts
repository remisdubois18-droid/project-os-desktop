/**
 * SCR-E5c (UC-30, D-42) — diapositives dans la séance, application assemblée à deux fenêtres : une présentation jointe
 * est dérivée en PDF par LibreOffice réel, rendue par pdf.js (courante et suivante) dans la console, relayée en image
 * à l'écran public ; navigation indépendante du point courant ; notes de l'orateur (fichier de notes au numéro décalé)
 * dans la console seulement ; « Écran noir » prioritaire. Sans convertisseur : repli lisible et « Ouvrir le .pptx ».
 * Limites : écran physique, Windows, rendu d'un autre convertisseur non couverts.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { writePptx } from '../fixtures/formats/pptx-builder';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { isoToday, launch, libreOfficeInstalleDuPoste, sandbox, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { absenceDeConvertisseurImpossible, OFFICE_DU_POSTE } from './helpers/office-poste';
import { nouveauProjet } from './helpers/espaces';

/**
 * LibreOffice du poste (`soffice` du PATH : soffice.com puis soffice.exe sous Windows ; sinon celui installé avec Project OS). Exigé par la seconde passe de la
 * recette Windows (PROJECT_OS_REQUIRE_LIBREOFFICE=1, `scripts/windows/parcours-libreoffice.mjs`) : absent, le parcours
 * échoue au lieu de s'ignorer (`tests/helpers/exigence-composants.mts`).
 */
function hasSoffice(): boolean {
  let present = true;
  try {
    // 2 min : même borne que le contrôle de version de l'installation (premier lancement sous Windows, profil créé).
    execFileSync('soffice', ['--version'], { stdio: 'ignore', timeout: 120_000 });
  } catch {
    present = false;
  }
  // Sinon, le LibreOffice installé avec Project OS (hors PATH, trouvé par l'application et par `launch`).
  const installe = present ? null : libreOfficeInstalleDuPoste();
  if (installe) {
    try {
      execFileSync(installe, ['--version'], { stdio: 'ignore', timeout: 120_000 });
      present = true;
    } catch {
      present = false;
    }
  }
  return annoterLibreOffice(
    exigerLibreOffice(present, 'soffice --version en échec ou introuvable dans le PATH et dans le LibreOffice installé'),
  );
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

const NOTE = 'Référence {{reference}}';

/** Espace + projet + réunion R-1 (deux points) avec une présentation jointe, étape « Tenue » ouverte. */
async function tenue(page: Page, s: Sandbox): Promise<Locator> {
  await page.getByLabel('Nom de l’espace').fill('Espace diapositives');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace diapositives'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await expect(dialog.getByLabel('Date de la réunion')).toHaveValue(isoToday());
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1).toBeVisible();
  for (const point of ['Hébergement', 'Planning de déploiement']) {
    await r1.getByLabel('Nouveau point').fill(point);
    await r1.getByRole('button', { name: 'Ajouter le point' }).click();
  }
  await expect(r1.locator('.meetings-agenda li')).toHaveCount(2);
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  // Notes de l'orateur de la diapositive 2, rangées dans notesSlide1.xml (numéro de fichier ≠ numéro de diapositive).
  const deck = writePptx(join(s.root, 'comite.pptx'), { notesSlide: { slide: 2, file: 1 } });
  await r1.getByLabel('Chemin du fichier à joindre').fill(deck);
  await r1.getByRole('button', { name: 'Joindre', exact: true }).click();
  await expect(r1.locator('[data-attachment="comite.pptx"]')).toBeVisible();
  return r1;
}

async function project(app: ElectronApplication, r1: Locator): Promise<Page> {
  const opened = app.waitForEvent('window');
  await r1.locator('[data-public-start]').click();
  const pub = await opened;
  await pub.waitForLoadState('domcontentloaded');
  return pub;
}

test('diapositives : console + écran public, navigation indépendante des points, notes en console seulement, écran noir', async () => {
  test.skip(!hasSoffice(), 'LibreOffice (soffice) absent : pas de convertisseur facultatif réel.');
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s, { libreOfficeDuPoste: true });
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
  const r1 = await tenue(page, s);
  const pub = await project(app, r1);
  const slides = r1.locator('[data-slides]');

  await slides.locator('[data-slides-open]').click();
  const current = slides.locator('[data-slide-current]');
  await expect(current).toBeVisible({ timeout: 60_000 });
  await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 1 sur 2');
  await expect(slides.locator('[data-slide-next]')).toBeVisible({ timeout: 30_000 });
  await expect(slides.locator('[data-slide-notes]')).toContainText('Aucune note pour cette diapositive.');
  const first = (await current.getAttribute('src'))!;
  expect(first.startsWith('data:image/jpeg;base64,')).toBe(true);

  // Écran public : la même image, plein écran ; ni titre ni chronomètre visibles.
  const diapo = pub.locator('#diapo');
  await expect(diapo).toBeVisible({ timeout: 15_000 });
  expect(await diapo.getAttribute('src')).toBe(first);
  await expect(pub.locator('#titre')).toBeHidden();
  await shot(page, 'scr-e5c-console-diapositive-1');
  await shot(pub, 'scr-e5c-public-diapositive-1');

  // Diapositive suivante : l'image change côté public, le point courant ne bouge pas, les notes apparaissent en console.
  await slides.getByRole('button', { name: 'Diapositive suivante' }).click();
  await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 2 sur 2');
  await expect(slides.locator('[data-slide-notes]')).toContainText(NOTE);
  await expect(r1.locator('[data-console-current]')).toHaveText('Hébergement');
  await expect.poll(async () => diapo.getAttribute('src')).not.toBe(first);
  const second = (await diapo.getAttribute('src'))!;
  expect(second).toBe(await current.getAttribute('src'));
  expect(await diapo.evaluate((e) => (e as unknown as { naturalWidth: number }).naturalWidth)).toBe(1280);
  await expect(slides.locator('[data-slide-next]')).toHaveCount(0); // dernière diapositive
  await shot(page, 'scr-e5c-console-diapositive-2-notes');
  await shot(pub, 'scr-e5c-public-diapositive-2');
  // Les notes ne vont jamais à l'écran public (ni dans le texte, ni dans le DOM).
  expect(await pub.locator('html').innerHTML()).not.toContain('Référence');

  // Les boutons de point (D4 (a)) ne touchent pas à la diapositive, et inversement.
  await r1.getByRole('button', { name: 'Suivant', exact: true }).click();
  await expect(r1.locator('[data-console-current]')).toHaveText('Planning de déploiement');
  await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 2 sur 2');
  expect(await diapo.getAttribute('src')).toBe(second);
  await r1.getByRole('button', { name: 'Précédent', exact: true }).click();

  // Écran noir toujours prioritaire, y compris pendant un changement de diapositive.
  await r1.locator('[data-public-black]').click();
  await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'true');
  await expect(diapo).toBeHidden();
  await slides.getByRole('button', { name: 'Diapositive précédente' }).click();
  await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 1 sur 2');
  await expect(diapo).toBeHidden();
  await shot(pub, 'scr-e5c-public-ecran-noir');
  await r1.locator('[data-public-black]').click();
  await expect(diapo).toBeVisible();
  expect(await diapo.getAttribute('src')).toBe(first);

  // Fermer les diapositives rend l'écran public au titre et au chronomètre.
  await slides.locator('[data-slides-close]').click();
  await expect(diapo).toBeHidden();
  await expect(pub.locator('#titre')).toBeVisible();
  expect(problems).toEqual([]);
  await app.close();
});

test('diapositives : sans convertisseur, message clair et « Ouvrir le .pptx »', async () => {
  test.skip(absenceDeConvertisseurImpossible(), OFFICE_DU_POSTE);
  const saved = process.env['PROJECT_OS_CONVERTER'];
  process.env['PROJECT_OS_CONVERTER'] = 'none';
  const s = sandbox();
  try {
    const { app, page } = await launch(s);
    const r1 = await tenue(page, s);
    const slides = r1.locator('[data-slides]');
    await slides.locator('[data-slides-open]').click();
    const error = slides.locator('[data-slides-error]');
    await expect(error).toBeVisible({ timeout: 30_000 });
    await expect(error).toContainText('installez LibreOffice (gratuit)');
    await expect(error.getByRole('button', { name: 'Ouvrir le .pptx' })).toBeVisible();
    await expect(slides.locator('[data-slide-current]')).toHaveCount(0);
    await shot(page, 'scr-e5c-repli-sans-convertisseur');
    // La console reste utilisable : navigation entre points.
    await r1.getByRole('button', { name: 'Suivant', exact: true }).click();
    await expect(r1.locator('[data-console-current]')).toHaveText('Planning de déploiement');
    await app.close();
  } finally {
    if (saved === undefined) delete process.env['PROJECT_OS_CONVERTER'];
    else process.env['PROJECT_OS_CONVERTER'] = saved;
  }
});
