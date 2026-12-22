/**
 * BAO-26, étape 1, sur l'application assemblée — « Estimation à trois points » : dans le Studio, appliquer l'aide (case « prendre
 * comme charge » cochée), enregistrer, publier ; projet sur la nouvelle version ; une carte sans estimation s'enregistre ; une
 * carte avec un ordre faux est refusée avec la phrase ; 2, 4, 12 donnent « Charge estimée » = 5 et l'onglet Charge compte 5 j ;
 * après relance, la valeur est gardée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { periodOf } from '../../src/core/finance/workload';
import { THREE_POINT_RULE_MESSAGES } from '../../src/core/studio-extras/three-point';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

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


test('estimation à trois points : aide du Studio, publication, saisie 2-4-12 → charge estimée 5, comptée dans l’onglet Charge', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  const dialog = page.getByRole('dialog');
  await page.getByLabel('Nom de l’espace').fill('Trois points');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'TroisPoints'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const method = pilotageSimpleMethod();
  await api(page, 'methods.importDefinition', { definition: method });

  // 1. Studio : nouvelle version, aide « Estimation à trois points » sur « Action », case cochée.
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: `Nouvelle version de « ${method.name} » v${method.version}` }).click();
  const next = await dialog.getByLabel('Version').inputValue();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`v${next.replaceAll('.', '\\.')}`) })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const insert = page.locator('details[data-three-point]');
  await insert.locator('summary').click();
  await insert.getByLabel('Type qui reçoit l’estimation').selectOption({ label: 'Action' });
  await expect(insert).toContainText('Un champ de charge calculé ne se saisit plus à la main');
  const asLoad = insert.getByRole('checkbox', { name: /Prendre « Charge estimée » comme champ de charge/ });
  await expect(asLoad).not.toBeChecked();
  await asLoad.check();
  await shot(page, 'bao26-01-trois-points-studio');
  await insert.getByRole('button', { name: 'Ajouter l’estimation au brouillon' }).click();
  await expect(insert.getByRole('status')).toContainText('Estimation à trois points ajoutée au type « Action », prise comme charge.');
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  // Second ajout sur le même type : avertissement, bouton grisé.
  await expect(insert.locator('[data-three-point-already]')).toContainText('Ce type porte déjà une estimation à trois points');
  await expect(insert.getByRole('button', { name: 'Ajouter l’estimation au brouillon' })).toBeDisabled();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: `Publier définitivement la version ${next}` }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`v${next.replaceAll('.', '\\.')}`) })).toBeVisible();

  // 2. Projet sur la nouvelle version ; une carte sans estimation s'enregistre (dates et responsable posés par l'API).
  const project = await api<{ id: string; methodVersion: string }>(page, 'projects.create', { name: 'Chantier', methodKey: method.key, fields: {} });
  expect(project.methodVersion).toBe(next);
  const tuesday = addDays(periodOf('week', isoToday()).start, 1);
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recette', fields: { responsable: 'Claire', debut: tuesday, echeance: tuesday } });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Une seule', fields: { optimiste: 3 } });

  // 3. Saisie dans la carte : ordre faux refusé avec la phrase, puis 2, 4, 12 → 5.
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await page.getByRole('button', { name: 'Recette' }).first().click();
  await dialog.getByLabel('Optimiste').fill('5');
  await dialog.getByLabel('Probable').fill('4');
  await dialog.getByLabel('Pessimiste').fill('12');
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(dialog).toContainText(THREE_POINT_RULE_MESSAGES.optimisticLikely);
  await expect(dialog.getByLabel('Probable')).toBeFocused(); // NOV-11 : après le refus, le curseur va au champ à corriger.
  await expect(dialog).not.toContainText(THREE_POINT_RULE_MESSAGES.likelyPessimistic);
  // Les deux ordres faux à la fois : les deux phrases.
  await dialog.getByLabel('Optimiste').fill('9');
  await dialog.getByLabel('Probable').fill('5');
  await dialog.getByLabel('Pessimiste').fill('1');
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(dialog).toContainText(THREE_POINT_RULE_MESSAGES.optimisticLikely);
  await expect(dialog.getByLabel('Probable')).toBeFocused(); // NOV-11 : après le refus, le curseur va au champ à corriger.
  await expect(dialog).toContainText(THREE_POINT_RULE_MESSAGES.likelyPessimistic);
  await dialog.getByLabel('Probable').fill('4');
  await dialog.getByLabel('Pessimiste').fill('12');
  await dialog.getByLabel('Optimiste').fill('2');
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.locator('.toasts').getByText(/» enregistré \(/)).toBeVisible(); // NOV-19 : notification nommée par le titre
  if (!(await dialog.isVisible())) await page.getByRole('button', { name: 'Recette' }).first().click();
  await expect(dialog.locator('#item-f-charge_estimee')).toHaveText(/^5\s*calculé/);
  await expect(dialog.locator('#item-f-ecart_type')).toHaveText(/^1[.,]7\s*calculé/);
  await shot(page, 'bao26-02-trois-points-carte');
  await page.keyboard.press('Escape');

  // 4. Onglet « Charge » : la charge estimée compte (5 j pour Claire).
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.locator('tr[data-resource="Claire"]')).toContainText('5 j');
  await shot(page, 'bao26-03-trois-points-charge');
  await app.close();

  // 5. Relance : la valeur est gardée.
  ({ app, page } = await launch(s));
  const items = await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: project.id });
  expect(items.find((i) => i.title === 'Recette')!.fields).toMatchObject({ optimiste: 2, probable: 4, pessimiste: 12, charge_estimee: 5, ecart_type: 1.7 });
  expect(items.find((i) => i.title === 'Une seule')!.fields).toMatchObject({ optimiste: 3 });
  await app.close();
});
