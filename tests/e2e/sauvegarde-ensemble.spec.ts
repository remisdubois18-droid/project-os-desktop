/**
 * D-485, question 6 — sauvegarde de l'ensemble, par l'écran, dans l'application assemblée : deux projets dans leur dossier,
 * une première sauvegarde programmée complète, puis un dossier absent. La seconde nomme le projet, et la première reste alors
 * que le réglage n'en garde qu'une. Restaurée sur un autre poste : les fichiers sont dans l'Espace de travail, le dossier
 * encore en place n'est pas touché, puis « Retrouver le dossier… » le reprend.
 * Un dossier renommé joue l'absence : aucun vrai serveur n'est essayé ici.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { autresGestes } from './helpers/autres-gestes';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const PASSWORD = 'essai-chiffrement';

async function api<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

const chooseNext = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);

const card = (page: Page) => page.getByTestId('project-folder');
const openSheet = async (page: Page, name: string) => {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, name);
  await ongletProjet(page, 'Fiche projet');
  await expect(card(page)).toBeVisible();
};
const documentsOf = (folder: string) =>
  readdirSync(join(folder, 'Documents'))
    .sort()
    .map((n) => [n, readFileSync(join(folder, 'Documents', n), 'utf8')]);

test('deux projets, un dossier absent : sauvegarder, garder la dernière copie, restaurer, reprendre le dossier', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const usb = join(s.root, 'cle-usb');
  mkdirSync(usb, { recursive: true });
  const folderOf = (name: string) => join(s.root, 'entreprise', name);

  let { app, page } = await launch(s, { noKeyring: true });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Maison');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Maison'));
    await page.locator('#ws-password').fill(PASSWORD);
    await page.locator('#ws-password2').fill(PASSWORD);
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Maison');
    await ensureTestVault(page);
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    for (const [name, code] of [
      ['École', 'ECO'],
      ['Piscine', 'PIS'],
    ] as const) {
      const project = await api<{ id: string }>(page, 'projects.create', { name, code, methodKey: 'test.documents' });
      const source = join(s.root, `${code}.txt`);
      writeFileSync(source, `note du projet ${name}`);
      await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', title: `Note ${name}`, sourcePath: source });
      mkdirSync(folderOf(name), { recursive: true });
      await openSheet(page, name);
      await chooseNext(app, folderOf(name));
      await card(page).getByRole('button', { name: 'Choisir le dossier de ce projet…' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Ranger le projet ici' }).click();
      await expect(card(page)).toContainText('Dossier joignable');
    }
    const before = documentsOf(folderOf('École'));
    expect(before.map(([, text]) => text)).toEqual(['note du projet École']);
    // La copie du projet se dépose seule, au calme : attendue ici, elle décide de ce que « Retrouver le dossier… » propose plus loin.
    await expect.poll(() => readdirSync(join(folderOf('École'), '.project-os')).filter((name) => /^copie-.*\.project-os$/.test(name)).length, { timeout: 60_000 }).toBeGreaterThan(0);

    // 1. Programmation qui ne garde qu'une sauvegarde ; première sauvegarde : les deux dossiers sont pris, projet par projet.
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    const schedule = page.getByTestId('backup-schedule');
    await schedule.getByLabel('Dossier des sauvegardes').fill(usb);
    await schedule.getByLabel('Nombre de sauvegardes programmées à garder').fill('1');
    await schedule.getByLabel('Mot de passe de la programmation', { exact: true }).fill(PASSWORD);
    await schedule.getByLabel('Confirmer le mot de passe de la programmation').fill(PASSWORD);
    await schedule.getByRole('button', { name: 'Enregistrer la programmation' }).click();
    const state = schedule.getByTestId('backup-schedule-state');
    await expect(state).toContainText('Programmée');
    await schedule.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect(state.getByTestId('backup-folders-taken')).toContainText('École : les documents et les pièces jointes de son dossier sont sauvegardés.');
    await expect(state.getByTestId('backup-folders-taken')).toContainText('Piscine : les documents et les pièces jointes de son dossier sont sauvegardés.');
    await expect(state.getByTestId('backup-folders-missing')).toHaveCount(0);
    const [complete] = readdirSync(usb) as [string];

    // 2. Le dossier de l'École n'est plus là : la sauvegarde se fait, le nomme, et la précédente reste en plus.
    renameSync(folderOf('École'), `${folderOf('École')}-parti`);
    await schedule.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect(state.getByTestId('backup-folders-missing')).toContainText('École : les fichiers de son dossier ne sont pas dans cette sauvegarde.');
    await expect(state.getByTestId('backup-folders-taken')).toContainText('Piscine : les documents et les pièces jointes de son dossier sont sauvegardés.');
    await expect(state.getByTestId('backup-schedule-held')).toContainText('C’est la dernière qui contient les fichiers du projet « École »');
    await expect(state.getByTestId('backup-schedule-held')).toContainText(complete);
    await state.evaluate((e) => e.scrollIntoView());
    await shot(page, 'd485-sauvegarde-ensemble');
    expect(readdirSync(usb)).toHaveLength(2);
    expect(readdirSync(usb)).toContain(complete);
    await app.close();

    // 3. Autre poste : la sauvegarde complète est restaurée par l'écran, le dossier d'origine étant de nouveau là. Rien n'y est écrit.
    renameSync(`${folderOf('École')}-parti`, folderOf('École'));
    const other = sandbox();
    ({ app, page } = await launch(other));
    await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    const restore = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
    await chooseNext(app, join(usb, complete));
    await restore.getByRole('button', { name: 'Parcourir…' }).first().click();
    await restore.getByLabel('Mot de passe de la sauvegarde').fill(PASSWORD);
    await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await expect(restore.getByText('Sauvegarde valide.')).toBeVisible();
    await restore.getByLabel('Dossier du nouvel Espace de travail').fill(join(other.root, 'restaurations', 'Maison'));
    await restore.getByRole('radio', { name: 'Comme copie' }).check();
    await restore.getByRole('button', { name: 'Restaurer', exact: true }).click();
    await page.getByRole('dialog', { name: 'Espace de travail restauré' }).getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' }).click();
    const password = page.locator('#open-password, input[type="password"]').first();
    await expect(password.or(page.locator('.sidebar-ws-name'))).toBeVisible();
    if (await password.isVisible()) {
      await password.fill(PASSWORD);
      await password.press('Enter');
    }
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Maison (copie)');
    await openSheet(page, 'École');
    await expect(card(page)).toContainText('Rangé dans l’Espace de travail');
    await expect(card(page)).toContainText('Avant la restauration, ce projet avait son dossier, « École ».');
    await shot(page, 'd485-ensemble-restaure');
    expect(documentsOf(folderOf('École'))).toEqual(before);

    // 4. Le dossier encore en place est repris, après accord puisqu'il sert à l'espace d'origine : rien n'y est doublé.
    await chooseNext(app, folderOf('École'));
    await card(page).getByRole('button', { name: 'Retrouver le dossier…' }).click();
    const opening = page.getByRole('dialog', { name: 'Ouvrir le projet d’un dossier' });
    await expect(opening).toContainText('Ce projet existe déjà dans cet Espace de travail.');
    await opening.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await expect(opening).toContainText('Ce dossier sert à un autre Espace de travail.');
    await opening.getByLabel('Pourquoi reprenez-vous ce projet ?').fill('Ordinateur remplacé');
    await shot(page, 'd485-ensemble-reprendre');
    await opening.getByRole('button', { name: 'Reprendre ce projet' }).click();
    await expect(opening.getByTestId('open-folder-taken')).toBeVisible();
    await opening.getByRole('button', { name: 'Ouvrir le projet' }).click();
    await openSheet(page, 'École');
    await expect(card(page)).toContainText('Dossier joignable');
    expect(documentsOf(folderOf('École'))).toEqual(before);
    expect(documentsOf(folderOf('Piscine')).map(([, text]) => text)).toEqual(['note du projet Piscine']);
  } finally {
    await app.close().catch(() => undefined);
  }
});
