/**
 * Mandat D-288, tranche B-1 — console de séance dans l'application assemblée à deux fenêtres (écran public simulé comme
 * dans `meetings-public-screen.spec.ts`) :
 * - L2bis-D4 (et D5, D6) : un PDF et une image du projet projetés sans convertisseur, version présentée affichée ; retour à
 *   l'ordre du jour ; ni notes, ni diapositive suivante à l'écran public ; une pièce PDF jointe à la réunion est signalée.
 * - L2bis-D1 (et D7) : clavier de la console (jamais pendant une saisie) et télécommande relayée depuis la fenêtre publique
 *   (saisie réelle seulement : un événement fabriqué par la page publique ne commande rien) ; « B » pour l'écran noir.
 * - L2bis-D8 : écran de projection débranché puis rebranché (écrans simulés dans le principal), avis à la console.
 * - L2bis-D9 (panne) : arrêt brutal de l'application, relance, reprise au même point, au même minuteur et à la même
 *   diapositive ; document devenu indisponible ; « Repartir du début ».
 * Limites : poste à deux écrans réel, câble réellement débranché, télécommande réelle et Windows restent à qualifier
 * (protocole dans `docs/chantiers/mandat-autonomie/livraisons/b1.md`).
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { isoToday, launch, sandbox, shot, type Sandbox, arretBrutal } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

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

const NOTE = 'NOTE-CONFIDENTIELLE-B1';

/** Espace, projet, deux documents (PDF de 3 pages, image PNG), réunion R-1 à deux points, une pièce PDF jointe. */
async function preparer(page: Page, s: Sandbox): Promise<{ pdfId: string; pngId: string }> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace séance');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace séance'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Tablettes');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Tablettes/ })).toBeVisible();
  const projects = await api<Array<{ id: string; name: string }>>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === 'Tablettes')!.id;
  const pdf = join(s.root, 'comite.pdf');
  writeFileSync(pdf, makePdf(3, { size: [640, 360] }));
  const png = join(s.root, 'photo.png');
  writeFileSync(png, makePng(64, 32));
  const d1 = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: pdf, title: 'Support du comité' });
  const d2 = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'document', sourcePath: png, title: 'Photo du terrain' });

  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité Tablettes');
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
  const piece = join(s.root, 'pv-recette.pdf');
  writeFileSync(piece, makePdf(1));
  await r1.getByLabel('Chemin du fichier à joindre').fill(piece);
  await r1.getByRole('button', { name: 'Joindre', exact: true }).click();
  await expect(r1.locator('[data-attachment="pv-recette.pdf"]')).toBeVisible();
  return { pdfId: d1.item.id, pngId: d2.item.id };
}

const reunion = (page: Page): Locator => page.locator('.meetings-meeting[data-meeting-ref="R-1"]');

async function project(app: ElectronApplication, r1: Locator): Promise<Page> {
  // EFC-02 : la première fenêtre créée après le clic n'est pas forcément l'écran public (une fenêtre passagère peut naître
  // et se fermer : « Target page … has been closed », demande 152, 21/12) ; on attend la fenêtre de public.html elle-même.
  await r1.locator('[data-public-start]').click();
  let pub: Page | undefined;
  await expect
    .poll(() => (pub = app.windows().find((w) => !w.isClosed() && w.url().includes('public.html'))) !== undefined, { timeout: 15_000 })
    .toBe(true);
  await pub!.waitForLoadState('domcontentloaded');
  return pub!;
}

/** Touche réelle (au niveau du contenu web : passe par `before-input-event`) envoyée à la fenêtre publique. */
const touchePublique = (app: ElectronApplication, keyCode: string) =>
  app.evaluate(({ BrowserWindow }, k) => {
    const wc = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Écran public')!.webContents;
    wc.sendInputEvent({ type: 'keyDown', keyCode: k });
    wc.sendInputEvent({ type: 'keyUp', keyCode: k });
  }, keyCode);

