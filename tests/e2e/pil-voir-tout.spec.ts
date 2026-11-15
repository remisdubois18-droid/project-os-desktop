/**
 * Tranche PIL-V (REV-PI-5 d) : décider un jalon, clôturer, prendre une référence exige de voir tout le projet. Lou a les droits du
 * pilotage sur « Voirie » mais ne lit que ses actions : les trois boutons sont absents, avec une note (aperçu des droits, sans
 * trace) ; l'appel direct est refusé. Une fois la décision cachée supprimée, Lou voit tout : les boutons reviennent. (La relecture
 * à la modification d'un élément seule est prouvée par `tests/unit-web/pil-boutons-droits.test.ts`, B2.)
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';

async function call(page: Page, method: string, params?: unknown): Promise<{ ok: boolean; data?: unknown; error?: { code: string; message: string } }> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      return (await b.invoke(method as never, params as never)) as never;
    },
    { method, params },
  );
}
async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  const r = await call(page, method, params);
  if (!r.ok) throw new Error(`${method} : ${r.error!.message}`);
  return r.data as T;
}

test('pilote qui ne voit pas tout le projet : boutons absents avec une note, appel refusé ; tout visible : boutons présents', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe voir tout');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'EquipeVoirTout'));
  await page.getByLabel('Votre nom').fill('Marc');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Données (fictives) : « Voirie » par phases, une action de Lou et une décision qu'elle ne lit pas.
  const voirie = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Voirie', methodKey: 'builtin.phases', methodVersion: '1.0.0' });
  await api(page, 'items.create', { projectId: voirie.id, typeKey: 'action', title: 'Commander', fields: { responsable: 'Lou' } });
  const hidden = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: voirie.id, typeKey: 'decision', title: 'Choisir le prestataire' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const scope = { kind: 'project', projectId: voirie.id };
  const grant = (method: string, sc: unknown = scope) => ({ grant: { kind: 'capability', method }, scope: sc });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Pilote, actions seulement',
    permissions: [
      ...['phases.decide', 'phases.overview', 'projects.close', 'baselines.capture', 'baselines.list', 'projects.get', 'projects.list', 'items.list'].map((m) => grant(m)),
      grant('items.get', { kind: 'type', typeKey: 'action', projectId: voirie.id }),
    ],
  });
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });

  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  const notes = page.locator('[data-pilot-note]');
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Voirie' }).click();
  await page.getByRole('tab', { name: 'Étapes et jalons', exact: true }).click();
  await expect(notes.filter({ hasText: 'vous n’avez pas le droit de le décider' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Décider le jalon…' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Références', exact: true }).click();
  await expect(notes.filter({ hasText: 'vous n’avez pas le droit d’en créer' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Créer une référence…' })).toHaveCount(0);
  const refused = await call(page, 'baselines.capture', { projectId: voirie.id, label: 'Constat' });
  expect(refused).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', message: expect.stringContaining('demande de voir tous les éléments du projet') } });

  // Marc supprime la décision : Lou voit tout ; les boutons reviennent.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await api(page, 'items.delete', { id: hidden.id, rev: hidden.rev });
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  // Le changement de compte ramène le projet sur son tableau de bord.
  await page.getByRole('tab', { name: 'Références', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Créer une référence…' })).toBeVisible();
  await page.getByRole('tab', { name: 'Étapes et jalons', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Décider le jalon…' })).toBeVisible();
  await app.close();
});
