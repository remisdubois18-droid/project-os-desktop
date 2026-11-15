/**
 * T5b — modèles de carte, à la souris réelle et au clavier (UC-16 partiel, UC-37, UC-42) : enregistrer depuis une fiche, lire la liste,
 * créer une carte depuis un modèle (menu de la colonne), archiver et restaurer un modèle, étiquette retirée entre l'enregistrement et
 * l'usage, compte à lecture partielle sans entrée. Les boutons se **cliquent** puis on attend l'état (jamais `check()` ni `uncheck()`).
 * Aucune date du jour. Essai écrit dans la même passe que le code (écart à « essais d'abord », dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { sandbox, sansCodeSurCePoste, shot } from './app';
import { api, boardMenuButton, chooseBoardEntry, chooseColumnEntry, column, columnMenuButton, setupBoard } from './helpers/tl2-menus';

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);

/** Le premier projet « Méthode simple » : une carte avec étiquette et liste à cocher, ouverte dans sa fiche. */
async function withSourceCard(s: ReturnType<typeof sandbox>, name: string) {
  const ctx = await setupBoard(s, name, 2);
  const { page, projectId } = ctx;
  const label = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  const items = await api<{ id: string; ref: string; title: string }[]>(page, 'items.list', { projectId });
  const source = items.find((i) => i.title === 'Carte 1')!;
  await api(page, 'label.attach', { itemId: source.id, labelId: label });
  for (const text of ['Première case', 'Seconde case']) await api(page, 'checklist.add', { itemId: source.id, text });
  return { ...ctx, label, source };
}

