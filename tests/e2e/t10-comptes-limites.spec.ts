/**
 * T10a — comptes limités, application assemblée, mode équipe : un compte à lecture partielle cherche un mot présent dans un projet
 * et une carte qu'il ne lit pas : ni ligne, ni nom, ni nombre. Changer de compte ferme et vide la fenêtre (aucun résultat de
 * l'ancien compte, même pendant le chargement) ; un compte non choisi voit une phrase et **la méthode n'est pas appelée** (aucun
 * refus inscrit au Journal). Essai écrit dans la même passe que le code.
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
const searchButton = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Rechercher', exact: true });

test('lecture partielle : ni ligne, ni nom, ni nombre d’un objet qu’on ne lit pas ; changement de compte : fenêtre fermée et vide ; compte non choisi : phrase, aucun refus', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha ouvert', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const secret = await api<{ id: string }>(page, 'projects.create', { name: 'Projet confidentiel pomme', code: 'CONF', description: 'pomme secrète', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action pomme visible' });
  await api(page, 'items.create', { projectId: secret.id, typeKey: 'action', title: 'Action pomme cachée' });
  await api(page, 'items.create', { projectId: secret.id, typeKey: 'decision', title: 'Décision pomme cachée' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture d’Alpha', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha.id } }] });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  // Lou : seul ce qu'il lit.
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await searchButton(page).click();
  await expect(dialog(page)).toContainText('Les résultats ne montrent que ce que votre compte peut lire.');
  await field(page).fill('pomme');
  await expect(dialog(page).getByRole('status')).toHaveText('1 résultat');
  await expect(options(page)).toHaveCount(1);
  await expect(options(page).first()).toContainText('Action pomme visible');
  await expect(dialog(page)).not.toContainText(/confidentiel|cachée|CONF|secrète/);
  await expect(page.locator('body')).not.toContainText(/Projet confidentiel|cachée/);
  // Un mot qui n'existe que dans ce qu'il ne lit pas : aucun résultat, et la phrase ne cite aucun nombre.
  await field(page).fill('confidentiel');
  await expect(dialog(page).getByRole('status')).toContainText('Aucun résultat pour « confidentiel ».');
  await expect(options(page)).toHaveCount(0);
  // Changer de compte ferme la fenêtre ; elle se rouvre vide (aucun résultat de l'ancien compte).
  await field(page).fill('pomme');
  await expect(dialog(page).getByRole('status')).toHaveText('1 résultat');
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille');
  await expect(dialog(page)).toBeHidden();
  await searchButton(page).click();
  await expect(field(page)).toHaveValue('');
  await expect(options(page)).toHaveCount(0);
  await field(page).fill('pomme');
  await expect(dialog(page).getByRole('status')).toHaveText('4 résultats');
  await page.keyboard.press('Escape');

  // Aucun compte choisi : une phrase, la méthode n'est pas appelée, aucun refus inscrit.
  await api(page, 'access.leaveAccount');
  await expect(dialog(page)).toBeHidden();
  await searchButton(page).click();
  await field(page).fill('pomme');
  await expect(dialog(page).getByRole('status')).toHaveText('Choisissez d’abord votre compte pour chercher.');
  await page.keyboard.press('Escape');
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  // Compte non choisi : le cadre de l'espace relit lui-même la liste des projets (refus déjà connu, étranger à la recherche) ; la
  // recherche, elle, n'appelle pas la méthode : aucun refus `search.run`.
  const denials = events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId);
  expect(denials).not.toContain('search.run');
  expect(denials.every((d) => d === 'projects.list')).toBe(true);
  await app.close();
});
