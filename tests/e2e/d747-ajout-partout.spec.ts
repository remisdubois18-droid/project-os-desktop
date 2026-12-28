/**
 * D-747, D-748 — Ajouter une tâche par un raccourci, même quand Project OS n'est pas devant : tâche personnelle et tâche d'un projet, touches
 * changées, raccourci coupé, touches prises par un autre logiciel, Espace de travail verrouillé pendant et avant la saisie.
 * L'appui est simulé : le système d'essai garde la fonction donnée à `globalShortcut` et l'appelle. Aucun vrai clavier n'est touché.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, optionsCreation, reglagesDuPoste, sandbox, type Sandbox } from './app';
import { chercherEnClair } from './helpers/en-clair';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

const WS_PW = 'essai-chiffrement';
const PHRASE = 'Rappeler le fournisseur 7Q2X';

/** Remplace le raccourci du système : `pris` liste les touches tenues par « un autre logiciel ». */
async function clavier(app: ElectronApplication, pris: string[] = []): Promise<void> {
  await app.evaluate(({ globalShortcut }, busy) => {
    const g = globalThis as unknown as { __touches: Map<string, () => void>; __pris: string[] };
    g.__touches ??= new Map();
    g.__pris = busy;
    globalShortcut.unregisterAll();
    globalShortcut.register = ((keys: string, cb: () => void) => (g.__pris.includes(keys) || g.__touches.has(keys) ? false : (g.__touches.set(keys, cb), true))) as typeof globalShortcut.register;
    globalShortcut.unregister = (keys) => void g.__touches.delete(keys as string);
  }, pris);
}
const tenues = (app: ElectronApplication) => app.evaluate(() => [...(globalThis as unknown as { __touches: Map<string, unknown> }).__touches.keys()]);
const appuyer = (app: ElectronApplication, keys = 'Ctrl+Alt+T') => app.evaluate((_e, k) => (globalThis as unknown as { __touches: Map<string, () => void> }).__touches.get(k)!(), keys);
const petiteFenetre = (app: ElectronApplication): Page | undefined => app.windows().find((w) => w.url().includes('quick-add.html'));
const visible = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes('quick-add.html') && w.isVisible()));

async function ouvrirPetite(app: ElectronApplication, keys?: string): Promise<Page> {
  await appuyer(app, keys);
  await expect.poll(() => visible(app)).toBe(true);
  return petiteFenetre(app)!;
}

async function espace(s: Sandbox, page: Page): Promise<string> {
  const dir = join(s.workspaces, 'Mon espace');
  await optionsCreation(page);
  await page.getByLabel('Nom de l’espace').fill('Mon espace');
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill(WS_PW);
  await page.locator('#ws-password2').fill(WS_PW);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
  return dir;
}

/** Le raccourci d'essai remplace le vrai : coupé puis remis, il est demandé de nouveau. */
async function reprendre(page: Page): Promise<void> {
  await appelPont(page, 'shell.setQuickAddShortcut', { enabled: false });
  await appelPont(page, 'shell.setQuickAddShortcut', { enabled: true });
}

const photo = async (page: Page, name: string) => {
  if (process.env.CAP_OUT) await page.screenshot({ path: `${process.env.CAP_OUT}/${name}.png`, animations: 'disabled' });
};

