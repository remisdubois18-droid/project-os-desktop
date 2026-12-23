/**
 * T5a — « Choisir des cartes » du tableau Kanban, à la souris réelle et au clavier (UC-16 partiel, UC-37, UC-42). Choisir plusieurs
 * cartes, puis déplacer, étiqueter, archiver ou copier d'un coup ; « Annuler » défait en une opération. Aucune étape ne change (D-66).
 * Les cases se **cliquent** puis on attend l'état (le compteur « N cartes choisies », le message, la carte) : jamais `check()` ni
 * `uncheck()`. Aucune date du jour dans les assertions. Chaque lancement appelle `applyHostedDisplay`. Essai écrit dans la même passe
 * que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

async function freeBoard(s: Sandbox, projectName: string, count: number) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Choix');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Choix'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'carte', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  await page.getByTestId('kanban-start-columns').click();
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  return { app, page, projectId };
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const choice = (page: Page, ref: string, title: string) => page.getByRole('checkbox', { name: `Choisir ${ref} : ${title}`, exact: true });
const count = (page: Page) => page.getByTestId('kanban-select-count');
const colId = async (page: Page, projectId: string, label: string) => (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns.find((c) => c.label === label)!.id;
const colRefs = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"] .kanban-card .ref`).allTextContents();
const enter = async (page: Page) => {
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Choisir des cartes' }).click();
  await expect(page.getByTestId('kanban-select-bar')).toBeVisible();
};

test('choisir trois cartes de deux colonnes, les déplacer, « Annuler » les remet à leur place ; l’étape ne change pas', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Choisir et déplacer', 5);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const items = await api<{ id: string; ref: string; state: string | null; rev: number }[]>(page, 'items.list', { projectId });
  const c4 = items.find((i) => i.ref === 'C-4')!;
  await api(page, 'board.placeCard', { itemId: c4.id, viewKey: 'kanban', columnId: doing });
  await expect.poll(() => colRefs(page, doing)).toEqual(['C-4']);
  const before = await api<{ ref: string; state: string | null; rev: number }[]>(page, 'items.list', { projectId });
  const heightBefore = (await card(page, 'C-1').boundingBox())!.height;
  const widths = () => page.locator('.view.kanban').evaluate((el) => ({ scroll: (el as unknown as { scrollWidth: number }).scrollWidth, client: (el as unknown as { clientWidth: number }).clientWidth }));
  const widthBefore = await widths();

  await enter(page);
  // Hors du mode comme dans le mode, la carte garde sa hauteur et le mode n'élargit pas le tableau : pas plus large qu'avant, et
  // aucun débordement s'il n'y en avait pas (fenêtre d'essai de 1280×813). Dans une fenêtre étroite (1008×663 sous Windows), trois
  // colonnes d'au moins 200 px et la tuile d'ajout débordent déjà avant le mode : ce débordement n'est pas le fait du mode.
  expect((await card(page, 'C-1').boundingBox())!.height).toBe(heightBefore);
  const widthIn = await widths();
  expect(widthIn.scroll).toBeLessThanOrEqual(widthBefore.scroll + 1);
  expect(widthIn.scroll <= widthIn.client + 1).toBe(widthBefore.scroll <= widthBefore.client + 1);
  await expect(count(page)).toHaveText('Aucune carte choisie');
  await expect(page.getByTestId('kanban-select-move')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('kanban-select-why')).toHaveText('Choisissez au moins une carte.');
  await shot(page, 't5-mode-choisir-vide');

  // Cliquer puis attendre l'état.
  await choice(page, 'C-1', 'Carte 1').click();
  await expect(count(page)).toHaveText('1 carte choisie');
  await choice(page, 'C-3', 'Carte 3').click();
  await choice(page, 'C-4', 'Carte 4').click();
  await expect(count(page)).toHaveText('3 cartes choisies');
  await expect(choice(page, 'C-4', 'Carte 4')).toBeChecked();
  expect((await card(page, 'C-1').boundingBox())!.height).toBe(heightBefore);
  await shot(page, 't5-mode-choisir-trois');

  const fini = await colId(page, projectId, 'Terminé').catch(() => colId(page, projectId, 'Fait'));
  await page.getByTestId('kanban-select-move').click();
  const dialog = page.getByRole('dialog', { name: 'Déplacer les cartes choisies' });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('move-all-to').selectOption(fini);
  await shot(page, 't5-deplacer-vers');
  await dialog.getByTestId('select-move-confirm').click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => colRefs(page, fini)).toEqual(['C-1', 'C-3', 'C-4']);
  await expect(page.getByTestId('kanban-select-undo-bar')).toContainText('3 cartes déplacées');
  await expect(count(page)).toHaveText('Aucune carte choisie');
  await expect(page.getByTestId('kanban-select-done')).toBeFocused();
  // Aucune étape ne change, aucune révision.
  const after = await api<{ ref: string; state: string | null; rev: number }[]>(page, 'items.list', { projectId });
  expect(after.map(({ ref, state, rev }) => ({ ref, state, rev }))).toEqual(before.map(({ ref, state, rev }) => ({ ref, state, rev })));

  await page.getByTestId('kanban-select-undo').click();
  await expect.poll(() => colRefs(page, todo)).toEqual(['C-1', 'C-2', 'C-3', 'C-5']);
  await expect.poll(() => colRefs(page, doing)).toEqual(['C-4']);
  await expect(page.getByTestId('kanban-select-undo-bar')).toHaveCount(0);
  await app.close();
});

test('étiqueter (poser puis enlever), archiver (le panneau les liste, « Annuler » les restaure), clavier : Espace coche, Échap quitte le mode', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Étiqueter et archiver', 4);
  const lab = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  await expect(page.locator('.kanban-card')).toHaveCount(4);
  await enter(page);
  await choice(page, 'C-1', 'Carte 1').click();
  await choice(page, 'C-2', 'Carte 2').click();
  await expect(count(page)).toHaveText('2 cartes choisies');

  // Étiqueter : poser.
  await page.getByTestId('kanban-select-label').click();
  let dialog = page.getByRole('dialog', { name: 'Étiqueter les cartes choisies' });
  await dialog.getByTestId('select-label-choice').selectOption(lab);
  await shot(page, 't5-etiqueter');
  await dialog.getByTestId('select-label-pose').click();
  await expect(dialog).toBeHidden();
  await expect(card(page, 'C-1')).toContainText('Urgent');
  await expect(card(page, 'C-2')).toContainText('Urgent');
  await expect(page.getByTestId('kanban-select-undo-bar')).toContainText('posée sur 2 cartes');
  await page.getByTestId('kanban-select-undo').click();
  await expect(card(page, 'C-1')).not.toContainText('Urgent');
  await expect(card(page, 'C-2')).not.toContainText('Urgent');

  // Poser de nouveau, puis enlever.
  await choice(page, 'C-1', 'Carte 1').click();
  await expect(count(page)).toHaveText('1 carte choisie');
  await page.getByTestId('kanban-select-label').click();
  dialog = page.getByRole('dialog', { name: 'Étiqueter la carte choisie' });
  await dialog.getByTestId('select-label-pose').click();
  await expect(card(page, 'C-1')).toContainText('Urgent');
  await choice(page, 'C-1', 'Carte 1').click();
  await page.getByTestId('kanban-select-label').click();
  await page.getByRole('dialog', { name: 'Étiqueter la carte choisie' }).getByTestId('select-label-remove').click();
  await expect(card(page, 'C-1')).not.toContainText('Urgent');

  // Archiver : les cartes quittent le tableau, le panneau les liste, « Annuler » les restaure.
  await choice(page, 'C-3', 'Carte 3').click();
  await choice(page, 'C-4', 'Carte 4').click();
  await page.getByTestId('kanban-select-archive').click();
  await expect(card(page, 'C-3')).toHaveCount(0);
  await expect(card(page, 'C-4')).toHaveCount(0);
  await expect(page.getByTestId('kanban-select-undo-bar')).toContainText('2 cartes archivées');
  await expect(page.getByTestId('kanban-select-done')).toBeFocused();
  expect((await api<{ cards: unknown[] }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).cards).toHaveLength(2);
  await page.getByTestId('kanban-select-undo').click();
  await expect(card(page, 'C-3')).toHaveCount(1);
  await expect(card(page, 'C-4')).toHaveCount(1);

  // Clavier : Espace coche une case, Échap quitte le mode et le focus revient à « Menu du tableau ».
  await choice(page, 'C-2', 'Carte 2').focus();
  await page.keyboard.press('Space');
  await expect(count(page)).toHaveText('1 carte choisie');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('kanban-select-bar')).toHaveCount(0);
  await expect(page.getByTestId('kanban-board-menu')).toBeFocused();
  await expect(page.locator('.kanban-card-choice')).toHaveCount(0);
  await app.close();
});

test('« Choisir toutes les cartes de cette colonne » ; une carte qui quitte l’affichage sort du choix ; copier plusieurs cartes ; autre tableau sans état', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Colonne et copie', 4);
  const todo = await colId(page, projectId, 'À faire');
  await enter(page);
  await page.locator(`.kanban-col[data-column-id="${todo}"]`).getByTestId('kanban-col-menu').click();
  await page.getByRole('menuitem', { name: 'Choisir toutes les cartes de cette colonne' }).click();
  await expect(count(page)).toHaveText('4 cartes choisies');
  // Une carte archivée ailleurs sort du choix, une phrase le dit.
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [items.find((i) => i.ref === 'C-2')!.id] });
  await expect(count(page)).toHaveText('3 cartes choisies');
  await expect(page.getByTestId('kanban-live')).toContainText('1 carte n’est plus affichée : elle n’est plus choisie.');
  // Copier : trois cartes, une par une, chacune sous son original.
  await page.getByTestId('kanban-select-copy').click();
  await expect(page.getByTestId('kanban-live')).toContainText('3 cartes copiées sur 3.');
  await expect(page.locator('.kanban-card')).toHaveCount(6);
  await expect(page.getByTestId('kanban-select-done')).toBeFocused();
  const refs = await colRefs(page, todo);
  expect(refs).toHaveLength(6);
  expect(refs.indexOf('C-5')).toBe(refs.indexOf('C-1') + 1);
  expect(refs.indexOf('C-6')).toBe(refs.indexOf('C-3') + 1);
  expect(refs.indexOf('C-7')).toBe(refs.indexOf('C-4') + 1);
  const copyItems = await api<{ title: string; state: string | null }[]>(page, 'items.list', { projectId });
  expect(copyItems.filter((i) => i.title === 'Carte 1')).toHaveLength(2);
  await shot(page, 't5-copie-plusieurs');
  await app.close();
});
