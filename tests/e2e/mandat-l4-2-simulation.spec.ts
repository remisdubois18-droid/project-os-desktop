/**
 * Mandat D-288, tranche l4-2 (L4.9-b, L4.9-c, L4.9-d, L4.9-f, EXT-C-b) sur l'application assemblée — le chef de projet voit Claire en surcharge
 * dans Portefeuille > « Charge partagée », ouvre « Simuler un arbitrage » et compare, sans rien écrire :
 * - scénario A : reporter « Baies » (École Ferry) de 5 jours de travail, puis reprendre le reste en retard d'« Ancien relevé » cette semaine ;
 * - scénario B : réaffecter « Baies » à Paul, choisi dans la liste des personnes de l'unité (une faute de frappe, « Pual », est signalée) ;
 * - L4.9-d : la réunion « Point d'étape des baies » (jalon) qui dépend de « Baies » est repoussée et dite « jalon » ; « Câblage » (École Jaurès),
 *   qui dépend aussi de « Baies », n'est pas déplacé (lien vers un autre projet) mais signalé « à vérifier » ;
 * - EXT-C-b : « Simuler la reprise cette semaine », à côté du reste en retard de Claire, ouvre la fenêtre avec la reprise déjà composée.
 * Panne : un changement impossible (reprise d'un élément qui n'est pas en retard) est refusé et dit, le reste est simulé. À la fermeture, rien n'a
 * changé : dates et personnes des éléments, charge partagée.
 * Le jour du serveur est le vrai jour : « Câblage » et « Baies » sont posés sur aujourd'hui (début = fin), le reste en retard loin derrière (2020).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { SharedWorkload } from '../../src/core/contracts/api/portfolio';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { periodOf } from '../../src/core/finance/workload';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
import { setPersonCapacity } from './helpers/capacite';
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

test('simuler un arbitrage : report et reprise du retard (A) contre réaffectation (B), comparés à l’état actuel, sans rien écrire', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Arbitrage');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Arbitrage'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const jaures = await api<{ id: string }>(page, 'projects.create', { name: 'École Jaurès', methodKey: 'exemple.simple_pilotage', fields: {} });
  const ferry = await api<{ id: string }>(page, 'projects.create', { name: 'École Ferry', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const today = isoToday();
  const week = periodOf('week', today).key;
  const cablage = await action(jaures.id, 'Câblage', { responsable: 'Claire', charge: 3, debut: today, echeance: today });
  const ancien = await action(jaures.id, 'Ancien relevé', { responsable: 'Claire', charge: 2, echeance: '2020-01-10' });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Claire', charge: 3, debut: today, echeance: today });
  // L4.9-d : un jalon du même projet et un élément d'un autre projet dépendent de « Baies ».
  const point = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: ferry.id, typeKey: 'reunion', title: 'Point d’étape des baies', fields: { date_reunion: today } });
  await api(page, 'links.create', { projectId: ferry.id, fromId: point.id, toId: baies.id, kind: 'depends_on' });
  await api(page, 'links.create', { projectId: jaures.id, fromId: cablage.id, toId: baies.id, kind: 'depends_on' });
  await setPersonCapacity(page, 'Claire', 4, 'j', 'week');
  await setPersonCapacity(page, 'Paul', 4, 'j', 'week');
  const sharedBefore = await api<SharedWorkload>(page, 'portfolio.workload', { period: 'week' });
  const itemsBefore = JSON.stringify(await Promise.all([cablage, ancien, baies, point].map((x) => api<{ fields: unknown; rev: number }>(page, 'items.get', { id: x.id }))));

  // Geste du chef de projet : Claire est en surcharge ; il ouvre la simulation depuis sa ligne.
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Charge partagée');
  const claire = page.locator('tr[data-resource="Claire"]');
  await expect(page.locator('[data-portfolio="surcharges"]')).toContainText('Surcharge : Claire');
  await claire.getByRole('button', { name: 'Simuler un arbitrage pour Claire (j)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Simuler un arbitrage — Claire' });
  await expect(dialog.locator('[data-scenario="rien-ecrit"]')).toContainText('Simulation : rien n’est écrit.');
  const form = dialog.locator('[data-scenario="ajout"]');
  await expect(form.getByLabel('Élément de Claire').locator('option')).toHaveCount(4);

  // Scénario A : report de « Baies » de 5 jours de travail.
  await form.getByLabel('Scénario').selectOption('0');
  await form.getByLabel('Élément de Claire').selectOption(baies.id);
  await form.getByLabel('Changement').selectOption('postpone');
  await form.getByLabel('Jours de travail').fill('5');
  await form.getByRole('button', { name: 'Ajouter au scénario' }).click();
  const outcomeA = dialog.locator('[data-scenario-outcome="A"]');
  await expect(outcomeA).toContainText(`École Ferry · ${baies.ref} Baies : repoussé de 5 jours de travail`);
  // L4.9-d : jalon repoussé avec lui ; élément de l'autre projet non déplacé, signalé.
  await expect(outcomeA.locator('[data-scenario-project="École Ferry"]')).toContainText(`${point.ref} Point d’étape des baies : jalon repoussé de`);
  await expect(outcomeA.locator('[data-scenario-project="École Jaurès"]')).toContainText(
    `${cablage.ref} Câblage : dépend de ${baies.ref} (École Ferry) : non repoussé (un lien vers un autre projet n’est jamais suivi), à vérifier`,
  );
  // … puis reprise du reste en retard d'« Ancien relevé » cette semaine (EXT-C-b).
  await form.getByLabel('Élément de Claire').selectOption(ancien.id);
  await form.getByLabel('Changement').selectOption('catchUp');
  await form.getByLabel('Sur combien de semaines').fill('1');
  await form.getByRole('button', { name: 'Ajouter au scénario' }).click();
  await expect(outcomeA).toContainText(`École Jaurès · ${ancien.ref} Ancien relevé : reste en retard repris cette semaine`);

  // Scénario B : réaffectation de « Baies » à Paul.
  await form.getByLabel('Scénario').selectOption('1');
  await form.getByLabel('Élément de Claire').selectOption(baies.id);
  await form.getByLabel('Changement').selectOption('reassign');
  // L4.9-c, D-319 : la personne se choisit dans la liste de l'unité, sans saisie libre ni ajout de fiche (simulation).
  const to = form.getByLabel('À la personne');
  await expect(to.locator('option[value="Paul"]')).toHaveCount(1);
  await expect(to.locator('option[value="Claire"]')).toHaveCount(0);
  await expect(to.locator('option', { hasText: 'Ajouter une personne' })).toHaveCount(0);
  await to.selectOption('Paul');
  await expect(form.locator('[data-scenario="personne-hors-liste"]')).toHaveCount(0);
  await form.getByRole('button', { name: 'Ajouter au scénario' }).click();
  await expect(dialog.locator('[data-scenario-outcome="B"]')).toContainText('réaffecté de Claire à Paul');

  // Comparaison côte à côte, semaine en cours : 6 j (état actuel), 3 + 2 = 5 j (A), 3 j (B) ; Paul : 0, 0, 3 j.
  const claireWeek = dialog.locator(`[data-scenario-person="Claire"] tr[data-scenario-period="${week}"]`);
  await expect(claireWeek.locator('[data-scenario-col="0"]')).toContainText('6 j');
  await expect(claireWeek.locator('[data-scenario-col="0"]')).toContainText('surcharge');
  await expect(claireWeek.locator('[data-scenario-col="1"]')).toContainText('5 j');
  await expect(claireWeek.locator('[data-scenario-col="2"]')).toHaveText('3 j');
  const paulWeek = dialog.locator(`[data-scenario-person="Paul"] tr[data-scenario-period="${week}"]`);
  await expect(paulWeek.locator('[data-scenario-col="2"]')).toHaveText('3 j');
  await expect(dialog.locator('[data-scenario-person="Claire"] [data-scenario-row="synthese"] [data-scenario-col="0"]')).toContainText('2 j en retard');
  await expect(dialog.locator('[data-scenario-project="École Ferry"]').first()).toContainText('fin du projet');
  await dialog.locator('[data-scenario="comparaison"]').scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-2-01-comparaison', { hideNotifications: true });

  // Panne : reprise d'un élément qui n'est pas en retard → refusée et dite, le reste du scénario A est simulé.
  await form.getByLabel('Scénario').selectOption('0');
  await form.getByLabel('Élément de Claire').selectOption(cablage.id);
  await form.getByLabel('Changement').selectOption('catchUp');
  await form.getByRole('button', { name: 'Ajouter au scénario' }).click();
  await expect(outcomeA.locator('[data-scenario="refus"]')).toContainText('n’est pas en retard');
  await expect(claireWeek.locator('[data-scenario-col="1"]')).toContainText('5 j');

  // Scénarios composés à la main : Échap ne les jette pas sans question.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(outcomeA).toContainText('jours de travail');
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();
  await page.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(dialog).toHaveCount(0);

  // EXT-C-b : depuis le reste en retard de Claire, la reprise de cette semaine est simulée d'emblée : 6 j + 2 j repris = 8 j, en surcharge.
  await expect(claire.locator('[data-portfolio="retard"]')).toContainText('2 j à replanifier');
  await claire.getByRole('button', { name: 'Simuler la reprise du retard de Claire cette semaine (j)' }).click();
  await expect(dialog.locator('[data-scenario-option="A"]')).toContainText(`Reprendre le retard de École Jaurès · ${ancien.ref} Ancien relevé sur 1 semaine`);
  await expect(dialog.locator('[data-scenario-outcome="A"]')).toContainText(`École Jaurès · ${ancien.ref} Ancien relevé : reste en retard repris cette semaine`);
  await expect(claireWeek.locator('[data-scenario-col="1"]')).toContainText('8 j');
  await expect(claireWeek.locator('[data-scenario-col="1"]')).toContainText('surcharge');
  await expect(dialog.locator('[data-scenario-person="Claire"] [data-scenario-row="synthese"] [data-scenario-col="1"]')).not.toContainText('en retard');
  await shot(page, 'mandat-l4-2-02-reprise', { hideNotifications: true });

  // Fermer : rien n'a été écrit — éléments, charge partagée.
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(dialog).toHaveCount(0);
  expect(JSON.stringify(await Promise.all([cablage, ancien, baies, point].map((x) => api<{ fields: unknown; rev: number }>(page, 'items.get', { id: x.id }))))).toBe(itemsBefore);
  const sharedAfter = await api<SharedWorkload>(page, 'portfolio.workload', { period: 'week' });
  expect(JSON.stringify(sharedAfter)).toBe(JSON.stringify(sharedBefore));
  await expect(page.locator('[data-portfolio="surcharges"]')).toContainText('Surcharge : Claire');
  await app.close();
});
