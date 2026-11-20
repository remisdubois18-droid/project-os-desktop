/**
 * T9a — espace d'équipe, comptes limités : les favoris sont ceux d'un compte, pas d'un autre (leçon 6), et un compte qui
 * ne peut pas lister un projet n'en voit jamais le nom — ni dans « Favoris », ni dans « Récents » — même si son propre
 * document de préférences en porte l'identifiant (ce que l'application ne montre pas, on ne le révèle pas). Aucun refus
 * n'est inscrit au Journal par l'étoile ou les blocs.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletsProjet } from './helpers/onglets-projet';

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

const READ = { kind: 'nature', nature: 'read' } as const;
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const favorites = (page: Page) => page.getByRole('region', { name: 'Favoris' });
const recents = (page: Page) => page.getByRole('region', { name: 'Récents' });

test('comptes limités : favoris propres à chaque compte, aucun nom de projet non listable', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await nav(page).getByRole('button', { name: 'Aide', exact: true }).click();

  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha confidentiel', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const bravo = await api<{ id: string }>(page, 'projects.create', { name: 'Bravo', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const member = async (name: string, permissions: unknown[] | null) => {
    await api(page, 'access.selectAccount', { accountId: owner.id });
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
    if (permissions) {
      const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle de ${name}`, permissions });
      await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
    }
    return acc;
  };
  // Gil lit seulement Bravo ; Alpha n'est pas listable pour lui.
  const gil = await member('Gil', [{ grant: READ, scope: { kind: 'project', projectId: bravo.id } }]);
  await api(page, 'access.selectAccount', { accountId: owner.id });
  const seq0 = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

  // Le propriétaire garde Alpha en favori et le rouvre (récent).
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Projets', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Mettre en favori : Alpha confidentiel' }).click();
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Alpha confidentiel']);
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Alpha confidentiel' }).click();
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets).join('\n')).toContain('Fiche projet');
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(recents(page).locator('.project-card-title')).toHaveText(['Alpha confidentiel']);

  // Changement de compte : les favoris du propriétaire ne sont pas ceux de Gil.
  await api(page, 'access.selectAccount', { accountId: gil.id });
  await expect(page.getByTestId('current-account')).toContainText('Gil');
  await expect(favorites(page)).toHaveCount(0);
  await expect(recents(page)).toHaveCount(0);
  await expect(page.getByText('Alpha confidentiel')).toHaveCount(0);

  // Gil écrit lui-même un document qui porte l'identifiant d'Alpha : le nom d'Alpha n'apparaît nulle part.
  const doc = { format: 'project-os/ui-projects', version: 1, favorites: [alpha.id, bravo.id], recent: [alpha.id, bravo.id] };
  // Sur ce poste le jeton appartient au propriétaire : l'écriture de Gil se garde sur le poste (même chemin que l'écran).
  const writesTo = (await api<{ writesTo: string }>(page, 'ui.getPreferences')).writesTo;
  await api(page, writesTo === 'station' ? 'ui.setStationPreferences' : 'ui.setPreferences', { scope: 'projects', data: doc });
  // Une écriture du poste n'émet pas d'avis de changement : la page se relit en la rouvrant (l'écran, lui, relit après chacune de ses écritures).
  await nav(page).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Bravo']);
  await expect(recents(page).locator('.project-card-title')).toHaveText(['Bravo']);
  await expect(page.getByText('Alpha confidentiel')).toHaveCount(0);
  expect(await page.content()).not.toContain(alpha.id);
  // Gil met Bravo en favori de la liste : l'étoile marche pour un compte limité.
  await favorites(page).getByRole('button', { name: 'Retirer des favoris : Bravo' }).click();
  await expect(favorites(page)).toHaveCount(0);

  // Retour au propriétaire : ses favoris sont retrouvés, inchangés.
  await api(page, 'access.selectAccount', { accountId: owner.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille');
  await expect(favorites(page).locator('.project-card-title')).toHaveText(['Alpha confidentiel']);

  // Sans compte choisi : la page ne liste aucun projet (refus déjà existant, avant T9a), donc aucune étoile ni bloc.
  await api(page, 'access.leaveAccount');
  await nav(page).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.mark-star')).toHaveCount(0);
  await expect(favorites(page)).toHaveCount(0);
  await api(page, 'access.selectAccount', { accountId: owner.id });

  // Aucun refus n'a été inscrit au Journal par les étoiles, les blocs ou les récents.
  const after = await api<{ seq: number; action: string; summary: string }[]>(page, 'history.list', { limit: 200 });
  const news = after.filter((e) => e.seq > seq0);
  // Seul refus possible : la lecture de la liste que la page faisait déjà avant T9a (aucun compte choisi) ; jamais une préférence.
  const denied = news.filter((e) => e.action === 'access.denied').map((e) => (e as unknown as { data: { capability: string } }).data.capability);
  expect(denied.filter((c) => c !== 'projects.list')).toEqual([]);
  expect(news.map((e) => e.summary).join(' ')).not.toMatch(/favori|récent/i);
  await app.close();
});
