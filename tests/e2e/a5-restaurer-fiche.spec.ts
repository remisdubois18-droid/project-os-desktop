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
import { launch, sandbox, shot } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { tousLesProjets } from './helpers/projets-filtre';
import { fermerFiche } from './helpers/fiche';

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

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
const rev = async (page: Page, id: string) => (await api<{ project: { rev: number } }>(page, 'projects.get', { id })).project.rev;

async function openProject(page: Page, name: string) {
  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: name }).click();
}

/** Ouvre la fiche de A-1 supprimée, par l'« Historique » du projet. */
async function openDeletedFromHistory(page: Page) {
  await ongletProjet(page, 'Historique');
  await page.getByRole('button', { name: /A-1/ }).first().click();
}

test('supprimer A-1, ouvrir sa fiche depuis l’historique, « Restaurer A-1 » à la souris puis au clavier ; projet clôturé ou supprimé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(5_000);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Fiche');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Fiche'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  // Espace ouvert avant les appels directs (la création se fait dans le processus de la partie locale, US-017).
  await expect(nav(page)).toBeVisible();
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Première action' });
  await api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Seconde action' });
  await openProject(page, 'Alpha');

  // Supprimer A-1 depuis sa fiche (confirmation dans la fenêtre de l’application, W4-4).
  await ongletProjet(page, 'Actions');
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
  // Focus sur le titre de la fiche (D-886, D-1314 ; jamais sur un bouton qui n'existe plus).
  await expect(dialog.locator('.modal-header h2')).toBeFocused();
  await fermerFiche(dialog);
  await ongletProjet(page, 'Actions');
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
  await expect(dialog.locator('.modal-header h2')).toBeFocused();
  await fermerFiche(dialog);

  // Projet clôturé : bouton désactivé avec sa raison.
  const items = await api<{ id: string; rev: number; ref: string }[]>(page, 'items.list', { projectId: alpha.id });
  const a1 = items.find((i) => i.ref === 'A-1')!;
  await api(page, 'items.delete', { id: a1.id, rev: a1.rev });
  await api(page, 'projects.close', { id: alpha.id, rev: await rev(page, alpha.id), kind: 'approved', comment: 'Terminé' });
  await ongletProjet(page, 'Historique');
  await page.getByRole('button', { name: /A-1/ }).first().click();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toHaveAccessibleDescription('Ce projet est clôturé : rouvrez-le pour restaurer cet élément.');
  await shot(page, 'a5-restaurer-fiche-02-cloture', { hideNotifications: true });
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click(); // projet clôturé : consultation seule (D-386)
  await api(page, 'projects.reopen', { id: alpha.id, rev: await rev(page, alpha.id), reason: 'Retour' });

  // Projet supprimé (par le pont) pendant que la fiche est ouverte : la page devient l'avis, la fiche est fermée et le focus
  // est à l'avis ; aucun bouton « Restaurer A-1 » nulle part.
  await ongletProjet(page, 'Historique');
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
  await ongletProjet(page, 'Historique');
  await page.getByRole('button', { name: /A-1/ }).first().click();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeEnabled();
  await fermerFiche(dialog);

  // Projet archivé (clôturé puis archivé) : bouton désactivé avec sa raison.
  await api(page, 'projects.close', { id: alpha.id, rev: await rev(page, alpha.id), kind: 'approved', comment: 'Terminé' });
  await api(page, 'projects.archive', { id: alpha.id, rev: await rev(page, alpha.id) });
  await page.getByRole('button', { name: /A-1/ }).first().click();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Restaurer A-1' })).toHaveAccessibleDescription('Ce projet est archivé : sortez-le des archives, puis rouvrez-le pour restaurer cet élément.');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click(); // projet archivé : consultation seule (D-386)
  await app.close();
});
