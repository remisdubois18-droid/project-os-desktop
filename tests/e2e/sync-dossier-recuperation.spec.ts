/**
 * Tranche T1c de `sync-documents` (D-SD-9 A) dans l'application assemblée : un réalignement réel (deux postes et un point
 * en processus, même backend) verse au dossier de récupération de Bob une écriture faite sur un projet dont l'accès lui a
 * été retiré ; l'espace du poste B est ouvert dans l'application Electron réelle : l'écran « Travail non retenu par
 * l'équipe » présente l'entrée (libellé, projet dont l'accès a été retiré), la consultation la lit en texte avec la valeur
 * saisie, et « Effacer… » (confirmé) la retire. L'export (fenêtre native de choix du dossier) est essayé en intégration.
 */
import { expect, test } from '@playwright/test';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { launch, sandbox, shot } from './app';
import { testEnv } from '../helpers/backend';
import { prendreCompteParJeton } from './helpers/compte-equipe';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;

test('travail non retenu présenté, consulté et effacé dans l’application', async () => {
  const s = sandbox();
  const env = testEnv();
  const mk = (name: string) => env.makeApp({ settingsDir: join(s.root, `reglages-${name}`), defaultWorkspacesDir: s.workspaces, defaultUserName: name, secrets: new MemorySecretStore() });
  const a = mk('Camille');
  await a.call('workspace.create', { directory: join(s.workspaces, 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const rw = await a.call('access.createRole', { name: 'Écriture', permissions: [...RW] });
  await a.call('access.assign', { accountId: bob.id, roleId: rw.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: bob.id, roleId: rw.id, scope: { kind: 'project', projectId: beta } });
  const archive = join(s.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = mk('Point');
  await openPointWorkspace(p, join(s.root, 'point'), archive);
  const authority = new PointAuthority(p, join(s.root, 'point'));
  const server: Server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = mk('Bob');
  const dirB = join(s.workspaces, 'B');
  const tokenBob = (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token;
  await b.call('sync.join', { url, profile: 'poste', token: tokenBob, directory: dirB });
  await b.call('access.selectAccount', { accountId: bob.id });
  await b.call('sync.syncNow');
  await b.call('items.create', { projectId: beta, typeKey: 'action', title: 'Relancer le fournisseur' });
  await a.call('access.unassign', { id: assignBeta.id });
  await a.call('sync.syncNow');
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true, recovered: 1 });
  b.dispose();
  a.dispose();

  const { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(dirB);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const nav = (name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
  // Bob est le titulaire du jeton du point confirmé : il prend son compte sans invitation (D-G).
  await prendreCompteParJeton(page, bob.id, tokenBob);
  await nav('Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Bob');
  await nav('Point de synchronisation');
  const folder = page.getByRole('region', { name: 'Travail non retenu par l’équipe' });
  await expect(folder).toContainText(/(?<!\d)1 entrée(?![\wà-ÿ(])/);
  const entry = folder.getByTestId('recovery-entry');
  await expect(entry).toContainText('Créer un objet');
  await expect(entry).toContainText('projet dont l’accès a été retiré');
  await expect(folder).not.toContainText('Beta');
  await entry.getByRole('button', { name: 'Consulter' }).click();
  const opened = folder.getByRole('article', { name: 'Entrée consultée' });
  await expect(opened).toContainText('title : Relancer le fournisseur');
  await expect(opened).toContainText('projet dont l’accès a été retiré');
  await shot(page, 'sync-dossier-recuperation-01');
  await folder.getByRole('button', { name: 'Effacer…' }).first().click();
  await page.getByRole('dialog', { name: 'Effacer ce travail gardé ?' }).getByRole('button', { name: 'Effacer définitivement' }).click();
  await expect(folder).toContainText('1 entrée effacée.');
  await expect(folder).toContainText('Aucun travail non retenu gardé sur ce poste pour le compte choisi.');
  await shot(page, 'sync-dossier-recuperation-02');
  await app.close();
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
  authority.close();
  env.cleanup();
});
