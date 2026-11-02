/**
 * Chantier U — revue MC69-U-2 : en espace d'équipe, un compte limité à un projet ouvre l'écran « Projets » (carte avec
 * les retards, R1) et la fiche d'une réunion (participants de la tenue, R3) **sans** qu'aucun refus ne soit inscrit au
 * Journal : l'interface lit le droit sans trace (`access.myPermissions`) avant `portfolio.overview` et `meetings.get`.
 * Comptes : « Bob » (responsable d'Alpha, lit tout) ; « Carole » (lit le projet et ses éléments, **sans**
 * `meetings.get`, MC71-UB-1) ; « Dana » (Valideur : change les statuts sans pouvoir modifier, MC69-U-4, MC71-UB-2).
 * Déterministe (LIV-20261006-0735-U) : la préparation se fait sur l'Aide (écran sans lecture), jamais pendant un
 * chargement de « Mon travail » ; un refus inattendu est affiché avec sa méthode, son compte et son projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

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

test('comptes limités à un projet : écran Projets, fiche de réunion, Valideur, sans refus inscrit au Journal', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  // Préparation sur l'Aide : aucun chargement de « Mon travail » ne court pendant les changements de compte.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  // Préparation par l'API (données fictives) : deux projets, une réunion dans Alpha, un compte « Bob » responsable d'Alpha.
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Beta', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'meetings.schedule', { projectId: alpha.id, typeKey: 'reunion', title: 'Comité de suivi', date: '2099-01-15' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Responsable d’Alpha', fromPreset: 'responsable-projet' });
  await api(page, 'access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
  await api(page, 'items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Choisir le prestataire', fields: { decideur: 'Alex Durand', date_decision: '2026-10-01' } });
  const carole = await api<{ id: string }>(page, 'access.createAccount', { name: 'Carole' });
  const lecture = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture des projets et des éléments',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: carole.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });
  // Projet à phases lu par Carole, sans droit `phases.overview` (garde de la lecture des phases, MC72-U-3).
  const gamma = await api<{ id: string }>(page, 'projects.create', { name: 'Gamma', methodKey: 'builtin.phases', fields: {} });
  await api(page, 'access.assign', { accountId: carole.id, roleId: lecture.id, scope: { kind: 'project', projectId: gamma.id } });
  const dana = await api<{ id: string }>(page, 'access.createAccount', { name: 'Dana' });
  const valideur = await api<{ id: string }>(page, 'access.createRole', { name: 'Valideur d’Alpha', fromPreset: 'valideur' });
  await api(page, 'access.assign', { accountId: dana.id, roleId: valideur.id, scope: { kind: 'project', projectId: alpha.id } });
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;
  await api(page, 'access.selectAccount', { accountId: bob.id });
  await expect(page.getByTestId('current-account')).toContainText('Bob');

  // Bob : écran Projets (carte d'Alpha), puis la fiche de la réunion d'Alpha.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await page.getByRole('tab', { name: 'Registre des réunions' }).click();
  await page.getByRole('button', { name: 'Comité de suivi' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: /Comité de suivi/ })).toBeVisible();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Alpha' })).toBeVisible();

  // Carole : fiche de la réunion sans droit `meetings.get` (participants de la tenue non lus, aucun refus inscrit).
  await api(page, 'access.selectAccount', { accountId: carole.id });
  await expect(page.getByTestId('current-account')).toContainText('Carole');
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Alpha' }).click();
  await page.getByRole('tab', { name: 'Registre des réunions' }).click();
  await page.getByRole('button', { name: 'Comité de suivi' }).click();
  await expect(dialog.getByRole('heading', { name: /Comité de suivi/ })).toBeVisible();
  await expect(dialog.getByTestId('held-participants')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Gamma' }).click();
  await expect(page.getByRole('heading', { name: /Gamma/ })).toBeVisible();
  await expect(page.locator('[data-cockpit="activite"]')).toContainText('Votre compte ne lit pas l’historique de ce projet.');
  // T8 (répartition des cartes du tableau sous le tableau de bord) : attendre la fin de ses lectures avant de changer de compte,
  // comme l'essai le fait ailleurs (aucun chargement ne court pendant un changement de compte ; course connue du produit, D-113).
  await expect(page.getByTestId('board-spread-block').first()).toBeVisible();

  // Dana (Valideur) : titre modifié, puis « Enregistrer la décision » : statut changé, saisie gardée, aucune tentative
  // d'enregistrement refusée.
  await api(page, 'access.selectAccount', { accountId: dana.id });
  await expect(page.getByTestId('current-account')).toContainText('Dana');
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Alpha' }).click();
  await page.getByRole('tab', { name: 'Décisions' }).click();
  await page.getByRole('button', { name: 'Choisir le prestataire' }).click();
  await dialog.getByLabel('Titre').fill('Choisir le prestataire (modifié)');
  await expect(dialog.getByTestId('transition-dirty-hint')).toContainText('Votre compte ne peut pas enregistrer ces modifications');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(dialog.locator('[data-state="prise"]')).toBeVisible();
  await expect(dialog.getByLabel('Titre')).toHaveValue('Choisir le prestataire (modifié)');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  // Titre modifié : la garde de sortie demande confirmation avant de fermer.
  await page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' }).getByRole('button', { name: 'Abandonner les modifications' }).click();

  // Écrans du cadre avec des comptes limités (MC73-UB-2) : « Mon travail », « Réunions », « Toutes les rubriques » ;
  // « Membres et rôles » toujours dans le menu (elle porte « Choisir mon compte »).
  const navigation = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  for (const account of [bob, carole]) {
    await api(page, 'access.selectAccount', { accountId: account.id });
    await navigation.getByRole('button', { name: 'Mon travail', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    await expect(page.locator('[data-cockpit="my-work-overdue"]')).toBeVisible();
    await navigation.getByRole('button', { name: 'Réunions', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Réunions', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Toutes', exact: true }).click();
    await navigation.getByRole('button', { name: 'Toutes les rubriques', exact: true }).click();
    await expect(page.getByTestId('all-sections')).toBeVisible();
    await expect(navigation.getByRole('button', { name: 'Membres et rôles', exact: true })).toBeVisible();
    await page.waitForTimeout(300);
  }
  // Carole ne lit pas les réunions d'Alpha : l'écran le dit, sans prétendre qu'il n'y en a pas (MC73-UB-3).
  await navigation.getByRole('button', { name: 'Réunions', exact: true }).click();
  await page.getByRole('button', { name: 'Toutes', exact: true }).click();
  await expect(page.getByText(/projets? que votre compte ne peut pas lire en entier/)).toBeVisible();
  // Refus témoin, provoqué exprès : prouve que les refus sont bien inscrits pendant ce parcours.
  await expect(api(page, 'portfolio.overview', { today: '2026-10-05' })).rejects.toThrow();

  // Retour au compte propriétaire : **aucun** refus inscrit depuis le choix de Bob, sauf le refus témoin.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string; projectId: string | null; data: { accountId?: string | null } }[]>(page, 'history.list', {
    limit: 1000,
  });
  const names = new Map<string, string>([
    [owner.currentAccount.id, 'propriétaire'],
    [bob.id, 'Bob'],
    [carole.id, 'Carole'],
    [dana.id, 'Dana'],
    [alpha.id, 'Alpha'],
    [beta.id, 'Beta'],
    [gamma.id, 'Gamma'],
  ]);
  // Refus inattendu : méthode, compte et projet affichés pour départager les causes.
  const denials = [
    ...new Set(
      events
        .filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial')
        .map((e) => (e.entityId === 'portfolio.overview' ? e.entityId : `${e.entityId} (compte ${names.get(e.data.accountId ?? '') ?? e.data.accountId ?? 'aucun'}, projet ${e.projectId ? (names.get(e.projectId) ?? e.projectId) : 'aucun'})`)),
    ),
  ];
  expect(denials).toEqual(['portfolio.overview']);
  await app.close();
});