test('enregistrer comme modèle depuis une fiche, puis la liste « Modèles de carte… », archiver et restaurer, au clavier', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId, source } = await withSourceCard(s, 'Modèles');
  await card(page, source.ref).locator('.kanban-card-open').click();
  const section = page.getByTestId('card-reuse');
  await expect(section).toBeVisible();
  await shot(page, 't5-fiche-reutiliser');
  await section.getByTestId('card-reuse-save').click();
  await expect(page.getByTestId('save-template-dialog')).toBeVisible();
  await expect(page.getByLabel('Nom du modèle (titre de la future carte)')).toHaveValue('Carte 1');
  await shot(page, 't5-enregistrer-modele');
  await page.getByLabel('Nom du modèle (titre de la future carte)').fill('Modèle de réunion');
  await page.getByTestId('save-template-confirm').click();
  await expect(page.getByTestId('card-reuse-save-status')).toHaveText('Modèle de carte enregistré.');
  await expect(section.getByTestId('card-reuse-save')).toBeFocused();
  const saved = await api<{ templates: { title: string; labelNames: string[]; entries: string[]; usable: boolean }[] }>(page, 'board.getTemplates', { projectId });
  expect(saved.templates).toHaveLength(1);
  expect(saved.templates[0]).toMatchObject({ title: 'Modèle de réunion', labelNames: ['Urgent'], entries: ['Première case', 'Seconde case'], usable: true });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('card-reuse')).toHaveCount(0);

  // La liste : au clavier, « Modèles de carte… » du menu du tableau.
  await boardMenuButton(page).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Modèles de carte…' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByTestId('templates-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('template-row')).toHaveCount(1);
  await expect(dialog).toContainText('Modèle de réunion');
  await expect(dialog.getByTestId('templates-empty')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Archiver le modèle de carte « Modèle de réunion »' }).click();
  await expect(dialog.getByTestId('templates-status')).toHaveText('Modèle de carte « Modèle de réunion » archivé.');
  await expect(dialog.getByTestId('templates-archived').getByTestId('template-row')).toHaveCount(1);
  await shot(page, 't5-modeles-liste');
  await expect(dialog.getByTestId('templates-empty')).toBeVisible();
  // Archivé : le modèle n'est plus proposé pour créer une carte.
  await page.getByTestId('templates-close').click();
  await expect(dialog).toHaveCount(0);
  await expect(boardMenuButton(page)).toBeFocused();
  await columnMenuButton(page, (await page.locator('.kanban-col .kanban-col-header > span:first-child').allTextContents())[0]!).click();
  await expect(page.getByRole('menuitem', { name: 'Ajouter une carte depuis un modèle…' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Restaurer.
  await chooseBoardEntry(page, 'Modèles de carte…');
  await dialog.getByRole('button', { name: 'Restaurer le modèle de carte « Modèle de réunion »' }).click();
  await expect(dialog.getByTestId('templates-status')).toHaveText('Modèle de carte « Modèle de réunion » restauré.');
  await expect(dialog.getByTestId('templates-empty')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await app.close();
});

test('créer une carte depuis un modèle : titre prérempli et modifiable, champs et cases repris, étiquette retrouvée par son nom, carte en bas de la colonne ; étiquette retirée : non posée et nommée', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId, source, label } = await withSourceCard(s, 'Depuis un modèle');
  const headers = await page.locator('.kanban-col .kanban-col-header > span:first-child').allTextContents();
  const target = headers[1]!;
  await api(page, 'board.saveTemplate', { projectId, typeKey: 'action', title: 'Compte rendu', fields: {}, labelNames: ['Urgent'], entries: ['Première case', 'Seconde case'] });
  await expect(column(page, target)).toBeVisible();
  await columnMenuButton(page, target).click();
  await page.getByRole('menuitem', { name: 'Ajouter une carte depuis un modèle…' }).click();
  const dialog = page.getByTestId('from-template-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('from-template-choice')).toBeFocused();
  await expect(page.getByTestId('from-template-title')).toHaveValue('Compte rendu');
  await shot(page, 't5-depuis-un-modele');
  await page.getByTestId('from-template-title').fill('Compte rendu de mardi');
  await page.getByTestId('from-template-create').click();
  const result = page.getByTestId('from-template-result');
  await expect(result).toContainText('Carte créée :');
  await expect(result).toBeFocused();
  const created = (await api<{ id: string; title: string; ref: string; state: string }[]>(page, 'items.list', { projectId })).find((i) => i.title === 'Compte rendu de mardi')!;
  expect(created).toBeDefined();
  const lists = await api<{ entries: { text: string; done: boolean }[] }>(page, 'checklist.list', { itemId: created.id });
  expect(lists.entries.map((e) => [e.text, e.done])).toEqual([['Première case', false], ['Seconde case', false]]);
  const assigned = (await api<{ assignments: { itemId: string; labelId: string }[] }>(page, 'label.get', { projectId })).assignments.filter((a) => a.itemId === created.id);
  expect(assigned.map((a) => a.labelId)).toEqual([label]);
  await page.getByTestId('from-template-close').click();
  await expect(dialog).toHaveCount(0);
  // Le focus revient à un contrôle visible de la colonne (le bouton « Menu » de la colonne), jamais à la page.
  await expect(columnMenuButton(page, target)).toBeFocused();
  const refs = await column(page, target).locator('.kanban-card .ref').allTextContents();
  expect(refs.at(-1)).toBe(created.ref);
  // Étiquette retirée entre l'enregistrement et l'usage : la carte est créée, l'étiquette n'est pas posée, la phrase la nomme entière.
  await api(page, 'label.remove', { projectId, id: label });
  await chooseColumnEntry(page, target, 'Ajouter une carte depuis un modèle…');
  await page.getByTestId('from-template-create').click();
  await expect(page.getByTestId('from-template-result')).toContainText('Cette étiquette n’existe plus et n’a pas été posée : « Urgent ».');
  await page.getByTestId('from-template-close').click();
  void source;
  await app.close();
});

test('un compte sans droit d’enregistrer ne voit pas « Garder comme modèle de carte » ; un compte à lecture partielle n’a ni « Modèles de carte… » ni « Ajouter une carte depuis un modèle… », sans appel refusé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await withSourceCard(s, 'Droits des modèles');
  await api(page, 'board.saveTemplate', { projectId, typeKey: 'action', title: 'Secret du modèle', fields: {}, labelNames: [], entries: [] });
  const items = await api<{ id: string; title: string }[]>(page, 'items.list', { projectId });
  const visible = items.find((i) => i.title === 'Carte 2')!;
  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Une carte',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  const before = await api<{ entityKind: string }[]>(page, 'history.list', { limit: 1000 });
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Droits des modèles' }).click();
  await expect(page.getByRole('tablist', { name: 'Rubriques du projet' })).toBeVisible();
  await page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
  // Aucune entrée de modèles dans le menu du tableau, ni dans celui d'une colonne ; le texte du modèle n'est nulle part.
  if ((await boardMenuButton(page).count()) > 0) {
    await boardMenuButton(page).click();
    await expect(page.getByRole('menuitem', { name: 'Modèles de carte…' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await expect(page.getByTestId('card-reuse-save')).toHaveCount(0);
  await expect(page.getByText('Secret du modèle')).toHaveCount(0);
  await expect(page.getByText('Ajouter une carte depuis un modèle…')).toHaveCount(0);
  // Le droit se lit sans appel refusé : l'aperçu des droits ne le donne pas, et le Journal n'a aucune ligne de refus de plus.
  const rights = await api<{ capabilities: { method: string; decision: string }[] }>(page, 'access.myPermissions', { projectId });
  for (const m of ['board.getTemplates', 'board.saveTemplate']) expect(['granted', 'always'], m).not.toContain(rights.capabilities.find((c) => c.method === m)?.decision);
  await api(page, 'access.selectAccount', { accountId: owner.id });
  const after = await api<{ entityKind: string }[]>(page, 'history.list', { limit: 1000 });
  const denials = (h: { entityKind: string }[]) => h.filter((e) => e.entityKind === 'access_denial').length;
  expect(denials(after)).toBe(denials(before));
  void visible;
  await app.close();
});
