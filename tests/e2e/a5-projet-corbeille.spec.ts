/**
 * A5 — supprimer un projet (UC-37, UC-42), application assemblée : « Fiche projet » → « Supprimer le projet… » (fenêtre de
 * confirmation, focus sur « Annuler »), la page « Projets » s'ouvre (titre focalisé, message), le projet n'est plus dans
 * les listes, le menu, les rappels, « Mon travail » ni le portefeuille ; puce « Supprimés (1) », « Restaurer Alpha » à la
 * souris puis au clavier ; un projet clôturé garde son statut ; relance complète ; projet supprimé pendant qu'il est ouvert
 * (avis) ; en équipe, seuls ceux qui ont le droit voient la section et la puce, sans refus inscrit au Journal.
 * Rien n'est effacé : la suppression se défait en un clic.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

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
const title = (page: Page) => page.getByRole('heading', { name: 'Projets', level: 1 });
const goProjects = async (page: Page) => {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(title(page)).toBeVisible();
};
const reminders = (page: Page) =>
  page.getByTestId('reminders-button').evaluate((el) => el.getAttribute('aria-label') ?? el.textContent ?? '').catch(() => 'absent');

async function createSpace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
}

interface Seeded {
  alpha: { id: string; rev: number };
  beta: { id: string; rev: number };
}
/** Deux projets : « Alpha » avec deux actions dont une en retard, « Bêta » clôturé. */
async function seed(page: Page): Promise<Seeded> {
  const alpha = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: addDays(isoToday(), -3) } });
  await api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Écrire la note', fields: { echeance: addDays(isoToday(), 2) } });
  const beta = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Bêta', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'projects.close', { id: beta.id, rev: beta.rev, kind: 'approved', comment: 'Terminé' });
  return { alpha, beta };
}
const rev = async (page: Page, id: string) => (await api<{ project: { rev: number } }>(page, 'projects.get', { id })).project.rev;

