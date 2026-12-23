/**
 * Mandat D-288, tranche J3 (EXT-A-1, EXT-A-4, EXT-A-6 à EXT-A-8) : « Go MEP strict ». Au Studio, l'auteur réserve l'approbation du point
 * « Go MEP » au Sponsor et prévoit le Suppléant comme délégataire ; la panne de saisie (approbation réservée sans décideur) est
 * signalée puis corrigée à l'écran ; la version est publiée. Les parcours d'équipe (Paul, Marie, Luc : refus avec raison,
 * validation par le Sponsor, délégation du Suppléant) ont été retirés avec le travail en équipe (D-313).
 * Second parcours : sur un poste seul, la personne du poste décide et l'historique dit « aucun décideur attribué ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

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
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dossier);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test('Go MEP strict : réservé au Studio, panne de saisie corrigée à l’écran, version publiée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await espace(page, 'Go MEP', join(s.workspaces, 'GoMEP'));
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  // Brouillon préparé : le point « Go MEP » réserve l'approbation au rôle décideur… sans décideur (panne de saisie).
  const key = 'user.go_mep';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Go MEP strict', formatVersion: 2 });
  source.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }, { key: 'suppleant', label: 'Suppléant' }];
  source.phases[0].points = [{ id: 'pt_go', label: 'Go MEP', level: 'info', approval: 'reserved', checks: [] }];
  // Sortie de la première étape réservée elle aussi, avec le Suppléant prévu (relecture R2 : geste du délégataire à l'écran).
  source.phases[0].exit = { ...source.phases[0].exit, deciderRole: 'sponsor', approval: 'reserved', delegateRoles: ['suppleant'] };
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });

  await rubrique(nav, 'Méthodes');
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
  await expect(validation).toContainText(/0 bloquant|aucune erreur bloquante/);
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

  expect(erreurs).toEqual([]);
  await app.close();
});

test('poste seul : la personne du poste décide le Go MEP réservé ; l’historique dit « aucun décideur attribué »', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await espace(page, 'Poste seul', join(s.workspaces, 'Seul'));
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const key = 'user.go_mep_seul';
  const definition = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(definition, { key, version: '1.0.0', name: 'Go MEP poste seul', formatVersion: 2 });
  definition.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  definition.phases[0].points = [{ id: 'pt_go', label: 'Go MEP', level: 'info', deciderRole: 'sponsor', approval: 'reserved', checks: [] }];
  await api(page, 'methods.importDefinition', { definition });
  await api(page, 'projects.create', { name: 'Projet du poste', methodKey: key, methodVersion: '1.0.0' });
  await rubrique(nav, 'Projets');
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
