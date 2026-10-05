/**
 * Chantier N — revue MC71-UB-7 (demande U-12, LIV-20261005-1430-N) : en espace d'équipe, un compte limité à un projet
 * ouvre l'écran « Projets » (panneaux d'extension de l'espace) puis l'écran de son projet (panneaux du projet) **sans**
 * qu'aucun refus `extensions.panels` ne soit inscrit au Journal : `ExtensionPanels` lit le droit sans trace
 * (`callIfAllowed`, `access.myPermissions`) avant l'appel. Le compte propriétaire, lui, appelle toujours la méthode.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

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

test('compte limité à un projet : écran Projets et écran du projet sans refus extensions.panels inscrit au Journal', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Projets', exact: true })).toBeVisible();

  // Préparation par l'API (données fictives) : deux projets, un compte « Bob » responsable d'Alpha seulement.
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'projects.create', { name: 'Beta', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Responsable d’Alpha', fromPreset: 'responsable-projet' });
  await api(page, 'access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;
  await api(page, 'access.selectAccount', { accountId: bob.id });
  await expect(page.getByTestId('current-account')).toContainText('Bob');

  // Bob : écran Projets (panneaux de l'espace), puis l'écran d'Alpha (panneaux du projet), puis de nouveau Projets.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await expect(page.getByRole('heading', { name: 'Alpha' }).first()).toBeVisible();
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();
  // Laisse aux requêtes des panneaux le temps d'aboutir (un refus serait inscrit à ce moment).
  await page.waitForTimeout(500);

  // Retour au compte propriétaire : aucun refus de `extensions.panels` inscrit depuis le choix de Bob.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  const denials = events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId);
  expect(denials).not.toContain('extensions.panels');
  // Le propriétaire garde l'appel : la méthode répond (liste vide, aucune extension installée).
  expect(await api<unknown[]>(page, 'extensions.panels', { placement: 'workspace' })).toEqual([]);
  await app.close();
});
