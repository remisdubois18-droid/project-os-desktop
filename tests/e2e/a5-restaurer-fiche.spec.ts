/**
 * A5, étape 5 (Demande 7 d'A4) — « Restaurer » dans la fiche d'un élément supprimé, application assemblée : supprimer A-1
 * depuis sa fiche, ouvrir l'« Historique » du projet, ouvrir la fiche de A-1, « Restaurer A-1 » : message, bandeau et bouton
 * disparus, focus sur le titre de la fiche, A-1 revient dans la Liste sous la même référence ; au clavier seul ; projet
 * clôturé ou archivé : bouton désactivé avec sa raison ; projet supprimé pendant que la fiche est ouverte : la page devient
 * l'avis, la fiche est fermée (focus à l'avis) et ne se rouvre pas à la restauration du projet ; en équipe, un Observateur
 * n'a pas le bouton et aucun refus n'est inscrit au Journal, un Contributeur restaure.
 *
 * Ces deux scénarios étaient marqués `test.fail` (Demande 14 d'A5 : aucun écran n'ouvrait la fiche d'un élément supprimé) ;
 * A5B (bouton dans l'Historique, lien direct, bouton « Ouvrir » de l'onglet « Éléments supprimés ») les rend verts.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { applyHostedDisplay } from './helpers/kanban';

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

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const rev = async (page: Page, id: string) => (await api<{ project: { rev: number } }>(page, 'projects.get', { id })).project.rev;

async function openProject(page: Page, name: string) {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Tous', exact: true }).click();
  await page.locator('.project-card', { hasText: name }).click();
}

/** Ouvre la fiche de A-1 supprimée, par l'« Historique » du projet. */
async function openDeletedFromHistory(page: Page) {
  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByRole('button', { name: /A-1/ }).first().click();
}

