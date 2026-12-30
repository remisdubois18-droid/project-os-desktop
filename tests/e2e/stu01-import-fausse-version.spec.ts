/**
 * STU-01 (audit du 21/12/2026) — le fichier forgé de l'audit, rejoué dans l'application assemblée : même clé et même identité qu'une
 * méthode de l'espace, version 2.0.0, auteur « Direction des systèmes d'information », note « Version officielle de la DSI », code de
 * contrôle recalculé, non signé. L'aperçu dit que l'auteur est déclaré et non vérifié, que le code de contrôle ne prouve pas l'origine,
 * le bandeau « non signé » et le badge « Nouvelle version d'une méthode existante » sont des alertes ; « Importer » attend la saisie du
 * nom de la méthode ; après l'import, la fiche du projet dit « importée d'un fichier » à côté de la version proposée.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { checksumOf } from '../../src/backend/util/hash';
import { phasesMethod } from '../../src/core/methods/builtin';
import { launch, sandbox, choisirFichier, optionsCreation } from './app';
import { nouvelleMethode } from './helpers/studio-galerie';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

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

test('STU-01 — fichier de méthode forgé, non signé : aperçu prudent, saisie du nom, origine dite dans la fiche du projet', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { page } = await launch(s, { depliages: false });
  await page.getByLabel('Nom de l’Espace de travail').fill('Origines');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Origines'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Origines');

  // Méthode de l'espace, publiée en 1.0.0, suivie par un projet.
  const def = { ...structuredClone(phasesMethod), key: 'user.atelier', version: '1.0.0', name: 'Méthode Atelier', formatVersion: 2 } as never as Record<string, any>;
  def.deliverableCategories = [{ id: 'cat_etudes', label: 'Études' }];
  def.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', category: 'cat_etudes', typeKey: 'document', obligation: 'optional' }];
  await api(page, 'methods.createDraft', { key: 'user.atelier', version: '1.0.0', name: def.name, definition: def });
  await api(page, 'methods.publish', { key: 'user.atelier', version: '1.0.0' });
  await api(page, 'projects.create', { name: 'Projet suivi', methodKey: 'user.atelier', methodVersion: '1.0.0', fields: {} });

  // Le fichier forgé : l'export de la 1.0.0 (même identité), retouché, code de contrôle recalculé, sans signature.
  const exporte = join(s.root, 'atelier-1.0.0.json');
  await api(page, 'studio.exportPack', { key: 'user.atelier', version: '1.0.0', path: exporte });
  const pack = JSON.parse(readFileSync(exporte, 'utf8')) as Record<string, any>;
  pack.method.version = '2.0.0';
  pack.author = 'Direction des systèmes d’information';
  pack.release = { ...pack.release, note: 'Version officielle de la DSI' };
  pack.methodChecksum = checksumOf(pack.method);
  const { checksum: _ancien, ...corps } = pack;
  void _ancien;
  const forge = join(s.root, 'atelier-2.0.0.json');
  writeFileSync(forge, `${JSON.stringify({ ...corps, checksum: checksumOf(corps) }, null, 2)}\n`);

  await rubrique(page, 'Méthodes');
  await nouvelleMethode(page);
  await page.getByRole('button', { name: 'Importer un fichier' }).click();
  const dialog = page.getByRole('dialog');
  await choisirFichier(dialog, forge, 'open');

  // L'aperçu ne présente jamais le fichier comme vérifié.
  const apercu = dialog.getByLabel('Aperçu du fichier de méthode');
  await expect(apercu).toContainText('Méthode Atelier');
  await expect(dialog.getByTestId('pack-provenance')).toContainText('« Direction des systèmes d’information » (nom écrit dans le fichier, non vérifié)');
  await expect(dialog.getByTestId('pack-integrity')).toContainText('Cela ne prouve ni d’où il vient, ni qu’il n’a pas été retouché.');
  await expect(dialog).not.toContainText('code de contrôle vérifié');
  await expect(dialog.getByTestId('pack-signature')).toContainText('n’est pas signé');
  await expect(dialog.getByTestId('pack-signature')).toHaveClass(/banner-warning/);
  const badge = dialog.locator('.badge', { hasText: 'Nouvelle version d’une méthode existante' });
  await expect(badge).toHaveClass(/badge-warning/);
  await expect(dialog.locator('.badge-success')).toHaveCount(0);

  // « Importer » attend la saisie exacte du nom de la méthode.
  const importer = dialog.getByRole('button', { name: 'Importer', exact: true });
  await expect(importer).toBeDisabled();
  const saisie = dialog.getByLabel('Pour confirmer, écrivez le nom de la méthode : Méthode Atelier');
  await saisie.fill('Méthode');
  await expect(importer).toBeDisabled();
  expect((await api<{ key: string }[]>(page, 'methods.list', {})).filter((m) => m.key === 'user.atelier')).toHaveLength(1);
  await saisie.fill('méthode atelier');
  await expect(importer).toBeEnabled();
  await importer.click();
  await expect(dialog).toBeHidden();
  const importee = await api<{ origin: string; version: string }>(page, 'methods.get', { key: 'user.atelier', version: '2.0.0' });
  expect(importee.origin).toBe('imported');

  // La fiche du projet dit d'où vient la version proposée, avant toute migration.
  await ouvrirProjet(page, 'Projet suivi');
  await ongletProjet(page, 'Fiche projet');
  const cible = page.locator('.migration-targets li', { hasText: 'Version 2.0.0' });
  await page.getByText('Autres réglages du projet').click();
  await expect(cible).toContainText('importée d’un fichier');
  await expect(cible.locator('.badge-warning', { hasText: 'importée d’un fichier' })).toBeVisible();
});
