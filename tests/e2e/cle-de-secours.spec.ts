/**
 * D-485 (question 4) sur l'application construite : la clé de secours à imprimer.
 * 1) espace neuf : proposée en une phrase ; créée au clavier seul, en très grand texte ; la feuille imprimée ne porte que ce qu'il faut ;
 *    trois mots recopiés ; aucun mot sur le disque ;
 * 2) mot de passe oublié : la feuille recopiée au clavier rouvre l'espace, un nouveau mot de passe est exigé, le projet est là ;
 * 3) session de l'ordinateur verrouillée pendant l'affichage : les mots quittent l'écran, rien n'est créé ;
 * 4) refaire et retirer depuis le Coffre des secrets.
 * `window.print` est remplacé par une sonde : la boîte d'impression du système ne s'ouvre pas en essai.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot, type Sandbox } from './app';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { tabUntilFocused } from './helpers/keyboard';

const WS_PW = 'essai-chiffrement';
const NEW_PW = 'marteau citron nuage piano';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Fichiers sous `dir` qui portent deux mots qui se suivent sur la feuille (un mot seul est un mot français ordinaire). */
function filesWithWords(dir: string, words: readonly string[]): string[] {
  const pairs = words.slice(1).map((w, i) => new RegExp(`${fold(words[i]!)}[^a-z]{1,8}${fold(w)}`));
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((n) => join(dir, n))
    .filter((p) => statSync(p, { throwIfNoEntry: false })?.isFile())
    .filter((p) => {
      const raw = readFileSync(p);
      return [raw.toString('utf8'), raw.toString('utf16le')].map(fold).some((t) => pairs.some((r) => r.test(t)));
    });
}

async function createWorkspace(page: Page, s: Sandbox, name: string): Promise<string> {
  const dir = join(s.workspaces, name);
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill(WS_PW);
  await page.locator('#ws-password2').fill(WS_PW);
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  return dir;
}

const sheetWords = async (page: Page): Promise<string[]> => page.locator('[data-recovery-sheet] .recovery-words strong').allTextContents();
const PROBE = `(() => { window.__printed = []; window.print = () => { const z = document.querySelector('[data-print-active]'); window.__printed.push(z ? z.innerText : null); }; })()`;

/** Recopie les mots demandés par l'écran de vérification, au clavier. */
async function copyAsked(page: Page, words: readonly string[]): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'Vérifiez votre feuille' });
  await expect(dialog).toBeVisible();
  const labels = await dialog.locator('label').allTextContents();
  expect(labels).toHaveLength(3);
  for (const label of labels) {
    const n = Number(/Mot (\d+)/.exec(label)![1]);
    await tabUntilFocused(page, dialog.getByLabel(`Mot ${n}`, { exact: false }).and(page.locator('input')).nth(0));
    await page.keyboard.type(fold(words[n - 1]!).toUpperCase());
  }
}

const press = async (page: Page, name: string | RegExp) => {
  await tabUntilFocused(page, page.getByRole('button', { name }));
  await page.keyboard.press('Enter');
};
/** Rien ne dépasse en largeur : ni la page, ni la fenêtre ouverte. */
const noOverflow = (page: Page) =>
  page.evaluate<number>(`Math.max(...[document.documentElement, ...document.querySelectorAll('.modal-body, [data-workspace-key-prompt]')].map((e) => e.scrollWidth - e.clientWidth))`);
const pages = (app: ElectronApplication) =>
  app.evaluate(async ({ BrowserWindow }) => {
    const pdf = await BrowserWindow.getAllWindows()[0]!.webContents.printToPDF({ pageSize: 'A4' });
    return pdf.toString('base64');
  });

