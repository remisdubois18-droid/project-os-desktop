/**
 * STU-05 (audit du 21/12/2026, D-470) — dans l'application assemblée (Electron réel, coffre applicatif de l'essai) : la Méthode simple, à
 * l'ancien format, ne se signe pas ; « Préparer pour la signature… » crée une copie en brouillon ; publiée, elle s'exporte signée. Puis
 * une méthode reçue d'un fichier à l'ancien format : même geste, une nouvelle version, l'ancienne inchangée. Données fictives.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodVersionRecord, MethodVersionSummary } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';
import { choisirFichier, ensureTestVault, launch, optionsCreation, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { carte, cartesCompletes } from './helpers/studio-galerie';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Ouvre l'export depuis la carte de la méthode. */
async function exporter(page: Page, nom: string): Promise<void> {
  await cartesCompletes(page);
  const c = carte(page, nom);
  await c.getByRole('button', { name: `Plus d’actions pour « ${nom} »` }).click();
  await c.getByRole('button', { name: new RegExp(`^Exporter la version .* de «\\s${nom}\\s»`) }).click();
}

/** Publie le brouillon ouvert dans l'éditeur. */
async function publier(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Publier…' }).first().click();
  const fenetre = page.getByRole('dialog', { name: /^Publier «\s/ });
  await expect(fenetre).toBeVisible();
  const reconnu = fenetre.getByRole('checkbox');
  if ((await reconnu.count()) > 0) await reconnu.first().check();
  await fenetre.getByRole('button', { name: /^Publier définitivement/ }).click();
  await expect(fenetre).toBeHidden();
}

/** Depuis la page de la version publiée : export signé vers `cible`. */
async function exporterSigne(page: Page, cible: string): Promise<{ signature?: unknown; method: { version: string } }> {
  await page.getByRole('button', { name: 'Exporter…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Préparer pour la signature…' })).toHaveCount(0);
  await choisirFichier(dialog, cible, 'save');
  await dialog.getByLabel('Signer avec la clé de ce poste').check();
  await dialog.getByRole('button', { name: 'Exporter', exact: true }).click();
  await expect(dialog).toBeHidden();
  return JSON.parse(readFileSync(cible, 'utf8')) as { signature?: unknown; method: { version: string } };
}

test('« Préparer pour la signature » : copie d’une méthode fournie, puis nouvelle version d’une méthode reçue, publiées et signées', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  await page.getByLabel('Nom de l’Espace de travail').fill('Signature');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Signature'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Signature');
  await ensureTestVault(page);
  // Méthode reçue à l'ancien format, avec un projet en cours.
  await api(page, 'methods.importDefinition', { definition: { ...simpleMethod, key: 'user.recue', version: '1.0.0', name: 'Méthode reçue' } });
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'En cours', methodKey: 'user.recue' });
  const avant = await api<MethodVersionRecord>(page, 'methods.get', { key: 'user.recue', version: '1.0.0' });

  // 1. Méthode fournie : une copie.
  await rubrique(page, 'Méthodes');
  await exporter(page, 'Méthode simple');
  const fenetre = page.getByRole('dialog');
  await expect(fenetre.getByLabel('Signer avec la clé de ce poste')).toBeDisabled();
  await expect(fenetre.locator('[data-studio-export-unsignable]')).toContainText('cette version est dans l’ancien format, qui ne se signe pas');
  await shot(page, 'stu05-export-ancien-format');
  await fenetre.getByRole('button', { name: 'Préparer pour la signature…' }).click();
  const preparation = page.getByRole('dialog', { name: 'Préparer « Méthode simple » pour la signature' });
  await expect(preparation).toContainText('Project OS crée une copie avec le même contenu, en brouillon.');
  await shot(page, 'stu05-preparer-copie');
  await preparation.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Méthode simple \(copie\) v1\.0\.0/ })).toBeVisible();
  await publier(page);
  expect((await exporterSigne(page, join(s.root, 'copie.json'))).signature).toBeDefined();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();

  // 2. Méthode de l'espace : une nouvelle version ; l'ancienne et le projet ne changent pas.
  await exporter(page, 'Méthode reçue');
  await page.getByRole('dialog').getByRole('button', { name: 'Préparer pour la signature…' }).click();
  const version = page.getByRole('dialog', { name: 'Préparer « Méthode reçue » pour la signature' });
  await expect(version).toContainText('Project OS crée une nouvelle version avec le même contenu, en brouillon.');
  await version.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Méthode reçue v1\.1\.0/ })).toBeVisible();
  await publier(page);
  const signe = await exporterSigne(page, join(s.root, 'recue.json'));
  expect(signe.signature).toBeDefined();
  expect(signe.method.version).toBe('1.1.0');
  const apres = await api<MethodVersionRecord>(page, 'methods.get', { key: 'user.recue', version: '1.0.0' });
  expect([apres.checksum, apres.definition]).toEqual([avant.checksum, avant.definition]);
  expect((await api<{ project: { methodVersion: string } }>(page, 'projects.get', { id: projet.id })).project.methodVersion).toBe('1.0.0');
  expect((await api<MethodVersionSummary[]>(page, 'methods.list', {})).filter((m) => m.key === 'user.recue').map((m) => m.version).sort()).toEqual(['1.0.0', '1.1.0']);
  await app.close();
});
