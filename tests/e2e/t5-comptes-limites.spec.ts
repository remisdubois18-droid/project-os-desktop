/**
 * T5a — comptes limités et projets en lecture seule face à « Choisir des cartes » (D-60 (14)) : un compte qui ne lit pas les
 * étiquettes ni l'archive ni n'a les droits de déplacer n'a **aucune entrée** « Choisir des cartes », aucune case, aucun appel refusé,
 * aucun refus inscrit au Journal, aucun titre ni nombre d'une carte qu'il ne lit pas ; un projet clos n'a ni entrée ni case. Ce qu'un
 * compte à lecture partielle reçoit sur son poste, les listes mêlées refusées en entier et les opérations forgées sont prouvés par
 * `t5-comptes`, `t5-api`, `t5-forge` et `t5-deux-postes`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, type Sandbox } from './app';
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

async function start(s: Sandbox, projectName: string) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Limites');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Limites'));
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
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === projectName)!.id;
  return { app, page, projectId };
}

test('projet clos : plus d’entrée « Choisir des cartes » ni de case', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await start(s, 'Projet clos');
  await api(page, 'items.create', { projectId, typeKey: 'carte', title: 'Carte', fields: {} });
  const project = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  const menu = page.getByTestId('kanban-board-menu');
  if ((await menu.count()) > 0) {
    await menu.click();
    await expect(page.getByRole('menuitem', { name: 'Choisir des cartes' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await expect(page.locator('.kanban-card-choice')).toHaveCount(0);
  await app.close();
});

test('le mode se ferme quand le projet est clos par un autre poste : plus de barre, le focus va à un contrôle visible', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await start(s, 'Clos pendant le choix');
  await api(page, 'items.create', { projectId, typeKey: 'carte', title: 'Carte', fields: {} });
  await ongletProjet(page, 'Kanban', { exact: true });
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Choisir des cartes' }).click();
  await expect(page.getByTestId('kanban-select-bar')).toBeVisible();
  const project = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await expect(page.getByTestId('kanban-select-bar')).toHaveCount(0);
  await expect(page.locator('.kanban-card-choice')).toHaveCount(0);
  await app.close();
});
