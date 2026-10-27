/**
 * C4 (conflits, ADR-K9) dans l'application assemblée : un conflit réel est produit par deux postes et un point en
 * processus (même backend), puis l'espace du poste B est ouvert dans l'application Electron réelle : la section
 * « Conflits de synchronisation » présente les trois valeurs et l'arbitrage « Garder la mienne » journalise une
 * écriture à envoyer. Limite : sous Linux sans trousseau, le coffre de l'application est indisponible ; l'envoi se fait
 * donc dans le test d'intégration `tests/integration/sync-conflicts.test.ts`, pas depuis l'écran.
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

test('conflit de synchronisation présenté et arbitré dans l’application', async () => {
  const s = sandbox();
  // Revue MC13-K-5 : applications créées par `env.makeApp` (recette Windows), dossiers dans le bac à sable.
  const env = testEnv();
  const mk = (name: string) => env.makeApp({ settingsDir: join(s.root, `reglages-${name}`), defaultWorkspacesDir: s.workspaces, defaultUserName: name, secrets: new MemorySecretStore() });
  const a = mk('Camille');
  await a.call('workspace.create', { directory: join(s.workspaces, 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const item = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Préparer le comité', fields: { description: 'Base' } });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(s.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = mk('Point');
  await openPointWorkspace(p, join(s.root, 'point'), archive);
  const server: Server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(s.root, 'point')) });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const token = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token });
  await a.call('sync.register');
  // B : même compte (Camille) sur un second poste.
  const b = mk('Second-poste');
  const dirB = join(s.workspaces, 'B');
  await b.call('sync.join', { url, profile: 'poste', token, directory: dirB });
  await b.call('access.selectAccount', { accountId: camille.id });
  await a.call('items.update', { id: item.id, rev: (await a.call('items.get', { id: item.id })).rev, fields: { description: 'Version du poste A' } });
  await b.call('items.update', { id: item.id, rev: (await b.call('items.get', { id: item.id })).rev, fields: { description: 'Version du poste B' } });
  await a.call('sync.syncNow');
  expect(await b.call('sync.syncNow')).toMatchObject({ refused: 1 });
  b.dispose();
  a.dispose();

  const { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(dirB);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const nav = (name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
  // Camille est la titulaire du jeton du point confirmé sur ce poste : elle prend son compte sans invitation (D-G).
  await prendreCompteParJeton(page, camille.id, token);
  await nav('Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText(camille.name);
  await nav('Point de synchronisation');
  const section = page.getByRole('region', { name: 'Conflits de synchronisation' });
  await expect(section).toContainText('1 conflit(s) à arbitrer');
  const conflict = section.getByTestId('sync-conflict');
  await expect(conflict).toContainText('même champ modifié sur deux postes');
  const values = conflict.getByRole('table', { name: 'Valeurs en conflit' });
  await expect(values).toContainText('description');
  await expect(values).toContainText('Base');
  await expect(values).toContainText('Version du poste B');
  await expect(values).toContainText('Version du poste A');
  await shot(page, 'sync-conflicts-01');
  await conflict.getByRole('button', { name: 'Garder la mienne' }).click();
  await expect(section).toContainText('Aucun conflit à arbitrer');
  // L'écriture d'arbitrage est journalisée ici, à envoyer (coffre indisponible dans ce conteneur : gardée localement).
  await expect(page.getByRole('region', { name: 'Journal de ce poste' })).toContainText('items.update');
  await shot(page, 'sync-conflicts-02');
  await app.close();
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
  env.cleanup();
});