test('supprimer A-1, ouvrir sa fiche depuis l’historique, « Restaurer A-1 » à la souris puis au clavier ; projet clôturé ou supprimé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(5_000);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Fiche');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Fiche'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Première action' });
  await api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Seconde action' });
  await openProject(page, 'Alpha');

  // Supprimer A-1 depuis sa fiche (confirmation dans la fenêtre de l’application, W4-4).
  await page.getByRole('tab', { name: 'Actions' }).click();
  await page.getByRole('button', { name: 'Première action' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('dialog', { name: 'Supprimer cet élément ?' }).getByRole('button', { name: 'Supprimer l’élément' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toHaveCount(0);

  // L'historique du projet → la fiche de A-1 supprimée : bandeau et « Restaurer A-1 ».
  await openDeletedFromHistory(page);
  await expect(dialog.getByTestId('deleted-item-banner')).toContainText('Cet élément a été supprimé le');
  const restore = dialog.getByRole('button', { name: 'Restaurer A-1' });
  await expect(restore).toBeEnabled();
  await shot(page, 'a5-restaurer-fiche-01-bandeau', { hideNotifications: true });
  await restore.click();
  await expect(page.getByText('A-1 « Première action » est revenu dans le projet « Alpha ».')).toBeVisible();
  await expect(dialog.getByTestId('deleted-item-banner')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toHaveCount(0);
  // Focus sur le titre de la fiche (jamais sur un bouton qui n'existe plus).
  await expect(dialog.getByLabel('Titre')).toBeFocused();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('tab', { name: 'Actions' }).click();
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Première action');

  // Au clavier seul : supprimer de nouveau, rouvrir la fiche, Tab jusqu'à « Restaurer A-1 », Entrée.
  await page.getByRole('button', { name: 'Première action' }).click();
  await dialog.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('dialog', { name: 'Supprimer cet élément ?' }).getByRole('button', { name: 'Supprimer l’élément' }).click();
  await expect(dialog).toBeHidden();
  await openDeletedFromHistory(page);
  await dialog.getByRole('button', { name: 'Restaurer A-1' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('A-1 « Première action » est revenu dans le projet « Alpha ».').first()).toBeVisible();
  await expect(dialog.getByLabel('Titre')).toBeFocused();
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Projet clôturé : bouton désactivé avec sa raison.
  const items = await api<{ id: string; rev: number; ref: string }[]>(page, 'items.list', { projectId: alpha.id });
  const a1 = items.find((i) => i.ref === 'A-1')!;
  await api(page, 'items.delete', { id: a1.id, rev: a1.rev });
  await api(page, 'projects.close', { id: alpha.id, rev: await rev(page, alpha.id), kind: 'approved', comment: 'Terminé' });
  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByRole('button', { name: /A-1/ }).first().click();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toHaveAccessibleDescription('Ce projet est clôturé : rouvrez-le pour restaurer cet élément.');
  await shot(page, 'a5-restaurer-fiche-02-cloture', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await api(page, 'projects.reopen', { id: alpha.id, rev: await rev(page, alpha.id), reason: 'Retour' });

  // Projet supprimé (par le pont) pendant que la fiche est ouverte : la page devient l'avis, la fiche est fermée et le focus
  // est à l'avis ; aucun bouton « Restaurer A-1 » nulle part.
  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByRole('button', { name: /A-1/ }).first().click();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeEnabled();
  await api(page, 'projects.delete', { id: alpha.id, rev: await rev(page, alpha.id) });
  await expect(page.getByTestId('trashed-project-notice')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Restaurer A-1' })).toHaveCount(0);
  await expect(page.getByTestId('trashed-project-notice')).toBeFocused();
  // Projet restauré : la fiche ne se rouvre pas toute seule ; on la rouvre par l'Historique, le bouton est actif.
  await api(page, 'projects.restore', { id: alpha.id, rev: await rev(page, alpha.id) });
  await expect(page.getByTestId('trashed-project-notice')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Alpha/ }).first()).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByRole('button', { name: /A-1/ }).first().click();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Projet archivé (clôturé puis archivé) : bouton désactivé avec sa raison.
  await api(page, 'projects.close', { id: alpha.id, rev: await rev(page, alpha.id), kind: 'approved', comment: 'Terminé' });
  await api(page, 'projects.archive', { id: alpha.id, rev: await rev(page, alpha.id) });
  await page.getByRole('button', { name: /A-1/ }).first().click();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toHaveAccessibleDescription('Ce projet est archivé : désarchivez-le pour restaurer cet élément.');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await app.close();
});

test('équipe : un Observateur n’a pas le bouton et aucun refus n’est inscrit au Journal ; un Contributeur restaure', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(5_000);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await nav(page).getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const item = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action supprimée' });
  await api(page, 'items.delete', { id: item.id, rev: item.rev });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const accounts: Record<string, string> = {};
  for (const [key, name] of [['observateur', 'Olivia'], ['contributeur', 'Chloé']] as const) {
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle ${name}`, fromPreset: key });
    await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    accounts[key] = acc.id;
  }
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;
  const dialog = page.getByRole('dialog');

  await api(page, 'access.selectAccount', { accountId: accounts['observateur'] });
  await expect(page.getByTestId('current-account')).toContainText('Olivia');
  await openProject(page, 'Alpha');
  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByRole('button', { name: /A-1/ }).first().click();
  await expect(dialog.getByTestId('deleted-item-banner')).toContainText('Cet élément a été supprimé le');
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toHaveCount(0);
  await expect(dialog.getByTestId('deleted-item-banner')).toContainText('Votre compte ne peut pas restaurer d’élément dans ce projet.');
  await shot(page, 'a5-restaurer-fiche-03-observateur', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  await api(page, 'access.selectAccount', { accountId: accounts['contributeur'] });
  await expect(page.getByTestId('current-account')).toContainText('Chloé');
  await openProject(page, 'Alpha');
  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByRole('button', { name: /A-1/ }).first().click();
  await dialog.getByRole('button', { name: 'Restaurer A-1' }).click();
  await expect(page.getByText('A-1 « Action supprimée » est revenu dans le projet « Alpha ».')).toBeVisible();

  // Le Journal se lit sous le compte titulaire (un Contributeur de projet ne lit pas l'historique de l'espace).
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId)).toEqual([]);
  await app.close();
});
