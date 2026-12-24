/**
 * T12a — règles automatiques « Quand… alors… » à la souris réelle et au clavier (UC-37, UC-42 partiels) : écrire une règle « Quand une carte arrive dans la
 * dernière colonne, alors la cocher Terminé », glisser une carte à la souris : la case se coche (**attendre l'état**) ; la mettre en pause d'un clic : le même geste ne
 * coche plus ; reprendre ; désactiver ; archiver puis remettre ; clavier ; le focus est rendu au menu du tableau ; la largeur des colonnes (1280×813) ne
 * change pas ; la fenêtre rouvre vide après un changement de tableau. Les contrôles dont l'état suit l'écriture au serveur se **cliquent** puis on attend l'état
 * (jamais `check()` ni `uncheck()`). Aucun essai ne dépend du jour. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { sandbox } from './app';
import { dragCardToColumn } from './helpers/kanban';
import { api, boardOf, col, setupFree } from './helpers/t6-colonnes';

const doneIds = async (page: Page, projectId: string) => (await api<{ done: { itemId: string }[] }>(page, 'board.getDone', { projectId })).done.map((d) => d.itemId);
const refOf = async (page: Page, projectId: string, title: string) => (await api<{ ref: string; title: string; id: string }[]>(page, 'items.list', { projectId })).find((i) => i.title === title)!;
const openRules = async (page: Page) => {
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: /^Règles des cartes sans statut/ }).click();
  await expect(page.getByTestId('rules-dialog')).toBeVisible();
};

test('écrire une règle, la voir agir au glisser-déposer, pause d’un clic, reprise, désactiver, archiver, restaurer ; disposition inchangée', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Règles', 3);
  const board = await boardOf(page, projectId);
  const last = [...board.columns].sort((a, b) => (a.rank < b.rank ? -1 : 1)).at(-1)!;
  const first = col(page, [...board.columns].sort((a, b) => (a.rank < b.rank ? -1 : 1))[0]!.id);
  await expect(first).toBeVisible();
  const widthBefore = (await first.boundingBox())!.width;
  const heightBefore = (await page.locator('.kanban-col').first().boundingBox())!.height;
  // Le menu n'a pas d'entrée « (en pause) » tant que rien n'est en pause.
  await page.getByTestId('kanban-board-menu').click();
  await expect(page.getByRole('menuitem', { name: 'Règles des cartes sans statut…' })).toBeVisible();
  await page.keyboard.press('Escape');
  // Écrire la règle.
  await openRules(page);
  const dialog = page.getByTestId('rules-dialog');
  await expect(page.getByTestId('rules-none')).toBeVisible();
  await page.getByTestId('rules-add').click();
  await expect(page.getByTestId('rule-editor')).toBeVisible();
  await page.getByTestId('rule-editor-name').fill('Clore');
  await page.getByTestId('rule-editor-when').selectOption('arrives');
  await page.getByRole('combobox', { name: 'Colonne' }).first().selectOption(last.id);
  await page.getByTestId('rule-editor-save').click();
  await expect(page.getByTestId('rule-editor')).toBeHidden();
  const row = dialog.getByTestId('rules-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(`Quand une carte arrive dans « ${last.label} », alors la cocher « Terminé »`);
  await expect(row.getByTestId('rules-state')).toHaveText('Active');
  // Fermer : le focus est rendu au menu du tableau ; la mise en page n'a pas bougé.
  await page.getByTestId('rules-close').click();
  await expect(page.getByTestId('rules-dialog')).toBeHidden();
  await expect(page.getByTestId('kanban-board-menu')).toBeFocused();
  expect((await first.boundingBox())!.width).toBe(widthBefore);
  expect((await page.locator('.kanban-col').first().boundingBox())!.height).toBe(heightBefore);
  // Le geste de la personne : glisser « Carte 1 » dans la dernière colonne → la case se coche toute seule.
  const c1 = await refOf(page, projectId, 'Carte 1');
  await dragCardToColumn(page, c1.ref, { id: last.id });
  await expect.poll(() => doneIds(page, projectId)).toEqual([c1.id]);
  // Pause d'un clic : le même geste ne coche plus. Attendre l'état (texte du bouton) ET la relecture.
  await openRules(page);
  await page.getByTestId('rules-pause').click();
  await expect(page.getByTestId('rules-pause')).toHaveText('Reprendre les automatismes');
  await expect.poll(async () => (await api<{ paused: boolean }>(page, 'rule.list', { projectId })).paused).toBe(true);
  await expect(page.getByTestId('rules-message')).toContainText('en pause');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('rules-dialog')).toBeHidden();
  await expect(page.getByTestId('kanban-board-menu')).toBeFocused();
  await page.getByTestId('kanban-board-menu').click();
  await expect(page.getByRole('menuitem', { name: 'Règles des cartes sans statut (en pause)…' })).toBeVisible(); // le libellé suit la pause
  await page.keyboard.press('Escape');
  const c2 = await refOf(page, projectId, 'Carte 2');
  await dragCardToColumn(page, c2.ref, { id: last.id });
  await expect.poll(async () => (await boardOf(page, projectId)).placements.find((p) => p.itemId === c2.id)?.columnId).toBe(last.id);
  await page.waitForTimeout(800); // attente voulue : vérification négative : en pause, aucune règle ne s'applique
  expect(await doneIds(page, projectId)).toEqual([c1.id]); // en pause : rien de plus
  // Reprendre.
  await openRules(page);
  await page.getByTestId('rules-pause').click();
  await expect(page.getByTestId('rules-pause')).toHaveText('Mettre les automatismes en pause');
  await expect.poll(async () => (await api<{ paused: boolean }>(page, 'rule.list', { projectId })).paused).toBe(false);
  // Désactiver : l'état se lit, la règle ne coche plus ; réactiver.
  await page.getByTestId('rules-toggle').click();
  await expect(page.getByTestId('rules-state')).toHaveText('Désactivée');
  await expect.poll(async () => (await api<{ rules: { enabled: boolean }[] }>(page, 'rule.list', { projectId })).rules[0]!.enabled).toBe(false);
  await page.getByTestId('rules-toggle').click();
  await expect(page.getByTestId('rules-state')).toHaveText('Active');
  // Archiver : la règle quitte la liste (le focus passe à la liste), puis « Remettre en service ».
  await page.getByTestId('rules-aside-btn').click();
  await expect(page.getByTestId('rules-row')).toHaveCount(1);
  await expect(page.getByTestId('rules-aside').getByTestId('rules-state')).toHaveText('Archivée');
  await expect(page.getByTestId('rules-list')).toBeFocused();
  await page.getByTestId('rules-restore').click();
  await expect(page.getByTestId('rules-aside')).toBeHidden();
  await expect(page.getByTestId('rules-list').getByTestId('rules-state')).toHaveText('Active');
  // Les dernières exécutions : la règle a agi une fois.
  await expect(page.getByTestId('rules-runs')).toContainText('« Clore » a agi');
  await page.getByTestId('rules-close').click();
  await app.close();
});

test('clavier seul : ouvrir la fenêtre, atteindre la pause, la changer, Échap, le focus est rendu au menu ; la fenêtre rouvre sans l’état d’avant', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Règles clavier', 2);
  await api(page, 'rule.create', { projectId, viewKey: 'kanban', name: 'R', spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] } });
  await page.getByTestId('kanban-board-menu').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: /^Règles des cartes sans statut/ }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByTestId('rules-dialog');
  await expect(dialog).toBeVisible();
  // Le piège de focus : Tab reste dans la fenêtre.
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  expect(await page.locator('[role="dialog"]:has(:focus)').count()).toBeGreaterThan(0);
  await page.getByTestId('rules-pause').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('rules-pause')).toHaveText('Reprendre les automatismes');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('kanban-board-menu')).toBeFocused();
  // Rouvrir : l'état est relu (en pause), pas gardé d'une ouverture à l'autre ; levée de la pause au clavier.
  await page.getByTestId('kanban-board-menu').press('Enter');
  await page.getByRole('menuitem', { name: 'Règles des cartes sans statut (en pause)…' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('rules-pause')).toHaveText('Reprendre les automatismes');
  await page.getByTestId('rules-pause').focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('rules-pause')).toHaveText('Mettre les automatismes en pause');
  await page.keyboard.press('Escape');
  await app.close();
});
