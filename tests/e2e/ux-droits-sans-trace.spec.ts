/**
 * Chantier U — revue MC69-U-2 : en espace d'équipe, un compte limité à un projet ouvre l'écran « Projets » (carte avec
 * les retards, R1) et la fiche d'une réunion (participants de la tenue, R3) **sans** qu'aucun refus ne soit inscrit au
 * Journal : l'interface lit le droit sans trace (`access.myPermissions`) avant `portfolio.overview` et `meetings.get`.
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

test('compte limité à un projet : écran Projets et fiche de réunion sans refus inscrit au Journal', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Projets', exact: true })).toBeVisible();

  // Préparation par l'API (données fictives) : deux projets, une réunion dans Alpha, un compte « Bob » responsable d'Alpha.
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'projects.create', { name: 'Beta', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'meetings.schedule', { projectId: alpha.id, typeKey: 'reunion', title: 'Comité de suivi', date: '2099-01-15' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Responsable d’Alpha', fromPreset: 'responsable-projet' });
  await api(page, 'access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;
  await api(page, 'access.selectAccount', { accountId: bob.id });
  await expect(page.getByTestId('current-account')).toContainText('Bob');

  // Bob : écran Projets (carte d'Alpha), puis la fiche de la réunion d'Alpha.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await page.getByRole('tab', { name: 'Registre des réunions' }).click();
  await page.getByRole('button', { name: 'Comité de suivi' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: /Comité de suivi/ })).toBeVisible();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();

  // Retour au compte propriétaire : aucun refus de `portfolio.overview` ni de `meetings.get` inscrit depuis le choix de Bob.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  const denials = events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId);
  expect(denials).not.toContain('portfolio.overview');
  expect(denials).not.toContain('meetings.get');
  await app.close();
});
