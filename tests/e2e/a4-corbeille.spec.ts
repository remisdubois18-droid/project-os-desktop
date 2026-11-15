/**
 * A4 — corbeille (UC-37, UC-16, UC-42), application assemblée : supprimer depuis la fiche, retrouver l'élément dans
 * l'onglet « Éléments supprimés » (famille « Projet »), le restaurer en un clic, relancer l'application ; en équipe, un
 * compte limité à la lecture ouvre l'onglet sans qu'aucun refus soit inscrit au Journal et ne peut pas restaurer.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox, sansCodeSurCePoste, shot } from './app';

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

async function createSpace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
}

test('supprimer, retrouver dans « Éléments supprimés », restaurer, relancer', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await createSpace(page, join(s.workspaces, 'Corbeille'), 'Corbeille');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Méthode simple');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');
  const echeance = addDays(isoToday(), 5);
  for (const [title, due] of [['Première action', echeance], ['Seconde action', '']] as const) {
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog.getByLabel('Titre').fill(title);
    if (due) await dialog.getByLabel('Échéance').fill(due);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  }

  // Suppression depuis la fiche : la confirmation annonce la corbeille.
  await page.getByRole('tab', { name: 'Actions' }).click();
  await page.getByRole('button', { name: 'Première action' }).click();
  // W4-4 : la confirmation est la fenêtre de l'application (titre et boutons en français), pas la boîte du système.
  await dialog.getByRole('button', { name: 'Supprimer' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Supprimer cet élément ?' });
  const message = await confirmation.innerText();
  await confirmation.getByRole('button', { name: 'Supprimer l’élément' }).click();
  await expect(dialog).toBeHidden();
  expect(message).toContain('Éléments supprimés');
  expect(message).toContain('A-1');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toHaveCount(0);
  await expect(page.locator('.view-list tr[data-item-ref="A-2"]')).toHaveCount(1);

  // Onglet « Éléments supprimés » : A-1 avec date et auteur, A-2 absent.
  await page.getByRole('tab', { name: 'Éléments supprimés' }).click();
  const trash = page.getByTestId('trash');
  await expect(trash.locator('tr[data-item-ref="A-1"]')).toContainText('Première action');
  await expect(trash.locator('tr[data-item-ref="A-1"]')).toContainText(/le .* par /);
  await expect(trash.locator('tr[data-item-ref="A-2"]')).toHaveCount(0);
  await expect(trash).toContainText('Seuls les éléments supprimés depuis leur fiche se retrouvent ici.');
  await expect(page.getByRole('button', { name: /Vider|définitivement/ })).toHaveCount(0);
  await shot(page, 'a4-corbeille-01-liste', { hideNotifications: true });

  // Restaurer : message clair, ligne retirée, retour dans la Liste sous la même référence, avec son échéance.
  await page.getByRole('button', { name: 'Restaurer A-1' }).click();
  await expect(page.getByText('A-1 « Première action » est revenu dans le projet « Méthode simple ».')).toBeVisible();
  await expect(trash.locator('tr[data-item-ref="A-1"]')).toHaveCount(0);
  await expect(trash).toContainText('Aucun élément supprimé dans ce projet.');
  await shot(page, 'a4-corbeille-02-vide', { hideNotifications: true });
  await page.getByRole('tab', { name: 'Actions' }).click();
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Première action');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText(/\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2}/);

  // Historique du projet : suppression puis restauration.
  await page.getByRole('tab', { name: 'Historique' }).click();
  await expect(page.getByText(/Restauration|restaur/i).first()).toBeVisible();
  await expect(page.getByText(/Suppression|suppr/i).first()).toBeVisible();

  // Supprimer de nouveau, relancer : la corbeille contient encore A-1 ; bascule « Tous les projets ».
  await page.getByRole('tab', { name: 'Actions' }).click();
  await page.getByRole('button', { name: 'Première action' }).click();
  await dialog.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('dialog', { name: 'Supprimer cet élément ?' }).getByRole('button', { name: 'Supprimer l’élément' }).click();
  await expect(dialog).toBeHidden();
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: /Méthode simple/ }).first().click();
  await page.getByRole('tab', { name: 'Éléments supprimés' }).click();
  await expect(page.getByTestId('trash').locator('tr[data-item-ref="A-1"]')).toBeVisible();
  await page.getByRole('button', { name: 'Tous les projets' }).click();
  await expect(page.getByRole('heading', { name: 'Méthode simple', level: 3 })).toBeVisible();
  await expect(page.getByTestId('trash').locator('tr[data-item-ref="A-1"]')).toBeVisible();

  // Projet clôturé : « Restaurer » désactivé, la raison est dite (le noyau refuse aussi la restauration).
  const detail = await api<{ id: string; rev: number }[]>(page, 'projects.list', {});
  await api(page, 'projects.close', { id: detail[0]!.id, rev: detail[0]!.rev, kind: 'approved', comment: 'Terminé' });
  await page.getByRole('button', { name: 'Ce projet' }).click();
  await expect(page.getByRole('button', { name: 'Restaurer A-1' })).toBeDisabled();
  await expect(page.getByTestId('trash')).toContainText('Ce projet est clôturé : rouvrez-le pour restaurer cet élément.');
  await shot(page, 'a4-corbeille-04-projet-cloture', { hideNotifications: true });
  await app.close();
});

test('équipe : un compte limité à la lecture ouvre l’onglet sans refus inscrit et ne peut pas restaurer', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const item = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action supprimée' });
  await api(page, 'items.delete', { id: item.id, rev: item.rev });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const lecture = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture des projets et des éléments',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Alpha' }).click();
  await page.getByRole('tab', { name: 'Éléments supprimés' }).click();
  const trash = page.getByTestId('trash');
  await expect(trash.locator('tr[data-item-ref="A-1"]')).toContainText('Action supprimée');
  await expect(page.getByRole('button', { name: 'Restaurer A-1' })).toBeDisabled();
  await expect(trash).toContainText('Votre compte ne peut pas restaurer d’élément dans ce projet.');
  await shot(page, 'a4-corbeille-03-droits', { hideNotifications: true });
  await page.getByRole('button', { name: 'Tous les projets' }).click();
  await expect(trash.locator('tr[data-item-ref="A-1"]')).toBeVisible();

  // Le compte qui a le droit restaure.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille');
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Alpha' }).click();
  await page.getByRole('tab', { name: 'Éléments supprimés' }).click();
  await page.getByRole('button', { name: 'Restaurer A-1' }).click();
  await expect(page.getByText('A-1 « Action supprimée » est revenu dans le projet « Alpha ».')).toBeVisible();

  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  const denials = events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId);
  expect(denials).toEqual([]);
  await app.close();
});