async function choisir(r1: Locator, documentId: string): Promise<void> {
  const slides = r1.locator('[data-slides]');
  await slides.getByLabel('Présentation').selectOption(`d:${documentId}`);
  await slides.locator('[data-slides-open]').click();
  await expect(slides.locator('[data-slide-current]')).toBeVisible({ timeout: 30_000 });
}

test('mandat-b1 : PDF et image du projet projetés, clavier et télécommande, écran noir par B, notes et suivante privées, retour à l’ordre du jour', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await unSeulEcran(app);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  const { pdfId, pngId } = await preparer(page, s);
  const r1 = reunion(page);
  await r1.locator('li.meetings-point').nth(0).getByRole('textbox').fill(NOTE);
  const slides = r1.locator('[data-slides]');
  // Tranche B-4 (question ouverte 1 de B-1) : la pièce PDF jointe à la réunion est désormais projetable, proposée sous
  // « Pièces de la réunion » ; plus aucun avis « non projetable » (retouche de la coordination à l'intégration).
  await expect(slides.locator('[data-slides-not-projectable]')).toHaveCount(0);
  await expect(slides.getByLabel('Présentation').locator('option')).toHaveCount(3);
  expect(await slides.getByLabel('Présentation').locator('optgroup[label="Pièces de la réunion"] option').allInnerTexts()).toEqual(['pv-recette.pdf']);
  expect((await slides.getByLabel('Présentation').locator('optgroup[label="Documents du projet"] option').allInnerTexts()).sort()).toEqual(['Photo du terrain (version 1)', 'Support du comité (version 1)']);

  await choisir(r1, pdfId);
  const number = slides.locator('[data-slide-number]');
  await expect(number).toHaveText('Diapositive 1 sur 3');
  await expect(slides.locator('[data-slides-keys]')).toContainText('Version 1 présentée.');
  const pub = await project(app, r1);
  const diapo = pub.locator('#diapo');
  await expect(diapo).toBeVisible({ timeout: 15_000 });
  const first = (await diapo.getAttribute('src'))!;
  expect(first).toBe(await slides.locator('[data-slide-current]').getAttribute('src'));
  await expect(r1.locator('[data-public-display="fenetre"]')).toContainText('Aucun second écran détecté');
  await shot(page, 'mandat-b1-console-pdf');

  // Clavier de la console (focus hors saisie) : Page suivante, flèche gauche, Fin, Début.
  await r1.locator('[data-console-current]').click();
  await page.keyboard.press('PageDown');
  await expect(number).toHaveText('Diapositive 2 sur 3');
  await expect.poll(async () => diapo.getAttribute('src')).not.toBe(first);
  await page.keyboard.press('ArrowLeft');
  await expect(number).toHaveText('Diapositive 1 sur 3');
  await page.keyboard.press('End');
  await expect(number).toHaveText('Diapositive 3 sur 3');
  await page.keyboard.press('Home');
  await expect(number).toHaveText('Diapositive 1 sur 3');
  // Jamais pendant une saisie : Page suivante dans les notes du point ne change pas de diapositive.
  await r1.locator('li.meetings-point').nth(0).getByRole('textbox').focus();
  await page.keyboard.press('PageDown');
  await page.keyboard.press('b');
  await expect(number).toHaveText('Diapositive 1 sur 3');
  await expect(r1.locator('[data-public-black]')).toHaveAttribute('aria-pressed', 'false');
  // Le point courant ne bouge pas (D4 (a)).
  await expect(r1.locator('[data-console-current]')).toHaveText('Hébergement');

  // Télécommande sur la fenêtre publique : relayée à la console.
  await touchePublique(app, 'PageDown');
  await expect(number).toHaveText('Diapositive 2 sur 3');
  await touchePublique(app, 'Right');
  await expect(number).toHaveText('Diapositive 3 sur 3');
  await touchePublique(app, 'PageUp');
  await expect(number).toHaveText('Diapositive 2 sur 3');
  // « B » depuis la télécommande puis depuis la console : écran noir prioritaire, puis retour.
  await touchePublique(app, 'B');
  await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'true');
  await expect(r1.locator('[data-public-black]')).toHaveAttribute('aria-pressed', 'true');
  await expect(diapo).toBeHidden();
  await r1.locator('[data-console-current]').click();
  await page.keyboard.press('b');
  await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'false');
  await expect(diapo).toBeVisible();
  // Espace et Échap gardent leur rôle (SCR-E4).
  await touchePublique(app, 'Space');
  await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'true');
  await touchePublique(app, 'Escape');
  await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'false');

  // Accès limité de la fenêtre publique : un événement clavier fabriqué par sa page ne commande rien.
  await pub.evaluate(() => {
    for (const key of ['PageDown', 'ArrowRight', 'b']) {
      (globalThis as unknown as { document: { dispatchEvent(e: unknown): void } }).document.dispatchEvent(new (globalThis as unknown as { KeyboardEvent: new (t: string, o: object) => unknown }).KeyboardEvent('keydown', { key, bubbles: true }));
    }
  });
  await pub.waitForTimeout(300); // attente voulue : vérification négative : les touches fabriquées ne commandent rien
  await expect(number).toHaveText('Diapositive 2 sur 3');
  await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'false');
  // Ni notes, ni diapositive suivante à l'écran public (L2bis-D6).
  const next = (await slides.locator('[data-slide-next]').getAttribute('src'))!;
  const html = await pub.locator('html').innerHTML();
  expect(html).not.toContain(NOTE);
  expect(html).not.toContain(next);
  expect(html).not.toContain('Planning de déploiement');
  expect(await pub.locator('img').count()).toBe(1);
  await shot(pub, 'mandat-b1-public-pdf');

  // Image du projet : une page, réencodée en JPEG à 1280 px pour l'écran public.
  await choisir(r1, pngId);
  await expect(number).toHaveText('Diapositive 1 sur 1');
  await expect.poll(async () => (await diapo.getAttribute('src')) ?? '').toMatch(/^data:image\/jpeg;base64,\/9j\//);
  expect(await diapo.evaluate((e) => (e as unknown as { naturalWidth: number }).naturalWidth)).toBe(1280);
  await page.keyboard.press('PageDown');
  await expect(number).toHaveText('Diapositive 1 sur 1');
  await shot(pub, 'mandat-b1-public-image');

  // Retour à l'ordre du jour (L2bis-D5) : fermer les diapositives rend le titre du point à l'écran public.
  await slides.locator('[data-slides-close]').click();
  await expect(diapo).toBeHidden();
  await expect(pub.locator('#titre')).toHaveText('Hébergement');
  // Plus de diapositive ouverte : les touches ne font rien (aucune erreur).
  await touchePublique(app, 'PageDown');
  await expect(pub.locator('#titre')).toHaveText('Hébergement');
  expect(problems).toEqual([]);
  await app.close();
});

