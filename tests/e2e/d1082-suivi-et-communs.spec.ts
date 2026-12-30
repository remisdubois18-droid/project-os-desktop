/** D-1082 et D-1083, dans l'application assemblée : page de suivi écrite puis récrite, page montrée dans tous les projets. */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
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
const saveAt = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);

test('page de suivi récrite au même endroit, et page commune ouverte depuis un autre projet', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace seul');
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
  const [project] = await api<{ id: string; methodKey: string }[]>(page, 'projects.list', {});
  const projectId = project!.id;
  const { method } = await api<{ method: { definition: { objectTypes: { key: string; traits: string[] }[] } } }>(page, 'projects.get', { id: projectId });
  const typeOf = (trait: string) => method.definition.objectTypes.find((t) => t.traits.includes(trait))!.key;
  await api(page, 'items.create', { projectId, typeKey: typeOf('milestone'), title: 'Ouverture du portail' });
  await api(page, 'items.create', { projectId, typeKey: typeOf('milestone'), title: 'Négociation interne' });
  await api(page, 'report.create', { projectId, reportDate: '2026-12-20', weather: 'watch', weatherNote: 'Pour nous' });
  const home = await api<{ id: string }>(page, 'projects.create', { name: 'Règles de la maison', methodKey: project!.methodKey });
  const common = await api<{ item: { id: string } }>(page, 'documents.createPage', { projectId: home.id, typeKey: typeOf('document'), title: 'Guide de rédaction' });
  await api(page, 'documents.setCommon', { documentId: common.item.id, common: true });

  // Page de suivi.
  await ongletProjet(page, 'Points d’avancement', { exact: true, cle: 'tab:reports' });
  const card = page.getByTestId('follow-page');
  await card.getByRole('button', { name: 'Préparer la page…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Page de suivi' });
  await dialog.getByLabel(/Votre texte/).fill('Bonjour, voici où nous en sommes.');
  await dialog.getByRole('checkbox', { name: /Négociation interne/ }).uncheck();
  await shot(page, 'd1082-01-choix');
  const folder = join(s.workspaces, '..', 'partage-suivi');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'Suivi Portail.html');
  await saveAt(app, file);
  await dialog.getByRole('button', { name: 'Enregistrer la page…' }).click();
  await expect(card).toContainText('Suivi Portail.html');
  expect(readFileSync(file, 'utf8')).toContain('Ouverture du portail');
  expect(readFileSync(file, 'utf8')).not.toContain('Négociation');
  await shot(page, 'd1082-02-carte');
  await card.getByRole('button', { name: 'Mettre la page à jour' }).click();
  await expect(page.getByText('Page de suivi mise à jour')).toBeVisible();
  // Une ligne nouvelle est relue avant de partir.
  await api(page, 'items.create', { projectId, typeKey: typeOf('milestone'), title: 'Bilan à trois mois' });
  await card.getByRole('button', { name: 'Relire et mettre à jour…' }).click();
  await expect(dialog.getByText('À relire', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Mettre la page à jour' }).click();
  await expect(dialog).toHaveCount(0);
  expect(readFileSync(file, 'utf8')).toContain('Bilan à trois mois');
  // Page commune.
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  const shared = page.getByTestId('documents-common');
  await expect(shared).toContainText('Rangé dans « Règles de la maison »');
  await shot(page, 'd1083-01-communs');
  await shared.getByRole('button', { name: /Guide de rédaction/ }).click();
  await expect(page.getByRole('heading', { name: 'Guide de rédaction' })).toBeVisible();
  await expect(page.locator('.documents-header')).toContainText('Dans tous les projets');
  await shot(page, 'd1083-02-ouverte');
  await app.close();
});
