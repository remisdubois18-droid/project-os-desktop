/**
 * Chantier N, mission 3 (ADR-N9, EC-53) dans l'application assemblée : la fenêtre d'accord de « Appliquer sans
 * confirmation » (`data.apply`) avertit quand l'extension demande aussi le réseau ; aucun bandeau pour « Proposer des
 * écritures » (LN3-3).
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { join } from 'node:path';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot } from './app';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

test('accord « Appliquer sans confirmation » à une extension réseau : bandeau d’avertissement ; absent pour « Proposer des écritures »', async () => {
  const s = sandbox();
  const ext = buildCodeExtension(join(s.root, 'appliquer.posext'), 'return 1;', {
    id: 'exemple.appliquer',
    name: 'Application réseau',
    permissions: ['data.write', 'data.apply', 'network.hosts'],
    network: { hosts: [{ url: 'https://api.exemple.org' }] },
    sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' },
  });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Appliquer');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Appliquer'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Extensions', exact: true }).click();
  await stubOpenDialog(app, ext);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  // Avertissement de l'inspection (apply_network).
  await expect(dialog).toContainText('y compris la réponse d’un assistant (IA)');
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const code = page.getByRole('region', { name: 'Exécution isolée' });
  await code.getByRole('button', { name: 'Accorder « data.apply »…' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('note')).toContainText('tout ce qu’elle reçoit du réseau, y compris la réponse d’un assistant (IA), pourra être appliqué sans confirmation');
  await shot(page, 'extensions-apply-01-avertissement');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await code.getByRole('button', { name: 'Accorder « data.write »…' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('L’accord est tracé');
  await expect(dialog.getByRole('note')).toHaveCount(0);
  await app.close();
});

test('mise à jour non signée vers une version qui relaie une IA : « Reconduire data.apply » désactivé et annoncé retiré (LN4-2)', async () => {
  const s = sandbox();
  const all = ['data.write', 'data.apply'];
  const v1 = buildCodeExtension(join(s.root, 'v1.posext'), 'return 1;', { id: 'exemple.ia', name: 'Relais', permissions: all });
  const v2 = buildCodeExtension(join(s.root, 'v2.posext'), 'return 2;', { id: 'exemple.ia', name: 'Relais', version: '1.1.0', permissions: all, mutate: (m) => (m.relaysAiOutput = true) });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Relais');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Relais'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.evaluate(
    async ([path]) => {
      const bridge = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<{ ok: boolean; data: { checksum: string } }> } }).projectOs;
      const i = await bridge.invoke('extensions.inspect', { path });
      await bridge.invoke('extensions.install', {
        path,
        checksum: i.data.checksum,
        acceptUnsigned: true,
        grants: ['data.write', 'data.apply'].map((permission) => ({ permission, scope: { kind: 'workspace' } })),
      });
    },
    [v1] as const,
  );
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Extensions', exact: true }).click();
  await stubOpenDialog(app, v2);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const reconfirm = dialog.getByLabel('Accords à reconduire');
  const apply = reconfirm.getByRole('checkbox', { name: /Reconduire « data\.apply »/ });
  await expect(apply).toBeDisabled();
  await expect(reconfirm).toContainText('sera retiré (sortie d’IA relayée)');
  await expect(reconfirm.getByRole('checkbox', { name: /Reconduire « data\.write »/ })).toBeEnabled();
  await shot(page, 'extensions-apply-02-reconduction');
  await app.close();
});
