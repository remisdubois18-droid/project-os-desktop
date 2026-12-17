/**
 * T8a — Liste : colonne d'écran « Étiquettes » (UC-16 partiel). Les étiquettes posées sur le tableau se voient dans la Liste, le retrait
 * les enlève sans recharger, la recherche, le tri, le masquage des terminés et le filtre commun gardent leur effet, la ligne ouvre la
 * fiche, et le fichier exporté de la Liste ne change pas (aucune colonne « Étiquettes », aucun nom d'étiquette). Souris réelle.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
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
async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}

test('Liste : la colonne « Étiquettes » suit le tableau, ne change ni la recherche, ni le tri, ni le filtre, ni le fichier exporté', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Etiquettes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Etiquettes'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Liste étiquetée');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Liste étiquetée')!.id;
  const ids: string[] = [];
  for (const title of ['Rapport annuel', 'Réunion', 'Rapport mensuel', 'Budget']) ids.push((await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields: {} })).id);
  const eventsBefore = (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;
  const headers = () => page.locator('table.table thead th').allTextContents();

  // Sans aucune étiquette posée : pas de colonne vide.
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(4);
  const baseHeaders = await headers();
  expect(baseHeaders.join('|')).not.toContain('Étiquettes');
  await expect(page.getByTestId('list-labels-limited')).toHaveCount(0);

  // Étiquettes posées sur le tableau (écriture de D2a, pas de T8) : visibles dans la Liste sans recharger.
  const created = await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' });
  const urgent = created.labels.find((l) => l.name === 'Urgent')!.id;
  const second = await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name: 'Finance', color: 'vert' });
  const finance = second.labels.find((l) => l.name === 'Finance')!.id;
  await api(page, 'label.attach', { itemId: ids[0]!, labelId: urgent });
  await api(page, 'label.attach', { itemId: ids[0]!, labelId: finance });
  await api(page, 'label.attach', { itemId: ids[2]!, labelId: urgent });
  await expect(page.locator('table.table thead th').last()).toHaveText('Étiquettes');
  // En-tête non cliquable (pas de tri sur cette colonne) ; les colonnes de la méthode, dans l'ordre, sont celles d'avant.
  await expect(page.locator('table.table thead th').last().getByRole('button')).toHaveCount(0);
  expect((await headers()).slice(0, -1).map((h) => h.trim())).toEqual(baseHeaders.map((h) => h.trim()));
  const rowOf = (ref: string) => page.locator(`table.table tbody tr[data-item-ref="${ref}"]`);
  await expect(rowOf('C-1').locator('.kanban-label')).toHaveText(['Finance', 'Urgent']);
  await expect(rowOf('C-3').locator('.kanban-label')).toHaveText(['Urgent']);
  await expect(rowOf('C-2').locator('.kanban-label')).toHaveCount(0);
  await expect(rowOf('C-1').locator('.kanban-label').first()).toHaveAttribute('data-label-color', 'vert');

  // Retirer une étiquette du tableau la retire de la Liste, sans recharger.
  await api(page, 'label.detach', { itemId: ids[2]!, labelId: urgent });
  await expect(rowOf('C-3').locator('.kanban-label')).toHaveCount(0);
  const eventsAfterWrites = (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;

  // La recherche, le tri par un autre en-tête, le masquage des terminés et le filtre commun gardent leur effet.
  await page.getByPlaceholder('Rechercher par titre ou référence').fill('rapport');
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(2);
  await expect(rowOf('C-1').locator('.kanban-label')).toHaveCount(2);
  await page.getByPlaceholder('Rechercher par titre ou référence').fill('');
  await page.locator('table.table thead').getByRole('button', { name: /Titre/ }).click();
  await expect(page.locator('table.table thead th[aria-sort="ascending"]')).toHaveCount(1);
  expect(await page.locator('table.table tbody tr[data-item-ref] .link-button').allTextContents()).toEqual(['Budget', 'Rapport annuel', 'Rapport mensuel', 'Réunion']);
  await page.getByTestId('kanban-filter-open').click();
  const filterDialog = page.getByRole('dialog', { name: /^Filtrer les / });
  await filterDialog.locator('#kanban-filter-text').fill('budget');
  await filterDialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(1);
  // Plus aucun élément étiqueté parmi ceux qui sont affichés : pas de colonne vide.
  await expect(page.locator('table.table thead th', { hasText: 'Étiquettes' })).toHaveCount(0);
  await page.getByTestId('kanban-filter-clear').click();
  await expect(page.locator('table.table thead th', { hasText: 'Étiquettes' })).toHaveCount(1);

  // La ligne ouvre toujours la fiche.
  await rowOf('C-1').getByRole('button', { name: 'Rapport annuel' }).click();
  await expect(page.getByRole('dialog')).toContainText('Rapport annuel');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Le fichier exporté ne change pas : aucune colonne « Étiquettes », aucun nom d'étiquette ; « tout » = 4 lignes.
  const file = join(s.root, 'liste.csv');
  await stubSave(app, file);
  await page.locator('[data-view-export="liste"]').click();
  const dlg = page.getByRole('dialog', { name: /Exporter la vue/ });
  await dlg.getByLabel('Format').selectOption('csv');
  await dlg.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(dlg).toBeHidden();
  expect(existsSync(file)).toBe(true);
  const text = readFileSync(file, 'utf8');
  expect(text).not.toContain('Étiquettes');
  expect(text).not.toContain('Urgent');
  expect(text).not.toContain('Finance');
  expect(text.trim().split(/\r?\n/)).toHaveLength(5);

  // Aucune écriture de T8 : rechercher, trier, filtrer, ouvrir et exporter n'ajoutent rien au Journal (seules les écritures d'étiquettes de l'essai, avant).
  expect(eventsAfterWrites).toBeGreaterThan(eventsBefore);
  expect((await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length).toBe(eventsAfterWrites);
  await app.close();
});
