/**
 * D-1130 et D-1131 (UC-16) sur le produit construit : la page « Noter en visite » est écrite par l'application, ouverte à la taille d'un téléphone
 * dans un navigateur sans réseau ni Project OS, remplie avec une photo, fermée puis rouverte, et ses notes reviennent dans le projet. Puis la
 * page de la journée. Un vrai téléphone n'est pas essayé ici.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import type { Item } from '../../src/core/contracts/entities';
import { fileLinks } from '../../src/core/domain/link-fields';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { isoToday, launch, sandbox, shot } from './app';
import { decrire, graves, lisibleClairEtSombre, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, partie } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const repondre = (app: ElectronApplication, open: string | null, save: string | null) =>
  app.evaluate(
    ({ dialog }, { open, save }) => {
      const d = dialog as unknown as Record<string, unknown>;
      d.showOpenDialog = async () => (open ? { canceled: false, filePaths: [open] } : { canceled: true, filePaths: [] });
      d.showSaveDialog = async () => (save ? { canceled: false, filePath: save } : { canceled: true });
    },
    { open, save },
  );

/** Un navigateur ordinaire, hors réseau, à la taille d'un téléphone ; ce qu'il enregistre va dans `to`. */
async function telephone(dir: string, file: string, to: string, use: (page: Page, another: () => Promise<Page>) => Promise<void>): Promise<void> {
  const main = join(dir, 'telephone.cjs');
  writeFileSync(
    main,
    `const { app, BrowserWindow, session } = require('electron');
    app.setPath('userData', ${JSON.stringify(join(dir, 'telephone'))});
    app.whenReady().then(() => {
      session.defaultSession.enableNetworkEmulation({ offline: true });
      session.defaultSession.on('will-download', (_e, item) => item.setSavePath(${JSON.stringify(to)}));
      global.ouvrir = () => new BrowserWindow({ width: 390, height: 844, useContentSize: true, webPreferences: { sandbox: true, contextIsolation: true } }).loadFile(${JSON.stringify(file)});
      global.ouvrir();
    });`,
  );
  const browser = await electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), main], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } as Record<string, string> });
  try {
    const errors: string[] = [];
    const watched = (page: Page) => {
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      return page;
    };
    await use(watched(await browser.firstWindow()), async () => {
      const opened = browser.waitForEvent('window');
      await browser.evaluate(() => (globalThis as unknown as { ouvrir: () => void }).ouvrir());
      return watched(await opened);
    });
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}

