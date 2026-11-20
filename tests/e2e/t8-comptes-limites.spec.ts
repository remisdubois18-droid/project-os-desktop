/**
 * T8 — comptes à lecture partielle et changement de compte (D-66, D-69 ; leçons 1 et 6). Lot T8a : la Liste n'a ni colonne ni nom
 * d'étiquette pour un compte qui ne lit pas les étiquettes (une phrase), elle a la colonne pour un compte qui lit tout ; le mode du
 * Calendrier choisi sous un compte n'est pas repris par un autre compte ; aucun refus inscrit, aucun événement écrit. Les lots
 * suivants complètent ce fichier (Planning, répartitions). Souris réelle ; les choix se pilotent par clic puis attente de l'état.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { toIsoDate } from '../../src/core/domain/dates';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';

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
/**
 * Avant de changer de compte par l'API, l'essai se pose sur le tableau de bord et attend que ses lectures soient faites : une vue qui
 * lit (filtre, archive, « Terminé ») et qui est encore ouverte au moment du changement peut voir une lecture lancée sous l'ancien compte
 * aboutir sous le nouveau (limite existante de `permissionFor`, hors T8) ; la section de répartition ne lit pas pendant ce temps.
 */

/** La section de répartition est repliée à l'ouverture du tableau de bord et ne lit rien tant qu'elle l'est (D-113) : la déplier. */
async function openSpread(page: Page) {
  const toggle = page.getByTestId('board-spread-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function settleBeforeSwitch(page: Page) {
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await openSpread(page);
  await expect(page.getByTestId('board-spread-block')).toBeVisible();
  await page.waitForTimeout(500);
}
const history = (page: Page) => api<{ seq: number; entityKind: string }[]>(page, 'history.list', { limit: 1000 });

test('T8a : la Liste montre les étiquettes à qui les lit, une phrase sinon ; le mode du Calendrier n’est pas repris par un autre compte ; aucun refus ni événement', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Limites T8');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Limites T8'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Étiquettes privées');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Étiquettes privées')!.id;
  const today = toIsoDate(new Date());
  for (const title of ['Rapport annuel', 'Réunion']) await api(page, 'items.create', { projectId, typeKey: 'carte', title, fields: { echeance: today } });
  const label = (await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name: 'Confidentiel', color: 'rouge' })).labels.find((l) => l.name === 'Confidentiel')!.id;
  const first = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'C-1')!;
  await api(page, 'label.attach', { itemId: first.id, labelId: label });

  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture des projets et des éléments',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  const before = await history(page);

  // Compte qui lit tout : la colonne et le nom de l'étiquette ; Calendrier en semaine.
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Étiquettes privées' }).click();
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.locator('table.table thead th', { hasText: 'Étiquettes' })).toHaveCount(1);
  await expect(page.locator('table.table .kanban-label')).toHaveText(['Confidentiel']);
  await ongletProjet(page, 'Calendrier', { exact: true });
  await page.getByRole('group', { name: 'Affichage du calendrier' }).getByRole('button', { name: 'Semaine', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Affichage du calendrier' }).getByRole('button', { name: 'Semaine', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Autre compte (lecture limitée) : aucun nom d'étiquette, une phrase, le Calendrier reprend le mois, ses éléments sont placés.
  await settleBeforeSwitch(page);
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Étiquettes privées' }).click();
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(page.getByRole('group', { name: 'Affichage du calendrier' }).getByRole('button', { name: 'Mois', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`.calendar-grid td[data-date="${today}"] .calendar-chip`)).toHaveCount(2);
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(2);
  await expect(page.getByTestId('list-labels-limited')).toHaveText('Les étiquettes de ce projet ne sont pas montrées à votre compte.');
  await expect(page.locator('table.table thead th', { hasText: 'Étiquettes' })).toHaveCount(0);
  await expect(page.locator('.view-list')).not.toContainText('Confidentiel');

  await api(page, 'access.selectAccount', { accountId: owner.id });
  const after = await history(page);
  const denials = (h: { entityKind: string }[]) => h.filter((e) => e.entityKind === 'access_denial').length;
  const content = (h: { entityKind: string }[]) => h.filter((e) => !e.entityKind.startsWith('access')).length;
  expect(denials(after)).toBe(denials(before));
  expect(content(after)).toBe(content(before));
  await app.close();
});

test('T8b : le Planning d’un compte qui ne lit ni les étiquettes ni les colonnes — « Étiquette » et « Colonne » inactifs avec leur raison, aucun nom rendu, « Responsable » possible', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Limites planning');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Limites planning'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Planning privé');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Planning privé')!.id;
  const today = toIsoDate(new Date());
  const a = (await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title: 'Rapport', fields: { echeance: today, responsable: 'Marie' } })).id;
  await api(page, 'items.create', { projectId, typeKey: 'carte', title: 'Réunion', fields: { echeance: today, responsable: 'Zoé' } });
  const label = (await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name: 'Confidentiel', color: 'rouge' })).labels.find((l) => l.name === 'Confidentiel')!.id;
  await api(page, 'label.attach', { itemId: a, labelId: label });
  await api(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: [{ label: 'Colonne secrète', rank: 'a' }, { label: 'Autre colonne', rank: 'b' }] });

  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture des projets et des éléments',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  const before = await history(page);

  // Compte qui lit tout : les trois regroupements sont possibles.
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Planning privé' }).click();
  await ongletProjet(page, 'Planning', { exact: true });
  const group = (name: string) => page.getByRole('radiogroup', { name: 'Regrouper par' }).getByRole('radio', { name });
  await expect(group('Étiquette')).not.toHaveAttribute('aria-disabled', 'true');
  await expect(group('Colonne')).not.toHaveAttribute('aria-disabled', 'true');
  await group('Colonne').click();
  await expect(group('Colonne')).toBeChecked();
  await expect(page.locator('.timeline-lane-title')).toHaveText(['Colonne : Colonne secrète · 2 éléments']);

  // Compte à lecture limitée : le choix du poste précédent n'est pas repris ; deux entrées inactives avec leur raison, aucun nom.
  await settleBeforeSwitch(page);
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Planning privé' }).click();
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(group('Aucun regroupement')).toBeChecked();
  await expect(group('Étiquette')).toHaveAttribute('aria-disabled', 'true');
  await expect(group('Colonne')).toHaveAttribute('aria-disabled', 'true');
  await expect(group('Responsable')).not.toHaveAttribute('aria-disabled', 'true');
  const groupBox = page.getByRole('radiogroup', { name: 'Regrouper par' });
  await expect(groupBox).toContainText('Votre compte ne lit pas les étiquettes de ce projet.');
  await expect(groupBox).toContainText('Votre compte ne lit pas les colonnes du tableau.');
  await group('Responsable').click();
  await expect(group('Responsable')).toBeChecked();
  await expect(page.locator('.timeline-lane-title')).toHaveText(['Responsable : Marie · 1 élément', 'Responsable : Zoé · 1 élément']);
  const text = await page.locator('.timeline').innerText();
  for (const secret of ['Confidentiel', 'Colonne secrète', 'Autre colonne']) expect(text).not.toContain(secret);

  await api(page, 'access.selectAccount', { accountId: owner.id });
  const after = await history(page);
  const denials = (h: { entityKind: string }[]) => h.filter((e) => e.entityKind === 'access_denial').length;
  const content = (h: { entityKind: string }[]) => h.filter((e) => !e.entityKind.startsWith('access')).length;
  expect(denials(after)).toBe(denials(before));
  expect(content(after)).toBe(content(before));
  await app.close();
});
