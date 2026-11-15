/**
 * Tranche PIL-M (REV-PI-5 c) : « Mon travail » montre d'abord ce qui vous concerne, bouton « Tous mes projets ». En espace d'équipe,
 * Bruno (contributeur du projet) voit à l'arrivée son action en retard et la réunion de la semaine où il est invité ; « Tous mes
 * projets » montre aussi l'action de Carla et l'autre réunion ; rien n'est mémorisé (retour à « Ce qui me concerne » à la visite
 * suivante). Léa, à qui rien n'est attribué, voit tous ses projets avec la note de repli. Aucun refus n'est inscrit au Journal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';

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

test('« Mon travail » : ce qui me concerne d’abord, puis « Tous mes projets », sans refus au Journal', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe Mon travail');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'EquipeMT'));
  await page.getByLabel('Votre nom').fill('Léa Martin');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  // Préparation sur l'Aide : aucun chargement de « Mon travail » pendant les changements de compte.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  const today = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const travaux = await api<{ id: string }>(page, 'projects.create', { name: 'Travaux', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'items.create', { projectId: travaux.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { responsable: 'Bruno', echeance: '2000-01-10' } });
  await api(page, 'items.create', { projectId: travaux.id, typeKey: 'action', title: 'Chiffrer la reprise', fields: { responsable: 'Carla', echeance: '2000-01-10' } });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const bruno = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bruno' });
  await api(page, 'access.createAccount', { name: 'Carla' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Contributeur de Travaux', fromPreset: 'contributeur' });
  await api(page, 'access.assign', { accountId: bruno.id, roleId: role.id, scope: { kind: 'project', projectId: travaux.id } });
  const comite = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: travaux.id, typeKey: 'reunion', title: 'Comité de chantier', date: today });
  await api(page, 'meetings.addParticipant', { meetingId: comite.meeting.id, accountId: bruno.id });
  await api(page, 'meetings.schedule', { projectId: travaux.id, typeKey: 'reunion', title: 'Point budget', date: today });
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  // Léa (administratrice) : rien ne lui est attribué → tous ses projets, avec la note de repli.
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByTestId('my-work-scope-note')).toContainText('Rien de ce qui vous concerne ne demande votre attention dans vos projets actifs');
  await expect(page.getByRole('button', { name: 'Tous mes projets' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-cockpit="my-work-overdue"]')).toContainText('Relancer le fournisseur');
  await expect(page.locator('[data-cockpit="my-work-overdue"]')).toContainText('Chiffrer la reprise');

  // Bruno : ce qui le concerne d'abord.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'access.selectAccount', { accountId: bruno.id });
  await expect(page.getByTestId('current-account')).toContainText('Bruno');
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByText('Ce qui vous concerne dans vos projets actifs.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ce qui me concerne' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('my-work-scope-note')).toHaveCount(0);
  const overdue = page.locator('[data-cockpit="my-work-overdue"]');
  await expect(overdue).toContainText('Relancer le fournisseur');
  await expect(overdue).not.toContainText('Chiffrer la reprise');
  const meetings = page.locator('[data-cockpit="my-work-meetings"]');
  await expect(meetings).toContainText('Comité de chantier');
  await expect(meetings).not.toContainText('Point budget');

  // « Tous mes projets » : tout ce qu'il lit.
  await page.getByRole('button', { name: 'Tous mes projets' }).click();
  await expect(page.getByRole('button', { name: 'Tous mes projets' })).toHaveAttribute('aria-pressed', 'true');
  await expect(overdue).toContainText('Chiffrer la reprise');
  await expect(meetings).toContainText('Point budget');
  // La relecture (notification) ne change pas le mode choisi.
  await api(page, 'items.create', { projectId: travaux.id, typeKey: 'action', title: 'Action ajoutée', fields: { responsable: 'Carla', echeance: '2000-01-10' } });
  await expect(overdue).toContainText('Action ajoutée');
  await expect(page.getByRole('button', { name: 'Tous mes projets' })).toHaveAttribute('aria-pressed', 'true');

  // Aucun choix mémorisé : retour à « Ce qui me concerne » à la visite suivante.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ce qui me concerne' })).toHaveAttribute('aria-pressed', 'true');
  await expect(overdue).not.toContainText('Chiffrer la reprise');

  // Aucun refus inscrit pendant le parcours.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId)).toEqual([]);
  await app.close();
});
