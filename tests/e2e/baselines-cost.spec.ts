/**
 * EC-55 (lot R5 du chantier R) : l'onglet « Références » compare aussi le coût prévu (totaux du budget, enveloppe)
 * quand la méthode configure un budget. Méthode d'exemple (budget non validé), importée explicitement. UC-19, UC-18.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotagePhasesMethod } from '../fixtures/example-methods';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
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

test('référence : coût prévu capturé puis comparé à l’état actuel (écart du total prévu)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace budget');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace budget'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  await api(page, 'methods.importDefinition', { definition: pilotagePhasesMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'exemple.phases_pilotage', methodVersion: '1.0.0' });
  const line = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 12000 } });
  await api(page, 'baselines.capture', { projectId: project.id, label: 'Référence initiale' });
  await api(page, 'items.update', { id: line.id, rev: line.rev, fields: { montant_prevu: 14000 } });

  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: /Refonte/ }).first().click();
  await ongletProjet(page, 'Références du planning');
  const budget = page.locator('[data-baseline="budget"]');
  await expect(budget).toBeVisible();
  const planned = budget.locator('tr[data-measure="planned"]');
  await expect(planned).toContainText(/12\s000/);
  await expect(planned).toContainText(/14\s000/);
  await expect(planned).toContainText(/\+2\s000/);
  await expect(budget.locator('tr[data-measure="committed"]')).not.toContainText('+');
  await app.close();
});