test('créer la clé de secours, oublier le mot de passe, rouvrir : au clavier et en très grand texte', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    await page.evaluate(`localStorage.setItem('projectos.ui.text-size', 'tres-grande')`);
    await page.reload();
    const dir = await createWorkspace(page, s, 'Maison');
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'tres-grande');
    await page.evaluate(PROBE);

    // 1) Proposée en une phrase ; mot de passe exigé.
    const offer = page.locator('[data-recovery-offer]');
    await expect(offer).toContainText('Mot de passe oublié un jour ?');
    await shot(page, 'cle-secours-01-proposition');
    await press(page, 'Créer la clé de secours…');
    const ask = page.getByRole('dialog', { name: 'Créer une clé de secours à imprimer' });
    await expect(ask.locator('[data-recovery-understand] li')).toHaveCount(3);
    await page.keyboard.type('pas le bon mot');
    await page.keyboard.press('Enter');
    await expect(ask).toContainText('Ce mot de passe n’ouvre pas cet Espace de travail');
    await ask.getByLabel('Mot de passe de l’Espace de travail').fill(WS_PW);
    await page.keyboard.press('Enter');

    // La feuille : treize mots, l'espace, la date, le repère, le mode d'emploi.
    const sheet = page.locator('[data-recovery-sheet]');
    await expect(sheet).toBeVisible();
    const words = await sheetWords(page);
    expect(words).toHaveLength(13);
    const mark = (await sheet.locator('dd').nth(2).textContent())!;
    await expect(page.getByRole('dialog')).toContainText('Si vous choisissez un fichier PDF');
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
    await shot(page, 'cle-secours-02-feuille');
    await press(page, 'Imprimer la feuille…');
    const printed = await page.evaluate<string[]>('window.__printed');
    expect(printed).toHaveLength(1);
    for (const t of [...words, mark, 'Maison', 'J’ai ma clé de secours']) expect(printed[0]).toContain(t);
    for (const t of [WS_PW, dir, 'Imprimer la feuille']) expect(printed[0]).not.toContain(t);
    // Imprimée, elle tient sur une page.
    await page.evaluate(`document.documentElement.classList.add('pos-printing'); document.querySelector('[data-recovery-sheet]').setAttribute('data-print-active', '')`);
    const pdf = Buffer.from(await pages(app), 'base64').toString('latin1');
    await page.evaluate(`document.documentElement.classList.remove('pos-printing'); document.querySelector('[data-recovery-sheet]').removeAttribute('data-print-active')`);
    expect(pdf.match(/\/Type\s*\/Page\b(?!s)/g)).toHaveLength(1);

    // Trois mots recopiés : une erreur est signalée à sa place, rien n'est créé avant la fin.
    await press(page, 'J’ai ma feuille');
    await expect(page.locator('[data-recovery-sheet]')).toHaveCount(0);
    await copyAsked(page, words.map(() => 'faux'));
    await page.keyboard.press('Enter');
    await expect(page.getByText('Ce n’est pas ce mot-là sur la feuille : relisez-le.')).toHaveCount(3);
    expect(readFileSync(join(dir, 'project-os-key.json'), 'utf8')).toContain('"formatVersion": 1');
    const check = page.getByRole('dialog', { name: 'Vérifiez votre feuille' });
    for (const input of await check.locator('input').all()) await input.fill('');
    await copyAsked(page, words);
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
    await shot(page, 'cle-secours-03-verification');
    await page.keyboard.press('Enter');
    await expect(page.getByText(`Clé de secours créée : feuille ${mark}. Rangez-la en lieu sûr.`)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(offer).toHaveCount(0);
    expect(readFileSync(join(dir, 'project-os-key.json'), 'utf8')).toContain('"formatVersion": 2');

    await nouveauProjet(page);
    await page.getByRole('radio', { name: /Méthode simple/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Salle des fêtes');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(page.getByRole('button', { name: '+ Action' })).toBeVisible();
    await app.close();

    // 2) Mot de passe oublié : proposé sans attendre un refus, puisque l'espace a une clé de secours.
    ({ app, page } = await launch(s, { depliages: false }));
    const prompt = page.locator('[data-workspace-key-prompt]');
    await expect(prompt).toBeVisible();
    await tabUntilFocused(page, prompt.locator('[data-password-forgotten] summary'));
    await page.keyboard.press('Enter');
    await press(page, 'J’ai ma clé de secours');
    await expect(prompt.locator('[data-recovery-open]')).toContainText(mark);
    // Espace passe au mot suivant ; un mot qui n'est pas de la feuille est signalé à sa place et reçoit le curseur.
    await page.keyboard.type(words.map((w, i) => (i === 6 ? 'zzzinconnu' : fold(w))).join(' '));
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
    await page.keyboard.press('Enter');
    await expect(prompt.locator('.has-error')).toHaveCount(1);
    await expect(prompt.locator('.has-error')).toContainText('Mot 7');
    await expect(prompt.getByLabel('Mot 7')).toBeFocused();
    await shot(page, 'cle-secours-04-mot-inconnu');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(words[6]!);
    await page.keyboard.press('Enter');

    // Nouveau mot de passe exigé ; Échap ne contourne pas la question.
    const choose = page.getByRole('dialog', { name: 'Choisissez un nouveau mot de passe' });
    await expect(choose).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(choose).toBeVisible();
    await shot(page, 'cle-secours-05-nouveau-mot-de-passe');
    await choose.getByLabel('Nouveau mot de passe').fill(NEW_PW);
    await choose.getByLabel('Confirmer le mot de passe').fill(NEW_PW);
    await page.keyboard.press('Enter');
    await expect(choose).toHaveCount(0);
    await expect(page.getByText('Salle des fêtes').first()).toBeVisible();
    await app.close();

    ({ app, page } = await launch(s));
    await page.locator('[data-workspace-key-prompt]').getByLabel('Mot de passe de l’Espace de travail').fill(NEW_PW);
    await page.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Maison');
    await app.close();
    // Ni l'espace, ni les réglages, ni les fichiers de la fenêtre (stockage, caches) ne portent les mots.
    expect(filesWithWords(s.root, words)).toEqual([]);
  } finally {
    await app.close().catch(() => undefined);
  }
});

