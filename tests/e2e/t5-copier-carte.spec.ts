/**
 * T5a — « Copier la carte » depuis la fiche, à la souris réelle et au clavier (UC-16 partiel, UC-37, UC-42). La copie reprend le titre,
 * les champs, les étiquettes et la liste à cocher (cases décochées) ; elle ne reprend ni commentaire, ni marque « Terminé », ni
 * archive ; la carte d'origine ne change pas ; la copie est rangée juste sous son original. Les boutons se **cliquent** puis on attend
 * l'état (jamais `check()` ni `uncheck()`). Dates fixes (aucune date du jour). Chaque lancement appelle `applyHostedDisplay`. Essai
 * écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { deplierPlusOptions } from './helpers/blocs-replies';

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

async function actionBoard(s: Sandbox, projectName: string) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Copie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Copie'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.copie', name: 'Essai copie' });
  const def = structuredClone(draft.definition);
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Essai copie/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  const typeKey = def.objectTypes[0]!.key;
  const cols = (await api<{ columns: { id: string; label: string }[] }>(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
  const todo = cols.find((c) => c.label === 'À faire')!.id;
  const make = async (title: string, fields: Record<string, string> = {}) => {
    const it = await api<{ id: string }>(page, 'items.create', { projectId, typeKey, title, fields });
    await api(page, 'board.placeCard', { itemId: it.id, viewKey: 'kanban', columnId: todo });
    return it.id;
  };
  return { app, page, projectId, typeKey, todo, make };
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const colRefs = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"] .kanban-card .ref`).allTextContents();

test('copier depuis la fiche : la copie est sous l’original, mêmes étiquettes et même liste décochée, ni commentaire ni « Terminé » ; l’original ne change pas ; « Ouvrir la copie »', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId, todo, make } = await actionBoard(s, 'Copier une carte');
  const c1 = await make('Carte à copier', { description: 'Une description', echeance: '2030-06-01' });
  await make('Carte voisine');
  const label = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  await api(page, 'label.attach', { itemId: c1, labelId: label });
  for (const text of ['Première case', 'Seconde case']) await api(page, 'checklist.add', { itemId: c1, text });
  const first = (await api<{ entries: { id: string }[] }>(page, 'checklist.list', { itemId: c1 })).entries[0]!.id;
  await api(page, 'checklist.toggle', { id: first, done: true });
  await api(page, 'comment.add', { itemId: c1, text: 'Un commentaire à ne pas copier' });
  await api(page, 'board.setDone', { itemId: c1, done: true });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  const before = await api<{ id: string; rev: number; rank: string }[]>(page, 'items.list', { projectId });

  await card(page, 'A-1').locator('.kanban-card-open').click();
  await deplierPlusOptions(page.getByRole('dialog')); // NOV-17 (audit du 21/12) : copier sous « Plus d’options »
  const section = page.getByTestId('card-reuse');
  await expect(section).toBeVisible();
  await expect(section).toContainText('La copie reprend le titre, les champs saisis, les étiquettes, la contrainte de date et la date limite. Les listes à cocher suivent avec leur titre, cases décochées, sans responsable ni échéance.');
  await expect(section).toContainText('Les dates sont reprises : changez-les si besoin.');
  await shot(page, 't5-reutiliser-cette-carte');
  await section.getByTestId('card-reuse-copy').click();
  const status = page.getByTestId('card-reuse-status');
  await expect(status).toContainText('Élément copié : A-3');
  await expect(status).toHaveAttribute('role', 'status');
  await expect(section.getByTestId('card-reuse-copy')).toBeFocused();
  await shot(page, 't5-carte-copiee');

  // Résultat : sous l'original, mêmes étiquettes, même liste décochée, ni commentaire ni marque « Terminé ».
  const items = await api<{ id: string; ref: string; title: string; fields: Record<string, unknown>; rev: number; rank: string }[]>(page, 'items.list', { projectId });
  const copy = items.find((i) => i.ref === 'A-3')!;
  expect(copy.title).toBe('Carte à copier');
  expect(copy.fields).toMatchObject({ description: 'Une description', echeance: '2030-06-01' });
  const rank = (ref: string) => items.find((i) => i.ref === ref)!.rank;
  expect(rank('A-1') < rank('A-3') && rank('A-3') < rank('A-2')).toBe(true);
  expect((await api<{ assignments: { itemId: string }[] }>(page, 'label.get', { projectId })).assignments.filter((a) => a.itemId === copy.id)).toHaveLength(1);
  expect((await api<{ entries: { text: string; done: boolean }[] }>(page, 'checklist.list', { itemId: copy.id })).entries.map((e) => [e.text, e.done])).toEqual([['Première case', false], ['Seconde case', false]]);
  expect((await api<{ comments: unknown[] }>(page, 'comment.list', { itemId: copy.id })).comments).toHaveLength(0);
  expect((await api<{ done: { itemId: string }[] }>(page, 'board.getDone', { projectId })).done.map((d) => d.itemId)).toEqual([c1]);
  const original = items.find((i) => i.id === c1)!;
  const was = before.find((i) => i.id === c1)!;
  expect({ rev: original.rev, rank: original.rank }).toEqual({ rev: was.rev, rank: was.rank });

  // « Ouvrir la copie » : la fiche de la copie remplace l'originale, le focus va à son titre (D-886, D-1314).
  await status.getByTestId('card-reuse-open').click();
  await expect(page.locator('#item-title')).toHaveValue('Carte à copier');
  await expect(page.getByRole('dialog', { name: /A-3/ }).locator('.modal-header h2')).toBeFocused();
  await expect(page.getByRole('heading', { name: /A-3/ }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(() => colRefs(page, todo)).toEqual(['A-1', 'A-3', 'A-2']);
  await app.close();
});

test('copier au clavier seul ; copie en attente pendant une saisie ; carte archivée : pas de bouton', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId, make } = await actionBoard(s, 'Copier au clavier');
  const c1 = await make('Première carte');
  await make('Seconde carte');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  await card(page, 'A-1').locator('.kanban-card-open').focus();
  await page.keyboard.press('Enter');
  await deplierPlusOptions(page.getByRole('dialog')); // NOV-17 (audit du 21/12) : copier sous « Plus d’options »
  const section = page.getByTestId('card-reuse');
  await expect(section).toBeVisible();
  // Une saisie pas encore enregistrée désactive la copie, avec sa raison.
  await page.locator('#item-title').fill('Première carte modifiée');
  await expect(section.getByTestId('card-reuse-copy')).toBeDisabled();
  await expect(section.getByTestId('card-reuse-why')).toHaveText('Une saisie n’est pas encore enregistrée : la copie reprend l’état enregistré.');
  await page.locator('#item-title').fill('Première carte');
  await expect(section.getByTestId('card-reuse-copy')).toBeEnabled();
  // Entrée sur le bouton : la copie est faite, le focus reste sur le bouton.
  await section.getByTestId('card-reuse-copy').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('card-reuse-status')).toContainText('Élément copié : A-3');
  await expect(section.getByTestId('card-reuse-copy')).toBeFocused();
  // Carte archivée (par un autre poste, fiche ouverte) : la fiche ne propose plus « Copier la carte » et dit de la restaurer d'abord.
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [c1] });
  await expect(section.getByTestId('card-reuse-archived')).toHaveText('Cet élément est archivé : restaurez-le d’abord pour le copier.');
  await expect(section.getByTestId('card-reuse-copy')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(card(page, 'A-1')).toHaveCount(0);
  await app.close();
});
