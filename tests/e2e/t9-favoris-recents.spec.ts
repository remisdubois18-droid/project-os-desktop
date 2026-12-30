/**
 * T9a — favoris et récents de la page « Projets » (UC-04, UC-05 en partie), application assemblée, souris réelle puis
 * clavier : mettre en favori, retirer (le focus ne se perd pas), relancer et retrouver ses favoris, ouvrir trois projets et
 * lire l'ordre des récents, rouvrir le premier (rien d'écrit), « Vider les récents », projet supprimé puis restauré,
 * projet clôturé (statut visible même avec le filtre « Actifs »). Aucun essai ne dépend du jour.
 * Leçon 4 : l'étoile est un bouton à `aria-pressed` : on clique, puis on attend l'état.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletsProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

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

const title = (page: Page) => page.getByRole('heading', { name: 'Projets', level: 1 });
const goProjects = async (page: Page) => {
  await rubrique(page, 'Projets');
  await expect(title(page)).toBeVisible();
};
const favorites = (page: Page) => page.getByRole('region', { name: 'Favoris' });
const recents = (page: Page) => page.getByRole('region', { name: 'Récents' });
const grid = (page: Page) => page.locator('.project-grid:not(.mark-grid)');
const star = (page: Page, name: string, pressed = false) => page.getByRole('button', { name: `${pressed ? 'Retirer des favoris' : 'Mettre en favori'} : ${name}` });
const prefsRev = async (page: Page) =>
  (await api<{ entries: { scope: string; rev: number }[] }>(page, 'ui.getPreferences')).entries.find((e) => e.scope === 'projects')?.rev ?? 0;

async function createSpace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}
const create = (page: Page, name: string) => api<{ id: string; rev: number }>(page, 'projects.create', { name, methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
const rev = async (page: Page, id: string) => (await api<{ project: { rev: number } }>(page, 'projects.get', { id })).project.rev;
async function open(page: Page, name: string) {
  await grid(page).locator('.project-card', { hasText: name }).click();
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets).join('\n')).toContain('Fiche projet');
}

test('favoris et récents : mettre, retirer, relancer, ordre, vider, supprimer et restaurer, clôturer', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await createSpace(page, join(s.workspaces, 'Marques'), 'Marques');
  const alpha = await create(page, 'Alpha');
  const beta = await create(page, 'Bêta');
  const gamma = await create(page, 'Gamma');
  await goProjects(page);

  // Rien de nouveau tant qu'on n'a rien gardé : ni bloc, ni titre ajouté.
  await expect(grid(page).locator('.project-card')).toHaveCount(3);
  await expect(favorites(page)).toHaveCount(0);
  await expect(recents(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Liste des projets' })).toHaveCount(0);
  await expect(page.getByRole('searchbox', { name: 'Rechercher un projet' })).toHaveCount(0); // moins de 6 projets

  // Mettre en favori à la souris : l'état passe à « enfoncé » (on clique, puis on attend l'état).
  await star(page, 'Alpha').click();
  await expect(star(page, 'Alpha', true).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(favorites(page)).toBeVisible();
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Alpha']);
  await expect(page.getByTestId('project-marks-announce')).toHaveText('« Alpha » est dans vos favoris.');
  // Le bouton d'étoile suit celui de la carte (ordre de tabulation : carte, puis étoile).
  const li = grid(page).locator('li', { hasText: 'Alpha' });
  await li.locator('.project-card').focus();
  await page.keyboard.press('Tab');
  await expect(li.locator('.mark-star')).toBeFocused();
  await star(page, 'Bêta').click();
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Alpha', 'Bêta']);
  await shot(page, 't9-favoris-01-bloc', { hideNotifications: true });

  // Retirer depuis le bloc : le focus va à l'étoile du même projet dans la liste (leçon 5).
  await favorites(page).getByRole('button', { name: 'Retirer des favoris : Alpha' }).click();
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Bêta']);
  await expect(star(page, 'Alpha')).toHaveAttribute('aria-pressed', 'false');
  await expect(star(page, 'Alpha')).toBeFocused();
  // Dernier favori retiré : le bloc disparaît, le focus reste sur l'étoile de la liste.
  await favorites(page).getByRole('button', { name: 'Retirer des favoris : Bêta' }).click();
  await expect(favorites(page)).toHaveCount(0);
  await expect(star(page, 'Bêta')).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Liste des projets' })).toHaveCount(0);

  // Au clavier : Entrée sur l'étoile.
  await star(page, 'Gamma').focus();
  await page.keyboard.press('Enter');
  await expect(star(page, 'Gamma', true).first()).toHaveAttribute('aria-pressed', 'true');

  // Relance complète : les favoris sont retrouvés.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await goProjects(page);
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Gamma']);
  await star(page, 'Gamma', true).first().focus();
  await favorites(page).getByRole('button', { name: 'Retirer des favoris : Gamma' }).click();
  await expect(favorites(page)).toHaveCount(0);

  // D-644 : « Récents » paraît avec le champ de recherche, à partir de six projets actifs (il en reste six après une suppression).
  for (const nom of ['Delta', 'Epsilon', 'Zêta', 'Thêta']) await create(page, nom);
  await rubrique(page, 'Vue d’ensemble');
  await goProjects(page);
  // Récents : trois projets ouverts, le dernier ouvert en tête ; rouvrir le premier n'écrit rien.
  await open(page, 'Alpha');
  await goProjects(page);
  await open(page, 'Bêta');
  await goProjects(page);
  await open(page, 'Gamma');
  await goProjects(page);
  await expect(recents(page).locator('.project-card-title')).toHaveText(['Gamma', 'Bêta', 'Alpha']);
  await shot(page, 't9-favoris-02-recents', { hideNotifications: true });
  const before = await prefsRev(page);
  await open(page, 'Gamma');
  await page.waitForTimeout(800); // attente voulue : vérification négative : rouvrir n'écrit rien
  expect(await prefsRev(page)).toBe(before);
  await goProjects(page);
  await expect(recents(page).locator('.project-card-title')).toHaveText(['Gamma', 'Bêta', 'Alpha']);
  // Rouvrir un autre le remonte en tête.
  await open(page, 'Alpha');
  await goProjects(page);
  await expect(recents(page).locator('.project-card-title')).toHaveText(['Alpha', 'Gamma', 'Bêta']);
  // Un récent est un raccourci : ni nombre ni état de plus (la carte de la liste est inchangée).
  await expect(grid(page).locator('.project-card', { hasText: 'Alpha' })).toContainText('0 en cours ou à faire · 0 terminé');

  // Projet supprimé : il disparaît des blocs ; restauré : il revient à sa place.
  await star(page, 'Bêta').click();
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Bêta']);
  await api(page, 'projects.delete', { id: beta.id, rev: await rev(page, beta.id) });
  await expect(favorites(page)).toHaveCount(0);
  await expect(recents(page).locator('.project-card-title')).toHaveText(['Alpha', 'Gamma']);
  await page.getByRole('button', { name: 'Supprimés (1)' }).click();
  await page.getByRole('button', { name: 'Restaurer Bêta' }).click();
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Bêta']);
  await expect(recents(page).locator('.project-card-title')).toHaveText(['Alpha', 'Gamma', 'Bêta']);

  // Projet clôturé : statut visible dans le bloc même avec le filtre « Actifs ».
  await api(page, 'projects.close', { id: beta.id, rev: await rev(page, beta.id), kind: 'approved', comment: 'Terminé' });
  await expect(grid(page).locator('.project-card', { hasText: 'Bêta' })).toHaveCount(0); // « Actifs » : la liste ne le montre plus
  await expect(favorites(page).locator('.mark-card', { hasText: 'Bêta' })).toContainText('Clôturé');
  await expect(recents(page).locator('.mark-card', { hasText: 'Bêta' })).toContainText('Clôturé');

  // Vider les récents : le bloc part, le focus va au titre « Projets » ; les favoris restent.
  await recents(page).getByRole('button', { name: 'Vider les récents (liste des projets récents)' }).click();
  await expect(recents(page)).toHaveCount(0);
  await expect(title(page)).toBeFocused();
  await expect(page.getByTestId('project-marks-announce')).toHaveText('La liste des récents est vide.');
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Bêta']);
  // Aucune trace d'un projet : le Journal du projet ne cite rien de tout cela.
  const journal = await api<{ summary: string }[]>(page, 'history.list', { projectId: alpha.id, limit: 100 });
  expect(journal.map((e) => e.summary).join(' ')).not.toMatch(/favori|récent/i);
  void gamma;
  await app.close();
});
