/**
 * FINITIONS-D280 F2 (BAO-2 demande 6, UC-16) — Gantt en arbre sur le produit construit : sous-éléments en retrait sous leur parent, barre du parent
 * calculée à partir des sous-éléments (jamais écrite) et dessinée à part, mention quand les dates propres ne couvrent pas, barre du parent refusée au
 * clavier (Alt + flèches, Alt + Maj + flèches) et à la souris sans aucune écriture, plier et déplier par un bouton au clavier (Entrée, Espace,
 * `aria-expanded`), parent successeur d'un lien : dates propres repoussées comme avant, barre toujours celle des sous-éléments ; thèmes clair et
 * sombre. Dates fixes lointaines (octobre 2031, lundi 13).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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
type ItemLite = { id: string; ref: string; title: string; rev: number; fields: Record<string, unknown> };
const PARENT_FIXED = 'Barre d’un parent : elle ne se déplace pas ici. Changez les dates des sous-éléments, ou les dates propres du parent dans sa fiche.';

test('Gantt en arbre : retrait, barre de parent calculée et fixe, plier au clavier, parent successeur, thème sombre', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Arbre');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Arbre'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Déménagement');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Déménagement')!.id;
  const mk = (title: string, fields: Record<string, string>, parentId?: string) =>
    api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title, fields, ...(parentId ? { parentId } : {}) });
  // X 13-14 ; le lot (dates propres 15-16) dépend de X ; ses sous-éléments A 15-17 et B 20-22 : barre du lot calculée 15-22.
  const X = await mk('Préparer', { debut: '2031-10-13', echeance: '2031-10-14' });
  const L = await mk('Lot transport', { debut: '2031-10-15', echeance: '2031-10-16' });
  const A = await mk('Cartons', { debut: '2031-10-15', echeance: '2031-10-17' }, L.id);
  const B = await mk('Camion', { debut: '2031-10-20', echeance: '2031-10-22' }, L.id);
  await api(page, 'links.create', { projectId, fromId: L.id, toId: X.id, kind: 'depends_on' });

  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  const view = page.getByTestId('gantt-view');
  const chart = page.getByRole('region', { name: 'Diagramme de Gantt' });
  const row = (it: ItemLite) => view.locator(`tr[data-row-id="${it.id}"]`);
  const announce = view.getByTestId('gantt-announce');
  const fields = async (it: ItemLite) => (await api<ItemLite>(page, 'items.get', { id: it.id })).fields;

  // Arbre : le lot suivi de ses sous-éléments en retrait ; une phrase le dit.
  // F1 (UX-R01) : l'aide du planning est repliée ; « Comment lire le planning ? » la déplie.
  await view.getByTestId('gantt-help-toggle').click();
  await expect(view.getByTestId('gantt-tree-sentence')).toBeVisible();
  await view.getByTestId('gantt-help-toggle').click();
  await expect(chart.locator('.wx-bar[data-task-id]')).toHaveCount(4);
  const order = await view.locator('tbody tr[data-row-id]').evaluateAll((trs) => trs.map((t) => [t.getAttribute('data-row-id'), t.getAttribute('data-level'), t.getAttribute('data-parent-row')]));
  expect(order).toEqual([
    [X.id, '1', 'false'],
    [L.id, '1', 'true'],
    [A.id, '2', 'false'],
    [B.id, '2', 'false'],
  ]);
  // Barre du lot : dates des sous-éléments (15 → 22), dates propres dites, mention de `wbs-rollup` ; dessinée à part.
  await expect(row(L)).toContainText('15/10/2031');
  await expect(row(L)).toContainText('22/10/2031');
  await expect(row(L).getByTestId('gantt-parent-dates')).toHaveText('(dates calculées des sous-éléments ; dates propres : 15/10/2031 → 16/10/2031 ; dates propres plus courtes)');
  const lotBar = chart.locator(`.wx-bar[data-task-id=":${L.id}"]`);
  await expect(lotBar.locator('[data-pos-parent="true"]')).toBeAttached();
  await expect(lotBar).toContainText('dates propres plus courtes');
  const width = async (it: ItemLite) => (await chart.locator(`.wx-bar[data-task-id=":${it.id}"]`).boundingBox())!.width;
  // 15 → 22 : 8 cases ; A 15 → 17 : 3 cases.
  expect(Math.round((await width(L)) / (await width(A)))).toBe(3);
  await chart.locator('.wx-gantt').scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 380);
  await shot(page, 'gantt-arbre');
  await view.getByTestId('gantt-table').scrollIntoViewIfNeeded();
  await shot(page, 'gantt-arbre-liste');

  // Clavier : Alt + flèches (déplacer) et Alt + Maj + flèches (allonger) refusés sur le lot, sans écriture.
  const lotButton = row(L).getByTestId('gantt-row');
  await lotButton.focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText(PARENT_FIXED);
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await expect(announce).toHaveText(PARENT_FIXED);
  await expect(view.getByTestId('gantt-undo')).toHaveCount(0);
  expect(await fields(L)).toMatchObject({ debut: '2031-10-15', echeance: '2031-10-16' });
  // Souris : glisser la barre du lot est refusé, sans écriture.
  await page.getByRole('button', { name: 'Préparer' }).first().focus();
  await lotBar.scrollIntoViewIfNeeded();
  const box = (await lotBar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 16, box.y + box.height / 2, { steps: 4 });
  await page.mouse.move(box.x + box.width / 2 + 64, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(announce).toHaveText(PARENT_FIXED);
  expect(await fields(L)).toMatchObject({ debut: '2031-10-15', echeance: '2031-10-16' });
  expect(await fields(A)).toMatchObject({ debut: '2031-10-15', echeance: '2031-10-17' });

  // Plier et déplier : Tab depuis la ligne précédente atteint le bouton, Entrée plie, Espace déplie. D-333 : le dernier bouton de la ligne
  // précédente est désormais « Avancement » (colonne « % achevé »).
  const fold = row(L).getByTestId('gantt-fold');
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await expect(fold).toHaveAccessibleName(`Replier ${L.ref}`);
  await row(X).getByTestId('gantt-progress-open').focus();
  await page.keyboard.press('Tab');
  await expect(fold).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await expect(fold).toHaveAccessibleName(`Déplier ${L.ref}`);
  await expect(row(A)).toHaveCount(0);
  await expect(chart.locator('.wx-bar[data-task-id]')).toHaveCount(2);
  await expect(row(L)).toContainText('22/10/2031');
  await expect(fold).toBeFocused();
  await page.keyboard.press('Space');
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await expect(row(A)).toHaveCount(1);
  await expect(chart.locator('.wx-bar[data-task-id]')).toHaveCount(4);
  // Rien d'enregistré : aucune écriture du lot.
  expect((await api<ItemLite>(page, 'items.get', { id: L.id })).rev).toBe(L.rev);

  // Le lot, successeur de X : X déplacé d'un jour de travail repousse les dates propres du lot (comme avant) ; la barre reste celle des sous-éléments.
  await row(X).getByTestId('gantt-row').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toContainText(`${L.ref} (+ 1 j)`);
  await expect.poll(() => fields(L)).toMatchObject({ debut: '2031-10-16', echeance: '2031-10-17' });
  await expect(row(L).getByTestId('gantt-parent-dates')).toHaveText('(dates calculées des sous-éléments ; dates propres : 16/10/2031 → 17/10/2031 ; dates propres plus courtes)');
  await expect(row(L).locator('td').first()).toHaveText('15/10/2031');
  expect(await fields(A)).toMatchObject({ debut: '2031-10-15', echeance: '2031-10-17' });
  await view.getByTestId('gantt-undo').click();
  await expect.poll(() => fields(L)).toMatchObject({ debut: '2031-10-15', echeance: '2031-10-16' });

  // Thème sombre : la barre du lot suit les jetons du produit. D-333 : le crochet du parent est dessiné par le texte de la barre (`.pos-gantt-bar`),
  // pour ne plus rogner sa marge ni sa barre grise.
  const lotColor = () => lotBar.locator('.pos-gantt-bar').evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { backgroundColor: string } }).getComputedStyle(el).backgroundColor);
  const light = await lotColor();
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', 'dark'));
  await expect.poll(lotColor).not.toBe(light);
  await lotBar.scrollIntoViewIfNeeded();
  await shot(page, 'gantt-arbre-sombre');
  await app.close();
});
