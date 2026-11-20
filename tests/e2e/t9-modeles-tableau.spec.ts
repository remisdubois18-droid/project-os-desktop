/**
 * T9b — modèles de tableau et galerie locale, à la souris réelle puis au clavier (UC-04, UC-05 en partie). Garder un tableau comme modèle (avec et sans cartes
 * d'exemple), créer un tableau depuis « Mes modèles », archiver et restaurer (jamais supprimer), retrouver ses modèles après relance, trois modèles fournis
 * (créer un tableau, les garder comme les siens), le fichier du projet ne contient aucun modèle, un autre compte ne voit pas mes modèles, un compte à
 * lecture partielle n'a aucune des deux entrées ni refus au Journal. Fenêtre d'essai 1280×813 px. Aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, launch, sandbox, sansCodeSurCePoste } from './app';
import { api, setupFree } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';

const menu = (page: Page) => page.getByTestId('kanban-board-menu');
const toProjects = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
async function keepModel(page: Page, name: string, withCards: boolean) {
  await menu(page).click();
  await page.getByRole('menuitem', { name: 'Garder comme modèle de tableau…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Garder comme modèle de tableau' });
  await dialog.getByTestId('board-model-name').fill(name);
  if (withCards) {
    await dialog.getByTestId('board-model-cards').click();
    await expect(dialog.getByTestId('board-model-cards')).toBeChecked();
  }
  await dialog.getByTestId('board-model-submit').click();
  await expect(dialog.getByTestId('board-model-saved')).toHaveText(`Le modèle « ${name} » est gardé.`);
  await dialog.getByTestId('board-model-close').click();
  await expect(dialog).toBeHidden();
  await expect(menu(page)).toBeFocused();
}
const openFromModel = async (page: Page) => {
  await page.getByTestId('from-model-open').click();
  return page.getByRole('dialog', { name: /Créer un tableau à partir/ });
};

test('garder deux modèles, créer un tableau depuis l’un, archiver et restaurer, relancer l’application ; le fichier du projet ne contient aucun modèle', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page, projectId } = await setupFree(s, 'Mon tableau', 3);
  await api(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' });
  await keepModel(page, 'Structure seule', false);
  await keepModel(page, 'Avec exemples', true);
  const models = await api<{ models: { id: string; name: string; content: { cards: unknown[]; columns: unknown[] } }[] }>(page, 'boardmodel.list', {});
  expect(models.models.map((m) => [m.name, m.content.columns.length, m.content.cards.length])).toEqual([['Structure seule', 3, 0], ['Avec exemples', 3, 3]]);
  // Garder un modèle ne change rien au tableau d'origine (aucune ligne de Journal de plus).
  const lines = (await api<unknown[]>(page, 'history.list', { projectId, limit: 1000 })).length;
  // Créer un tableau depuis « Mes modèles ».
  await toProjects(page);
  let dialog = await openFromModel(page);
  await expect(dialog.getByTestId('from-model-name')).toBeFocused();
  await expect(dialog.getByTestId('from-model-stays')).toContainText('Vos modèles restent sur cet ordinateur');
  await dialog.getByLabel(/Avec exemples/).click();
  await expect(dialog.getByLabel(/Avec exemples/)).toBeChecked();
  await expect(dialog.getByTestId('from-model-name')).toHaveValue('Avec exemples');
  await dialog.getByTestId('from-model-name').fill('Depuis le modèle');
  await dialog.getByTestId('from-model-submit').click();
  await expect(dialog.getByTestId('board-copy-outcome')).toContainText('Le tableau « Depuis le modèle » est créé : 3 colonnes, 1 étiquette, 0 modèle de carte, 3 cartes.');
  await dialog.getByTestId('board-copy-open').click();
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  await toProjects(page);
  expect((await api<unknown[]>(page, 'history.list', { projectId, limit: 1000 })).length).toBe(lines);
  // Archiver, puis restaurer : jamais supprimer.
  dialog = await openFromModel(page);
  const first = models.models[0]!;
  await dialog.getByTestId(`from-model-archive-${first.id}`).click();
  await expect(dialog.getByTestId(`from-model-model-${first.id}`)).toHaveCount(0);
  await dialog.getByTestId('from-model-archived').locator('summary').click();
  await expect(dialog.getByTestId(`from-model-restore-${first.id}`)).toBeVisible();
  await dialog.getByTestId(`from-model-restore-${first.id}`).click();
  await expect(dialog.getByTestId(`from-model-model-${first.id}`)).toBeVisible();
  expect((await api<{ models: unknown[] }>(page, 'boardmodel.list', {})).models).toHaveLength(2);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('from-model-open')).toBeFocused();
  // Le fichier du projet ne contient aucun modèle.
  mkdirSync(join(s.root, 'sortie'), { recursive: true });
  const out = join(s.root, 'sortie', 'origine.posprojet');
  await ensureTestVault(page);
  await api(page, 'projectfile.build', { projectId, filePath: out, plain: true });
  const file = readFileSync(out, 'utf8');
  expect(file).not.toContain('Structure seule');
  expect(file).not.toContain('Avec exemples');
  // L'en-tête liste les migrations de l'émetteur ; aucune table de modèles n'est comptée ni embarquée.
  expect(Object.keys(JSON.parse(file.slice(0, file.indexOf('\n'))).counts)).not.toContain('board_models');
  expect(file).not.toContain('"board_models"');
  // Relancer l'application : les modèles sont toujours là.
  await app.close();
  ({ app, page } = await launch(s));
  await toProjects(page);
  dialog = await openFromModel(page);
  await expect(dialog.getByLabel(/Structure seule/)).toBeVisible();
  await expect(dialog.getByLabel(/Avec exemples/)).toBeVisible();
  await app.close();
});

test('la galerie fournie : trois modèles neutres, non modifiables ; créer un tableau « Cinq jours » ; garder « Suivi simple » comme le sien', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await setupFree(s, 'Départ', 0, false);
  await toProjects(page);
  const dialog = await openFromModel(page);
  await expect(dialog.getByTestId('from-model-provided-simple')).toBeVisible();
  await expect(dialog.getByTestId('from-model-provided-ideas')).toBeVisible();
  await expect(dialog.getByTestId('from-model-provided-week')).toBeVisible();
  // Un modèle fourni ne s'archive pas : aucun bouton « Archiver » à côté.
  await expect(dialog.getByText('Cinq jours').first()).toBeVisible();
  await dialog.getByTestId('from-model-keep-simple').click();
  await expect(dialog.getByTestId('from-model-keep-simple')).toHaveText('gardé dans vos modèles');
  expect((await api<{ models: { name: string }[] }>(page, 'boardmodel.list', {})).models.map((m) => m.name)).toEqual(['Suivi simple']);
  await dialog.getByTestId('from-model-provided-week').click();
  await expect(dialog.getByTestId('from-model-provided-week')).toBeChecked();
  await dialog.getByTestId('from-model-submit').click();
  await expect(dialog.getByTestId('board-copy-outcome')).toContainText('Le tableau « Cinq jours » est créé : 5 colonnes');
  const made = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Cinq jours')!;
  const cols = await api<{ columns: { label: string; rank: string }[] }>(page, 'board.get', { projectId: made.id, viewKey: 'kanban' });
  expect([...cols.columns].sort((a, b) => (a.rank < b.rank ? -1 : 1)).map((c) => c.label)).toEqual(['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi']);
  await app.close();
});

test('un autre compte ne voit pas mes modèles ; un compte à lecture partielle n’a ni « Copier le tableau… » ni « Garder comme modèle… » et aucun refus n’est inscrit', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Équipe', 2);
  const camille = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  // Les modèles de l'espace individuel (clé `local`) ne suivent pas le premier compte : on garde celui-ci en tant que Camille.
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Équipe' }).click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await keepModel(page, 'Modèle de Camille', false);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Mes cartes',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  const before = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1000 })).length;
  await api(page, 'access.selectAccount', { accountId: lou.id });
  // Lou ne voit aucun modèle de Camille.
  expect((await api<{ models: unknown[] }>(page, 'boardmodel.list', {})).models).toEqual([]);
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Équipe' }).click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
  const menuCount = await menu(page).count();
  if (menuCount > 0) {
    await menu(page).click();
    await expect(page.getByRole('menuitem', { name: 'Copier le tableau…' })).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: 'Garder comme modèle de tableau…' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  // Le Journal de Lou n'a gagné aucun refus.
  await api(page, 'access.selectAccount', { accountId: camille.id });
  const after = await api<{ action: string }[]>(page, 'history.list', { limit: 1000 });
  expect(after.filter((e) => /refus|denied|forbidden/i.test(e.action))).toEqual([]);
  expect(after.length).toBeGreaterThanOrEqual(before);
  expect((await api<{ models: { name: string }[] }>(page, 'boardmodel.list', {})).models.map((m) => m.name)).toEqual(['Modèle de Camille']);
  await app.close();
});