/**
 * Un seul écran vu par le principal, sans événement (D-373, recette du 16/12/2026 : le poste de rémis a deux écrans et la
 * projection partait sur le second, alors que ces parcours partent d'un poste sans second écran).
 */
async function unSeulEcran(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ screen }) => {
    const s = screen as unknown as Record<string, unknown>;
    const g = globalThis as unknown as { __posEcrans?: { all: () => unknown[]; matching: (r: unknown) => unknown } };
    if (!g.__posEcrans) g.__posEcrans = { all: (screen.getAllDisplays as () => unknown[]).bind(screen), matching: (screen.getDisplayMatching as (r: unknown) => unknown).bind(screen) };
    const principal = g.__posEcrans.all()[0];
    s.getAllDisplays = () => [principal];
    s.getDisplayMatching = () => principal;
  });
}

/** Écrans simulés dans le principal : `screen.getAllDisplays` et `getDisplayMatching` remplacés, événement émis. */
async function ecrans(app: ElectronApplication, avecProjecteur: boolean, evenement: 'display-added' | 'display-removed'): Promise<void> {
  await app.evaluate(({ screen }, [avec, ev]) => {
    const s = screen as unknown as Record<string, unknown> & { emit(e: string, ...a: unknown[]): boolean };
    const g = globalThis as unknown as { __posEcrans?: { all: () => unknown[]; matching: (r: unknown) => unknown } };
    if (!g.__posEcrans) g.__posEcrans = { all: (screen.getAllDisplays as () => unknown[]).bind(screen), matching: (screen.getDisplayMatching as (r: unknown) => unknown).bind(screen) };
    const real = g.__posEcrans;
    const principal = real.all()[0] as { id: number };
    const projecteur = { ...(principal as object), id: 4242, bounds: { x: 1440, y: 0, width: 1280, height: 720 }, workArea: { x: 1440, y: 0, width: 1280, height: 720 } };
    s.getAllDisplays = () => (avec ? [principal, projecteur] : [principal]);
    s.getDisplayMatching = () => principal;
    s.emit(ev, {}, projecteur);
  }, [avecProjecteur, evenement] as const);
}

