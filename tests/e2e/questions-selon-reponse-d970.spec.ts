/**
 * Formulaires et sondages (D-970 à D-973), dans l'application construite : une question posée selon une autre réponse, déplacée à la souris ; la page
 * montrée avant l'envoi, dans une fenêtre fermée à tout ; la page remplie dans un navigateur, qui garde la saisie quand on la recharge.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { api, ouvrirSondages } from '../fixtures/sondages/e2e';
import { shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

/** La page envoyée, ouverte dans un navigateur ordinaire hors réseau (celui d'Electron, sans rien de Project OS). */
async function navigateur(formPath: string, dir: string, to: string): Promise<{ app: ElectronApplication; page: Page }> {
  const main = join(dir, 'navigateur.cjs');
  writeFileSync(
    main,
    `const { app, BrowserWindow, session } = require('electron');
    app.setPath('userData', ${JSON.stringify(join(dir, 'navigateur'))});
    app.whenReady().then(() => {
      session.defaultSession.enableNetworkEmulation({ offline: true });
      session.defaultSession.on('will-download', (_e, item) => item.setSavePath(${JSON.stringify(to)}));
      const win = new BrowserWindow({ width: 1000, height: 900, webPreferences: { sandbox: true, contextIsolation: true } });
      // « Quitter la page ? » : la personne confirme.
      win.webContents.on('will-prevent-unload', (e) => e.preventDefault());
      win.loadFile(${JSON.stringify(formPath)});
    });`,
  );
  const app = await electron.launch({ args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), main], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } as Record<string, string> });
  return { app, page: await app.firstWindow() };
}

const titres = (list: Locator) => list.getByLabel('Intitulé de la question').evaluateAll((all) => all.map((x) => (x as unknown as { value: string }).value));

