/**
 * EC-14 (lot R1 du chantier R) : une dépendance créée dans un projet vers un élément d'un autre projet apparaît aussi
 * dans l'historique du projet amont (ligne « Dépendance entrante », lecture seule), puis sa suppression. UC-21.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('dépendance entre projets visible dans l’historique du projet amont, création puis suppression', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace amont');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace amont'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  const amont = await api<{ id: string }>(page, 'projects.create', { name: 'Infrastructure', methodKey: 'builtin.simple' });
  const aval = await api<{ id: string }>(page, 'projects.create', { name: 'Messagerie', methodKey: 'builtin.simple' });
  const serveurs = await api<{ id: string }>(page, 'items.create', { projectId: amont.id, typeKey: 'action', title: 'Installer les serveurs' });
  const bascule = await api<{ id: string }>(page, 'items.create', { projectId: aval.id, typeKey: 'action', title: 'Basculer la messagerie' });
  const link = await api<{ id: string }>(page, 'links.create', { projectId: aval.id, fromId: bascule.id, toId: serveurs.id, kind: 'depends_on' });
  await api(page, 'links.delete', { id: link.id });

  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: /Infrastructure/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Infrastructure' })).toBeVisible();
  await ongletProjet(page, 'Historique');
  const rows = page.locator('.project-history tr.row-incoming-link');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Un élément du projet « Messagerie » ne dépend plus de A-1 « Installer les serveurs »');
  await expect(rows.nth(1)).toContainText('Un élément du projet « Messagerie » dépend désormais de A-1 « Installer les serveurs »');
  // La ligne ouvre l'élément amont concerné.
  await rows.nth(1).getByRole('button', { name: 'Dépendance entrante' }).click();
  await expect(page.getByRole('dialog')).toContainText('Installer les serveurs');
  await app.close();
});
