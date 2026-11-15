/**
 * FIN-B1 — UC-09 (ADR-R7) : rôles de projet par les écrans, avec relance de l'application : attribuer, retirer (champ vidé),
 * persistance après relance, rôle absent de la version de la méthode après migration (attribution gardée, signalée, seulement
 * retirable). Les rôles sont de l'information : ils ne donnent ni ne retirent aucun droit.
 * (La déclaration des rôles au Studio est jouée par `phase-roles.spec.ts` ; les deux versions de méthode sont importées ici.)
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 as phasesMethod } from '../../src/core/methods/builtin';
import { launch, sandbox, sansCodeSurCePoste } from './app';

function methode(version: string, avecSponsor: boolean): MethodDefinition {
  const d = structuredClone(phasesMethod);
  return {
    ...d,
    key: 'exemple.fin_b1_roles',
    version,
    name: 'Méthode à rôles FIN-B1',
    projectRoles: [{ key: 'chef', label: 'Chef de projet' }, ...(avecSponsor ? [{ key: 'sponsor', label: 'Sponsor' }] : [])],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, ownerRole: 'chef', ...(avecSponsor ? { exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'sponsor' } } : {}) } : p)),
  };
}

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const roles = (page: Page) => page.locator('[data-phases="roles"]');
const ligne = (page: Page, cle: string) => roles(page).locator(`tr[data-role="${cle}"]`);

test('rôles de projet : attribuer, retirer, relancer, rôle absent de la version', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Rôles FIN-B1');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Rôles FIN-B1'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('button', { name: 'Projets', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: methode('1.0.0', true) });
  await api(page, 'methods.importDefinition', { definition: methode('1.1.0', false) });
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Projet à rôles', methodKey: 'exemple.fin_b1_roles', methodVersion: '1.0.0' });

  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Projet à rôles' }).click();
  await page.getByRole('tab', { name: 'Étapes et jalons' }).click();

  // Attribuer deux rôles.
  await expect(page.getByLabel('Personne du rôle « Sponsor »')).toHaveValue('');
  await page.getByLabel('Personne du rôle « Sponsor »').fill('Dominique Durand');
  await ligne(page, 'sponsor').getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByLabel('Personne du rôle « Chef de projet »').fill('Alex Martin');
  await ligne(page, 'chef').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Pilote : Chef de projet (Alex Martin)');

  // Retirer l'attribution du chef (champ vidé, enregistré) ; le sponsor reste.
  await page.getByLabel('Personne du rôle « Chef de projet »').fill('');
  await ligne(page, 'chef').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Pilote : Chef de projet (non attribué)');
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');

  // Relance : l'attribution du sponsor est conservée, celle du chef reste retirée.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Projet à rôles' }).click();
  await page.getByRole('tab', { name: 'Étapes et jalons' }).click();
  await expect(page.getByLabel('Personne du rôle « Sponsor »')).toHaveValue('Dominique Durand');
  await expect(page.getByLabel('Personne du rôle « Chef de projet »')).toHaveValue('');
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');

  // Migration vers la version 1.1.0, qui n'a plus le rôle « Sponsor ».
  await page.getByRole('tab', { name: 'Fiche projet' }).click();
  await page.getByRole('button', { name: 'Examiner la migration vers 1.1.0' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Migrer vers la version 1.1.0' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('tab', { name: 'Étapes et jalons' }).click();

  // Rôle absent de la version : listé avec son attribution, signalé, sans saisie, seulement retirable.
  await expect(ligne(page, 'sponsor')).toContainText('absent de la version de la méthode');
  await expect(ligne(page, 'sponsor')).toContainText('Dominique Durand');
  await expect(page.getByLabel('Personne du rôle « Sponsor »')).toHaveCount(0);
  await expect(ligne(page, 'chef')).not.toContainText('absent de la version');
  await page.getByLabel('Personne du rôle « Chef de projet »').fill('Camille Roy');
  await ligne(page, 'chef').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Pilote : Chef de projet (Camille Roy)');
  await roles(page).getByRole('button', { name: 'Retirer l’attribution du rôle « Sponsor »' }).click();
  await expect(ligne(page, 'sponsor')).toHaveCount(0);

  // Historique : attribution, retrait, retrait du rôle absent.
  await page.getByRole('tab', { name: 'Historique' }).click();
  const histo = page.locator('.project-history');
  await expect(histo).toContainText('Rôle « Sponsor » attribué à Dominique Durand');
  await expect(histo).toContainText('Rôle « Chef de projet » attribué à Alex Martin');
  await expect(histo).toContainText('Rôle « Chef de projet » attribué à Camille Roy');
  await expect(histo).toContainText('Rôle « Chef de projet » : attribution retirée (Alex Martin)');
  await expect(histo).toContainText('Rôle « Sponsor » : attribution retirée (Dominique Durand)');
  // Aucun droit donné ni retiré : rien n'a empêché de modifier le projet pendant tout le parcours (id du projet inchangé et actif).
  const detail = await api<{ project: { status: string } }>(page, 'projects.get', { id: projet.id });
  expect(detail.project.status).toBe('active');
  await app.close();
});

test('rôles de projet et droits réduits du recadrage : Lecture lit sans attribuer, Modification attribue', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Rôles et droits');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Rôles et droits'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('button', { name: 'Projets', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: methode('1.0.0', true) });
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Projet partagé', methodKey: 'exemple.fin_b1_roles', methodVersion: '1.0.0' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const zoe = await api<{ id: string }>(page, 'access.createAccount', { name: 'Zoé' });
  await api(page, 'access.shareProject', { projectId: projet.id, accountId: lou.id, level: 'read' });
  await api(page, 'access.shareProject', { projectId: projet.id, accountId: zoe.id, level: 'write' });

  const ouvrir = async () => {
    await page.locator('.sidebar-sub').getByRole('button', { name: 'Projet partagé' }).click();
    await page.getByRole('tab', { name: 'Étapes et jalons' }).click();
  };

  // Lecture : les rôles se lisent, aucune saisie, la note dit pourquoi ; l'appel est refusé par le moteur de droits.
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await ouvrir();
  await expect(roles(page)).toContainText('Sponsor');
  await expect(page.getByLabel('Personne du rôle « Sponsor »')).toHaveCount(0);
  await expect(roles(page)).toContainText('Vous n’avez pas le droit d’attribuer les rôles du projet.');
  await expect(api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'sponsor', person: 'X' })).rejects.toThrow();

  // Modification : attribue, l'attribution se lit ensuite sous le compte en Lecture.
  await api(page, 'access.selectAccount', { accountId: zoe.id });
  await expect(page.getByTestId('current-account')).toContainText('Zoé');
  await ouvrir();
  await page.getByLabel('Personne du rôle « Sponsor »').fill('Dominique Durand');
  await ligne(page, 'sponsor').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await ouvrir();
  await expect(ligne(page, 'sponsor')).toContainText('Dominique Durand');
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await app.close();
});
