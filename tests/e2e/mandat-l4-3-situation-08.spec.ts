/**
 * Mandat D-288, tranche l4-3 (L4.9-g, EXT-C-c, S10-c, S08) sur l'application assemblée — situation 08 de la recette finale (étape 2), données fictives.
 *
 * Claire, technicienne disponible 4 j par semaine, porte 3 j sur « École Jaurès » et 3 j sur « École Ferry » cette semaine : 6 j pour 4 j, surcharge.
 * Le chef de projet ouvre « Simuler un arbitrage », compare un report (A) et un renfort de Paul (B), applique A ; il consigne la décision dans
 * « École Ferry » (fiche préremplie, créée à son clic) ; un jour réalisé est saisi, et les chiffres de la charge partagée et de l'onglet « Charge » des
 * deux projets concordent. Panne : l'élément en retard change entre la simulation et la confirmation (rien n'est écrit), puis « Confirmer la reprise »
 * et « Annuler ». Le jour du serveur est le vrai jour : les éléments sont posés sur aujourd'hui, le reste en retard loin derrière (2020).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { SharedWorkload } from '../../src/core/contracts/api/portfolio';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { formatAmount } from '../../src/core/finance/format';
import { periodOf } from '../../src/core/finance/workload';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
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
type Fields = Record<string, unknown>;
const fieldsOf = async (page: Page, id: string) => (await api<{ fields: Fields; rev: number }>(page, 'items.get', { id })).fields;

test('situation 08 : 6 j pour 4 j, report (A) et renfort (B) comparés, A appliqué, décision consignée, jour réalisé, reprise confirmée puis annulée', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Situation 08');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Situation08'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const jaures = await api<{ id: string }>(page, 'projects.create', { name: 'École Jaurès', methodKey: 'exemple.simple_pilotage', fields: {} });
  const ferry = await api<{ id: string }>(page, 'projects.create', { name: 'École Ferry', methodKey: 'exemple.simple_pilotage', fields: {} });
  const people = new Map<string, string>();
  for (const name of ['Claire', 'Paul']) for (const p of (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name })).people) people.set(p.name, p.id);
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const today = isoToday();
  const week = periodOf('week', today).key;
  const cablage = await action(jaures.id, 'Câblage', { responsable: 'Claire', charge: 3, debut: today, echeance: today });
  const ancien = await action(jaures.id, 'Ancien relevé', { responsable: 'Claire', charge: 2, echeance: '2020-01-10' });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Claire', charge: 3, debut: today, echeance: today });
  await setPersonCapacity(page, 'Claire', 4, 'j', 'week');
  await setPersonCapacity(page, 'Paul', 4, 'j', 'week');

  // 6 j pour 4 j : Claire est en surcharge dans la charge partagée.
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Charge partagée');
  const claire = page.locator('tr[data-resource="Claire"]');
  await expect(page.locator('[data-portfolio="surcharges"]')).toContainText('Surcharge : Claire');
  await claire.getByRole('button', { name: 'Simuler un arbitrage pour Claire (j)' }).click();
  const dialog = page.getByRole('dialog', { name: 'Simuler un arbitrage — Claire' });
  const form = dialog.locator('[data-scenario="ajout"]');
  // A : report de « Baies » d'une semaine de travail ; B : renfort de Paul pour 50 %.
  await form.getByLabel('Scénario').selectOption('0');
  await form.getByLabel('Élément de Claire').selectOption(baies.id);
  await form.getByLabel('Changement').selectOption('postpone');
  await form.getByLabel('Jours de travail').fill('5');
  await form.getByRole('button', { name: 'Ajouter au scénario' }).click();
  await expect(dialog.locator('[data-scenario-outcome="A"]')).toContainText(`École Ferry · ${baies.ref} Baies : repoussé de 5 jours de travail`);
  await form.getByLabel('Scénario').selectOption('1');
  await form.getByLabel('Élément de Claire').selectOption(baies.id);
  await form.getByLabel('Changement').selectOption('reassign');
  await form.getByLabel('À la personne').selectOption('Paul');
  await form.getByLabel('Part (%)').fill('50');
  await form.getByRole('button', { name: 'Ajouter au scénario' }).click();
  await expect(dialog.locator('[data-scenario-outcome="B"]')).toContainText('renfort de Paul pour 50 %');
  const claireWeek = dialog.locator(`[data-scenario-person="Claire"] tr[data-scenario-period="${week}"]`);
  await expect(claireWeek.locator('[data-scenario-col="0"]')).toContainText('6 j');
  await expect(claireWeek.locator('[data-scenario-col="0"]')).toContainText('surcharge');
  await expect(claireWeek.locator('[data-scenario-col="1"]')).toHaveText('3 j');
  await expect(claireWeek.locator('[data-scenario-col="2"]')).toContainText('4,5 j');
  await expect(dialog.locator(`[data-scenario-person="Paul"] tr[data-scenario-period="${week}"] [data-scenario-col="2"]`)).toHaveText('1,5 j');
  await expect(dialog.getByRole('button', { name: 'Appliquer le scénario B (scénario B)' })).toBeVisible();
  await shot(page, 'mandat-l4-3-01-comparaison', { hideNotifications: true });

  // A appliqué : « Baies » change de semaine en base ; les scénarios sont vidés, la simulation relue dit 3 j pour Claire.
  await dialog.getByRole('button', { name: 'Appliquer le scénario A (scénario A)' }).click();
  const message = dialog.locator('[data-scenario="message"]');
  await expect(message).toHaveText(`Scénario A appliqué : 1 élément écrit (École Ferry : ${baies.ref}). Un seul « Annuler » défait l’ensemble.`);
  expect((await fieldsOf(page, baies.id)).echeance).not.toBe(today);
  await expect(dialog.locator('[data-scenario-option="A"]')).toContainText('Aucun changement.');
  await expect(claireWeek.locator('[data-scenario-col="0"]')).toHaveText('3 j');

  // Décision consignée dans « École Ferry » : aucun projet par défaut ; la fiche s'ouvre préremplie ; rien n'est créé avant « Créer ».
  const decisions = async (projectId: string) => (await api<{ typeKey: string; title: string; fields: Fields }[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === 'decision');
  const decision = dialog.locator('[data-scenario="decision"]');
  await expect(decision.getByRole('button', { name: 'Consigner la décision' })).toBeDisabled();
  await decision.getByLabel('Projet de la décision').selectOption({ label: 'École Ferry' });
  await decision.getByRole('button', { name: 'Consigner la décision' }).click();
  const editor = page.getByRole('dialog', { name: 'Décision — création' });
  await expect(editor).toBeVisible();
  await expect(editor.locator('#item-title')).toHaveValue('Arbitrage de charge : scénario A retenu (Claire)');
  expect(await decisions(ferry.id)).toEqual([]);
  await shot(page, 'mandat-l4-3-02-decision', { hideNotifications: true });
  await editor.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const kept = await decisions(ferry.id);
  expect(kept.map((d) => d.title)).toEqual(['Arbitrage de charge : scénario A retenu (Claire)']);
  expect(String(kept[0]!.fields.description)).toContain(`École Ferry · ${baies.ref} Baies : repoussé de 5 jours de travail`);
  expect(String(kept[0]!.fields.description)).toContain('aucun lien n’est créé');
  expect(await decisions(jaures.id)).toEqual([]);
  await expect(message).toContainText('consignée dans « École Ferry »');
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(dialog).toHaveCount(0);

  // 1 j réalisé sur « Câblage » : la charge partagée et l'onglet « Charge » de chaque projet disent les mêmes chiffres.
  await api(page, 'timesheets.setFor', { projectId: jaures.id, personId: people.get('Claire'), entries: [{ itemId: cablage.id, day: today, quantity: 1 }] });
  const shared = await api<SharedWorkload>(page, 'portfolio.workload', { period: 'week' });
  const byProject = new Map(shared.groups[0]!.resources.find((r) => r.resource === 'Claire')!.byProject.map((p) => [p.projectId, p.total]));
  for (const p of [jaures, ferry]) {
    const tab = await api<{ resources: { resource: string | null; total: number }[] }>(page, 'finance.workload', { projectId: p.id });
    expect(byProject.get(p.id)).toBe(tab.resources.find((r) => r.resource === 'Claire')!.total);
  }
  const totalJ = formatAmount(byProject.get(jaures.id)!);
  const totalF = formatAmount(byProject.get(ferry.id)!);
  await expect(page.locator('[data-detail="Claire"] summary')).toContainText(`École Jaurès ${totalJ} j`);
  await expect(page.locator('[data-detail="Claire"] summary')).toContainText(`École Ferry ${totalF} j`);
  for (const [name, total] of [
    ['École Jaurès', totalJ],
    ['École Ferry', totalF],
  ] as const) {
    await rubrique(page, 'Projets');
    await page.getByRole('button', { name }).first().click();
    await ongletProjet(page, 'Charge', { exact: true });
    await expect(page.locator('table.finance-workload tr[data-resource="Claire"] td').last()).toHaveText(`${total} j`);
  }
  await shot(page, 'mandat-l4-3-03-charge-ferry', { hideNotifications: true });

  // Panne puis « Confirmer la reprise » (EXT-C-c) : l'élément en retard change entre la simulation et la confirmation → rien n'est écrit.
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Charge partagée');
  await claire.getByRole('button', { name: 'Simuler la reprise du retard de Claire cette semaine (j)' }).click();
  await expect(dialog.locator('[data-scenario-outcome="A"]')).toContainText(`École Jaurès · ${ancien.ref} Ancien relevé : reste en retard repris cette semaine`);
  const rev = (await api<{ rev: number }>(page, 'items.get', { id: ancien.id })).rev;
  await api(page, 'items.update', { id: ancien.id, rev, fields: { echeance: '2020-01-15' } });
  const confirm = dialog.getByRole('button', { name: 'Confirmer la reprise (scénario A)' });
  await confirm.click();
  await expect(message).toContainText('Les données ont changé depuis la simulation montrée : rien n’est écrit.');
  expect((await fieldsOf(page, ancien.id)).echeance).toBe('2020-01-15');
  // La nouvelle simulation est affichée : la confirmation écrit les nouvelles dates, seulement à ce moment.
  await confirm.click();
  await expect(message).toHaveText(`Scénario A appliqué : 1 élément écrit (École Jaurès : ${ancien.ref}). Un seul « Annuler » défait l’ensemble.`);
  const caught = await fieldsOf(page, ancien.id);
  expect(caught.debut).toBe(today);
  expect(String(caught.echeance) >= today).toBe(true);
  await shot(page, 'mandat-l4-3-04-reprise', { hideNotifications: true });
  await dialog.locator('[data-scenario="applique"]').getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(message).toHaveText(`Annulation : Remis comme avant : ${ancien.ref} (École Jaurès).`);
  const back = await fieldsOf(page, ancien.id);
  expect(back.echeance).toBe('2020-01-15');
  expect(back.debut ?? null).toBeNull();
  await expect(dialog.locator('[data-scenario="applique"]').getByRole('button', { name: 'Annuler', exact: true })).toHaveCount(0);
  // Relecture : un scénario défait ne se consigne plus comme « retenu et appliqué ».
  await expect(dialog.locator('[data-scenario="decision"]')).toHaveCount(0);
  await expect(dialog.locator('[data-scenario="decision-annulee"]')).toHaveText('Scénario annulé : il n’y a plus de décision « retenu et appliqué » à consigner pour lui.');
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();
  await app.close();
});
