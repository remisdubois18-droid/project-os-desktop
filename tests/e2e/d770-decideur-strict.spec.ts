/**
 * D-770, D-771 dans l'application assemblée : au Studio, l'auteur refuse la décision des autres personnes sur un point ; dans le projet, le
 * bouton est grisé tant que personne ne tient le rôle, puis la décision reçue du décideur s'inscrit en disant d'où elle vient.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

type Json = Record<string, any>;
const api = (page: Page, method: string, params?: unknown): Promise<Json> =>
  page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  );

test('le Studio pose le blocage ; le projet refuse, puis inscrit la décision reçue', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Strict');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Strict'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Strict');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  const key = 'user.strict';
  const definition = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(definition, { key, version: '1.0.0', name: 'Décideur strict', formatVersion: 2, projectRoles: [{ key: 'sponsor', label: 'Sponsor' }] });
  definition.phases[0].points = [{ id: 'pt_go', label: 'Go MEP', level: 'info', deciderRole: 'sponsor', checks: [] }];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: definition.name, definition });
  await rubrique(nav, 'Méthodes');
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  const premiere = definition.phases[0].label as string;
  await page.getByRole('region', { name: 'Frise des étapes' }).getByRole('button', { name: new RegExp(`^1\\. ${premiere}`) }).click();
  const approbation = page.getByRole('region', { name: `Étape ${premiere}` }).getByRole('group', { name: 'Approbation du point « Go MEP »' });
  await approbation.getByRole('radio', { name: 'Refuser la décision des autres personnes' }).check();
  await expect(approbation).toContainText('Seul ce rôle décide');
  await approbation.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('studio.png') });
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  expect((await api(page, 'methods.get', { key, version: '1.0.0' })).definition.phases[0].points[0]).toMatchObject({ approval: 'reserved', strict: true });
  await page.getByRole('button', { name: 'Publier…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  const projet = await api(page, 'projects.create', { name: 'Projet strict', methodKey: key, methodVersion: '1.0.0' });
  await rubrique(nav, 'Projets');
  await page.locator('.project-card', { hasText: 'Projet strict' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const point = page.locator('li[data-point="pt_go"]');
  const decider = point.getByRole('button', { name: 'Décider le point « Go MEP »…' });
  await expect(point).toContainText('Personne ne tient le rôle « Sponsor »');
  await expect(decider).toBeDisabled();
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'sponsor', person: 'Marie Martin' });
  await expect(point).toContainText('Seule la décision de Marie Martin compte.');
  await decider.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Décision prise par')).toHaveValue('Marie Martin');
  const enregistrer = dialog.getByRole('button', { name: 'Enregistrer la décision' });
  await expect(enregistrer).toBeDisabled();
  await dialog.getByLabel('Où et quand').fill('comité du 12 janvier');
  await page.screenshot({ path: test.info().outputPath('decision.png') });
  await enregistrer.click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('décision de Marie Martin, inscrite par');
  expect(erreurs).toEqual([]);
  await app.close();
});
