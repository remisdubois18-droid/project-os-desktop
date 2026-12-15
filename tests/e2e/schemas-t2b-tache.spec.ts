/**
 * SCHEMAS T2b (UC-16, UC-21) — créer une tâche depuis une branche, sur le produit construit (ajout de la coordination,
 * retirable) : la tâche est créée par `items.create` avec le libellé de la branche pour titre, puis le schéma est enregistré
 * avec son lien. Les deux opérations ne sont pas atomiques : quand la seconde échoue, la tâche existe et l'écran le dit.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type Node = { id: string; label: string; x: number; y: number; parent?: string; itemId?: string };
type Model = { schemaVersion: 1; kind: 'mindmap'; nodes: Node[]; edges: { from: string; to: string }[] };
type ItemLite = { id: string; ref: string; title: string; typeKey: string };

test('créer une tâche depuis une branche : tâche créée et branche reliée ; échec de la seconde opération dit à la personne', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.getByLabel('Nom de l’espace').fill('Schémas');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Schemas'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte du site');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte du site')!.id;
  const model: Model = {
    schemaVersion: 1,
    kind: 'mindmap',
    nodes: [
      { id: 'n1', label: 'Lancement', x: 0, y: 60 },
      { id: 'n2', label: 'Préparer le budget', x: 280, y: 0, parent: 'n1' },
      { id: 'n3', label: 'Organiser la recette', x: 280, y: 120, parent: 'n1' },
    ],
    edges: [],
  };
  const doc = await api<{ item: { id: string } }>(page, 'documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte du lancement', content: model });
  const tasks = async () => (await api<ItemLite[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey !== 'document');
  expect(await tasks()).toEqual([]);

  await ongletProjet(page, 'Schémas', { exact: true });
  await page.locator(`[data-diagram-row="${doc.item.id}"]`).click();
  const editor = page.getByTestId('diagram-editor');
  const canvas = page.getByTestId('diagram-canvas');
  const announce = page.getByTestId('diagram-announce');
  const plan = page.getByTestId('diagram-plan');

  // Branche libre : l'action est proposée ; les deux opérations sont annoncées avant le geste.
  await plan.locator('[data-plan-node="n2"]').click();
  const action = page.getByTestId('diagram-task-from-branch');
  await action.locator('summary').click();
  await expect(action).toContainText('Deux opérations se suivent');
  await expect(action).toContainText('Si la seconde échoue, la tâche existe quand même.');
  const type = page.getByLabel('Type de la tâche');
  if ((await type.count()) > 0) await type.selectOption({ label: 'Action' });
  await page.getByTestId('diagram-task-create').click();
  await expect(announce).toHaveText(/^Tâche [A-Z]+-\d+ créée et reliée à la branche ; version 2 du schéma enregistrée\.$/);
  await expect(editor).toHaveAttribute('data-dirty', 'false');
  await expect(page.getByTestId('diagram-version')).toContainText('version 2');

  // La tâche existe, au titre de la branche ; le schéma enregistré la désigne ; l'écran montre son titre.
  const made = await tasks();
  expect(made.map((t) => [t.title, t.typeKey])).toEqual([['Préparer le budget', 'action']]);
  const stored = await api<{ version: number; content: Model }>(page, 'documents.readDiagram', { documentId: doc.item.id });
  expect(stored.version).toBe(2);
  expect(stored.content.nodes.find((n) => n.id === 'n2')!.itemId).toBe(made[0]!.id);
  expect(stored.content.nodes.find((n) => n.id === 'n3')!.itemId).toBeUndefined();
  await expect(canvas.locator('[data-diagram-task="n2"]')).toHaveText(`${made[0]!.ref} Préparer le budget`);
  // Branche reliée : l'action n'est plus proposée pour elle.
  await expect(page.getByTestId('diagram-task-from-branch')).toHaveCount(0);
  await shot(page, 'schemas-t2b-tache');

  // Seconde opération en échec : quelqu'un enregistre une version pendant que le schéma est ouvert (version 3) ;
  // l'écran est resté sur la version 2.
  await api(page, 'documents.saveDiagramVersion', { documentId: doc.item.id, baseVersion: 2, content: stored.content });
  await plan.locator('[data-plan-node="n3"]').click();
  await page.getByTestId('diagram-task-from-branch').locator('summary').click();
  if ((await type.count()) > 0) await type.selectOption({ label: 'Action' });
  await page.getByTestId('diagram-task-create').click();
  await expect(announce).toHaveText(/^La tâche [A-Z]+-\d+ a été créée, mais le schéma n’a pas pu être enregistré avec son lien : Ce schéma a déjà une version 3, plus récente que la version 2 que vous modifiez : rien n’a été enregistré\. .* La tâche existe dans le projet ; la branche est reliée à l’écran seulement\.$/);
  // La tâche existe bien ; le schéma rangé (version 3) ne la désigne pas ; l'écran, lui, montre le lien et le dit non enregistré.
  const after = await tasks();
  expect(after.map((t) => t.title).sort()).toEqual(['Organiser la recette', 'Préparer le budget']);
  const second = after.find((t) => t.title === 'Organiser la recette')!;
  const latest = await api<{ version: number; content: Model }>(page, 'documents.readDiagram', { documentId: doc.item.id });
  expect(latest.version).toBe(3);
  expect(latest.content.nodes.find((n) => n.id === 'n3')!.itemId).toBeUndefined();
  await expect(canvas.locator('[data-diagram-task="n3"]')).toHaveText(`${second.ref} Organiser la recette`);
  await expect(editor).toHaveAttribute('data-dirty', 'true');
  await expect(page.getByTestId('diagram-version')).toContainText('modifié, non enregistré');
  // Un nouvel essai d'enregistrement est refusé de même, et rien n'est écrasé.
  await page.getByTestId('diagram-save').click();
  await expect(announce).toContainText('Enregistrement refusé : Ce schéma a déjà une version 3');
  expect((await api<{ version: number }>(page, 'documents.readDiagram', { documentId: doc.item.id })).version).toBe(3);
  expect(errors).toEqual([]);
  await app.close();
});
