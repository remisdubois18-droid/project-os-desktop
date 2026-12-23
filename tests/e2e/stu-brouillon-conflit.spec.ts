/**
 * stu-T5a — Brouillon jamais écrasé en silence (REV-ST-3 e), dans l'application réelle : le brouillon « Méthode Structure » est
 * ouvert au Studio ; une autre fenêtre l'enregistre entre-temps (appel par le pont, même contrat que les écrans) ;
 * « Enregistrer le brouillon » ouvre « Brouillon modifié ailleurs » sans rien écraser ; « Copier la mienne dans un nouveau
 * brouillon » range ma version dans la version 1.1.0 et reprend l'autre ici ; second conflit tranché par « Garder la mienne » ;
 * troisième écriture ailleurs sans modification ici : « Publier… » ouvre le choix au lieu de publier une version jamais vue ;
 * « Prendre l'autre version », publication de ce qui est affiché ; état conservé après redémarrage. L'écriture « ailleurs »
 * passe par le pont : sur un poste, aucun parcours d'écran ne modifie aujourd'hui un brouillon ouvert (protection préventive).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

/** Appel de l'API interne par le pont : simule une autre fenêtre qui enregistre le même brouillon. */
const invoke = <T = unknown>(page: Page, method: string, params?: unknown): Promise<T> =>
  page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: { invoke(method: string, params?: unknown): Promise<{ ok: boolean; data?: unknown; error?: { code: string; message: string } }> } }).projectOs.invoke(m, p);
    if (!r.ok) throw new Error(`${m} → ${r.error?.code} : ${r.error?.message}`);
    return r.data as T;
  }, [method, params] as const);

type Draft = { key: string; version: string; checksum: string; definition: { description: string } & Record<string, unknown> };

test('brouillon modifié ailleurs : rien d’écrasé ; copier, garder, prendre ; publication protégée', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Structure');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Structure'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Structure');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const dialog = page.getByRole('dialog');

  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode Structure');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  // La description de la méthode est dans les réglages avancés, partie « Général ».
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Général', exact: true }).click();
  const description = page.getByLabel('Description');
  await expect(description).toBeVisible();

  // Autre fenêtre : enregistre le même brouillon pendant qu'il est ouvert ici.
  const list = await invoke<Draft[]>(page, 'methods.list', { includeDrafts: true });
  const other = list.find((m) => m.version === '1.0.0' && m.key.startsWith('user.'))!;
  const current = await invoke<Draft>(page, 'methods.get', { key: other.key, version: '1.0.0' });
  await invoke(page, 'methods.updateDraft', { key: current.key, version: '1.0.0', definition: { ...current.definition, description: 'Version de l’autre fenêtre' } });

  // Ici : ma modification, puis enregistrement → conflit, rien d'écrasé.
  await description.fill('Ma version');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(dialog.getByRole('heading', { name: 'Brouillon modifié ailleurs' })).toBeVisible();
  expect((await invoke<Draft>(page, 'methods.get', { key: current.key, version: '1.0.0' })).definition.description).toBe('Version de l’autre fenêtre');

  // Copier la mienne : nouveau brouillon 1.1.0 avec ma version ; ici, l'autre version reprise.
  await dialog.getByRole('button', { name: 'Copier la mienne dans un nouveau brouillon' }).click();
  await expect(dialog).toBeHidden();
  await expect(description).toHaveValue('Version de l’autre fenêtre');
  expect((await invoke<Draft>(page, 'methods.get', { key: current.key, version: '1.1.0' })).definition.description).toBe('Ma version');

  // Second conflit, tranché par « Garder la mienne ».
  const again = await invoke<Draft>(page, 'methods.get', { key: current.key, version: '1.0.0' });
  await invoke(page, 'methods.updateDraft', { key: current.key, version: '1.0.0', definition: { ...again.definition, description: 'Encore l’autre fenêtre' } });
  await description.fill('Ma version finale');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(dialog.getByRole('heading', { name: 'Brouillon modifié ailleurs' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Garder la mienne' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();

  // Publication sans modification ici alors que le brouillon a changé ailleurs : le choix s'ouvre au lieu de publier une
  // version jamais vue à l'écran (relecture F2) ; « Prendre l'autre version », puis publication de ce qui est affiché.
  const third = await invoke<Draft>(page, 'methods.get', { key: current.key, version: '1.0.0' });
  await invoke(page, 'methods.updateDraft', { key: current.key, version: '1.0.0', definition: { ...third.definition, description: 'Troisième version' } });
  await page.getByRole('button', { name: 'Publier…' }).click();
  await expect(dialog.getByRole('heading', { name: 'Brouillon modifié ailleurs' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Prendre l’autre version' }).click();
  await expect(dialog).toBeHidden();
  await expect(description).toHaveValue('Troisième version');
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();
  const published = await invoke<Draft & { status: string }>(page, 'methods.get', { key: current.key, version: '1.0.0' });
  expect(published.status).toBe('published');
  expect(published.definition.description).toBe('Troisième version');

  // Redémarrage : version publiée et brouillon copié conservés avec leur contenu.
  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Modifier « Méthode Structure » v1.1.0' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Général', exact: true }).click();
  await expect(page.getByLabel('Description')).toHaveValue('Ma version');
  expect((await invoke<Draft>(page, 'methods.get', { key: current.key, version: '1.0.0' })).definition.description).toBe('Troisième version');
  await app.close();
});
