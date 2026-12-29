/** D-1030 : un commentaire commencé survit à un arrêt brutal ; il se reprend dans la fiche et ne se publie que sur un geste. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { arretBrutal, launch, sandbox, shot } from './app';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const TEXTE = 'Relancer le fournisseur avant jeudi';

test('arrêt brutal : le commentaire commencé se retrouve, se reprend et se publie', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const first = await launch(s);
  await first.page.getByLabel('Nom de l’Espace de travail').fill('Espace seul');
  await first.page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace seul'));
  await first.page.getByLabel('Votre nom').fill('Camille');
  await first.page.locator('#ws-password').fill('essai-chiffrement');
  await first.page.locator('#ws-password2').fill('essai-chiffrement');
  await first.page.locator('#ws-remember').check();
  await first.page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(first.page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const project = await api<{ id: string }>(first.page, 'projects.create', { name: 'Portail', methodKey: 'builtin.simple' });
  const task = await api<{ id: string }>(first.page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Commander les bornes' });
  await api(first.page, 'comment.add', { itemId: task.id, text: 'Devis reçu' });
  const searchButton = (p: Page) => p.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Rechercher ou demander', exact: true });
  await searchButton(first.page).click();
  const search = first.page.getByRole('dialog', { name: 'Rechercher ou demander' });
  await search.getByRole('combobox', { name: 'Rechercher ou demander' }).fill('Devis');
  await search.getByRole('group', { name: 'Commentaires' }).getByRole('option').click();
  await first.page.getByTestId('comments-block').getByLabel('Votre commentaire').fill(TEXTE);
  await expect.poll(async () => (await api<unknown[]>(first.page, 'ui.waitingDrafts', { of: { kind: 'comment', subjectId: task.id } })).length, { timeout: 20_000 }).toBe(1);
  await arretBrutal(first.app);

  const { app, page } = await launch(s);
  const notice = page.locator('[data-interrupted-draft]');
  await expect(notice).toContainText('un commentaire sur');
  await expect(notice).toContainText('Commander les bornes');
  await shot(page, 'd1030-commentaire-annonce');
  await notice.getByRole('button', { name: 'Ouvrir la fiche' }).click();
  const block = page.getByTestId('comments-block');
  await expect(block.locator('[data-waiting-draft]')).toContainText('Il n’est pas publié');
  await shot(page, 'd1030-commentaire-attend');
  await block.getByRole('button', { name: 'Reprendre ce commentaire' }).click();
  await expect(block.getByLabel('Votre commentaire')).toHaveValue(TEXTE);
  await expect(block.locator('[data-waiting-draft]')).toHaveCount(0);
  await expect(block.locator('[data-comment-id]')).toHaveCount(1);
  await block.getByRole('button', { name: 'Publier', exact: true }).click();
  await expect(block.locator('[data-comment-id]').last()).toContainText(TEXTE);
  await expect.poll(async () => (await api<unknown[]>(page, 'ui.waitingDrafts', {})).length).toBe(0);
  await app.close();
});
