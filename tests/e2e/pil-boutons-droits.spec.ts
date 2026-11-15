/**
 * Tranche PIL-B (REV-PI-5 b, D-UC08-3) : en espace d'équipe, les boutons du pilotage sont absents, avec une note, pour qui n'a pas le
 * droit ; ils restent pour qui l'a. Comptes : Olga (Observatrice de l'espace) ; Dana (Valideuse de Travaux et du projet clôturé
 * « Archives 2025 ») ; Rita (Observatrice de l'espace et Responsable de Travaux seulement : droit sur un autre projet = refus certain
 * sur Voirie, D-PIL-9 retirée). Aucun refus n'est inscrit au Journal pendant le parcours (aucun clic sur un bouton refusé possible).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { cycleV_1_0_0 } from '../../src/core/methods/library/cycle-v-1.0.0';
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

test('boutons du pilotage absents sans droit, présents avec le droit, aucun refus au Journal', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe pilotage');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'EquipePilotage'));
  await page.getByLabel('Votre nom').fill('Marc');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();

  // Données (fictives) : « Travaux » en « Cycle en V » (phases, charge) ; « Voirie » par phases (références) ; un projet par phases clôturé.
  await api(page, 'methods.importDefinition', { definition: cycleV_1_0_0 });
  const create = (name: string, methodKey: string, methodVersion: string) => api<{ id: string; rev: number }>(page, 'projects.create', { name, methodKey, methodVersion });
  const travaux = await create('Travaux', cycleV_1_0_0.key, cycleV_1_0_0.version);
  const voirie = await create('Voirie', 'builtin.phases', '1.0.0');
  const archives = await create('Archives 2025', 'builtin.phases', '1.0.0');
  await api(page, 'items.create', { projectId: travaux.id, typeKey: 'action', title: 'Commander les matériaux', fields: { responsable: 'Lou', debut: '2026-11-02', echeance: '2026-11-06', charge: 2 } });
  await api(page, 'projects.close', { id: archives.id, rev: archives.rev, kind: 'derogation', comment: 'Bilan de clôture' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const role = (name: string, fromPreset: string) => api<{ id: string }>(page, 'access.createRole', { name, fromPreset });
  const observateur = await role('Observateur', 'observateur');
  const valideur = await role('Valideur', 'valideur');
  const responsable = await role('Responsable', 'responsable-projet');
  const account = (name: string) => api<{ id: string }>(page, 'access.createAccount', { name });
  const assign = (accountId: string, roleId: string, projectId?: string) =>
    api(page, 'access.assign', { accountId, roleId, scope: projectId ? { kind: 'project', projectId } : { kind: 'workspace' } });
  const olga = await account('Olga');
  await assign(olga.id, observateur.id);
  const dana = await account('Dana');
  await assign(dana.id, valideur.id, travaux.id);
  await assign(dana.id, valideur.id, archives.id);
  const rita = await account('Rita');
  await assign(rita.id, observateur.id);
  await assign(rita.id, responsable.id, travaux.id);
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  const as = async (id: string, name: string) => {
    await nav.getByRole('button', { name: 'Aide', exact: true }).click();
    await api(page, 'access.selectAccount', { accountId: id });
    await expect(page.getByTestId('current-account')).toContainText(name);
  };
  const open = async (projectName: string, tab: string) => {
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.locator('.project-card', { hasText: projectName }).click();
    await page.getByRole('tab', { name: tab, exact: true }).click();
  };
  const notes = page.locator('[data-pilot-note]');

  // Olga (Observatrice) : tout se consulte, rien ne s'écrit ; une note à la place des boutons.
  await as(olga.id, 'Olga');
  await open('Travaux', 'Étapes et jalons');
  await expect(notes.filter({ hasText: 'vous n’avez pas le droit de le décider' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Décider le jalon…' })).toHaveCount(0);
  await expect(page.getByLabel(/^Date prévue du jalon/)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Charge', exact: true }).click();
  await expect(notes.filter({ hasText: 'vous n’avez pas le droit de saisir les capacités du projet' })).toBeVisible();
  await expect(page.locator('tr[data-resource="Lou"] [data-finance="capacite-lecture"]')).toHaveText('—');
  await expect(page.locator('tr[data-resource="Lou"] input')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ajouter une capacité' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Fiche projet', exact: true }).click();
  await expect(notes.filter({ hasText: 'vous n’avez pas le droit de clôturer le projet' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clôturer le projet…' })).toHaveCount(0);
  await open('Voirie', 'Références');
  await expect(notes.filter({ hasText: 'vous n’avez pas le droit d’en créer' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Créer une référence…' })).toHaveCount(0);

  // Dana (Valideuse) : décide le jalon, sans changer sa date ; sur le projet clôturé, ni réouverture ni archivage.
  await as(dana.id, 'Dana');
  await open('Travaux', 'Étapes et jalons');
  await expect(page.getByRole('button', { name: 'Décider le jalon…' })).toBeVisible();
  await expect(page.getByLabel(/^Date prévue du jalon/)).toHaveCount(0);
  await expect(notes.filter({ hasText: 'vous n’avez pas le droit de les modifier' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Utiliser la date suggérée/ })).toHaveCount(0);
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Clôturés', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Archives 2025' }).click();
  await page.getByRole('tab', { name: 'Fiche projet', exact: true }).click();
  await expect(notes.filter({ hasText: 'Vous n’avez pas le droit de rouvrir ni d’archiver le projet.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rouvrir le projet…' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Archiver', exact: true })).toHaveCount(0);

  // Rita (Responsable de Travaux seulement) : tout sur Travaux ; sur Voirie, droit accordé ailleurs = aucun bouton ; capacité
  // partagée (portée espace) en lecture.
  await as(rita.id, 'Rita');
  await open('Travaux', 'Étapes et jalons');
  await expect(page.getByRole('button', { name: 'Décider le jalon…' })).toBeVisible();
  await expect(page.getByLabel(/^Date prévue du jalon/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Utiliser la date suggérée/ }).first()).toBeVisible();
  await expect(notes).toHaveCount(0);
  await open('Voirie', 'Étapes et jalons');
  // Note d'abord (droits lus), puis l'absence du bouton (sinon l'absence ne prouverait rien).
  await expect(notes.filter({ hasText: 'vous n’avez pas le droit de le décider' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Décider le jalon…' })).toHaveCount(0);
  await nav.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await page.getByRole('tab', { name: 'Charge partagée' }).click();
  await expect(notes.filter({ hasText: 'vous n’avez pas le droit de saisir les capacités partagées' })).toBeVisible();
  await expect(page.locator('tr[data-resource="Lou"] [data-portfolio="capacite-lecture"]')).toHaveText('—');
  await expect(page.getByRole('button', { name: 'Ajouter' })).toHaveCount(0);

  // Aucun refus inscrit pendant le parcours.
  await as(owner.currentAccount.id, 'Marc');
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId)).toEqual([]);
  await app.close();
});
