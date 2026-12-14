/**
 * T9a — chercher un projet par son nom ou son code (UC-04, UC-05 en partie), application assemblée : le champ n'existe
 * qu'à partir de 6 projets dans la liste du filtre choisi ; accents et majuscules sans effet ; plusieurs mots ; un code ;
 * aucun résultat (phrase dite) ; la recherche s'ajoute au choix « Actifs / Clôturés / Archivés / Tous » ; les blocs
 * « Favoris » et « Récents » sont masqués pendant la recherche ; Échap vide le champ et le focus y reste ; la vue
 * « Supprimés » n'a pas de champ ; le texte n'est jamais gardé d'une page à l'autre.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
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
const title = (page: Page) => page.getByRole('heading', { name: 'Projets', level: 1 });
const goProjects = async (page: Page) => {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(title(page)).toBeVisible();
};
const field = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un projet' });
const status = (page: Page) => page.getByTestId('project-search-status');
const names = (page: Page) => page.locator('.project-grid:not(.mark-grid) .project-card-title');
const filterBtn = (page: Page, name: string) => page.getByRole('group', { name: 'Filtrer les projets' }).getByRole('button', { name, exact: true });

async function createSpace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
}
const create = (page: Page, name: string, code?: string) =>
  api<{ id: string; rev: number }>(page, 'projects.create', { name, ...(code ? { code } : {}), methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
const rev = async (page: Page, id: string) => (await api<{ project: { rev: number } }>(page, 'projects.get', { id })).project.rev;

test('chercher un projet : seuil, accents, mots, code, aucun résultat, filtres, blocs masqués, Échap, supprimés', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await createSpace(page, join(s.workspaces, 'Recherche'), 'Recherche');
  // Cinq projets actifs : pas de champ (le seuil est à 6).
  await create(page, 'Gestion des événements', 'GEV');
  await create(page, 'Budget annuel');
  await create(page, 'Déménagement du service');
  await create(page, 'Étude de marché', 'ZZ-42');
  await create(page, 'Gestion de crise');
  await goProjects(page);
  await expect(names(page)).toHaveCount(5);
  await expect(field(page)).toHaveCount(0);
  // Le sixième : le champ apparaît.
  const plan = await create(page, 'Plan de formation');
  await expect(field(page)).toBeVisible();
  await expect(names(page)).toHaveCount(6);
  await expect(status(page)).toHaveText('');
  await shot(page, 't9-recherche-01-champ', { hideNotifications: true });

  // Nom, sans tenir compte des majuscules.
  await field(page).fill('gestion');
  await expect(names(page)).toHaveCount(2);
  await expect(status(page)).toHaveText('2 projets trouvés');
  // Accents et majuscules : « EVENEMENTS » trouve « événements ».
  await field(page).fill('EVENEMENTS');
  await expect(names(page)).toHaveText(['Gestion des événements · GEV']);
  await expect(status(page)).toHaveText('1 projet trouvé');
  // Plusieurs mots, dans le désordre.
  await field(page).fill('crise gestion');
  await expect(names(page)).toHaveText(['Gestion de crise']);
  // Un code.
  await field(page).fill('zz-42');
  await expect(names(page)).toHaveText(['Étude de marché · ZZ-42']);
  await field(page).fill('gev');
  await expect(names(page)).toHaveText(['Gestion des événements · GEV']);
  // Aucun résultat : la phrase est dite.
  await field(page).fill('xyz introuvable');
  await expect(names(page)).toHaveCount(0);
  await expect(status(page)).toHaveText('Aucun projet trouvé.');

  // Les blocs sont masqués pendant la recherche ; Échap vide le champ, le focus y reste, les blocs reviennent.
  await field(page).fill('');
  await page.getByRole('button', { name: 'Mettre en favori : Gestion de crise' }).click();
  await expect(page.getByRole('region', { name: 'Favoris' })).toBeVisible();
  await field(page).fill('crise');
  await expect(page.getByRole('region', { name: 'Favoris' })).toHaveCount(0);
  await expect(names(page)).toHaveText(['Gestion de crise']);
  await field(page).press('Escape');
  await expect(field(page)).toHaveValue('');
  await expect(field(page)).toBeFocused();
  await expect(names(page)).toHaveCount(6);
  await expect(page.getByRole('region', { name: 'Favoris' })).toBeVisible();

  // La recherche s'ajoute au choix « Actifs / Clôturés / Archivés / Tous ».
  const old = await create(page, 'Ancienne gestion');
  await api(page, 'projects.close', { id: old.id, rev: await rev(page, old.id), kind: 'approved', comment: 'Terminé' });
  await filterBtn(page, 'Tous').click();
  await field(page).fill('gestion');
  await expect(names(page)).toHaveCount(3);
  await filterBtn(page, 'Actifs').click();
  await expect(field(page)).toHaveValue('gestion');
  await expect(names(page)).toHaveCount(2);
  // Sous « Clôturés » : un seul projet, donc pas de champ, et aucun texte caché ne filtre la liste ni ne revient.
  await filterBtn(page, 'Clôturés').click();
  await expect(field(page)).toHaveCount(0);
  await expect(names(page)).toHaveText(['Ancienne gestion']);
  await filterBtn(page, 'Actifs').click();
  await expect(field(page)).toHaveValue('');
  await expect(names(page)).toHaveCount(6);

  // Vue « Supprimés » : pas de champ ; le texte est vidé en y entrant.
  await field(page).fill('plan');
  await expect(names(page)).toHaveCount(1);
  await api(page, 'projects.delete', { id: plan.id, rev: await rev(page, plan.id) });
  await expect(page.getByRole('button', { name: 'Supprimés (1)' })).toBeVisible();
  await page.getByRole('button', { name: 'Supprimés (1)' }).click();
  await expect(field(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Restaurer Plan de formation' }).click();
  await filterBtn(page, 'Actifs').click();
  await expect(field(page)).toHaveValue('');
  await expect(names(page)).toHaveCount(6);

  // Le texte cherché n'est jamais gardé d'une page à l'autre.
  await field(page).fill('budget');
  await expect(names(page)).toHaveCount(1);
  await nav(page).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await goProjects(page);
  await expect(field(page)).toHaveValue('');
  await expect(names(page)).toHaveCount(6);
  await app.close();
});
