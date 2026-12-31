/**
 * D-1335 et D-1336 sur l'application assemblée (UC-18) : un nouveau taux part d'aujourd'hui et laisse le coût du travail fait ; corriger le taux du début
 * dit d'abord ce qui sera recompté, et « Revenir à la saisie » n'enregistre rien.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('un nouveau taux garde le passé ; corriger le début prévient avant de recompter', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Mes projets'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  const today = toIsoDate(new Date());
  const before = addDays(today, -10);
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', methodKey: 'exemple.simple_pilotage', fields: {} });
  const hugo = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Hugo Bernard' })).people.find((p) => p.name === 'Hugo Bernard')!.id;
  const item = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Maquettes', fields: { responsable: 'Hugo Bernard', charge: 3, echeance: before } });
  await api(page, 'timesheets.setFor', { projectId: project.id, personId: hugo, entries: [{ itemId: item.id, day: before, quantity: 2 }] });
  await api(page, 'resources.setRate', { personId: hugo, amount: 500, currency: '€', unit: 'j' });

  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'Nouveau site' }).click();
  await ongletProjet(page, 'Ressources', { exact: true });
  await page.getByRole('button', { name: 'Ouvrir la fiche ressource de Hugo Bernard' }).click();
  const card = page.getByRole('dialog', { name: 'Fiche ressource — Hugo Bernard' });
  const periods = card.getByRole('list', { name: 'Taux par période' }).getByRole('listitem');
  const cost = card.locator('tr[data-project="Nouveau site"] [data-resources="fiche-cout"]');
  await expect(periods).toHaveCount(1);
  await expect(card.getByLabel('À partir du', { exact: true })).toHaveValue(today);

  // Nouveau taux, daté d'aujourd'hui d'office : rien à recompter, le coût de la tâche passée reste 3 × 500 €.
  await card.getByLabel('Taux (montant)').fill('600');
  await card.getByRole('button', { name: 'Enregistrer le taux' }).click();
  await expect(card.locator('[data-resources="taux-actuel"]')).toContainText('Taux actuel : 600 € par j');
  await expect(periods).toHaveText([new RegExp(`500 € par j, jusqu’au ${formatDateFr(addDays(today, -1))}`), new RegExp(`600 € par j, à partir du ${formatDateFr(today)}`)]);
  await expect(cost).toContainText(/1\s500,00\s€/);

  // Corriger le taux du début : 2 j notés seraient recomptés.
  await card.getByRole('button', { name: /^Corriger 500\s€ par j/ }).click();
  await expect(card.getByLabel('À partir du', { exact: true })).toHaveCount(0);
  await card.getByLabel('Taux (montant)').fill('550');
  await card.getByRole('button', { name: 'Enregistrer le taux' }).click();
  const warning = card.locator('[data-resources="taux-effet"]');
  await expect(warning).toContainText(/2 j déjà notés seront recomptés : 1\s000,00\s€ aujourd’hui, 1\s100,00\s€ ensuite\./);
  await shot(page, 'd1335-taux-dates');
  await warning.getByRole('button', { name: 'Revenir à la saisie' }).click();
  await expect(warning).toHaveCount(0);
  await expect(periods.first()).toContainText('500 € par j');
  await card.getByRole('button', { name: 'Enregistrer le taux' }).click();
  // Une saisie changée retire l'avertissement : il parlait de l'ancienne.
  await expect(warning).toBeVisible();
  await card.getByLabel('Taux (montant)').fill('560');
  await expect(warning).toHaveCount(0);
  await card.getByLabel('Taux (montant)').fill('550');
  await card.getByRole('button', { name: 'Enregistrer le taux' }).click();
  await warning.getByRole('button', { name: 'Recompter et enregistrer' }).click();
  await expect(periods.first()).toContainText('550 € par j');
  await expect(cost).toContainText(/1\s650,00\s€/);

  // Un nouveau taux au jour où un autre commence déjà ne le remplace pas en silence.
  await card.getByLabel('Taux (montant)').fill('700');
  await card.getByRole('button', { name: 'Enregistrer le taux' }).click();
  await expect(card.getByText('Un autre taux commence déjà ce jour-là')).toBeVisible();

  // Retirer le taux daté : le précédent se prolonge.
  await card.getByRole('button', { name: /^Retirer 600\s€ par j/ }).click();
  await expect(periods).toHaveText([/550\s€ par j, depuis le début/]);
  await app.close();
});
