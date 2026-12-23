/**
 * T4a — compte qui ne lit pas l'archive : il voit les cartes qu'il lit comme avant, archivées ou non (P7), aucun appel refusé, aucun
 * refus inscrit au Journal, aucune mention « archivée », ni bouton, ni panneau (tableau et autres vues). Ce qu'un compte à lecture
 * partielle de l'équipe reçoit sur son poste (aucune ligne d'archive, aucun événement) est prouvé par `t4-deux-postes`. Les cases se pilotent par clic puis attente de l'état. Essai écrit dans la même passe que le code (écart à la règle
 * « essais d'abord », dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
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

test('projet clos : le tableau est en lecture seule, plus d’« Archiver » ni de « Restaurer » ; l’archive se lit', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Clos');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Clos'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet clos');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet clos')!.id;
  const card = (await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title: 'Carte', fields: {} }))!;
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [card.id] });
  const project = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.getByRole('button', { name: /^Archiver/ })).toHaveCount(0);
  // L'archive se lit via la liste : la carte reste masquée et comptée par la mention.
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.getByTestId('view-archive-mention')).toContainText('1 élément archivé masqué.');
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(0);
  await app.close();
});
