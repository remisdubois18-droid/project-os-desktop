/**
 * stu-T6 — Méthode importée depuis un fichier par l'écran, partagée en équipe (REV-ST-3 d). Postes et point en processus
 * (même backend) ; l'espace de A est ouvert dans l'application Electron réelle, Camille importe un pack par « Importer un
 * pack… » ; A est rouvert en processus avec son coffre (sous Linux sans trousseau, l'application n'en a pas) : l'import est
 * au journal de synchronisation comme `methods.importDefinition` (jamais `studio.importPack`), envoyé au point et reçu par B.
 */
import { expect, test } from '@playwright/test';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { checksumOf } from '../../src/backend/util/hash';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { testEnv } from '../helpers/backend';
import { launch, sandbox } from './app';
import { appelPont, envoyerDepuisLePoste, prendreCompteParJeton } from './helpers/compte-equipe';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

test('pack importé à l’écran sur A : capté, envoyé au point, reçu par B', async () => {
  const s = sandbox();
  const env = testEnv();
  const secretsA = new MemorySecretStore();
  const mk = (name: string, secrets = new MemorySecretStore()) => env.makeApp({ settingsDir: join(s.root, `reglages-${name}`), defaultWorkspacesDir: s.workspaces, defaultUserName: name, secrets });
  const a = mk('Camille', secretsA);
  const dirA = join(s.workspaces, 'A');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(s.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = mk('Point');
  await openPointWorkspace(p, join(s.root, 'point'), archive);
  const authority = new PointAuthority(p, join(s.root, 'point'));
  const server: Server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokenCamille = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token: tokenCamille });
  await a.call('sync.register');
  const b = mk('Lou');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(s.workspaces, 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  a.dispose();

  const packFile = join(s.root, 'methode-structure.json');
  const def = { ...structuredClone(phasesMethod_1_0_0), key: 'user.structure', version: '1.0.0', name: 'Méthode Structure' };
  writeFileSync(packFile, serializePack(buildPack(def, { author: '', exportedAt: '2026-10-25T00:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));

  // Écran réel : import du pack sur A.
  const { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(dirA);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const nav = (name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
  // Camille est la titulaire du jeton du point confirmé sur A : elle prend son compte sans invitation (D-G).
  await prendreCompteParJeton(page, camille.id, tokenCamille);
  await nav('Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille');
  await nav('Méthodes');
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Importer un fichier' }).click();
  await dialog.getByLabel('Fichier du pack').fill(packFile);
  await dialog.getByRole('button', { name: 'Lire le pack' }).click();
  await expect(dialog.getByLabel('Aperçu du pack')).toContainText('Méthode Structure');
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: /Méthode Structure v1\.0\.0/ })).toBeVisible();
  // Opération captée au premier niveau, envoyée par l'application elle-même (poste inscrit, coffre de test), reçue par B.
  const journal = await appelPont<{ entries: { method: string }[] }>(page, 'sync.journal', { limit: 1000 });
  const entries = journal.entries.filter((e) => e.method === 'methods.importDefinition' || e.method === 'studio.importPack');
  expect(entries.map((e) => e.method)).toEqual(['methods.importDefinition']);
  const envoi = await envoyerDepuisLePoste(page, ['methods.importDefinition']);
  expect(envoi.ops).toHaveLength(1);
  expect(envoi.result).toMatchObject({ ok: true, sent: 1, refused: 0 });
  await app.close();
  await b.call('sync.syncNow');
  expect((await b.call('methods.get', { key: 'user.structure', version: '1.0.0' })).name).toBe('Méthode Structure');
  await b.call('projects.create', { name: 'Sur B', methodKey: 'user.structure' });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
  for (const x of [b, p]) x.dispose();
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
  authority.close();
  env.cleanup();
});
