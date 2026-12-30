/**
 * D-1431 : durées des données personnelles d'un projet qui dure, application assemblée. Repliée tant qu'aucune durée n'est choisie ; une durée
 * montre ce qui la dépasse, « Mon travail » le dit ; la personne coche, l'effacement est définitif et le reste.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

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

test('durées dans un projet qui dure : invités à revoir, un effacé, l’autre gardé', async () => {
  const s = sandbox();
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée');
  const clockFile = join(s.root, 'decalage-horloge.txt');
  writeFileSync(clockFile, '0');
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: clockFile } });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace Durées');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace Durées'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Durées');
    await api(page, 'methods.importDefinition', { definition: METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.evenement').at(-1)!.definition });
    const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Fête du printemps', methodKey: 'pret.evenement' });
    await api(page, 'items.create', { projectId, typeKey: 'temps_fort', title: 'Accueil', fields: { date_temps: '2020-04-04' } });
    for (const nom of ['Quetzal Dupont', 'Alix Roc']) await api(page, 'items.create', { projectId, typeKey: 'invite', title: 'Invité', fields: { nom } });
    // Un invité ajouté aujourd'hui n'est jamais ancien, même si l'événement l'est : sept mois passent.
    writeFileSync(clockFile, String(215 * 86_400_000));

    await rubrique(page, 'Durées de conservation');
    const card = page.getByRole('region', { name: 'Dans un projet qui dure' });
    await expect(card.getByText('Choisir les durées')).toBeVisible();
    await expect(card.getByLabel('Invités d’un événement')).toBeHidden();
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'donnees-anciennes-01-repliee');
    await card.getByText('Choisir les durées').click();
    await card.getByLabel('Invités d’un événement').selectOption({ label: '6 mois' });
    await expect(card.getByRole('button', { name: 'Revoir 2 invités…' })).toBeVisible();
    await shot(page, 'donnees-anciennes-02-durees');

    await card.getByRole('button', { name: 'Revoir 2 invités…' }).click();
    const list = page.getByRole('dialog', { name: 'Invités d’un événement' });
    await expect(list.getByRole('checkbox', { name: /Alix Roc/ })).not.toBeChecked();
    await expect(list.getByRole('button', { name: 'Effacer définitivement' })).toBeDisabled();
    await list.getByRole('checkbox', { name: /Quetzal Dupont/ }).check();
    await shot(page, 'donnees-anciennes-03-a-revoir');
    await list.getByRole('button', { name: 'Effacer définitivement : 1 invité' }).click();
    await expect(list.getByRole('checkbox', { name: /Quetzal Dupont/ })).toHaveCount(0);
    await expect(list.getByRole('checkbox', { name: /Alix Roc/ })).toBeVisible();
    await list.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    await expect(card.getByRole('button', { name: 'Revoir 1 invité…' })).toBeVisible();
    expect(JSON.stringify(await api(page, 'items.list', { projectId }))).not.toContain('Quetzal');

    await rubrique(page, 'Mon travail');
    await expect(page.getByTestId('my-work-retention')).toContainText('1 donnée personnelle dépasse la durée que vous avez choisie.');
    await shot(page, 'donnees-anciennes-04-mon-travail');
  } finally {
    await app.close();
  }
});
