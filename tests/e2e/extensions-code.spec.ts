/**
 * Chantier N — extension à code (R-17, R-29, lot X2) dans l'application assemblée : inspection d'une extension signée
 * (éditeur et empreinte affichés, code déclaré), accord explicite de la permission avec sa portée, installation, puis
 * exécution. Dans le Cloud (root, `--no-sandbox`, NOUVEAU-KLMN-6), aucun environnement isolé vérifié n'existe :
 * l'échec explicite est affiché, aucun résultat n'est produit, l'exécution refusée est tracée ; retrait de la
 * permission ; extension non signée : installation impossible sans consentement. Le parcours positif réel est vérifié
 * par `tests/e2e/extensions-host.spec.ts` là où le bac à sable est actif.
 *
 * Plateforme (REV-IA-5 a, SEC-6) : là où la règle du produit désactive les extensions à code
 * (`codeExtensionsDisabledMessage`, `src/core/extensions/platform.ts` ; Windows, macOS), le même parcours vérifie le
 * refus réel de bout en bout : constat bloquant affiché à l'inspection, aucune fenêtre d'accord, installation impossible
 * par l'écran comme par le pont (`UNSUPPORTED`, consentement « non signée » compris), rien d'installé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { codeExtensionsDisabledMessage } from '../../src/core/extensions/platform';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot, autoriserExtensionsNonSignees } from './app';
import { rubrique } from './helpers/espaces';

/** Refus de la règle du produit pour ce poste, ou `null` là où le code est admis (Linux). */
const codeRefusal = codeExtensionsDisabledMessage(process.platform);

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

/** Appel au pont dont l'enveloppe est rendue telle quelle (refus attendus). */
async function invoke(page: Page, method: string, params: unknown): Promise<{ ok: boolean; error?: { code: string; message: string } }> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      return r.ok ? { ok: true } : { ok: false, error: { code: r.error.code, message: r.error.message } };
    },
    [method, params] as const,
  );
}

const nav = (page: Page, name: string) => rubrique(page, name);
const CODE = 'return (await pos.call("items.list", { projectId: input.projectId })).map((i) => i.title);';

test('extension à code : signature affichée, accord explicite, échec explicite sans isolation vérifiée, retrait', async () => {
  const s = sandbox();
  const signed = buildCodeExtension(join(s.root, 'lecture.posext'), CODE, { sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' } });
  const unsigned = buildCodeExtension(join(s.root, 'non-signee.posext'), CODE, { id: 'exemple.non_signee', name: 'Non signée (exemple)' });

  // EFC-10 : ce parcours éprouve le cas « aucun environnement isolé vérifié » (bac à sable coupé) ; le parcours positif réel,
  // bac à sable actif, est `extensions-host.spec.ts`.
  const { app, page } = await launch(s, { noSandbox: true });
  await page.getByLabel('Nom de l’Espace de travail').fill('Extensions à code');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Code'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet de démonstration', methodKey: 'builtin.simple' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action de démonstration' });

  await nav(page, 'Extensions');
  // Inspection : signature, code déclaré, permission demandée ; accord explicite avec portée.
  await stubOpenDialog(app, signed);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const report = dialog.getByLabel('Rapport d’inspection');
  await expect(report).toContainText('éditeur non reconnu (nom déclaré par le paquet, non prouvé : « Éditeur de démonstration »)'); // SEC-N16, D-378
  await expect(report).toContainText('Code : un fichier (code/main.js)');
  await expect(report).toContainText('Permissions demandées : Lire des données');
  if (codeRefusal !== null) {
    // Poste où la règle désactive le code : refus dès l'inspection, rien n'est installable, aucun accord n'est proposé.
    const refused = dialog.getByRole('alert').filter({ hasText: 'Installation refusée : cette extension exécute du code.' });
    await expect(refused).toHaveCount(1);
    await expect(refused).toContainText(codeRefusal);
    await expect(dialog.getByLabel('Accord des permissions')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
    await expect(dialog).toContainText('Cette extension ne peut pas être installée sur ce poste.');
    await expect(dialog).not.toContainText('corrigés par son auteur');
    await shot(page, 'extensions-code-01-refus-plateforme');
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Le pont refuse de même, accord et portée explicites fournis ; l'extension non signée aussi, consentement compris.
    const grants = [{ permission: 'data.read', scope: { kind: 'project', projectId: project.id } }];
    for (const [path, extra] of [[signed, {}], [unsigned, { acceptUnsigned: true }]] as const) {
      const inspected = await api<{ checksum: string; installable: boolean; findings: { code: string; severity: string }[] }>(page, 'extensions.inspect', { path });
      expect(inspected.installable).toBe(false);
      expect(inspected.findings).toContainEqual(expect.objectContaining({ code: 'code_platform_disabled', severity: 'blocking' }));
      const reply = await invoke(page, 'extensions.install', { path, checksum: inspected.checksum, grants, ...extra });
      expect(reply).toMatchObject({ ok: false, error: { code: 'UNSUPPORTED', message: expect.stringContaining(codeRefusal) } });
    }
    // Rien n'est installé ; le statut rendu à l'écran porte le texte de la règle.
    expect(await api<unknown[]>(page, 'extensions.list', {})).toEqual([]);
    await expect(page.getByRole('row', { name: /Lecture d’un projet \(exemple\)|Non signée \(exemple\)/ })).toHaveCount(0);
    expect(await api(page, 'extensions.isolation', {})).toMatchObject({ available: false, platform: process.platform, mechanism: null, reason: codeRefusal });
    await app.close();
    return;
  }
  const consent = dialog.getByLabel('Accord des permissions');
  await consent.getByLabel(/Accorder «\sLire des données\s»/).check();
  // Aucune portée par défaut : l'installation attend un choix explicite (modèle de portée de K).
  await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
  await consent.getByLabel('Portée').selectOption({ label: 'Un type d’élément' });
  await consent.getByLabel('Projet').selectOption({ label: 'Projet de démonstration' });
  await consent.getByLabel('Type d’élément').selectOption({ label: 'Action' });
  await shot(page, 'extensions-code-01-accord');
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Détail : permission accordée avec sa portée ; environnement isolé indisponible, expliqué.
  const detail = page.getByRole('region', { name: 'Extension Lecture d’un projet (exemple)' });
  await expect(detail).toContainText('éditeur non reconnu (nom déclaré par le paquet, non prouvé : « Éditeur de démonstration »)'); // SEC-N16, D-378
  const code = detail.getByRole('region', { name: 'Exécution isolée' });
  await expect(code).toContainText('les éléments de type « Action » du projet « Projet de démonstration »');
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
  await reconfirm.getByLabel(/Reconduire «\sLire des données\s» — le projet «\sProjet de démonstration\s»/).check();
  await dialog.getByLabel(/J’accepte d’installer cette extension non signée/).check();
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const after = await api<{ grants: { revokedAt: string | null }[] }>(page, 'extensions.get', { id: 'exemple.non_signee' });
  expect(after.grants.filter((g) => g.revokedAt === null)).toHaveLength(1);
  await app.close();
});