test('session verrouillée pendant l’affichage ; renoncer après l’ouverture ; refaire et retirer', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    const dir = await createWorkspace(page, s, 'Verrou');
    // « Plus tard » : la proposition ne revient pas.
    await page.locator('[data-recovery-offer]').getByRole('button', { name: 'Plus tard' }).click();
    await expect(page.locator('[data-recovery-offer]')).toHaveCount(0);

    await rubrique(page, 'Protection et mots de passe');
    const panel = page.locator('[data-recovery-panel]');
    await panel.getByRole('button', { name: 'Créer la clé de secours…' }).click();
    const password = page.getByRole('dialog').getByLabel('Mot de passe de l’Espace de travail');
    await password.fill(WS_PW);
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-recovery-sheet]')).toBeVisible();
    const lost = await sheetWords(page);
    // La sélection et la copie n'emportent aucun mot.
    await page.keyboard.press('ControlOrMeta+a');
    expect(await page.evaluate<string>('String(getSelection())')).not.toContain(lost[0]!);

    await app.evaluate(({ powerMonitor }) => void (powerMonitor as unknown as { emit(n: string): boolean }).emit('lock-screen'));
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    const text = fold(await page.content());
    expect(lost.slice(1).some((w, i) => text.includes(`${fold(lost[i]!)} ${fold(w)}`))).toBe(false);
    await expect(page.locator('[data-recovery-sheet]')).toHaveCount(0);
    expect(readFileSync(join(dir, 'project-os-key.json'), 'utf8')).toContain('"formatVersion": 1');
    await page.locator('[data-workspace-key-prompt]').getByLabel('Mot de passe de l’Espace de travail').fill(WS_PW);
    await page.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Verrou');
    await expect(page.locator('[data-unsaved-copy]')).toHaveCount(0);

    const make = async (button: string) => {
      await rubrique(page, 'Protection et mots de passe');
      await panel.getByRole('button', { name: button }).click();
      await password.fill(WS_PW);
      await page.keyboard.press('Enter');
      await expect(page.locator('[data-recovery-sheet]')).toBeVisible();
      const words = await sheetWords(page);
      await page.getByRole('button', { name: 'J’ai ma feuille' }).click();
      await copyAsked(page, words);
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      return words;
    };
    const first = await make('Créer la clé de secours…');
    await expect(panel).toContainText('Clé de secours créée');
    await panel.scrollIntoViewIfNeeded();
    await shot(page, 'cle-secours-06-coffre');
    const second = await make('Refaire la feuille…');

    // L'ancienne feuille est refusée, la nouvelle ouvre ; collée d'un bloc, elle se répartit. Renoncer referme sans rien changer.
    await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
    await page.getByRole('button', { name: /Verrou/ }).first().click();
    await page.getByRole('button', { name: 'J’ai ma clé de secours' }).click();
    const paste = async (words: readonly string[]) => {
      await app.evaluate(({ clipboard }, text) => clipboard.writeText(text), words.map((w, i) => `${i + 1}. ${w}`).join('\n'));
      await page.locator('[data-recovery-words] input').first().press('ControlOrMeta+v');
    };
    await paste(first);
    await page.getByRole('button', { name: 'Ouvrir avec la clé de secours' }).click();
    await expect(page.getByText('Cette clé de secours n’ouvre pas cet Espace de travail.')).toBeVisible();
    await paste(second);
    await page.getByRole('button', { name: 'Ouvrir avec la clé de secours' }).click();
    await page.getByRole('button', { name: 'Renoncer et fermer l’Espace de travail' }).click();
    await page.getByRole('button', { name: /Verrou/ }).first().click();
    await page.locator('[data-workspace-key-prompt]').getByLabel('Mot de passe de l’Espace de travail').fill(WS_PW);
    await page.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Verrou');

    // Mot de passe oublié alors que l'espace est ouvert (poste qui se souvient) : la feuille est demandée tout de suite.
    await rubrique(page, 'Protection et mots de passe');
    await panel.getByRole('button', { name: 'Mot de passe oublié ?' }).click();
    await panel.getByRole('button', { name: 'Fermer l’Espace de travail et utiliser la feuille' }).click();
    await expect(page.locator('[data-recovery-open]')).toBeVisible();
    await paste(second);
    await page.getByRole('button', { name: 'Ouvrir avec la clé de secours' }).click();
    const choose = page.getByRole('dialog', { name: 'Choisissez un nouveau mot de passe' });
    await choose.getByLabel('Nouveau mot de passe').fill(WS_PW);
    await choose.getByLabel('Confirmer le mot de passe').fill(WS_PW);
    await page.keyboard.press('Enter');
    await expect(page.getByText('Votre clé de secours reste valable')).toBeVisible();

    // Retirer, avec le renouvellement de la clé : la vérité sur l'ancienne feuille est dite.
    await rubrique(page, 'Protection et mots de passe');
    await panel.getByRole('button', { name: 'Retirer la clé de secours…' }).click();
    const remove = page.getByRole('dialog', { name: 'Retirer la clé de secours' });
    await expect(remove).toContainText('L’ancienne feuille ouvre encore les anciennes copies du fichier de clé');
    await remove.getByLabel('Mot de passe de l’Espace de travail').fill(WS_PW);
    await remove.getByLabel(/Renouveler aussi la clé des données/).check();
    await remove.getByRole('button', { name: 'Retirer', exact: true }).click();
    await expect(page.getByText('Clé des données renouvelée.')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Créer la clé de secours…' })).toBeVisible();
    expect(readFileSync(join(dir, 'project-os-key.json'), 'utf8')).toContain('"formatVersion": 1');
  } finally {
    await app.close();
  }
});
