/**
 * Chantier N, mission 3 (ADR-N9, EC-53) + SEC-G-1 (CH-86, décision du propriétaire) dans l'application assemblée : une
 * extension qui déclare « Appliquer sans confirmation » (`data.apply`) ET l'accès au réseau est refusée à l'inspection
 * (constat bloquant `apply_network`) — tout contenu obtenu par le réseau, IA comprise, exige une acceptation humaine
 * consignée. Une extension qui demande le réseau sans `data.apply` reste installable.
 *
 * Plateforme (REV-IA-5 a, SEC-6) : là où la règle du produit désactive les extensions à code
 * (`codeExtensionsDisabledMessage`, `src/core/extensions/platform.ts` ; Windows, macOS), l'inspection porte en plus le
 * constat bloquant `code_platform_disabled` (deux alertes) et l'installation est refusée : aucune version n'est installée,
 * donc aucune reconduction ne peut être proposée (deuxième essai sauté, précondition absente).
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { join } from 'node:path';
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

test('extension déclarant « Appliquer sans confirmation » + réseau : constat bloquant à l’inspection, installation refusée (SEC-G-1)', async () => {
  const s = sandbox();
  const ext = buildCodeExtension(join(s.root, 'appliquer.posext'), 'return 1;', {
    id: 'exemple.appliquer',
    name: 'Application réseau',
    permissions: ['data.write', 'data.apply', 'network.hosts'],
    network: { hosts: [{ url: 'https://api.exemple.org' }] },
    sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' },
  });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Appliquer');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Appliquer'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);
  await rubrique(page, 'Extensions');
  await stubOpenDialog(app, ext);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  // Constat bloquant de l'inspection (apply_network) : la combinaison est refusée, l'extension n'est pas installable.
  // Là où le code est désactivé, le refus de la plateforme s'y ajoute (constat distinct, une alerte de plus).
  const alerts = dialog.getByRole('alert');
  await expect(alerts).toHaveCount(codeRefusal === null ? 1 : 2);
  const applyNetwork = alerts.filter({ hasText: 'y compris la réponse d’un assistant (IA)' });
  await expect(applyNetwork).toHaveCount(1);
  await expect(applyNetwork).toContainText('ne peut donc pas être déclarée ni accordée avec l’accès au réseau');
  if (codeRefusal !== null) await expect(alerts.filter({ hasText: codeRefusal })).toHaveCount(1);
  await expect(dialog).toContainText('L’extension ne peut pas être installée tant que les points bloquants ne sont pas corrigés par son auteur.');
  await expect(dialog.getByRole('button', { name: 'Installer l’extension' })).toBeDisabled();
  await shot(page, 'extensions-apply-01-refus');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await app.close();
});

test('mise à jour non signée vers une version qui relaie une IA : « Reconduire data.apply » désactivé et annoncé retiré (LN4-2)', async () => {
  // Précondition absente là où la règle désactive le code : v1 n'est pas installable et l'inspection de v2 porte le
  // constat bloquant `code_platform_disabled`, la section « Accords à reconduire » n'est donc jamais rendue. Le refus
  // lui-même est vérifié par le premier essai et par `extensions-code.spec.ts`.
  test.skip(codeRefusal !== null, `Extensions à code désactivées sur ce système (REV-IA-5 a, SEC-6) : aucune reconduction possible. ${codeRefusal ?? ''}`);
  const s = sandbox();
  const all = ['data.write', 'data.apply'];
  const v1 = buildCodeExtension(join(s.root, 'v1.posext'), 'return 1;', { id: 'exemple.ia', name: 'Relais', permissions: all });
  const v2 = buildCodeExtension(join(s.root, 'v2.posext'), 'return 2;', { id: 'exemple.ia', name: 'Relais', version: '1.1.0', permissions: all, mutate: (m) => (m.relaysAiOutput = true) });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Relais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Relais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);
  await page.evaluate(
    async ([path]) => {
      type Reply = { ok: true; data: { checksum: string } } | { ok: false; error: { code: string; message: string } };
      const bridge = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<Reply> } }).projectOs;
      // Enveloppes lues : un refus du pont est une erreur de l'essai, pas un état silencieux (sinon l'échec n'apparaît
      // que plus loin, faute de section « Accords à reconduire »).
      const i = await bridge.invoke('extensions.inspect', { path });
      if (!i.ok) throw new Error(`Inspection de v1 refusée : ${i.error.code} ${i.error.message}`);
      const installed = await bridge.invoke('extensions.install', {
        path,
        checksum: i.data.checksum,
        acceptUnsigned: true,
        grants: ['data.write', 'data.apply'].map((permission) => ({ permission, scope: { kind: 'workspace' } })),
      });
      if (!installed.ok) throw new Error(`Installation de v1 refusée : ${installed.error.code} ${installed.error.message}`);
    },
    [v1] as const,
  );
  await rubrique(page, 'Extensions');
  await stubOpenDialog(app, v2);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const reconfirm = dialog.getByLabel('Accords à reconduire');
  const apply = reconfirm.getByRole('checkbox', { name: /Reconduire « Appliquer sans confirmation »/ });
  await expect(apply).toBeDisabled();
  await expect(reconfirm).toContainText('sera retiré (sortie d’IA relayée)');
  await expect(reconfirm.getByRole('checkbox', { name: /Reconduire « Proposer des écritures »/ })).toBeEnabled();
  await shot(page, 'extensions-apply-02-reconduction');
  await app.close();
});
