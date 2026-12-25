/**
 * Corbeille commune et suppression définitive (audit du 2026-12-11, DATA-03, DATA-05 ; D-326), application assemblée : un point
 * d'avancement supprimé est dans « Éléments supprimés » et se restaure ; un élément se supprime définitivement après confirmation
 * (refus d'abord : rien n'est effacé) ; « Vider la corbeille » efface le reste. La base est relue par l'API après chaque geste.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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

test('point restauré depuis la corbeille, élément supprimé définitivement, corbeille vidée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Purge');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Purge'));
  // D-315 : un espace neuf est chiffré, son mot de passe est demandé à la création.
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet purge');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('button', { name: '+ Action' })).toBeVisible();

  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet purge')!.id;
  const a = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Action à effacer' });
  await api(page, 'comment.add', { itemId: a.id, text: 'Commentaire à effacer' });
  await api(page, 'items.delete', { id: a.id, rev: a.rev });
  const b = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Autre action supprimée' });
  await api(page, 'items.delete', { id: b.id, rev: b.rev });
  const point = await api<{ id: string }>(page, 'report.create', { projectId, reportDate: isoToday(), weather: 'good', weatherNote: 'Tout va bien' });
  await api(page, 'report.remove', { id: point.id });

  await ongletProjet(page, 'Éléments supprimés');
  const trash = page.getByTestId('trash');
  await expect(trash.locator('tr[data-item-ref="A-1"]')).toContainText('Action à effacer');
  const pointRow = trash.locator(`tr[data-trash-id="${point.id}"]`);
  await expect(pointRow).toContainText('Point d’avancement');
  await expect(trash).toContainText('3 éléments supprimés');
  await shot(page, 'corbeille-purge-01-liste', { hideNotifications: true });

  // Restaurer le point : il revient dans la liste des points.
  await pointRow.getByRole('button', { name: /^Restaurer / }).click();
  await expect(pointRow).toHaveCount(0);
  expect((await api<{ id: string }[]>(page, 'report.list', { projectId })).map((r) => r.id)).toContain(point.id);

  // Suppression définitive d'une ligne : refusée d'abord (rien n'est effacé), puis confirmée.
  await page.getByRole('button', { name: 'Supprimer définitivement A-1 Action à effacer' }).click();
  const confirm = page.getByRole('dialog', { name: 'Supprimer définitivement ?' });
  await expect(confirm).toContainText('Ce geste ne se défait pas');
  await shot(page, 'corbeille-purge-02-confirmation', { hideNotifications: true });
  await confirm.getByRole('button', { name: 'Garder dans la corbeille' }).click();
  await expect(trash.locator('tr[data-item-ref="A-1"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Supprimer définitivement A-1 Action à effacer' }).click();
  await confirm.getByRole('button', { name: 'Supprimer définitivement' }).click();
  await expect(trash.locator('tr[data-item-ref="A-1"]')).toHaveCount(0);
  await expect(trash.locator('tr[data-item-ref="A-2"]')).toHaveCount(1);
  const left = await api<{ id: string }[]>(page, 'items.list', { projectId, includeDeleted: true });
  expect(left.map((i) => i.id)).not.toContain(a.id);

  // Vider la corbeille : le reste part ; la suppression définitive est inscrite à l'historique du projet.
  await page.getByRole('button', { name: 'Vider la corbeille du projet Projet purge' }).click();
  const empty = page.getByRole('dialog', { name: 'Vider la corbeille ?' });
  await expect(empty).toContainText('1 objet');
  await empty.getByRole('button', { name: 'Vider la corbeille' }).click();
  await expect(trash).toContainText('Aucun élément supprimé dans ce projet.');
  // D-421 (SEC-N15) : l'écran dit ce que gardent les sauvegardes déjà faites.
  await expect(page.locator('[data-erased-copies]')).toContainText(/Les sauvegardes faites avant le \d\d\/\d\d\/\d{4} à \d\d:\d\d contiennent encore ce qui a été effacé/);
  await expect(page.locator('[data-erased-copies]')).toContainText('Les copies faites à la main restent telles quelles');
  expect(await api<unknown[]>(page, 'trash.list', { projectId })).toEqual([]);
  const hist = await api<{ action: string }[]>(page, 'history.list', { entityId: projectId });
  expect(hist.filter((h) => h.action === 'purged')).toHaveLength(2);
  await shot(page, 'corbeille-purge-03-vide', { hideNotifications: true });

  // Supprimé depuis sa fiche, puis la corbeille vidée : l'annonce ne propose plus un « Annuler » qui échouerait.
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Supprimée depuis sa fiche' });
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Supprimée depuis sa fiche' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click();
  await page.getByRole('dialog', { name: 'Supprimer cet élément ?' }).getByRole('button', { name: 'Supprimer l’élément' }).click();
  const undo = page.getByRole('button', { name: 'Annuler', exact: true });
  await expect(undo).toBeVisible();
  await page.getByRole('button', { name: 'Voir les éléments supprimés' }).click();
  await page.getByRole('button', { name: 'Vider la corbeille du projet Projet purge' }).click();
  await expect(empty).toContainText('avec tout ce qui lui appartient');
  await empty.getByRole('button', { name: 'Vider la corbeille' }).click();
  await expect(trash).toContainText('Aucun élément supprimé dans ce projet.');
  await expect(undo).toHaveCount(0);
  await app.close();
});
