/**
 * Audit du 18/12/2026, chantier C2 — sur l'application assemblée :
 * - REG-08 : la page « Recette » vide n'est plus une impasse : bouton bleu « + Campagne » dans l'en-tête du projet, liens « + … »
 *   sous « Créez d'abord une campagne et des cas de test. », qui ouvrent le formulaire de création ;
 * - TRV-10 : un livrable du projet (« Cahier des charges », Méthode par phases) est nommé dans « Documents », avec un lien vers sa
 *   fiche, alors qu'aucun document n'existe encore.
 * Les parcours PAR-02, REG-13 et PAR-11 sont dans `a2-documents-premier-projet.spec.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { methodeRecette } from '../fixtures/bao14/methode';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

async function espace(page: Page, root: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill('Audit C2');
  await page.getByLabel('Dossier de l’espace').fill(join(root, 'Audit C2'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Audit C2');
}

test('REG-08 et TRV-10 : Recette vide avec bouton de création, livrables rappelés dans Documents', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces);

  // REG-08 : projet de recette vide.
  await api(page, 'methods.importDefinition', { definition: methodeRecette('test.recette') });
  await api(page, 'projects.create', { name: 'Portail usagers', methodKey: 'test.recette' });
  await ouvrirProjet(page, 'Portail usagers');
  await ongletProjet(page, 'Recette', { exact: true });
  const recette = page.locator('[data-quality="onglet"]');
  await expect(recette.locator('[data-quality="vide"]')).toBeVisible();
  await expect(page.locator('.create-group .btn-primary')).toHaveText('+ Campagne');
  const liens = recette.locator('[data-quality="creer"] button');
  await expect(liens).toHaveCount(2);
  await expect(liens.first()).toHaveText('+ Campagne');
  await shot(page, 'c2-03-recette-vide');
  await liens.nth(1).click();
  const form = page.getByRole('dialog', { name: /— création$/ });
  await expect(form).toBeVisible();
  await form.getByRole('button', { name: 'Annuler' }).click();
  await expect(form).toBeHidden();

  // TRV-10 : projet par phases avec un livrable, sans document.
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Nouveaux bureaux', methodKey: 'builtin.phases' });
  const before = await api<{ id: string; typeKey: string }[]>(page, 'items.list', { projectId: p.id });
  const livrable =
    before.find((i) => i.typeKey === 'livrable') ?? (await api<{ id: string }>(page, 'items.create', { projectId: p.id, typeKey: 'livrable', title: 'Cahier des charges' }));
  const fiche = (await api<{ ref: string; title: string }[]>(page, 'items.list', { projectId: p.id })).find((i) => (i as unknown as { id: string }).id === livrable.id)!;
  await ouvrirProjet(page, 'Nouveaux bureaux');
  await ongletProjet(page, 'Documents', { exact: true });
  const bloc = page.getByTestId('documents-deliverables');
  await expect(bloc).toContainText(/Livrables du projet \(\d+\)/);
  await expect(bloc).toContainText(fiche.title);
  await shot(page, 'c2-04-documents-livrables');
  await bloc.getByRole('button', { name: `${fiche.ref} ${fiche.title} — ouvrir la fiche` }).click();
  await expect(page.getByRole('dialog', { name: `${fiche.ref} — ${fiche.title}` })).toBeVisible();
  await app.close();
});