test('un formulaire se règle, se montre, puis se remplit : questions selon la réponse, saisie gardée au rechargement', async () => {
  test.setTimeout(240_000);
  const { s, app, page, projectId } = await ouvrirSondages('Formulaires');
  const dir = join(s.root, 'echange');
  mkdirSync(dir, { recursive: true });
  await ongletProjet(page, 'Formulaires', { exact: true });
  await page.getByRole('button', { name: 'Nouveau formulaire' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('La réponse crée').selectOption({ label: 'Action' });
  await dialog.getByLabel('Titre du formulaire').fill('Venue sur le site');
  const rows = dialog.locator('.survey-edit-question');
  // Il ne reste que l'intitulé, puis deux questions ajoutées.
  while ((await rows.count()) > 1) await rows.last().getByRole('button', { name: /^Retirer la question/ }).click();
  for (const [label, kind] of [['Le repas', 'Réponse courte'], ['Déjeunez-vous sur place ?', 'Oui ou non']] as const) {
    await dialog.getByRole('button', { name: 'Ajouter une question' }).click();
    const row = rows.last();
    await row.locator('.survey-edit-fold').click();
    await row.getByLabel('Intitulé de la question').fill(label);
    await row.getByLabel('Sorte de réponse').selectOption({ label: kind });
    await row.getByLabel('Réponse obligatoire').check();
    // La question courte vient avant tout choix : rien à régler.
    if (kind === 'Réponse courte') await expect(row.getByLabel('Poser cette question')).toHaveCount(0);
    await row.locator('.survey-edit-fold').click();
  }

  // 1. Glisser par la poignée : « Le repas » passe après la question dont il dépendra.
  await rows.nth(1).locator('.survey-edit-grip').dragTo(rows.nth(2), { targetPosition: { x: 200, y: 20 } });
  expect(await titres(rows)).toEqual(['Intitulé', 'Déjeunez-vous sur place ?', 'Le repas']);
  const repas = rows.nth(2);
  await repas.locator('.survey-edit-fold').click();
  await repas.getByLabel('Poser cette question').selectOption({ label: 'Selon la réponse à « 2. Déjeunez-vous sur place ? »' });
  await expect(repas).toContainText('À revoir : choisissez la réponse');
  await dialog.getByRole('button', { name: 'Voir la page' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Question 3');
  await repas.getByRole('checkbox', { name: 'Oui' }).check();
  await expect(repas).toContainText('posée selon une autre réponse');
  await shot(page, 'd970-01-condition');

  // 2. Voir la page avant d'enregistrer : la vraie page, dans une fenêtre fermée à tout.
  const [apercu] = await Promise.all([app.waitForEvent('window'), dialog.getByRole('button', { name: 'Voir la page' }).click()]);
  await expect(apercu.getByText('rien n’est enregistré')).toBeVisible();
  await expect(apercu.getByRole('heading', { name: 'Venue sur le site' })).toBeVisible();
  await expect(apercu.getByLabel(/^Le repas/)).toBeHidden();
  await apercu.getByRole('radio', { name: 'Oui' }).check();
  await expect(apercu.getByLabel(/^Le repas/)).toBeVisible();
  await apercu.screenshot({ path: 'test-results/screens/d970-02-apercu.png' });
  expect(await apercu.evaluate(() => ['require', 'process', 'api', 'projectOs'].filter((k) => k in globalThis))).toEqual([]);
  expect(await apercu.evaluate(() => fetch('https://example.org').then(() => 'ouvert', () => 'fermé'))).toBe('fermé');
  await apercu.getByLabel(/^Votre nom/).fill('Essai');
  await apercu.getByLabel(/^Intitulé/).fill('Essai');
  await apercu.getByLabel(/^Le repas/).fill('Essai');
  await apercu.getByRole('button', { name: 'Enregistrer ma réponse' }).click();
  await expect(apercu.getByRole('heading', { name: /renvoyez le fichier/ })).toBeVisible();
  // Ni autre fenêtre, ni autre page. Demandé depuis Electron : Playwright attendrait la page refusée.
  expect(
    await app.evaluate(async ({ BrowserWindow }) => {
      const all = () => BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'Aperçu du formulaire');
      const wc = all()[0]!.webContents;
      const before = BrowserWindow.getAllWindows().length;
      await wc.executeJavaScript(`window.open('https://example.org'); location.href = 'https://example.org'; undefined`, true);
      await new Promise((r) => setTimeout(r, 500));
      return { address: new URL(wc.getURL()).protocol, more: BrowserWindow.getAllWindows().length - before };
    }),
  ).toEqual({ address: 'pos-apercu:', more: 0 });
  // Échap ferme l'aperçu. La touche est envoyée par Electron : celles de Playwright n'atteignent pas ce crochet.
  await Promise.all([
    apercu.waitForEvent('close'),
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Aperçu du formulaire')!.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })),
  ]);
  expect(await api<unknown[]>(page, 'form.list', { projectId })).toEqual([]);

  // 3. Enregistrer, envoyer, remplir.
  await dialog.getByRole('button', { name: 'Enregistrer le formulaire' }).click();
  await expect(dialog).toBeHidden();
  const row = page.locator('[data-form="Venue sur le site"]');
  await row.getByRole('button', { name: /^Envoyer/ }).click();
  await expect(dialog.getByRole('button', { name: 'Voir la page' })).toBeVisible();
  await shot(page, 'd970-03-envoyer');
  const formPath = join(dir, 'venue.html');
  await app.evaluate(({ dialog: d }, save) => {
    (d as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: save });
  }, formPath);
  await dialog.getByRole('button', { name: 'Enregistrer le fichier' }).click();
  await expect(row).toContainText('enregistré pour l’envoi');

  const reply = join(dir, 'reponse.posreponse');
  const nav = await navigateur(formPath, dir, reply);
  try {
    const p = nav.page;
    const errors: string[] = [];
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    // Le navigateur d'essai répond lui-même aux questions de la page.
    p.on('dialog', (d) => void d.accept().catch(() => undefined));
    await expect(p.locator('#kept')).toBeHidden();
    await p.getByLabel(/^Votre nom/).fill('Ana Durand');
    await p.getByLabel(/^Intitulé/).fill('Je viens lundi');
    await p.getByRole('radio', { name: 'Oui' }).check();
    await p.getByLabel(/^Le repas/).fill('Sans sel');
    await p.reload();
    await expect(p.locator('#kept')).toContainText('Vos réponses ont été reprises');
    await expect(p.getByLabel(/^Votre nom/)).toHaveValue('Ana Durand');
    await expect(p.getByRole('radio', { name: 'Oui' })).toBeChecked();
    await expect(p.getByLabel(/^Le repas/)).toHaveValue('Sans sel');
    await p.screenshot({ path: 'test-results/screens/d970-04-reprise.png' });
    // Un ordinateur très chargé perd la dernière écriture de l'onglet (D-1277) : absente ou en retard, la saisie revient quand même.
    const memoire = () => p.evaluate<[string, string][]>('Object.entries(sessionStorage)');
    await p.evaluate('sessionStorage.clear()');
    await p.reload();
    await expect(p.getByLabel(/^Votre nom/)).toHaveValue('Ana Durand');
    await p.getByLabel(/^Le repas/).fill('Sans sel');
    const enRetard = await memoire();
    expect(enRetard).toHaveLength(1);
    await p.getByLabel(/^Le repas/).fill('Sans sel ni sucre');
    expect(await memoire()).not.toEqual(enRetard);
    await p.evaluate(`sessionStorage.setItem(...${JSON.stringify(enRetard[0])})`);
    expect(await memoire()).toEqual(enRetard);
    await p.reload();
    await expect(p.getByLabel(/^Le repas/)).toHaveValue('Sans sel ni sucre');
    // « Non » : la question disparaît, sa réponse ne part pas.
    await p.getByRole('radio', { name: 'Non' }).check();
    await expect(p.getByLabel(/^Le repas/)).toBeHidden();
    await p.getByRole('button', { name: 'Enregistrer ma réponse' }).click();
    await expect.poll(() => existsSync(reply)).toBe(true);
    expect(Object.values((JSON.parse(readFileSync(reply, 'utf8')) as { answers: Record<string, unknown> }).answers)).toEqual(['Je viens lundi', false]);
    // Tout effacer : la page repart vide, et le reste après un rechargement.
    await p.reload();
    await p.evaluate('window.confirm = () => true; undefined');
    await p.getByRole('button', { name: 'Tout effacer' }).click();
    await expect(p.getByLabel(/^Votre nom/)).toHaveValue('');
    await p.reload();
    await expect(p.locator('#kept')).toBeHidden();
    await expect(p.getByLabel(/^Votre nom/)).toHaveValue('');
    expect(errors).toEqual([]);
  } finally {
    await nav.app.close();
  }

  // 5. L'aperçu ne survit pas à l'Espace qui se ferme.
  const vide = { title: 'Reste ouvert', intro: '', info: '', questions: [{ field: { key: 'q', label: 'Question', type: 'text' } }] };
  const [reste] = await Promise.all([app.waitForEvent('window'), api(page, 'shell.previewForm', { questionnaire: vide })]);
  await expect(reste.getByRole('heading', { name: 'Reste ouvert' })).toBeVisible();
  await Promise.all([reste.waitForEvent('close'), api(page, 'workspace.close')]);
  await app.close();
});

test('un sondage en brouillon se montre avant d’être ouvert, sans rien enregistrer', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await ouvrirSondages('Aperçu');
  const { id } = await api<{ id: string }>(page, 'survey.create', {
    projectId,
    mode: 'named',
    questionnaire: {
      title: 'Journée',
      intro: '',
      info: '',
      questions: [
        { field: { key: 'venue', label: 'Venez-vous ?', type: 'boolean', required: true } },
        { field: { key: 'repas', label: 'Votre repas', type: 'text', required: true, max: 50 }, askIf: { key: 'venue', in: ['oui'] } },
      ],
    },
  });
  await page.locator('[data-survey="liste"]').getByText('Journée').click();
  await page.getByRole('button', { name: 'Voir le sondage' }).click();
  const preview = page.locator('[data-survey="apercu"]');
  await expect(preview.getByLabel(/^Votre repas/)).toHaveCount(0);
  await preview.getByRole('radio', { name: 'Oui' }).check();
  await expect(preview.getByLabel(/^Votre repas/)).toBeVisible();
  await preview.getByRole('button', { name: 'Vérifier les réponses' }).click();
  await expect(preview).toContainText('à compléter');
  await preview.getByLabel(/^Votre repas/).fill('Sans sel');
  await preview.getByRole('button', { name: 'Vérifier les réponses' }).click();
  await expect(preview).toContainText('seraient acceptées');
  await shot(page, 'd970-05-sondage');
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).last().click();
  // Anonyme : le réglage est à revoir, et rien ne s'enregistre.
  const editor = page.locator('[data-survey="editeur"]');
  await editor.getByLabel('Mode', { exact: true }).selectOption('anonymous');
  await expect(editor).toContainText('À revoir : un sondage anonyme pose toutes ses questions');
  await editor.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(editor.getByRole('alert')).toContainText('Nominatif');
  await shot(page, 'd970-06-anonyme');
  await editor.getByLabel('Mode', { exact: true }).selectOption('named');
  expect(await api<{ state: string; responses: number }>(page, 'survey.get', { id })).toMatchObject({ state: 'draft', responses: 0 });
  await app.close();
});