const fenetrePublique = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === 'Écran public')!;
    return { plein: w.isFullScreen(), x: w.getBounds().x };
  });

test('mandat-b1 : écran de projection branché, débranché puis rebranché pendant la séance (écrans simulés)', async () => {
  test.setTimeout(120_000);
  // Écrans simulés (x = 1440) sans moniteur réel derrière : Windows replace la fenêtre plein écran sur un moniteur existant ;
  // branchement et débranchement d'un vrai projecteur à vérifier sur un poste (recette physique).
  // Seule la position x ≥ 1440 dépend du moniteur réel : sous Windows elle n'est pas jugée, le reste du parcours l'est.
  const positionJugee = process.platform !== 'win32';
  const s = sandbox();
  const { app, page } = await launch(s);
  await unSeulEcran(app);
  await preparer(page, s);
  const r1 = reunion(page);
  const pub = await project(app, r1);
  await expect(pub.locator('#titre')).toHaveText('Hébergement');
  await expect(r1.locator('[data-public-display="fenetre"]')).toBeVisible();

  // Projecteur branché après l'ouverture : la fenêtre s'y place en plein écran.
  await ecrans(app, true, 'display-added');
  if (positionJugee) await expect.poll(async () => (await fenetrePublique(app)).x).toBeGreaterThanOrEqual(1440);
  await expect(r1.locator('[data-public-display]')).toHaveCount(0);

  // Câble débranché : repliée en fenêtre ordinaire sur l'écran de la console, avis ; l'état public est gardé.
  await r1.getByRole('button', { name: 'Suivant', exact: true }).click();
  await ecrans(app, false, 'display-removed');
  await expect(r1.locator('[data-public-display="replie"]')).toContainText('L’écran de projection a été débranché');
  await expect.poll(async () => (await fenetrePublique(app)).plein).toBe(false);
  if (positionJugee) expect((await fenetrePublique(app)).x).toBeLessThan(1440);
  await expect(pub.locator('#titre')).toHaveText('Planning de déploiement');
  await shot(page, 'mandat-b1-ecran-debranche');
  // La séance continue pendant le débranchement.
  await r1.getByRole('button', { name: 'Précédent', exact: true }).click();
  await expect(pub.locator('#titre')).toHaveText('Hébergement');

  // Câble rebranché : retour en plein écran sur le projecteur, avis « rebranché ».
  await ecrans(app, true, 'display-added');
  await expect(r1.locator('[data-public-display="rebranche"]')).toContainText('Écran de projection rebranché');
  if (positionJugee) await expect.poll(async () => (await fenetrePublique(app)).x).toBeGreaterThanOrEqual(1440);
  await expect(pub.locator('#titre')).toHaveText('Hébergement');
  // Arrêt de la projection : plus d'avis.
  const closed = pub.waitForEvent('close');
  await r1.locator('[data-public-stop]').click();
  await closed;
  await expect(r1.locator('[data-public-display]')).toHaveCount(0);
  await app.close();
});

