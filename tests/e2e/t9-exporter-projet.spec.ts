/**
 * T9c — exporter un projet dans le fichier du projet existant, à la souris réelle puis au clavier seul (UC-03 partiel) : depuis le menu du tableau et depuis la
 * page Partage. L'avertissement « en clair » est lu AVANT le clic ; le fichier fabriqué est un fichier du projet signé, lu ici ; un fichier existant n'est
 * jamais remplacé ; espace d'équipe : ni entrée ni bouton ; projet prêté : ni entrée, la page Partage dit pourquoi. La fenêtre d'enregistrement du système
 * est remplacée par l'aide d'essai habituelle (`dialog.showSaveDialog`). Le nom du fichier ne contient pas la date du jour. Postes simulés, jamais Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, sandbox, shot } from './app';
import { api, setupFree } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';

const menu = (page: Page) => page.getByTestId('kanban-board-menu');
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });

async function stubSave(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}
const headerOf = (file: string): Record<string, any> => JSON.parse(readFileSync(file, 'utf8').split('\n')[0]!);
const WARNING = 'Ce fichier est en clair : toute personne qui ouvre ce fichier peut lire tout le projet.';
const history = async (page: Page, projectId: string) => (await api<unknown[]>(page, 'history.list', { projectId, limit: 1000 })).length;

test('depuis le menu du tableau : avertissement avant le clic, fichier du projet signé, ce qui ne voyage pas dit, focus rendu, fichier existant jamais remplacé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Origine', 3);
  await ensureTestVault(page);
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  const events = await history(page, projectId);
  const before = JSON.stringify(await api(page, 'items.list', { projectId, includeDeleted: true }));
  await menu(page).click();
  await page.getByRole('menuitem', { name: 'Exporter le projet…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Exporter le projet dans un fichier' });
  // L'avertissement est lu avant tout clic d'export.
  await expect(dialog.getByTestId('export-project-warning')).toContainText(WARNING);
  await expect(dialog.getByTestId('export-project-warning')).toContainText('Les documents et les pièces jointes ne sont pas dans ce fichier.');
  expect(existsSync(join(out, 'Origine.posprojet'))).toBe(false);
  await shot(page, 't9-export-fenetre');
  const target = join(out, 'Origine.posprojet');
  await stubSave(app, target);
  await dialog.getByTestId('export-project-submit').click();
  await expect(dialog.getByTestId('export-project-done')).toContainText(`Le projet « Origine » est exporté : ${target}`);
  await expect(dialog.getByTestId('export-project-done')).toContainText('Les documents et les pièces jointes ne sont pas dans ce fichier.');
  await expect(dialog.getByTestId('export-project-done')).toContainText('projets-partages');
  await shot(page, 't9-export-resultat');
  // Le fichier est le fichier du projet : en-tête signé, corps en clair.
  const header = headerOf(target);
  expect(header.signature?.publicKey).toBeTruthy();
  expect(header.project.id).toBe(projectId);
  expect(readFileSync(target, 'utf8')).toContain('Carte 1');
  // Un fichier existant n'est jamais remplacé.
  const marker = readFileSync(target);
  await dialog.getByTestId('export-project-submit').click();
  await expect(dialog.getByTestId('export-project-error')).toContainText('Un fichier existe déjà à cet emplacement : rien n’a été remplacé. Choisissez un autre nom.');
  expect(readFileSync(target).equals(marker)).toBe(true);
  // Le focus revient à « Menu du tableau » ; le projet est identique, aucun événement.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(menu(page)).toBeFocused();
  expect(await history(page, projectId)).toBe(events);
  expect(JSON.stringify(await api(page, 'items.list', { projectId, includeDeleted: true }))).toBe(before);
  await app.close();
});

test('depuis la page Partage : pour tout projet, avertissement avant le clic, fichier fabriqué, au clavier seul', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await setupFree(s, 'Partageable', 2, false);
  await ensureTestVault(page);
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  await nav(page).getByRole('button', { name: 'Partage de projets', exact: true }).click();
  const section = page.getByTestId('export-project-section');
  await expect(section.getByRole('heading', { name: 'Exporter un projet dans un fichier' })).toBeVisible();
  // Aucun bouton avant d'avoir choisi un projet ; l'avertissement apparaît avec le projet.
  await expect(section.getByTestId('export-project-submit')).toHaveCount(0);
  await section.getByLabel('Projet à exporter').selectOption({ label: 'Partageable' });
  await expect(section.getByTestId('export-project-warning')).toContainText(WARNING);
  const target = join(out, 'Partageable.posprojet');
  await stubSave(app, target);
  // Clavier seul : Tab jusqu'au bouton, Entrée.
  await section.getByTestId('export-project-submit').focus();
  await page.keyboard.press('Enter');
  await expect(section.getByTestId('export-project-done')).toContainText(`Le projet « Partageable » est exporté : ${target}`);
  expect(headerOf(target).signature?.publicKey).toBeTruthy();
  await shot(page, 't9-export-partage');
  await app.close();
});

test('espace d’équipe : ni entrée dans le menu du tableau, ni bouton dans la page Partage, la phrase le dit ; aucun refus au Journal', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Equipe', 1, false);
  await api(page, 'access.enableTeam', { confirm: true });
  await page.reload();
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Equipe/ }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  const journal = await api<unknown[]>(page, 'history.list', { limit: 1000 });
  await menu(page).click();
  await expect(page.getByRole('menuitem', { name: 'Historique du projet' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Exporter le projet…' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await nav(page).getByRole('button', { name: 'Partage de projets', exact: true }).click();
  await expect(page.getByTestId('export-project-team')).toContainText('Dans un espace d’équipe, un projet ne s’exporte pas dans un fichier');
  await expect(page.getByTestId('export-project-submit')).toHaveCount(0);
  expect((await api<unknown[]>(page, 'history.list', { limit: 1000 })).length).toBe(journal.length);
  expect(projectId).toBeTruthy();
  await app.close();
});

test('projet prêté : l’entrée du menu n’est pas offerte et la page Partage dit pourquoi', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Prêté', 1, false);
  await ensureTestVault(page);
  const shared = join(s.root, 'partage');
  mkdirSync(shared);
  await api(page, 'documents.setFolder', { folderPath: shared });
  await api(page, 'projectfile.give', { projectId, plain: true, to: 'Marie', until: null });
  await page.reload();
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Prêté/ }).first().click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await menu(page).click();
  await expect(page.getByRole('menuitem', { name: 'Historique du projet' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Exporter le projet…' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await nav(page).getByRole('button', { name: 'Partage de projets', exact: true }).click();
  const section = page.getByTestId('export-project-section');
  await section.getByLabel('Projet à exporter').selectOption({ label: 'Prêté' });
  await expect(section.getByTestId('export-project-lent')).toContainText('Ce projet est prêté ou donné');
  await expect(section.getByTestId('export-project-submit')).toHaveCount(0);
  await app.close();
});

test('au clavier seul : ouvrir l’entrée du menu, exporter, fermer par Échap, le focus revient à « Menu du tableau »', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await setupFree(s, 'Clavier', 1, false);
  await ensureTestVault(page);
  const out = join(s.root, 'sorties');
  mkdirSync(out);
  const target = join(out, 'Clavier.posprojet');
  await stubSave(app, target);
  await menu(page).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Exporter le projet…' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Exporter le projet dans un fichier' });
  await expect(dialog.getByTestId('export-project-submit')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.getByTestId('export-project-done')).toBeVisible();
  expect(existsSync(target)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(menu(page)).toBeFocused();
  await app.close();
});
