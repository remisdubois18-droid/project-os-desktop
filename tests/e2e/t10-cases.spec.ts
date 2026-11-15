/**
 * T10c — cases des listes à cocher dans « Rechercher », application assemblée, deux comptes : le compte qui lit la carte et sa liste
 * à cocher trouve la case (famille « Cases à cocher », ligne « sur la carte « … » ») et ouvre la fiche ; le compte qui lit la carte
 * sans sa liste à cocher la trouve par son titre, jamais par un mot d'une case (ni ligne, ni extrait, ni nombre).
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

const TITLE = 'Chercher dans les projets, les cartes et les réunions';
const dialog = (page: Page) => page.getByRole('dialog', { name: TITLE });
const field = (page: Page) => dialog(page).getByRole('combobox', { name: TITLE });
const options = (page: Page) => dialog(page).getByRole('listbox').getByRole('option');
const status = (page: Page) => dialog(page).getByRole('status');
const searchButton = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Rechercher', exact: true });

test('cases à cocher : lues par qui lit la liste, absentes pour qui ne la lit pas', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Projet pomme', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const carte = await api<{ id: string }>(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Plan des cartons' });
  await api(page, 'checklist.add', { itemId: carte.id, text: 'Réserver le camion de déménagement' });

  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Cartes sans listes à cocher',
    permissions: ['items.get', 'projects.get', 'items.list'].map((method) => ({ grant: { kind: 'capability', method }, scope: { kind: 'workspace' } })),
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });

  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await expect(page.getByTestId('menu-model-choice')).toBeHidden();

  // Le compte qui lit tout : la case est trouvée ; un clic ouvre la carte.
  await searchButton(page).click();
  await field(page).fill('camion');
  await expect(status(page)).toHaveText('1 résultat');
  await expect(dialog(page).getByRole('group', { name: 'Cases à cocher' }).getByRole('option')).toContainText('sur la carte « Plan des cartons »');
  await options(page).first().click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('dialog').getByLabel('Titre')).toHaveValue('Plan des cartons');
  await page.keyboard.press('Escape');

  // Le compte qui lit la carte sans sa liste à cocher : la carte par son titre, jamais la case.
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await searchButton(page).click();
  await field(page).fill('cartons');
  await expect(status(page)).toHaveText('1 résultat');
  await expect(options(page).first()).toContainText('Plan des cartons');
  await field(page).fill('camion');
  await expect(status(page)).toContainText('Aucun résultat pour « camion ».');
  await field(page).fill('cartons camion');
  await expect(status(page)).toContainText('Aucun résultat pour « cartons camion ».');
  await expect(dialog(page)).not.toContainText(/déménagement/);
  await page.keyboard.press('Escape');
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await app.close();
});
