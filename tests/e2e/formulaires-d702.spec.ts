/**
 * Formulaires à remplir sans Project OS (D-702 à D-704), dans l'application construite. La page envoyée est ouverte et remplie dans un vrai
 * navigateur, sans réseau ; le fichier qu'elle enregistre devient un élément du projet, puis une demande naît d'un classeur rempli.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { api } from '../fixtures/sondages/e2e';
import { fillWorkbookFile } from '../helpers/reponse-recue';
import { launch, sandbox, shot } from './app';
import { partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

/** Les fenêtres de fichiers du système répondent le chemin donné. */
async function choisir(app: ElectronApplication, open: string | null, save: string | null) {
  await app.evaluate(
    ({ dialog }, { open, save }) => {
      const d = dialog as unknown as Record<string, unknown>;
      d.showOpenDialog = async () => (open ? { canceled: false, filePaths: [open] } : { canceled: true, filePaths: [] });
      d.showSaveDialog = async () => (save ? { canceled: false, filePath: save } : { canceled: true });
    },
    { open, save },
  );
}

/**
 * Remplit la page comme le ferait la personne, et rend le fichier enregistré. Le navigateur est celui d'Electron, sans rien de Project OS : une
 * fenêtre ordinaire, hors réseau. Il est présent partout où ces essais tournent.
 */
async function remplir(formPath: string, dir: string, fill: (page: Page) => Promise<void>): Promise<string> {
  const to = join(dir, 'reponse.posreponse');
  const main = join(dir, 'navigateur.cjs');
  writeFileSync(
    main,
    `const { app, BrowserWindow, session } = require('electron');
    app.setPath('userData', ${JSON.stringify(join(dir, 'navigateur'))});
    app.whenReady().then(() => {
      session.defaultSession.enableNetworkEmulation({ offline: true });
      session.defaultSession.on('will-download', (_e, item) => { global.nom = item.getFilename(); item.setSavePath(${JSON.stringify(to)}); });
      new BrowserWindow({ width: 1000, height: 800, webPreferences: { sandbox: true, contextIsolation: true } }).loadFile(${JSON.stringify(formPath)});
    });`,
  );
  const browser = await electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), main], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } as Record<string, string> });
  try {
    const page = await browser.firstWindow();
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    // Rien d'écrit : la page dit ce qui manque et n'enregistre rien.
    await page.getByRole('button', { name: 'Enregistrer ma réponse' }).click();
    await expect(page.locator('#summary')).toBeVisible();
    await fill(page);
    await page.getByRole('button', { name: 'Enregistrer ma réponse' }).click();
    await expect(page.getByRole('heading', { name: 'Dernière étape : renvoyez le fichier' })).toBeVisible();
    await expect.poll(() => existsSync(to)).toBe(true);
    expect(await browser.evaluate(() => (globalThis as unknown as { nom: string }).nom)).toMatch(/\.posreponse$/);
    expect(errors).toEqual([]);
    return to;
  } finally {
    await browser.close();
  }
}