async function tientEtSeLit(page: Page): Promise<void> {
  expect(await page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')).toBe(0);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await mesurerAccessibilite(page);
    expect(graves(violations), decrire(violations)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

test('noter en visite sur un téléphone, puis emporter sa journée', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  const [feuille, notes, journee, photo] = ['visite.html', 'notes.posvisite', 'journee.html', 'photo.png'].map((f) => join(dir, f)) as [string, string, string, string];
  writeFileSync(photo, makePng(2400, 1200));
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Rénover la salle', methodKey: 'builtin.phases', methodVersion: '1.16.0', fields: {} });
    const visite = await appelPont<Item>(page, 'items.create', { projectId, typeKey: 'visite', title: 'Visite de réception', fields: { date_visite: isoToday(), lieu: 'Salle 12', constats: 'Temps sec.\n\n## Points contrôlés\n- À contrôler : Issues dégagées\n- À contrôler : Éclairage' } });
    await appelPont(page, 'items.create', { projectId, typeKey: 'reserve', title: 'Joint à refaire', fields: { lieu: 'Salle 12' } });
    // Dans cette méthode, une entreprise est une fiche : la page propose son nom, et l'import retrouve la fiche.
    const societe = await appelPont<Item>(page, 'items.create', { projectId, typeKey: 'fournisseur', title: 'Société Exemple', fields: {} });
    const reserves = () => appelPont<Item[]>(page, 'items.list', { projectId, typeKeys: ['reserve'] });
    await page.reload();
    await ouvrirProjet(page, 'Rénover la salle');
    await ongletProjet(page, 'Réserves et visites', { exact: true });
    const dialog = page.getByRole('dialog');

    await test.step('la page s’enregistre', async () => {
      await page.getByRole('button', { name: 'Noter avec un téléphone…' }).click();
      await dialog.getByLabel('Visite', { exact: true }).selectOption(visite.id);
      await shot(page, 'd1131-preparer');
      await lisibleClairEtSombre(page, 'Noter avec un téléphone');
      await repondre(app, null, feuille);
      await dialog.getByRole('button', { name: 'Enregistrer la page' }).click();
      await expect.poll(() => existsSync(feuille)).toBe(true);
    });

    await test.step('elle se remplit, se garde et se rouvre', async () => {
      await telephone(dir, feuille, notes, async (tel, another) => {
        await expect(tel.getByRole('heading', { name: 'Visite de réception' })).toBeVisible();
        await expect(tel.locator('#blocked')).toBeHidden();
        await expect(tel.locator('#volatile')).toBeHidden();
        await tel.getByRole('button', { name: 'Enregistrer les notes' }).click();
        await expect(tel.locator('#summary')).toContainText('Rien n’est encore noté');

        await tel.getByRole('button', { name: 'Ajouter une réserve' }).click();
        const une = tel.getByRole('group', { name: 'Réserve 1' });
        await expect(une.getByLabel('Lieu')).toHaveValue('Salle 12');
        await une.getByLabel('Choisir des photos de cette réserve').setInputFiles(photo);
        await expect(une.getByRole('img', { name: 'Photo' })).toBeVisible();
        await tel.getByRole('button', { name: 'Enregistrer les notes' }).click();
        await expect(tel.locator('#summary')).toContainText('Une réserve n’a pas de titre');
        await une.getByLabel('Ce qui ne va pas').fill('Porte voilée');
        await une.getByLabel('Entreprise').fill('Société Exemple');

        const point = tel.getByRole('group', { name: 'Issues dégagées' });
        await point.getByRole('radio', { name: 'Non conforme' }).check();
        await point.getByRole('button', { name: 'Noter la réserve' }).click();
        await expect(tel.getByRole('group', { name: 'Réserve 2' }).getByLabel('Ce qui ne va pas')).toHaveValue('Issues dégagées');
        await expect(point.getByRole('button', { name: 'Noter la réserve' })).toBeHidden();
        await tel.getByLabel('Ce que vous avez vu, hors réserves.').fill('Porte d’entrée rayée.');
        await expect(tel.locator('#state')).toHaveText('Gardé sur ce téléphone.');
        await tientEtSeLit(tel);

        // L'appareil photo a fait fermer la page : tout est encore là.
        await tel.reload();
        await expect(tel.locator('#kept')).toBeVisible();
        await expect(une.getByLabel('Ce qui ne va pas')).toHaveValue('Porte voilée');
        await expect(une.getByRole('img', { name: 'Photo' })).toBeVisible();
        await expect(point.getByRole('radio', { name: 'Non conforme' })).toBeChecked();

        // Un geste qui efface se fait en deux fois.
        await tel.getByRole('button', { name: 'Ajouter une réserve' }).click();
        const trois = tel.getByRole('group', { name: 'Réserve 3' });
        await trois.getByRole('button', { name: 'Retirer', exact: true }).click();
        await expect(trois).toBeVisible();
        await trois.getByRole('button', { name: 'Toucher encore pour retirer' }).click();
        await expect(trois).toHaveCount(0);

        await tel.getByRole('button', { name: 'Enregistrer les notes' }).click();
        await expect(tel.getByRole('heading', { name: 'Dernière étape : rapportez le fichier' })).toBeFocused();
        await expect.poll(() => existsSync(notes)).toBe(true);
        await tientEtSeLit(tel);

        // Tout effacer, puis reprendre le fichier.
        await tel.getByRole('button', { name: 'Continuer mes notes' }).click();
        await tel.getByText('Reprendre ou effacer').click();
        await tel.getByRole('button', { name: 'Tout effacer' }).click();
        await tel.getByRole('button', { name: 'Toucher encore pour tout effacer' }).click();
        await expect(tel.getByRole('group', { name: 'Réserve 1' })).toHaveCount(0);
        await tel.getByLabel('Reprendre un fichier').setInputFiles(notes);
        await expect(tel.getByRole('button', { name: 'Remplacer mes notes par celles du fichier' })).toBeHidden();
        await expect(une.getByLabel('Ce qui ne va pas')).toHaveValue('Porte voilée');
        await expect(une.getByRole('img', { name: 'Photo' })).toBeVisible();

        // Des notes sont là : les remplacer demande un second geste.
        await une.getByLabel('Ce qui ne va pas').fill('Porte cassée');
        await tel.getByLabel('Reprendre un fichier').setInputFiles(notes);
        await expect(une.getByLabel('Ce qui ne va pas')).toHaveValue('Porte cassée');
        await tel.getByRole('button', { name: 'Remplacer mes notes par celles du fichier' }).click();
        await expect(une.getByLabel('Ce qui ne va pas')).toHaveValue('Porte voilée');

        // Le navigateur refuse d'écrire : c'est dit sous les yeux, puis tout est gardé de nouveau dès que la place revient.
        await tel.evaluate('window.vrai = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new Error("plein"); }');
        await une.getByLabel('Ce qui ne va pas').fill('Porte cassée');
        await expect(tel.locator('#volatile')).toBeInViewport();
        await tel.evaluate('IDBObjectStore.prototype.put = window.vrai');
        await une.getByLabel('Ce qui ne va pas').fill('Porte à changer');
        await expect(tel.locator('#volatile')).toBeHidden();
        await expect(tel.locator('#state')).toHaveText('Gardé sur ce téléphone.');
        await tel.reload();
        await expect(une.getByLabel('Ce qui ne va pas')).toHaveValue('Porte à changer');
        await expect(une.getByRole('img', { name: 'Photo' })).toBeVisible();

        // La même page ouverte deux fois : la seconde écriture n'efface pas la première, et la page propose quoi garder (D-1257).
        const autre = await another();
        await autre.getByRole('button', { name: 'Ajouter une réserve' }).click();
        await autre.getByRole('group', { name: 'Réserve 3' }).getByLabel('Ce qui ne va pas').fill('Notée dans l’autre');
        await expect(autre.locator('#state')).toHaveText('Gardé sur ce téléphone.');
        await une.getByLabel('Lieu').fill('Sas');
        await expect(tel.locator('#elsewhere')).toBeVisible();
        await tientEtSeLit(tel);
        await tel.getByRole('button', { name: 'Prendre les notes de l’autre page' }).click();
        await tel.getByRole('button', { name: 'Toucher encore' }).click();
        await expect(tel.locator('#elsewhere')).toBeHidden();
        await expect(tel.getByRole('group', { name: 'Réserve 3' }).getByLabel('Ce qui ne va pas')).toHaveValue('Notée dans l’autre');
        await expect(une.getByRole('img', { name: 'Photo' })).toBeVisible();
        // Et l'inverse : l'autre page écrit, celle-ci garde ses notes.
        await tel.getByRole('group', { name: 'Réserve 3' }).getByLabel('Ce qui ne va pas').fill('Gardée ici');
        await expect(tel.locator('#state')).toHaveText('Gardé sur ce téléphone.');
        await autre.getByRole('group', { name: 'Réserve 3' }).getByLabel('Lieu').fill('Cour');
        await autre.getByRole('button', { name: 'Garder celles d’ici' }).click();
        await autre.getByRole('button', { name: 'Toucher encore' }).click();
        await expect(autre.locator('#state')).toHaveText('Gardé sur ce téléphone.');
        // De retour ici, les notes d'ici ne partent pas sans question : elles n'étaient pas contenues dans celles de l'autre page.
        await tel.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
        await expect(tel.locator('#elsewhere')).toBeVisible();
        await expect(tel.getByRole('group', { name: 'Réserve 3' }).getByLabel('Ce qui ne va pas')).toHaveValue('Gardée ici');
        await tel.getByRole('button', { name: 'Prendre les notes de l’autre page' }).click();
        await tel.getByRole('button', { name: 'Toucher encore' }).click();
        await expect(tel.getByRole('group', { name: 'Réserve 3' }).getByLabel('Lieu')).toHaveValue('Cour');
        await autre.close();
        await tel.reload();
        await expect(tel.getByRole('group', { name: 'Réserve 3' }).getByLabel('Lieu')).toHaveValue('Cour');
        await expect(une.getByRole('img', { name: 'Photo' })).toBeVisible();

        // Notes gardées illisibles à l'ouverture : c'est dit, et rien ne les remplace. La question posée au départ est écartée : Electron y resterait bloqué.
        await tel.addInitScript("if (!sessionStorage.panne) { sessionStorage.panne = '1'; addEventListener('beforeunload', (e) => e.stopImmediatePropagation(), true); IDBObjectStore.prototype.get = function () { throw new Error('illisible'); }; }");
        await tel.clock.install();
        await tel.reload();
        await expect(tel.locator('#volatile')).toContainText('n’ont pas pu être lues');
        await tel.getByLabel('Ce que vous avez vu, hors réserves.').fill('Autre chose');
        await tel.clock.runFor(500); // au-delà du délai d'enregistrement de la page
        await tel.reload();
        await expect(une.getByLabel('Ce qui ne va pas')).toHaveValue('Porte à changer');
      });
      const file = JSON.parse(readFileSync(notes, 'utf8')) as { reserves: { photos: { data: string }[] }[]; points: unknown[] };
      expect(file.points).toEqual([{ text: 'Issues dégagées', state: 'ko' }]);
      const jpeg = Buffer.from(file.reserves[0]!.photos[0]!.data, 'base64');
      expect(jpeg.subarray(0, 3).toString('hex')).toBe('ffd8ff');
    });

    await test.step('les notes se relisent, puis entrent dans le projet', async () => {
      await repondre(app, notes, null);
      await dialog.getByRole('button', { name: 'Reprendre les notes…' }).click();
      await expect(dialog).toContainText('2 réserves notées');
      await expect(dialog).toContainText('Issues dégagées : Non conforme');
      await expect(dialog).toContainText('Porte d’entrée rayée.');
      await shot(page, 'd1131-relire');
      await lisibleClairEtSombre(page, 'Relire les notes de la visite');
      await dialog.getByRole('button', { name: 'Ajouter au projet' }).click();
      await expect(dialog).toContainText('2 réserves créées');
      await expect(dialog).toContainText('1 photo ajoutée');
      await expect(dialog.locator('[data-visit-done]')).toContainText('est encore « Prévue »');
      await shot(page, 'd1131-ajoute');
      await dialog.getByRole('button', { name: 'Marquer la visite comme faite' }).click();
      await expect(dialog).toContainText('La visite est marquée comme faite.');
      await dialog.getByRole('button', { name: 'Terminer' }).click();
      const porte = (await reserves()).find((r) => r.title === 'Porte voilée')!;
      expect(porte.fields).toMatchObject({ visite: visite.id, lieu: 'Salle 12', entreprise: societe.id });
      expect(fileLinks(porte.fields.photos)).toHaveLength(1);
      expect(String((await appelPont<Item>(page, 'items.get', { id: visite.id })).fields.constats)).toMatch(/Temps sec\.[\s\S]*Non conforme : Issues dégagées[\s\S]*Porte d’entrée rayée\./);
      await expect(page.locator(`[data-reserve="${porte.ref}"] .visits-photo img`)).toBeVisible();

      await page.getByRole('button', { name: 'Noter avec un téléphone…' }).click();
      await dialog.getByRole('button', { name: 'Reprendre les notes…' }).click();
      await expect(dialog).toContainText('Ces notes sont déjà dans le projet');
      await expect(dialog.getByRole('button', { name: 'Ajouter au projet' })).toBeDisabled();
      await dialog.getByRole('button', { name: 'Retour' }).click();
      await dialog.getByRole('button', { name: 'Fermer' }).last().click();
    });

    await test.step('la journée s’emporte', async () => {
      const reunion = await appelPont<{ meeting: Item }>(page, 'meetings.schedule', { projectId, title: 'Point de chantier', date: isoToday(), hours: { start: '14:00', end: '15:00', timeZone: 'Europe/Paris' }, accessLink: 'https://exemple.test/salon' });
      await appelPont(page, 'meetings.addAgendaPoint', { meetingId: reunion.meeting.id, title: 'Budget' });
      await appelPont(page, 'meetings.addParticipant', { meetingId: reunion.meeting.id, name: 'Camille Martin' });
      await appelPont(page, 'myday.addTask', { title: 'Appeler l’électricien', dueOn: null, high: false, minutes: 30, day: isoToday() });
      await page.reload();
      await partie(page, 'Ma journée');
      await page.getByRole('button', { name: 'Emporter ma journée' }).click();
      await expect(dialog).toContainText('1 réunion, 1 tâche');
      await shot(page, 'd1130-emporter');
      await lisibleClairEtSombre(page, 'Emporter ma journée');
      await repondre(app, null, journee);
      await dialog.getByRole('button', { name: 'Enregistrer la page' }).click();
      await expect(dialog).toHaveCount(0);
      const html = readFileSync(journee, 'utf8');
      expect(html).not.toContain('<script');
      await telephone(dir, journee, notes, async (tel) => {
        await expect(tel.getByRole('heading', { name: 'Ma journée', exact: true })).toBeVisible();
        await expect(tel.locator('main')).toContainText('Appeler l’électricien');
        await expect(tel.locator('main')).toContainText('14 h 00');
        await expect(tel.locator('main')).toContainText('Budget');
        await expect(tel.getByRole('link', { name: 'Rejoindre à distance' })).toHaveAttribute('href', 'https://exemple.test/salon');
        await tientEtSeLit(tel);
      });
    });
  } finally {
    await app.close();
  }
});
