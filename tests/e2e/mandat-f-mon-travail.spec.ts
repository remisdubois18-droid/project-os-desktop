/**
 * Tranche X-F1 du mandat D-288 (extension F) sur le produit assemblé : à l'ouverture, « Mon travail » dit ce qui attend une
 * décision et qui doit agir.
 *
 * 1. Geste du chef de projet et du décideur (EXT-F-1, EXT-F-2a, EXT-F-2b) : Bruno Morel, décideur d'une décision et décideur attendu
 *    de la fin du cadrage, arrive sur « Ce qui me concerne » et y lit ses deux décisions, chacune avec son décideur et sa date
 *    attendue ; le nombre de l'encart compte la fin d'étape (2, puis 3 en « Tous mes projets ») ; « Tous mes projets » montre aussi
 *    la décision de Carla, avec son décideur. La ligne de fin d'étape ouvre l'onglet
 *    « Étapes et jalons » du projet, où le même décideur attendu est rappelé.
 * 2. Donnée manquante (panne) : rôle décideur retiré, date prévue effacée — la ligne le dit (« non attribué », « date non planifiée »)
 *    au lieu de disparaître.
 * 3. Accès limité : Carla, en espace d'équipe, lit les éléments du projet mais pas ses étapes. Elle voit sa décision (décideur et
 *    date), aucune ligne de fin d'étape, et la note qui dit pourquoi ; aucun refus n'est inscrit au Journal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { formatDateFr } from '../../src/core/domain/dates';
import { phasesMethod } from '../../src/core/methods/builtin';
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

/** Méthode à étapes (copie de la méthode fournie) avec un rôle « Sponsor » décideur de la fin du cadrage. Données fictives. */
function rolesMethod(): MethodDefinition {
  const d = structuredClone(phasesMethod);
  return {
    ...d,
    key: 'exemple.decideurs',
    version: '1.0.0',
    name: 'Méthode à étapes avec sponsor (essai)',
    projectRoles: [{ key: 'sponsor', label: 'Sponsor' }],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'sponsor' } } : p)),
  };
}

test('X-F1 — « Mon travail » : décisions et fin d’étape à décider, décideur et date sur chaque ligne ; donnée manquante ; accès limité', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace décisions');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Decisions'));
  await page.getByLabel('Votre nom').fill('Bruno Morel');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  await api(page, 'methods.importDefinition', { definition: rolesMethod() });
  const travaux = await api<{ id: string }>(page, 'projects.create', { name: 'Travaux de la médiathèque', methodKey: 'exemple.decideurs', methodVersion: '1.0.0', fields: {} });
  await api(page, 'phases.assignRole', { projectId: travaux.id, roleKey: 'sponsor', person: 'Bruno Morel' });
  await api(page, 'phases.plan', { projectId: travaux.id, phaseKey: 'cadrage', plannedEnd: '2031-03-20' });
  await api(page, 'items.create', { projectId: travaux.id, typeKey: 'decision', title: 'Choisir le prestataire', fields: { decideur: 'Bruno Morel', date_decision: '2031-03-15' } });
  await api(page, 'items.create', { projectId: travaux.id, typeKey: 'decision', title: 'Valider le budget', fields: { decideur: 'Carla Petit' } });

  // 1. Bruno arrive sur ce qui le concerne : il en est le décideur (affichage seulement, aucune désignation ni droit changés).
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ce qui me concerne' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('my-work-scope-note')).toHaveCount(0);
  const decisions = page.locator('[data-cockpit="my-work-decisions"]');
  const prestataire = decisions.locator('li[data-item-ref]', { hasText: 'Choisir le prestataire' });
  await expect(prestataire).toContainText(`décideur : Bruno Morel · attendue le ${formatDateFr('2031-03-15')}`);
  await expect(decisions).not.toContainText('Valider le budget');
  const exit = decisions.locator('li[data-stage-exit]');
  await expect(exit).toHaveCount(1);
  // Le nombre de l'encart compte la fin d'étape : une décision et une fin d'étape.
  const count = decisions.locator('.cockpit-count');
  await expect(count).toHaveText('2');
  await expect(exit).toContainText('Validation du cadrage');
  await expect(exit).toContainText(`Travaux de la médiathèque · fin d’étape à décider · décideur : Bruno Morel (Sponsor) · attendue le ${formatDateFr('2031-03-20')}`);

  // « Tous mes projets » : toutes les décisions, chacune avec son décideur.
  await page.getByRole('button', { name: 'Tous mes projets' }).click();
  await expect(decisions.locator('li[data-item-ref]', { hasText: 'Valider le budget' })).toContainText('décideur : Carla Petit');
  await expect(decisions.locator('li[data-stage-exit]')).toHaveCount(1);
  await expect(count).toHaveText('3');

  // La ligne de fin d'étape ouvre l'onglet « Étapes et jalons » du projet : même décideur attendu.
  await exit.getByRole('button', { name: /Validation du cadrage/ }).click();
  await expect(page.getByRole('heading', { name: /Travaux de la médiathèque/ })).toBeVisible();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Bruno Morel)');

  // 2. Donnée manquante : rôle retiré, date prévue effacée — dit sur la ligne.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'phases.assignRole', { projectId: travaux.id, roleKey: 'sponsor', person: null });
  await api(page, 'phases.plan', { projectId: travaux.id, phaseKey: 'cadrage', plannedEnd: null });
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await page.getByRole('button', { name: 'Tous mes projets' }).click();
  await expect(decisions.locator('li[data-stage-exit]')).toContainText('décideur : Sponsor, non attribué · date non planifiée');
  await api(page, 'phases.assignRole', { projectId: travaux.id, roleKey: 'sponsor', person: 'Bruno Morel' });

  // 3. Accès limité : Carla lit les éléments, pas les étapes.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const carla = await api<{ id: string }>(page, 'access.createAccount', { name: 'Carla Petit' });
  const scope = { kind: 'project', projectId: travaux.id } as const;
  const permissions = ['projects.get', 'items.list', 'items.get', 'meetings.list', 'meetings.get', 'proposals.list'].map((method) => ({ grant: { kind: 'capability', method }, scope }));
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture sans étapes', permissions });
  await api(page, 'access.assign', { accountId: carla.id, roleId: role.id, scope });
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;
  await api(page, 'access.selectAccount', { accountId: carla.id });
  await expect(page.getByTestId('current-account')).toContainText('Carla Petit');
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ce qui me concerne' })).toHaveAttribute('aria-pressed', 'true');
  await expect(decisions.locator('li[data-item-ref]', { hasText: 'Valider le budget' })).toContainText('décideur : Carla Petit');
  await expect(decisions).not.toContainText('Choisir le prestataire');
  await expect(decisions.locator('li[data-stage-exit]')).toHaveCount(0);
  await expect(decisions.getByTestId('my-work-exits-note')).toContainText('votre compte ne lit pas les étapes');
  await expect(count).toHaveText('1');
  await page.getByRole('button', { name: 'Tous mes projets' }).click();
  await expect(decisions.locator('li[data-stage-exit]')).toHaveCount(0);
  await expect(decisions).not.toContainText('Validation du cadrage');
  await expect(count).toHaveText('2');

  // Aucun refus inscrit pendant le parcours de Carla.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId)).toEqual([]);
  await app.close();
});
