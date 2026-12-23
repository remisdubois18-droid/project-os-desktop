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
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { rubrique } from './helpers/espaces';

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
  await page.getByLabel('Nom de l’Espace de travail').fill('Rôles FIN-B1');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Rôles FIN-B1'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: methode('1.0.0', true) });
  await api(page, 'methods.importDefinition', { definition: methode('1.1.0', false) });
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Projet à rôles', methodKey: 'exemple.fin_b1_roles', methodVersion: '1.0.0' });

  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'Projet à rôles' }).click();
  await ongletProjet(page, 'Étapes et jalons');

  // Attribuer deux rôles.
  await expect(page.getByLabel('Personne du rôle « Sponsor »')).toHaveValue('');
  await pickPerson(page.getByLabel('Personne du rôle « Sponsor »'), 'Dominique Durand');
  await ligne(page, 'sponsor').getByRole('button', { name: 'Enregistrer' }).click();
  await pickPerson(page.getByLabel('Personne du rôle « Chef de projet »'), 'Alex Martin');
  await ligne(page, 'chef').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Pilote : Chef de projet (Alex Martin)');

  // Retirer l'attribution du chef (champ vidé, enregistré) ; le sponsor reste.
  await pickPerson(page.getByLabel('Personne du rôle « Chef de projet »'), '');
  await ligne(page, 'chef').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Pilote : Chef de projet (non attribué)');
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');

  // Relance : l'attribution du sponsor est conservée, celle du chef reste retirée.
  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'Projet à rôles' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.getByLabel('Personne du rôle « Sponsor »')).toHaveValue('Dominique Durand');
  await expect(page.getByLabel('Personne du rôle « Chef de projet »')).toHaveValue('');
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');

  // Passage à la version 1.1.0, qui n'a plus le rôle « Sponsor ».
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Passer à la version 1.1.0' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Étapes et jalons');

  // Rôle absent de la version : listé avec son attribution, signalé, sans saisie, seulement retirable.
  await expect(ligne(page, 'sponsor')).toContainText('absent de la version de la méthode');
  await expect(ligne(page, 'sponsor')).toContainText('Dominique Durand');
  await expect(page.getByLabel('Personne du rôle « Sponsor »')).toHaveCount(0);
  await expect(ligne(page, 'chef')).not.toContainText('absent de la version');
  await pickPerson(page.getByLabel('Personne du rôle « Chef de projet »'), 'Camille Roy');
  await ligne(page, 'chef').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Pilote : Chef de projet (Camille Roy)');
  await roles(page).getByRole('button', { name: 'Retirer l’attribution du rôle « Sponsor »' }).click();
  await expect(ligne(page, 'sponsor')).toHaveCount(0);

  // Historique : attribution, retrait, retrait du rôle absent.
  await ongletProjet(page, 'Historique');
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