test('ajouter depuis un autre logiciel, changer les touches, couper le raccourci', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s, process.env.CAP_OUT ? { args: ['--force-device-scale-factor=2'] } : {});
  try {
    await espace(s, page);
    await clavier(app);
    await reprendre(page);
    await appelPont(page, 'people.add', { name: 'Nadia Benali' });
    await appelPont(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
    const project = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', code: 'SITE', methodKey: 'exemple.simple_pilotage', fields: {} });

    // La fenêtre de Project OS est cachée : la petite fenêtre s'ouvre seule.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))!.hide());
    let petite = await ouvrirPetite(app);
    const champ = () => petite.getByLabel('Ajouter une tâche', { exact: true });
    await expect(champ()).toBeFocused();
    await photo(petite, '01-vide-clair');
    // Aucun pont vers les données dans cette fenêtre.
    expect(await petite.evaluate(() => ['projectOs', 'require', 'process'].filter((k) => k in globalThis))).toEqual([]);

    await champ().fill('Appeler Paul 30 min');
    await champ().press('Enter');
    await expect(petite.getByRole('status')).toHaveText('Ajouté à votre plan du jour.');
    await expect.poll(() => visible(app)).toBe(false);
    const miennes = (await appelPont<{ tasks: { title: string }[] }>(page, 'myday.get', undefined)).tasks.map((t) => t.title);
    expect(miennes).toEqual(['Appeler Paul']);

    petite = await ouvrirPetite(app);
    await expect(champ()).toHaveValue('');
    await champ().fill('Relire la maquette demain #site @nadia !haute');
    await expect(petite.locator('[data-part]')).toHaveCount(4);
    await photo(petite, '02-phrase-clair');
    // Échap la cache et garde la phrase.
    await champ().press('Escape');
    await expect.poll(() => visible(app)).toBe(false);
    petite = await ouvrirPetite(app);
    await expect(champ()).toHaveValue('Relire la maquette demain #site @nadia !haute');
    await champ().press('Enter');
    await expect(petite.getByRole('status')).toContainText('ajouté dans « Nouveau site »');
    await expect.poll(() => visible(app)).toBe(false);
    const items = await appelPont<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: project.id });
    expect(items.find((i) => i.title === 'Relire la maquette')?.fields).toMatchObject({ responsable: 'Nadia Benali', priorite: 'haute' });
    // Un responsable sans projet : refusé, la phrase reste.
    petite = await ouvrirPetite(app);
    await champ().fill('Relire @nadia');
    await champ().press('Enter');
    await expect(petite.getByRole('status')).toContainText('Rien n’a été ajouté.');
    await expect(champ()).toHaveValue('Relire @nadia');
    await photo(petite, '03-refus-clair');
    await champ().fill('');
    await champ().press('Escape');

    // Réglage.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))!.show());
    await rubrique(page, 'Raccourci d’ajout');
    const reglage = page.getByTestId('quick-add-page');
    const touches = reglage.locator('[data-quick-keys]');
    await expect(touches).toHaveText('Ctrl + Alt + T : changer');
    await photo(page, '04-reglage-clair');
    await touches.click();
    await expect(touches).toHaveText('Appuyez sur vos touches…');
    await page.keyboard.press('Control+c');
    await expect(reglage.getByRole('status')).toContainText('Gardez deux touches');
    await page.keyboard.press('Control+Shift+K');
    await expect(reglage.getByRole('status')).toHaveText('Votre raccourci est maintenant Ctrl + Maj + K.');
    expect(await tenues(app)).toEqual(['Ctrl+Shift+K']);

    // Touches d'un autre logiciel : refusées, le raccourci en place reste.
    await clavier(app, ['Ctrl+Alt+J']);
    await touches.click();
    await page.keyboard.press('Control+Alt+J');
    await expect(reglage.getByRole('status')).toContainText('déjà pris par un autre logiciel');
    expect(await tenues(app)).toEqual(['Ctrl+Shift+K']);
    await photo(page, '05-reglage-refus-clair');

    await reglage.getByRole('checkbox').click();
    await expect(reglage.getByRole('status')).toHaveText('Le raccourci est coupé.');
    expect(await tenues(app)).toEqual([]);
    await reglage.getByRole('checkbox').click();
    await expect(reglage.getByRole('status')).toHaveText('Le raccourci est actif.');
    await reglage.getByRole('button', { name: 'Remettre Ctrl + Alt + T' }).click();
    await expect(touches).toHaveText('Ctrl + Alt + T : changer');

    // Pris par un autre logiciel au retour : la rubrique le dit, et l'application prévient une fois.
    await appelPont(page, 'shell.setQuickAddShortcut', { enabled: false });
    await clavier(app, ['Ctrl+Alt+T']);
    await appelPont(page, 'shell.setQuickAddShortcut', { enabled: true });
    await page.reload();
    const avis = page.getByText('Le raccourci Ctrl + Alt + T, qui ajoute une tâche, est déjà pris par un autre logiciel.');
    // Les touches sont redemandées pendant quinze secondes avant de les dire prises.
    await expect(avis).toBeVisible({ timeout: 30_000 });
    await photo(page, '06-avis-pris-clair');
    await page.getByRole('button', { name: 'Choisir d’autres touches' }).click();
    await expect(page.locator('[data-quick-taken]')).toBeVisible();
    await clavier(app);
    await page.locator('html').evaluate((html) => html.setAttribute('data-theme', 'dark'));
    await photo(page, '07-reglage-pris-sombre');
    await reprendre(page);
    petite = await ouvrirPetite(app);
    await champ().fill('Relire la maquette demain #site @nadia !haute');
    await expect(petite.locator('html')).toHaveAttribute('data-theme', 'dark');
    await photo(petite, '08-phrase-sombre');
  } finally {
    // Une phrase commencée et la petite fenêtre ouverte ne retiennent pas l'arrêt.
    await app.close();
  }
});

test('Espace de travail verrouillé : la phrase commencée est retrouvée, et un appui demande d’abord le mot de passe', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    const dir = await espace(s, page);
    await clavier(app);
    await reprendre(page);
    const petite = await ouvrirPetite(app);
    await petite.getByLabel('Ajouter une tâche', { exact: true }).fill(PHRASE);
    await expect(petite.locator('.quick-add-read')).toContainText('Tâche personnelle');

    await app.evaluate(({ powerMonitor }) => void (powerMonitor as unknown as { emit(n: string): boolean }).emit('lock-screen'));
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await expect.poll(() => petiteFenetre(app)).toBeUndefined();
    expect(chercherEnClair([reglagesDuPoste(s), dir], [PHRASE]).trouves).toEqual([]);

    // Appui sur un Espace de travail verrouillé : aucune petite fenêtre, Project OS se montre.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.hide());
    await appuyer(app);
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isVisible())).toBe(true);
    expect(petiteFenetre(app)).toBeUndefined();

    await page.locator('[data-workspace-key-prompt] input[type="password"]').first().fill(WS_PW);
    await page.locator('[data-workspace-key-prompt]').getByRole('button', { name: /Ouvrir/ }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
    // La phrase est retrouvée, et l'appui est repris.
    await expect(page.locator('[data-unsaved-copy]')).toContainText(PHRASE);
    await expect.poll(() => visible(app)).toBe(true);
    // Elle est vide : la phrase est dans la saisie retrouvée, pas à deux endroits.
    await expect(petiteFenetre(app)!.getByLabel('Ajouter une tâche', { exact: true })).toHaveValue('');
  } finally {
    await app.close();
  }
});
