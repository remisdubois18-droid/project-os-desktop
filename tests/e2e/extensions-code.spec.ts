/**
 * Chantier N — extension à code (R-17, R-29, lot X2) dans l'application assemblée : inspection d'une extension signée
 * (éditeur et empreinte affichés, code déclaré), accord explicite de la permission avec sa portée, installation, puis
 * exécution. Dans le Cloud (root, `--no-sandbox`, NOUVEAU-KLMN-6), aucun environnement isolé vérifié n'existe :
 * l'échec explicite est affiché, aucun résultat n'est produit, l'exécution refusée est tracée ; retrait de la
 * permission ; extension non signée : installation impossible sans consentement. Le parcours positif réel est vérifié
 * par `tests/e2e/extensions-host.spec.ts` là où le bac à sable est actif.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot } from './app';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
const CODE = 'return (await pos.call("items.list", { projectId: input.projectId })).map((i) => i.title);';

test('extension à code : signature affichée, accord explicite, échec explicite sans isolation vérifiée, retrait', async () => {
  const s = sandbox();
  const signed = buildCodeExtension(join(s.root, 'lecture.posext'), CODE, { sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' } });
  const unsigned = buildCodeExtension(join(s.root, 'non-signee.posext'), CODE, { id: 'exemple.non_signee', name: 'Non signée (exemple)' });

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Extensions à code');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Code'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet de démonstration', methodKey: 'builtin.simple' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action de démonstration' });

  await nav(page, 'Extensions');
  // Inspection : signature, code déclaré, permission demandée ; accord explicite avec portée.
  await stubOpenDialog(app, signed);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const report = dialog.getByLabel('Rapport d’inspection');
  await expect(report).toContainText('Signée par « Éditeur de démonstration »');
  await expect(report).toContainText('Code : un fichier (code/main.js)');
  await expect(report).toContainText('data.read');
  const consent = dialog.getByLabel('Accord des permissions');
  await consent.getByLabel(/Accorder « Lire des données »/).check();
  // Aucune portée par défaut : l'installation attend un choix explicite (modèle de portée de K).
  await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
  await consent.getByLabel('Portée').selectOption({ label: 'Un type d’objet' });
  await consent.getByLabel('Projet').selectOption({ label: 'Projet de démonstration' });
  await consent.getByLabel('Type d’objet').fill('action');
  await shot(page, 'extensions-code-01-accord');
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Détail : permission accordée avec sa portée ; environnement isolé indisponible, expliqué.
  const detail = page.getByRole('region', { name: 'Extension Lecture d’un projet (exemple)' });
  await expect(detail).toContainText('Signée par « Éditeur de démonstration »');
  const code = detail.getByRole('region', { name: 'Exécution isolée' });
  await expect(code).toContainText('les objets de type « action » du projet « Projet de démonstration »');
  const isolation = await api<{ available: boolean }>(page, 'extensions.isolation', {});
  expect(isolation.available).toBe(false);
  await expect(code.getByLabel('Environnement isolé')).toContainText('Aucun environnement isolé vérifié sur ce poste');

  // Exécution : échec explicite affiché, aucun résultat, exécution refusée tracée.
  await code.getByLabel('Projet transmis au code').selectOption({ label: 'Projet de démonstration' });
  await code.getByRole('button', { name: 'Exécuter' }).click();
  const failure = code.getByLabel('Échec de l’exécution');
  await expect(failure).toContainText('Exécution impossible');
  await expect(failure).toContainText('aucun repli');
  await expect(code.getByLabel('Résultat de l’exécution')).toHaveCount(0);
  await expect(code.getByLabel('Activité de l’extension')).toContainText('Refusée : aucun environnement isolé vérifié');
  await expect(page.getByText('Action de démonstration')).toHaveCount(0);
  await shot(page, 'extensions-code-02-echec-explicite');

  // Retrait de la permission : tracé.
  await code.getByRole('button', { name: 'Retirer' }).click();
  await expect(code).toContainText('Retirée le');

  // Extension non signée : installation impossible sans consentement explicite.
  await stubOpenDialog(app, unsigned);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel('Rapport d’inspection')).toContainText('Non signée — non vérifiée');
  await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
  await dialog.getByLabel(/J’accepte d’installer cette extension non signée/).check();
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('row', { name: /Non signée \(exemple\)/ })).toContainText('Non vérifiée');

  // Mise à jour non signée : les accords existants, portée affichée, ne sont repris que s'ils sont reconduits.
  await api(page, 'extensions.grant', { id: 'exemple.non_signee', grant: { permission: 'data.read', scope: { kind: 'project', projectId: project.id } } });
  const update = buildCodeExtension(join(s.root, 'non-signee-2.posext'), CODE, { id: 'exemple.non_signee', name: 'Non signée (exemple)', version: '1.1.0' });
  await stubOpenDialog(app, update);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const reconfirm = dialog.getByLabel('Accords à reconduire');
  await expect(reconfirm).toContainText('aucune identité commune avec la version installée');
  await reconfirm.getByLabel(/Reconduire « data\.read » — le projet « Projet de démonstration »/).check();
  await dialog.getByLabel(/J’accepte d’installer cette extension non signée/).check();
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const after = await api<{ grants: { revokedAt: string | null }[] }>(page, 'extensions.get', { id: 'exemple.non_signee' });
  expect(after.grants.filter((g) => g.revokedAt === null)).toHaveLength(1);
  await app.close();
});
