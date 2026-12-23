/**
 * BAO-17 (D-259), étape 2 — onglet « Priorités » du Portefeuille dans l'application construite : phrase d'aide toujours
 * visible ; aucun critère au départ (explication) ; deux critères ajoutés par le formulaire ; notes saisies au clavier ;
 * score, rang proposé (ex aequo), « Score incomplet » ; graphique du score (BAO-6) ; critère mis de côté puis remis ;
 * aucun champ du projet changé (statut) ; relance : notes et critères conservés ; thème sombre rendu.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

async function invoke<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    [method, params] as const,
  ) as Promise<T>;
}

async function openPriorities(page: Page): Promise<void> {
  await rubrique(page, 'Vue d’ensemble');
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
  await vuePortefeuille(page, 'Priorités');
  await expect(page.locator('[data-priorities="avertissement"]')).toHaveText('Aide à la décision : ce classement ne change rien aux projets.');
}

async function addCriterion(page: Page, name: string, weight: string, direction: string): Promise<void> {
  await page.locator('#critere-nouveau-nom').fill(name);
  await page.locator('#critere-nouveau-poids').selectOption(weight);
  await page.locator('#critere-nouveau-sens').selectOption({ label: direction });
  await page.getByRole('button', { name: 'Ajouter le critère' }).click();
  await expect(page.locator(`[data-criterion="${name}"]`)).toBeVisible();
}

test('priorités : critères, notes au clavier, score, rang proposé, graphique, mise de côté, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Priorités');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Priorités'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Priorités');
  const alpha = await invoke<{ id: string; status: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  await invoke(page, 'projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  await invoke(page, 'projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });

  await openPriorities(page);
  await expect(page.locator('[data-priorities="sans-critere"]')).toContainText('Ajoutez un critère');
  await addCriterion(page, 'Valeur', '3', 'Plus haut = mieux');
  await addCriterion(page, 'Risque', '1', 'Plus haut = moins bien');

  // Notes au clavier : Alpha 5 / 1 → 100 % ; Beta 3 / 5 → 38 % ; Gamma 3 / 5 → 38 % (ex aequo) ; puis Gamma incomplète.
  const note = (project: string, criterion: string) => page.getByLabel(`Note de ${project} pour « ${criterion} »`);
  for (const [p, v, r] of [
    ['Alpha', '5', '1'],
    ['Beta', '3', '5'],
    ['Gamma', '3', '5'],
  ] as const) {
    await note(p, 'Valeur').focus();
    await note(p, 'Valeur').selectOption(v);
    await expect(note(p, 'Valeur')).toHaveValue(v);
    await note(p, 'Risque').selectOption(r);
    await expect(note(p, 'Risque')).toHaveValue(r);
  }
  const rowOf = (p: string) => page.locator(`[data-priority-row="${p}"]`);
  await expect(rowOf('Alpha')).toContainText('1er');
  await expect(rowOf('Alpha').locator('[data-priority-score]')).toHaveText('100 %');
  await expect(rowOf('Beta')).toContainText('2e ex aequo');
  await expect(rowOf('Gamma')).toContainText('2e ex aequo');
  await note('Gamma', 'Risque').selectOption('');
  await expect(rowOf('Gamma').locator('[data-priority-score]')).toHaveText('Score incomplet (1 critère sur 2 noté)');
  await expect(rowOf('Beta')).toContainText('2e');
  await expect(page.locator('[data-chart="priorites"]')).toBeVisible();
  await shot(page, 'bao17-priorites-clair');

  // Mise de côté : hors du score ; « Remettre ».
  await page.getByRole('button', { name: 'Mettre de côté le critère Risque' }).click();
  await expect(rowOf('Gamma').locator('[data-priority-score]')).toHaveText('50 %');
  await page.locator('.priorities-archived summary').click();
  await page.getByRole('button', { name: 'Remettre le critère Risque' }).click();
  await expect(rowOf('Gamma').locator('[data-priority-score]')).toHaveText('Score incomplet (1 critère sur 2 noté)');

  // Aucun champ du projet changé par le classement.
  const after = await invoke<{ project: { status: string; name: string } }>(page, 'projects.get', { id: alpha.id });
  expect([after.project.status, after.project.name]).toEqual(['active', 'Alpha']);

  // Relance : critères et notes conservés ; thème sombre.
  await app.close();
  ({ app, page } = await launch(s));
  await page.evaluate(`localStorage.setItem('projectos.ui.theme', 'sombre')`);
  await page.reload();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Priorités', { timeout: 30_000 });
  await openPriorities(page);
  expect(await page.evaluate('document.documentElement.dataset.theme')).toBe('dark');
  await expect(rowOf('Alpha').locator('[data-priority-score]')).toHaveText('100 %');
  await expect(note('Beta', 'Risque')).toHaveValue('5');
  await shot(page, 'bao17-priorites-sombre');
  await app.close();
});