test('mandat-b1 : reprise après un arrêt brutal au même point, au même minuteur et à la même diapositive ; document devenu indisponible ; repartir du début', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  const { pdfId } = await preparer(page, s);
  let r1 = reunion(page);
  await choisir(r1, pdfId);
  await r1.locator('[data-console-current]').click();
  await page.keyboard.press('PageDown');
  await page.keyboard.press('PageDown');
  await expect(r1.locator('[data-slide-number]')).toHaveText('Diapositive 3 sur 3');
  await r1.getByRole('button', { name: 'Suivant', exact: true }).click();
  await r1.getByRole('button', { name: 'Démarrer', exact: true }).click();
  await project(app, r1);
  // Le minuteur tourne quelques secondes (le stockage local du poste est écrit au fil de l'eau).
  await expect(r1.locator('.meetings-console-time')).toHaveText(/^0:0[6-9]$/, { timeout: 15_000 });
  const avant = await r1.locator('.meetings-console-time').innerText();

  // Plantage : processus tué, sans fermeture propre.
  await arretBrutal(app);

  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace séance');
  await ouvrirProjet(page, 'Tablettes');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  r1 = reunion(page);
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  const reprise = r1.locator('[data-seance-reprise]');
  // L'heure dite est celle du dernier enregistrement de la position (pas forcément celle de la coupure).
  await expect(reprise.locator('strong')).toHaveText(/^Position de la séance enregistrée le \d\d\/\d\d à \d\d:\d\d\.$/);
  const heure = await reprise.locator('strong').innerText();
  await expect(reprise).toContainText('Reprise au point « Planning de déploiement »');
  await expect(reprise).toContainText('diapositive 3');
  await expect(r1.locator('[data-console-current]')).toHaveText('Planning de déploiement');
  // Minuteur restauré en pause, à une seconde près de ce qui était affiché avant l'arrêt.
  const apres = await r1.locator('.meetings-console-time').innerText();
  const sec = (t: string) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]);
  expect(Math.abs(sec(apres) - sec(avant))).toBeLessThanOrEqual(2);
  await expect(r1.getByRole('button', { name: 'Reprendre', exact: true })).toBeVisible();
  await shot(page, 'mandat-b1-reprise');

  // « Reprendre la projection » : la même diapositive revient, à la console et à l'écran public.
  const opened = app.waitForEvent('window');
  await reprise.locator('[data-seance-reprendre]').click();
  const pub = await opened;
  await expect(r1.locator('[data-slide-number]')).toHaveText('Diapositive 3 sur 3', { timeout: 30_000 });
  await expect(pub.locator('#diapo')).toBeVisible({ timeout: 15_000 });
  expect(await pub.locator('#diapo').getAttribute('src')).toBe(await r1.locator('[data-slide-current]').getAttribute('src'));
  await expect(reprise).toHaveCount(0);

  // Changement d'étape (la projection se ferme), puis document archivé entre-temps : reprise refusée avec un message clair.
  const closed = pub.waitForEvent('close');
  await r1.getByRole('tab', { name: 'Préparation' }).click();
  await closed;
  await api(page, 'documents.setArchived', { documentId: pdfId, archived: true });
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await expect(r1.locator('[data-seance-reprise]')).toBeVisible();
  // Position inchangée depuis : rouvrir la Tenue ne déplace pas l'heure enregistrée.
  await expect(r1.locator('[data-seance-reprise] strong')).toHaveText(heure);
  const opened2 = app.waitForEvent('window');
  await r1.locator('[data-seance-reprendre]').click();
  const pub2 = await opened2;
  await expect(r1.locator('[data-slides-error]')).toContainText('n’est plus disponible');
  await expect(pub2.locator('#diapo')).toBeHidden();
  await expect(pub2.locator('#titre')).toHaveText('Planning de déploiement');
  const closed2 = pub2.waitForEvent('close');
  await r1.locator('[data-public-stop]').click();
  await closed2;

  // « Repartir du début » : premier point, minuteur à zéro, aucune reprise au retour suivant.
  await r1.getByRole('tab', { name: 'Préparation' }).click();
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.locator('[data-seance-recommencer]').click();
  await expect(r1.locator('[data-console-current]')).toHaveText('Hébergement');
  await expect(r1.locator('.meetings-console-time')).toHaveText('0:00');
  await r1.getByRole('tab', { name: 'Préparation' }).click();
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await expect(r1.locator('[data-console-current]')).toHaveText('Hébergement');
  await expect(r1.locator('[data-seance-reprise]')).toHaveCount(0);
  await app.close();
});
