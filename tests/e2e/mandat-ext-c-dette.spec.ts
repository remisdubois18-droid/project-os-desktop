/**
 * Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e, L4.9-a) sur l'application assemblée — le chef de projet consulte la disponibilité de Claire dans
 * Portefeuille > « Charge partagée » avant de promettre un délai.
 *
 * Recette de l'extension C : capacité de Claire 4 j par semaine (saisie à l'écran, sur sa fiche, D-328), 3 j déjà prévus cette semaine, 2 j en retard (fin passée) →
 * « 1 j disponible sur le plan » ET « 2 j à replanifier », lus sur la ligne de Claire ; la liste « En retard, à replanifier » est séparée de la
 * charge sans date, et sa ligne ouvre l'onglet « Temps » du projet, section « À replanifier ». Panne (donnée manquante) : capacité retirée →
 * « disponible non calculé », le retard reste dit. Puis deux projets (L4.9-a) : 3 j + 2 j pour 4 j → surcharge de 1 j, détail par projet ;
 * Le jour du serveur est le vrai jour : la charge prévue est posée sur une date unique, aujourd'hui (charge entière dans la semaine) ; la fin
 * passée est écrite loin derrière (janvier 2020). La capacité de la semaine est relue au serveur (un jour férié la réduit).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { SharedWorkload } from '../../src/core/contracts/api/portfolio';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { formatAmount } from '../../src/core/finance/format';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
import { rubriqueProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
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

async function openSharedWorkload(page: Page) {
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Charge partagée');
}

test('dette de charge : 1 j disponible sur le plan ET 2 j à replanifier ; lien vers « À replanifier » ; panne ; surcharge à deux projets', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Dette');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Dette'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const today = isoToday();
  await action(alpha.id, 'Câblage', { responsable: 'Claire', charge: 3, echeance: today });
  const ancien = await action(alpha.id, 'Ancien', { responsable: 'Claire', charge: 2, echeance: '2020-01-10' });
  const sansDate = await action(alpha.id, 'Sans date', { responsable: 'Claire', charge: 1 });

  // Geste du chef de projet : la capacité de Claire est saisie dans l'écran.
  await openSharedWorkload(page);
  const claire = page.locator('tr[data-resource="Claire"]');
  await claire.getByLabel('Capacité de Claire (j par semaine, pour tous les projets)').fill('4');
  await claire.getByRole('button', { name: 'Enregistrer' }).click();

  // Capacité de la semaine relue au serveur : 4 j, sauf jour férié (alors réduite). Recette exacte quand la semaine est pleine.
  const shared = await api<SharedWorkload>(page, 'portfolio.workload', { period: 'week' });
  const cap = shared.groups[0]!.resources.find((r) => r.resource === 'Claire')!.current!.capacity!;
  const disponible = cap === 4 ? '1' : formatAmount(Math.round((cap - 3) * 100) / 100);
  await expect(claire.locator('[data-portfolio="disponible-courant"]')).toHaveText(`Cette semaine : ${disponible} j disponible sur le plan (capacité ${formatAmount(cap)} j, charge prévue 3 j).`);
  await expect(claire.locator('[data-portfolio="retard"]')).toHaveText('2 j à replanifier : reste en retard (fin passée), compté « non planifié », non inclus dans le disponible.');
  await expect(claire.locator('[data-portfolio="dont-retard"]')).toHaveText('dont 2 j en retard');
  await expect(claire.locator('[data-portfolio="disponible-periode"]').first()).toBeVisible();
  // Listes séparées : en retard (à replanifier) et sans date.
  const late = page.locator('[data-portfolio="a-replanifier"]');
  await expect(late.getByRole('heading', { name: 'En retard, à replanifier' })).toBeVisible();
  await expect(late.locator('li')).toHaveCount(1);
  await expect(late.locator('li')).toContainText(`Alpha · ${ancien.ref} Ancien`);
  const undated = page.locator('[data-portfolio="non-planifiee"]');
  await expect(undated.locator('li')).toHaveCount(1);
  await expect(undated.locator('li')).toContainText(`Alpha · ${sansDate.ref} Sans date`);
  await expect(page.locator('.portfolio-rules')).toContainText('Le reste en retard (fin passée) n’y est pas compté');
  await claire.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-1-01-dette-visible', { hideNotifications: true });

  // Le lien de la ligne en retard ouvre l'onglet « Temps » du projet, où la section « À replanifier » liste l'élément.
  await late.getByRole('button', { name: /Ancien\s: 2 j en retard — ouvrir «\sÀ replanifier\s»/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Alpha' })).toBeVisible();
  await expect(rubriqueProjet(page, 'Temps', { exact: true })).toHaveAttribute('aria-current', 'page');
  const replan = page.locator('[data-timesheets="a-replanifier"]');
  await expect(replan.getByRole('heading', { name: 'À replanifier' })).toBeVisible();
  await expect(replan.locator(`li[data-item="${ancien.ref}"]`)).toContainText('Ancien');
  await shot(page, 'mandat-l4-1-02-a-replanifier', { hideNotifications: true });

  // Panne (donnée manquante) : la capacité est retirée → disponible non calculé ; le retard reste dit.
  await openSharedWorkload(page);
  await claire.getByLabel('Capacité de Claire (j par semaine, pour tous les projets)').fill('');
  await claire.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(claire.locator('[data-portfolio="disponible-courant"]')).toHaveText('Cette semaine : charge prévue 3 j ; disponible non calculé, faute de capacité saisie.');
  await expect(claire.locator('[data-portfolio="retard"]')).toContainText('2 j à replanifier');
  await expect(claire.locator('[data-portfolio="disponible-periode"]')).toHaveCount(0);

  // Deux projets (L4.9-a) : 2 j de plus cette semaine sur Beta → 5 j pour 4 j : surcharge de 1 j, détail par projet et par objet.
  await claire.getByLabel('Capacité de Claire (j par semaine, pour tous les projets)').fill('4');
  await claire.getByRole('button', { name: 'Enregistrer' }).click();
  const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage', fields: {} });
  await action(beta.id, 'Recette', { responsable: 'Claire', charge: 2, echeance: today });
  await expect(page.locator('[data-portfolio="surcharges"]')).toContainText('Surcharge : Claire');
  const over = cap === 4 ? '1' : formatAmount(Math.round((5 - cap) * 100) / 100);
  await expect(claire.locator('[data-portfolio="disponible-courant"]')).toHaveText(`Cette semaine : aucun disponible sur le plan, surcharge de ${over} j (capacité ${formatAmount(cap)} j, charge prévue 5 j).`);
  await expect(claire.locator('[data-portfolio="retard"]')).toContainText('2 j à replanifier');
  await expect(claire.locator('[data-portfolio="enveloppes"]')).toHaveCount(0);
  await page.getByText(/^Détail de Claire/).click();
  await expect(page.locator('[data-detail="Claire"]')).toContainText('Alpha · ');
  await expect(page.locator('[data-detail="Claire"]')).toContainText('Beta · ');
  await claire.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-1-03-surcharge-deux-projets', { hideNotifications: true });
  await app.close();
});
