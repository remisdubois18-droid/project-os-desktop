/** D-1080, D-1081, dans l'application assemblée : « @ » cite une tâche dans une page, la page l'ouvre, et la fiche dit où elle est citée. */
import { ajouterDocument } from './helpers/documents';
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const api = <T,>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
    return r.data as never;
  }, [method, params] as const);

test('citer une tâche par « @ », l’ouvrir depuis la page, et retrouver la page depuis la tâche', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Portail/ })).toBeVisible();
  const projectId = (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
  const { method } = await api<{ method: { definition: { objectTypes: { key: string; traits: string[] }[] } } }>(page, 'projects.get', { id: projectId });
  const typeKey = method.definition.objectTypes.find((t) => t.traits.includes('action'))!.key;
  const task = await api<{ ref: string }>(page, 'items.create', { projectId, typeKey, title: 'Commander les badges' });
  await api(page, 'items.create', { projectId, typeKey, title: 'Préparer la salle' });

  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await ajouterDocument(page, 'Écrire une page');
  const dialog = page.getByRole('dialog', { name: 'Écrire une page' });
  await dialog.getByLabel('Titre de la page').fill('Compte rendu');
  await dialog.getByRole('button', { name: 'Créer la page' }).click();
  const editor = page.getByTestId('native-editor');
  await expect(page.getByTestId('page-input')).toBeFocused();
  const keys = page.keyboard;
  await keys.type('Reste à faire : @bad');
  const list = page.getByRole('listbox', { name: 'Citer une fiche du projet' });
  await expect(list.getByRole('option')).toHaveCount(1);
  await expect(list).toContainText('Commander les badges');
  await shot(page, 'd1080-01-choix');
  await keys.press('Enter');
  await expect(list).toBeHidden();
  await keys.type('avant mardi. Écrire à camille@exemple.fr');
  await expect(list).toBeHidden();
  const cited = editor.locator('[data-cite]');
  await expect(cited).toHaveText(`${task.ref} Commander les badges`);
  await editor.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-mode', 'read');
  await shot(page, 'd1080-02-page');

  await editor.getByTestId('native-read').locator('[data-cite]').click();
  const sheet = page.getByRole('dialog').filter({ hasText: task.ref });
  await expect(sheet).toBeVisible();
  await sheet.getByTestId('item-cited').scrollIntoViewIfNeeded();
  await expect(sheet.getByTestId('item-cited')).toContainText('Compte rendu');
  await shot(page, 'd1081-01-fiche');
  await app.close();
});