test('un élément puis une demande naissent d’un formulaire rempli sans Project OS', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’espace').fill('Formulaires');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Formulaires'));
  await page.getByLabel('Votre nom').fill('Léa Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'builtin.simple', fields: {} });
  const dir = join(s.workspaces, '..', 'echange');
  mkdirSync(dir, { recursive: true });
  const contenu = page.locator('#contenu');

  // 1. Dans le projet : le formulaire se crée, se règle et s'enregistre pour l'envoi.
  await rubrique(page.getByRole('navigation', { name: 'Navigation de l’espace' }), 'Projets');
  await page.getByRole('button', { name: 'Chantier' }).first().click();
  await ongletProjet(page, 'Formulaires', { exact: true });
  await expect(contenu.getByText('Aucun formulaire')).toBeVisible();
  await shot(page, 'formulaires-01-vide');
  await page.getByRole('button', { name: 'Nouveau formulaire' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('La réponse crée').selectOption({ label: 'Risque' });
  await dialog.getByLabel('Titre du formulaire').fill('Signaler un risque');
  await dialog.getByRole('button', { name: /^1\. / }).click();
  await shot(page, 'formulaires-02-reglage');
  await dialog.getByRole('button', { name: 'Enregistrer le formulaire' }).click();
  await expect(dialog).toBeHidden();
  const row = contenu.locator('[data-form="Signaler un risque"]');
  await expect(row).toContainText('pas encore envoyé');
  await row.getByRole('button', { name: /^Envoyer/ }).click();
  await expect(dialog.getByLabel(/prêt à copier/)).toHaveValue(/«\sSignaler un risque\s»/);
  await shot(page, 'formulaires-03-envoyer');
  const formPath = join(dir, 'risque.html');
  await choisir(app, null, formPath);
  await dialog.getByRole('button', { name: 'Enregistrer le fichier' }).click();
  await expect(row).toContainText('enregistré pour l’envoi');
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(row.getByRole('button', { name: /^Modifier/ })).toHaveCount(0);

  // 2. La personne remplit la page dans son navigateur, sans réseau.
  const reply = await remplir(formPath, dir, async (p) => {
    await p.getByLabel('Votre nom').fill('Ana Durand');
    await p.getByLabel(/^Intitulé/).fill('Livraison en retard');
    for (const group of await p.locator('fieldset[data-required]').all()) await group.locator('input').first().check();
    for (const select of await p.locator('select[required]').all()) await select.selectOption({ index: 1 });
  });

  // 3. La réponse se relit, puis devient un risque.
  await choisir(app, reply, null);
  await page.getByRole('button', { name: 'Importer une réponse' }).click();
  await expect(dialog).toContainText('Réponse de Ana Durand');
  await expect(dialog.getByLabel('Intitulé')).toHaveValue('Livraison en retard');
  expect(await api<unknown[]>(page, 'items.list', { projectId: project.id, typeKey: 'risk' }).catch(() => [])).toEqual([]);
  await shot(page, 'formulaires-04-relecture');
  await dialog.getByRole('button', { name: 'Créer : Risque' }).click();
  await expect(page.getByRole('dialog').getByText('Transmis par Ana Durand')).toBeVisible();
  await shot(page, 'formulaires-05-risque');
  await page.keyboard.press('Escape');
  await expect(row).toContainText('1 réponse classée');
  await page.getByRole('button', { name: 'Importer une réponse' }).click();
  await expect(dialog).toContainText('Cette réponse a déjà été classée');
  await dialog.getByRole('button', { name: 'Ne pas classer' }).click();

  // 4. Depuis l'accueil du Studio : une demande, avec le classeur Excel.
  await partie(page, 'Studio');
  await shot(page, 'formulaires-07-studio');
  await page.getByRole('button', { name: 'Formulaire à remplir' }).click();
  await expect(dialog.getByLabel('Titre du formulaire')).toHaveValue('Demande de projet');
  await dialog.getByRole('button', { name: 'Enregistrer le formulaire' }).click();
  const demande = contenu.locator('[data-form="Demande de projet"]');
  await demande.getByRole('button', { name: /^Envoyer/ }).click();
  await dialog.getByLabel(/^Classeur Excel/).check();
  const bookPath = join(dir, 'demande.xlsx');
  await choisir(app, null, bookPath);
  await dialog.getByRole('button', { name: 'Enregistrer le fichier' }).click();
  await expect(demande).toContainText('enregistré pour l’envoi');
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();
  await shot(page, 'formulaires-06-demandes');
  await choisir(app, fillWorkbookFile(bookPath, join(dir, 'rempli.xlsx'), { '@nom': 'Bo Martin', intitule: 'Un nouvel accueil', need: 'Mieux recevoir' }), null);
  await page.getByRole('button', { name: 'Importer une réponse' }).click();
  await dialog.getByRole('button', { name: 'Créer : Demande' }).click();
  await expect(dialog).toContainText('Un nouvel accueil');
  await expect(dialog).toContainText('Bo Martin');
  await app.close();
});
