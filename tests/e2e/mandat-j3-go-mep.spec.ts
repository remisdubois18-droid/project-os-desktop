/**
 * Mandat D-288, tranche J3 (EXT-A-1, EXT-A-4, EXT-A-6 à EXT-A-8) : « Go MEP strict ». Au Studio, l'auteur réserve l'approbation du point
 * « Go MEP » au Sponsor et prévoit le Suppléant comme délégataire ; la panne de saisie (approbation réservée sans décideur) est
 * signalée puis corrigée à l'écran ; la version est publiée. Espace d'équipe préparé par l'API (comme `phase-roles.spec.ts`) : Paul,
 * chef de projet, voit seulement « Refusé » avec la raison ; Marie, Sponsor, valide. Second parcours : sur un poste seul, la personne
 * du poste décide et l'historique dit « aucun décideur attribué ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

type Json = Record<string, any>;

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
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

async function espace(page: Page, nom: string, dossier: string) {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(dossier);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

const REASON = 'L’approbation de ce jalon est réservée à Marie Martin (rôle « Sponsor ») ou à un délégataire prévu par la méthode : Luc Petit (rôle « Suppléant »).';

test('Go MEP strict : réservé au Studio, Paul ne peut que refuser (raison affichée), Marie valide', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await espace(page, 'Go MEP', join(s.workspaces, 'GoMEP'));
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Brouillon préparé : le point « Go MEP » réserve l'approbation au rôle décideur… sans décideur (panne de saisie).
  const key = 'user.go_mep';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Go MEP strict', formatVersion: 2 });
  source.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }, { key: 'suppleant', label: 'Suppléant' }];
  source.phases[0].points = [{ id: 'pt_go', label: 'Go MEP', level: 'info', approval: 'reserved', checks: [] }];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });

  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: /Go MEP strict v1\.0\.0/ })).toBeVisible();
  const frise = page.getByRole('region', { name: 'Frise des étapes' });
  const premiere = source.phases[0].label as string;
  await frise.getByRole('button', { name: new RegExp(`^1\\. ${premiere}`) }).click();
  const panneau = page.getByRole('region', { name: `Étape ${premiere}` });
  const validation = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(validation).toContainText(/[1-9]\d* bloquant/);
  // Sans décideur, ni le choix de l'approbation ni les délégataires ne sont proposés.
  await expect(panneau.getByRole('group', { name: 'Approbation du point « Go MEP »' })).toHaveCount(0);
  // Correction à l'écran : le Sponsor décide ; l'approbation reste réservée ; le Suppléant est prévu comme délégataire.
  await panneau.getByLabel('Rôle décideur du point « Go MEP »').selectOption({ label: 'Sponsor' });
  const approbation = panneau.getByRole('group', { name: 'Approbation du point « Go MEP »' });
  await expect(approbation.getByRole('radio', { name: 'Approbation réservée au rôle' })).toBeChecked();
  await expect(validation).toContainText(/0 bloquant/);
  const delegataires = panneau.getByRole('group', { name: 'Délégataires prévus du point « Go MEP »' });
  await expect(delegataires.getByRole('checkbox', { name: 'Sponsor' })).toHaveCount(0);
  await delegataires.getByRole('checkbox', { name: 'Suppléant' }).check();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const enregistre = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(enregistre.phases[0].points[0]).toMatchObject({ deciderRole: 'sponsor', approval: 'reserved', delegateRoles: ['suppleant'] });
  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Équipe préparée par l'API : Paul (chef de projet, propriétaire), Marie (Sponsor), Luc (Suppléant), Valideurs.
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Mise en production', methodKey: key, methodVersion: '1.0.0' });
  const paul = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true, accountName: 'Paul' })).currentAccount;
  await sansCodeSurCePoste(page);
  const marie = await api<{ id: string }>(page, 'access.createAccount', { name: 'Marie Martin' });
  const luc = await api<{ id: string }>(page, 'access.createAccount', { name: 'Luc Petit' });
  const valideurs = await api<{ id: string }>(page, 'access.createRole', { name: 'Valideurs', fromPreset: 'valideur' });
  for (const a of [marie, luc]) await api(page, 'access.assign', { accountId: a.id, roleId: valideurs.id, scope: { kind: 'workspace' } });
  await api(page, 'phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Marie Martin', accountId: marie.id });
  await api(page, 'phases.assignRole', { projectId: project.id, roleKey: 'suppleant', person: 'Luc Petit', accountId: luc.id });

  const ouvrir = async () => {
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Tous', exact: true }).click();
    await page.locator('.project-card', { hasText: 'Mise en production' }).click();
    await ongletProjet(page, 'Étapes et jalons');
  };
  const point = page.locator('li[data-point="pt_go"]');

  // Paul : la raison du noyau ; la fenêtre ne propose que « Refusé ».
  await api(page, 'access.selectAccount', { accountId: paul.id });
  await expect(page.getByTestId('current-account')).toContainText('Paul');
  await ouvrir();
  await expect(point.locator('[data-approval="reserved"]')).toContainText('Approbation de ce point réservée au rôle Sponsor (Marie Martin) ; délégataires prévus par la méthode : Suppléant (Luc Petit).');
  await expect(point.locator('[data-approval="reason"]')).toHaveText(`${REASON} Vous pouvez seulement enregistrer un refus.`);
  await page.getByRole('button', { name: 'Décider le point « Go MEP »…' }).click();
  await expect(dialog.getByRole('radio')).toHaveCount(1);
  await expect(dialog.getByRole('radio', { name: 'Refusé' })).toBeChecked();
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();

  // Marie : titulaire, elle valide.
  await api(page, 'access.selectAccount', { accountId: marie.id });
  await expect(page.getByTestId('current-account')).toContainText('Marie Martin');
  await ouvrir();
  await expect(point.locator('[data-approval="reason"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Décider le point « Go MEP »…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(dialog).toBeHidden();
  await expect(point.locator('.point-state')).toHaveText('Validé');
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('Point « Go MEP » : validé');
  expect(erreurs).toEqual([]);
  await app.close();
});

test('poste seul : la personne du poste décide le Go MEP réservé ; l’historique dit « aucun décideur attribué »', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await espace(page, 'Poste seul', join(s.workspaces, 'Seul'));
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const key = 'user.go_mep_seul';
  const definition = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(definition, { key, version: '1.0.0', name: 'Go MEP poste seul', formatVersion: 2 });
  definition.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  definition.phases[0].points = [{ id: 'pt_go', label: 'Go MEP', level: 'info', deciderRole: 'sponsor', approval: 'reserved', checks: [] }];
  await api(page, 'methods.importDefinition', { definition });
  await api(page, 'projects.create', { name: 'Projet du poste', methodKey: key, methodVersion: '1.0.0' });
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Projet du poste' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const point = page.locator('li[data-point="pt_go"]');
  await expect(point.locator('[data-approval="reserved"]')).toContainText('Approbation de ce point réservée au rôle Sponsor (non attribué).');
  await expect(point.locator('[data-approval="reason"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Décider le point « Go MEP »…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('Point « Go MEP » : validé — aucun décideur attribué (rôle « Sponsor »)');
  expect(erreurs).toEqual([]);
  await app.close();
});
