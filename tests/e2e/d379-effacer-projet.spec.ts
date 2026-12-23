/**
 * D-379 (DATA-N07) dans l'application assemblée : un projet supprimé s'efface définitivement depuis « Projets », rubrique
 * « Supprimés » ; la fenêtre exige le nom tapé ; après l'effacement, la rubrique disparaît, le code redevient libre et le
 * Journal garde une ligne « Projet effacé définitivement » sans le nom du projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('projet supprimé effacé définitivement après avoir tapé son nom', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  const p = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Essai Zorglub', code: 'ZRG', methodKey: 'builtin.simple', fields: {} });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Action Zorglub' });
  await api(page, 'projects.delete', { id: p.id, rev: p.rev });

  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: 'Supprimés (1)' }).click();
  await page.getByRole('button', { name: 'Effacer définitivement Essai Zorglub' }).click();
  const dialog = page.getByTestId('purge-project-dialog');
  await expect(dialog).toContainText('ne peut pas être annulée');
  const confirm = page.getByRole('button', { name: 'Effacer définitivement', exact: true });
  await expect(confirm).toBeDisabled();
  await page.getByLabel('Pour confirmer, tapez le nom du projet').fill('Essai Zorglu');
  await expect(confirm).toBeDisabled();
  await page.getByLabel('Pour confirmer, tapez le nom du projet').fill('Essai Zorglub');
  await confirm.click();
  await expect(page.getByTestId('projects-notice')).toContainText('« Essai Zorglub » a été effacé définitivement.');
  await expect(page.getByRole('button', { name: /^Supprimés/ })).toHaveCount(0);
  // D-421 (SEC-N15) : l'encadré reste après le retour à « Actifs » (dernier projet supprimé effacé).
  await expect(page.locator('[data-erased-copies]')).toContainText('contiennent encore ce qui a été effacé : Project OS ne les modifie pas.');

  // Code libre, recherche vide.
  const again = await api<{ code: string }>(page, 'projects.create', { name: 'Nouveau', code: 'ZRG', methodKey: 'builtin.simple', fields: {} });
  expect(again.code).toBe('ZRG');
  expect((await api<{ total: number }>(page, 'search.run', { query: 'Zorglub', includeTrash: true })).total).toBe(0);

  await rubrique(page, 'Journal');
  const journal = page.locator('.history-audit-table');
  await expect(journal.locator('tr', { hasText: 'Projet effacé définitivement' })).toHaveCount(1);
  await expect(journal).not.toContainText('Zorglub');
  await app.close();
});
