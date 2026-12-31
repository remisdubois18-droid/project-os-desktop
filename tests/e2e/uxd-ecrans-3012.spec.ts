/**
 * Défauts des écrans relevés le 30/12/2026, dans l'application construite : « Analyser » depuis la Frise puis retour (D-1290), créer depuis
 * Recette (D-1289), une liste qui se voit dans une petite fenêtre (D-1291), une vue du portefeuille ouverte par le menu (D-1287).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

const taille = (app: ElectronApplication, w: number, h: number) => app.evaluate(({ BrowserWindow }, t) => BrowserWindow.getAllWindows()[0]!.setContentSize(t[0]!, t[1]!), [w, h]);

test('écrans : analyser depuis la Frise, créer depuis Recette, listes en petite fenêtre, vues dans le menu', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.phases' })).id;
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Préparer la salle', fields: { debut: '2031-10-13', echeance: '2031-10-20' } });
  for (let i = 1; i <= 6; i += 1) await api(page, 'items.create', { projectId, typeKey: 'risque', title: `Risque numéro ${i}`, fields: {} });

  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');

  await test.step('« Analyser » est dans la Frise ; la fenêtre fermée ramène à la Frise', async () => {
    await ongletProjet(page, 'Planning');
    const frise = page.getByTestId('planning-switch').getByRole('radio', { name: 'Frise' });
    await expect(frise).toBeChecked();
    await page.getByTestId('plan-analyse').click();
    await page.getByTestId('gantt-check').click();
    const check = page.getByRole('dialog', { name: 'Vérifier le planning' });
    await expect(check.getByTestId('plan-check-headline')).toBeVisible();
    await shot(page, 'd1290-analyser-frise');
    await check.locator('footer, .modal-footer').getByRole('button', { name: 'Fermer' }).click();
    await expect(check).toBeHidden();
    await expect(frise).toBeChecked();
  });

  await test.step('Recette : la campagne au bouton plein, le cas de test sous « Autre élément… », sans changer de rubrique', async () => {
    await ongletProjet(page, 'Recette');
    await page.getByRole('button', { name: '+ Campagne de recette' }).click();
    const creer = page.getByRole('dialog', { name: 'Ajouter : Campagne de recette' });
    await creer.getByLabel('Objet de la campagne').fill('Version de janvier');
    await creer.getByRole('button', { name: 'Créer', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Campagnes' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('main')).toContainText('Version de janvier');
    await page.getByRole('button', { name: /^Autre élément/ }).click();
    await expect(page.getByRole('menuitem').first()).not.toHaveText('Action');
    await page.keyboard.press('Escape');
  });

  await test.step('petite fenêtre : la liste se voit, les filtres sont sous « Filtrer »', async () => {
    await rubrique(page, 'Risques et problèmes');
    const filtres = page.getByTestId('list-filters');
    await expect(filtres.getByLabel('Responsable')).toBeVisible();
    await taille(app, 960, 600);
    await expect(filtres.getByLabel('Responsable')).toBeHidden();
    expect((await page.locator('main .table tbody tr').first().boundingBox())!.y).toBeLessThan(260);
    await filtres.getByRole('button', { name: 'Filtrer' }).click();
    await filtres.getByLabel('Projet').selectOption({ label: 'Refonte intranet' });
    await expect(filtres.getByRole('button', { name: 'Filtrer (1)' })).toBeVisible();
    await shot(page, 'd1291-petite-fenetre');
    // L'application entière ne défile pas.
    expect(await page.evaluate('document.documentElement.scrollHeight - innerHeight')).toBe(0);
    await taille(app, 1264, 801);
    // La page l'apprend un instant après : le menu revient alors seul, et un clic trop tôt le refermerait.
    await expect(filtres.getByLabel('Responsable')).toBeVisible();
    await expect(page.locator('.nav-toggle')).toHaveAttribute('aria-expanded', 'true');
  });

  await test.step('une vue du portefeuille s’ouvre par le menu, sous son nom', async () => {
    await rubrique(page, 'Feuille de route');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Feuille de route');
  });

  await app.close();
});
