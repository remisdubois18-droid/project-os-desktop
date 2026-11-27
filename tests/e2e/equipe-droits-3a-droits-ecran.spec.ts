/**
 * EQUIPE-DROITS, étape 3a (UC-36, UC-03, UC-08) — droits annoncés à l'écran, en espace d'équipe, par le produit assemblé :
 * - page d'un projet (n° 27, première moitié) : « + Action » et « Autre… ▾ » absents pour qui ne peut pas créer (Olga,
 *   Observatrice), avec une note ; présents avec une note « selon le type » pour un droit de créer limité à un type (Paul) ;
 *   présents sans note pour l'administrateur (Marc) ;
 * - « Sauvegarde et restauration » (SAV-8, n° 16) : pour Olga, ni « Sauvegarder », ni « Restaurer », ni « Exporter », une phrase
 *   qui dit pourquoi, « Vérifier » toujours là ; pour Marc, les quatre cartes.
 * Aucun refus n'est inscrit au Journal pendant le parcours (rien n'est appelé « pour voir »).
 * Données fictives. La course des onglets de « Membres et rôles » (n° 28) est rejouée dans
 * `tests/unit-web/equipe-droits-3a-course-membres.test.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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

test('bouton de création et cartes des sauvegardes selon le droit, aucun refus au Journal', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe droits');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'EquipeDroits'));
  await page.getByLabel('Votre nom').fill('Marc');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();

  const voirie = await api<{ id: string }>(page, 'projects.create', { name: 'Voirie', methodKey: 'builtin.phases', methodVersion: '1.0.0' });
  await api(page, 'items.create', { projectId: voirie.id, typeKey: 'action', title: 'Reprendre le trottoir' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const observateur = await api<{ id: string }>(page, 'access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
  const saisie = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Saisie des actions',
    permissions: [{ grant: { kind: 'capability', method: 'items.create' }, scope: { kind: 'type', typeKey: 'action' } }],
  });
  const account = (name: string) => api<{ id: string }>(page, 'access.createAccount', { name });
  const assign = (accountId: string, roleId: string) => api(page, 'access.assign', { accountId, roleId, scope: { kind: 'workspace' } });
  const olga = await account('Olga');
  await assign(olga.id, observateur.id);
  const paul = await account('Paul');
  await assign(paul.id, observateur.id);
  await assign(paul.id, saisie.id);
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  const as = async (id: string, name: string) => {
    await nav.getByRole('button', { name: 'Aide', exact: true }).click();
    await api(page, 'access.selectAccount', { accountId: id });
    await expect(page.getByTestId('current-account')).toContainText(name);
  };
  const openProject = async () => {
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.locator('.project-card', { hasText: 'Voirie' }).click();
    await expect(page.getByRole('heading', { name: 'Voirie' })).toBeVisible();
    await ongletProjet(page, 'Fiche projet', { exact: true });
  };
  const createButton = page.getByRole('button', { name: '+ Action', exact: true });
  const otherMenu = page.getByRole('button', { name: 'Créer un autre type d’élément' });
  const openBackup = async () => {
    await nav.getByRole('button', { name: 'Sauvegarde et restauration', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Sauvegarde et restauration' })).toBeVisible();
  };

  // Olga (Observatrice) : la note d'abord (droit lu), puis l'absence du bouton et du menu (sinon l'absence ne prouverait rien).
  await as(olga.id, 'Olga');
  await openProject();
  await expect(page.locator('[data-create-right="no"]')).toHaveText('Votre compte ne peut pas créer d’élément dans ce projet.');
  await expect(createButton).toHaveCount(0);
  await expect(otherMenu).toHaveCount(0);
  await openBackup();
  await expect(page.getByTestId('backup-actions-reserved')).toContainText(
    'Votre compte n’a pas le droit de sauvegarder cet espace, de restaurer une sauvegarde ni d’exporter les données.',
  );
  await expect(page.getByRole('heading', { name: 'Vérifier une sauvegarde' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Vérifier une sauvegarde…' })).toBeEnabled();
  for (const title of ['Sauvegarder cet espace', 'Restaurer une sauvegarde', 'Exporter les données']) await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Créer une sauvegarde…' })).toHaveCount(0);

  // Paul (droit de créer limité au type « Action ») : « selon l'élément » ; le bouton reste, et la note le dit sans nom de méthode.
  await as(paul.id, 'Paul');
  await openProject();
  await expect(page.locator('[data-create-right-note="partial"]')).toHaveText('Vos droits de création dépendent du type d’élément : l’enregistrement peut être refusé.');
  await expect(createButton).toBeVisible();

  // Marc (administrateur) : tout est proposé, aucune note.
  await as(owner.currentAccount.id, 'Marc');
  await openProject();
  await expect(createButton).toBeVisible();
  await expect(otherMenu).toBeVisible();
  await expect(page.locator('[data-create-right="yes"]')).toBeVisible();
  await expect(page.locator('[data-create-right="no"], [data-create-right-note]')).toHaveCount(0);
  await openBackup();
  for (const title of ['Sauvegarder cet espace', 'Vérifier une sauvegarde', 'Restaurer une sauvegarde', 'Exporter les données']) await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await expect(page.getByTestId('backup-actions-reserved')).toHaveCount(0);

  // Aucun refus inscrit pendant le parcours (relu par Marc).
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  const denied = events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId);
  expect(denied).toEqual([]);
  await app.close();
});