test('supprimer à la souris et au clavier, retrouver, restaurer, relancer, avis du projet ouvert', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await applyHostedDisplay(app);
  console.log(`[e2e] a5 : fenêtre ${await page.evaluate(() => { const w = globalThis as unknown as { innerWidth: number; innerHeight: number }; return `${w.innerWidth}x${w.innerHeight}`; })} px utiles`);
  await createSpace(page, join(s.workspaces, 'Projets'), 'Projets');
  const { alpha, beta } = await seed(page);
  await goProjects(page);
  await page.getByRole('button', { name: 'Tous', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toHaveCount(1);
  await expect(page.locator('.project-card', { hasText: 'Bêta' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Supprimés/ })).toHaveCount(0); // aucun mot nouveau tant qu'on ne supprime rien
  await expect.poll(() => reminders(page)).toContain('2');

  // « Fiche projet » → « Supprimer le projet… » à la souris : focus initial sur « Annuler », Échap ferme et rend le focus.
  await page.getByRole('button', { name: 'Actifs', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await ongletProjet(page, 'Fiche projet');
  const trigger = page.getByRole('button', { name: 'Supprimer le projet « Alpha »' });
  await shot(page, 'a5-projet-corbeille-01-fiche', { hideNotifications: true });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Supprimer le projet « Alpha » ?' })).toBeVisible();
  await expect(dialog).toContainText('Rien n’est effacé');
  await expect(dialog).toContainText('2 éléments');
  await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused();
  await shot(page, 'a5-projet-corbeille-02-confirmation', { hideNotifications: true });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  // Confirmation au clavier seul : Tab jusqu'à « Supprimer le projet », Entrée.
  await trigger.click();
  await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Supprimer le projet', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();

  // Après : la page « Projets », son titre a le focus, le message dit où retrouver le projet.
  await expect(title(page)).toBeFocused();
  await expect(page.getByTestId('projects-notice')).toContainText('« Alpha » a été supprimé. Rien n’est effacé : retrouvez-le dans « Projets », rubrique « Supprimés ».');
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Tous', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toHaveCount(0);
  await expect(page.locator('.project-card', { hasText: 'Bêta' })).toHaveCount(1);
  await expect(nav(page).getByRole('button', { name: 'Alpha' })).toHaveCount(0);
  await expect.poll(() => reminders(page)).not.toContain('2');
  await nav(page).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.getByText('Relancer le fournisseur')).toHaveCount(0);
  const overview = await api<{ rows: { projectId: string }[] }>(page, 'portfolio.overview', { today: isoToday(), includeClosed: true });
  expect(overview.rows.map((r) => r.projectId)).not.toContain(alpha.id);

  // Puce « Supprimés (1) » : atteinte au clavier, liste avec date et personne.
  await goProjects(page);
  const chip = page.getByRole('button', { name: 'Supprimés (1)' });
  await expect(chip).toBeVisible();
  await chip.focus();
  await page.keyboard.press('Enter');
  const list = page.getByTestId('trashed-projects');
  await expect(list.locator('tr', { hasText: 'Alpha' })).toContainText(/le .* par /);
  await expect(page.getByRole('button', { name: /définitivement|Vider/ })).toHaveCount(0);
  await shot(page, 'a5-projet-corbeille-03-liste', { hideNotifications: true });

  // Restaurer à la souris : message, ligne partie, focus au titre (c'était la dernière), Alpha revient avec ses actions et son retard.
  await page.getByRole('button', { name: 'Restaurer Alpha' }).click();
  await expect(page.getByTestId('projects-notice')).toContainText('« Alpha » a été restauré : il revient dans vos projets.');
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole('button', { name: /^Supprimés/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Actifs', exact: true }).click();
  const card = page.locator('.project-card', { hasText: 'Alpha' });
  await expect(card).toContainText('1 élément en retard');
  await expect.poll(() => reminders(page)).toContain('2');

  // Restaurer au clavier : supprimé par le pont, puce, « Restaurer Alpha » au clavier.
  await api(page, 'projects.delete', { id: alpha.id, rev: await rev(page, alpha.id) });
  await expect(page.getByRole('button', { name: 'Supprimés (1)' })).toBeVisible();
  await page.getByRole('button', { name: 'Supprimés (1)' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Restaurer Alpha' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('projects-notice')).toContainText('« Alpha » a été restauré');
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();

  // Un projet clôturé supprimé puis restauré reste clôturé.
  await api(page, 'projects.delete', { id: beta.id, rev: await rev(page, beta.id) });
  await expect(page.getByRole('button', { name: 'Supprimés (1)' })).toBeVisible();
  await page.getByRole('button', { name: 'Supprimés (1)' }).click();
  await expect(page.getByTestId('trashed-projects').locator('tr', { hasText: 'Bêta' })).toContainText('Clôturé');
  await shot(page, 'a5-projet-corbeille-04-cloture', { hideNotifications: true });
  await page.getByRole('button', { name: 'Restaurer Bêta' }).click();
  await page.getByRole('button', { name: 'Clôturés', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Bêta' })).toBeVisible();
  expect((await api<{ project: { status: string } }>(page, 'projects.get', { id: beta.id })).project.status).toBe('closed');

  // Relance complète : mêmes états.
  await api(page, 'projects.delete', { id: alpha.id, rev: await rev(page, alpha.id) });
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await goProjects(page);
  await expect(page.getByRole('button', { name: 'Supprimés (1)' })).toBeVisible();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toHaveCount(0);

  // Projet supprimé pendant qu'il est ouvert : restauré d'abord, ouvert, puis supprimé par le pont → l'avis.
  await page.getByRole('button', { name: 'Supprimés (1)' }).click();
  await page.getByRole('button', { name: 'Restaurer Alpha' }).click();
  await page.getByRole('button', { name: 'Actifs', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets).join('\n')).toContain('Fiche projet');
  await api(page, 'projects.delete', { id: alpha.id, rev: await rev(page, alpha.id) });
  const notice = page.getByTestId('trashed-project-notice');
  await expect(notice.getByRole('heading', { name: '« Alpha » est supprimé' })).toBeVisible();
  await expect(notice).toBeFocused();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await shot(page, 'a5-projet-corbeille-05-avis', { hideNotifications: true });

  // Leçon 6 : rien d'Alpha ne reste quand on ouvre Bêta.
  await notice.getByRole('button', { name: 'Retour aux projets' }).click();
  await expect(title(page)).toBeVisible();
  await page.getByRole('button', { name: 'Clôturés', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Bêta' }).click();
  await expect(page.getByRole('heading', { name: /Bêta/, level: 1 })).toBeVisible();
  await expect(page.getByTestId('trashed-project-notice')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Alpha');

  // « Restaurer le projet » depuis l'avis (lien profond par le menu des projets supprimés).
  await goProjects(page);
  await page.getByRole('button', { name: 'Supprimés (1)' }).click();
  await page.getByRole('button', { name: 'Restaurer Alpha' }).click();
  await page.getByRole('button', { name: 'Actifs', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await api(page, 'projects.delete', { id: alpha.id, rev: await rev(page, alpha.id) });
  await page.getByTestId('trashed-project-notice').getByRole('button', { name: 'Restaurer le projet' }).click();
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets).join('\n')).toContain('Fiche projet');
  await app.close();
});

test('équipe : Observateur et Contributeur n’ont ni la section ni la puce ; le Responsable de projet supprime et restaure ; aucun refus au Journal', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await nav(page).getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Une action' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const accounts: Record<string, string> = {};
  for (const [key, name] of [['observateur', 'Olivia'], ['contributeur', 'Chloé'], ['responsable-projet', 'Rémi']] as const) {
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle ${name}`, fromPreset: key });
    await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    accounts[key] = acc.id;
  }
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  for (const [key, name] of [['observateur', 'Olivia'], ['contributeur', 'Chloé']] as const) {
    await api(page, 'access.selectAccount', { accountId: accounts[key] });
    await expect(page.getByTestId('current-account')).toContainText(name);
    await goProjects(page);
    await expect(page.getByRole('button', { name: /^Supprimés/ })).toHaveCount(0);
    await page.locator('.project-card', { hasText: 'Alpha' }).click();
    await ongletProjet(page, 'Fiche projet');
    await expect(page.getByRole('heading', { name: 'Supprimer ce projet' })).toBeVisible();
    await expect(page.getByText('Vous n’avez pas le droit de supprimer ce projet.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Supprimer le projet/ })).toHaveCount(0);
    await shot(page, `a5-projet-corbeille-06-droits-${key}`, { hideNotifications: true });
  }

  await api(page, 'access.selectAccount', { accountId: accounts['responsable-projet'] });
  await expect(page.getByTestId('current-account')).toContainText('Rémi');
  await goProjects(page);
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Supprimer le projet « Alpha »' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer le projet', exact: true }).click();
  await expect(title(page)).toBeFocused();
  await page.getByRole('button', { name: 'Supprimés (1)' }).click();
  await page.getByRole('button', { name: 'Restaurer Alpha' }).click();
  await expect(page.getByTestId('projects-notice')).toContainText('« Alpha » a été restauré');

  // Un compte sans le droit de restaurer ne voit pas la puce quand un projet est supprimé (l'API ne lui rend rien).
  await api(page, 'projects.delete', { id: alpha.id, rev: await rev(page, alpha.id) });
  await api(page, 'access.selectAccount', { accountId: accounts['observateur'] });
  await goProjects(page);
  await expect(page.getByRole('button', { name: /^Supprimés/ })).toHaveCount(0);
  await page.goto(page.url()); // aucun effet attendu : l'écran reste utilisable
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });

  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  const denials = events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId);
  expect(denials).toEqual([]);
  await app.close();
});
