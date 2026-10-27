/**
 * Tranche T6 (fiche `sync-documents` §3 : « e2e : écran de charge de B ») dans l'application assemblée : capacité d'une
 * ressource écrite sur deux postes, en ligne. A pose 11 j et synchronise ; B (Lou), qui n'a pas tiré, pose 12 j et
 * synchronise : son écriture est refusée au point (conflit « même champ ») et celle de A y est reçue ; A synchronise.
 * Postes et point en processus (même backend), puis l'espace de B est ouvert dans l'application Electron réelle :
 * - onglet « Charge » du projet : la capacité affichée est celle du point (11), jamais la valeur refusée ;
 * - « Point de synchronisation » : le conflit nomme la capacité visée (ressource, projet) et ses valeurs (base, la vôtre,
 *   au point) ; seuls « Saisir… » et « Prendre acte » sont offerts (jamais « Garder la mienne » sans écriture) ;
 * - « Saisir… » propose la valeur de B, l'enregistre par une saisie ordinaire, captée au journal ; la charge affiche 12.
 * Limite (comme `sync-conflicts.spec.ts`) : sous Linux sans trousseau, le coffre de l'application est indisponible ;
 * l'envoi de la nouvelle saisie au point est prouvé par `tests/integration/sync-capacites-equipe.test.ts` (C5, C7). Le
 * second essai (droit retiré puis rendu, défaut R6) rouvre B en processus avec son coffre pour l'envoi ; le troisième
 * (méthode du projet migrée pendant la saisie, défaut R7) présente le conflit « autre sens » et la nouvelle saisie selon
 * la méthode reçue ; le quatrième (troisième tour) prouve, sur les écrans de charge, le renvoi d'une valeur inchangée
 * en espace d'équipe après un refus pris acte, et le mode individuel inchangé.
 */
import { expect, test } from '@playwright/test';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv } from '../helpers/backend';
import { launch, sandbox, shot } from './app';
import { envoyerDepuisLePoste, prendreCompteParJeton } from './helpers/compte-equipe';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;

test('capacité écrite sur deux postes : charge de B sur la valeur du point, conflit nommé et arbitré par une nouvelle saisie', async () => {
  const s = sandbox();
  const env = testEnv();
  const mk = (name: string) => env.makeApp({ settingsDir: join(s.root, `reglages-${name}`), defaultWorkspacesDir: s.workspaces, defaultUserName: name, secrets: new MemorySecretStore() });
  const a = mk('Camille');
  await a.call('workspace.create', { directory: join(s.workspaces, 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Claire', charge: 3, echeance: '2026-10-07' } });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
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
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = mk('Lou');
  const dirB = join(s.workspaces, 'B');
  const tokenLou = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  await b.call('sync.join', { url, profile: 'poste', token: tokenLou, directory: dirB });
  await b.call('access.selectAccount', { accountId: lou.id });

  // En ligne : A pose 11 et synchronise ; B, sans avoir tiré, pose 12 et synchronise ; A synchronise.
  await a.call('finance.setCapacity', { projectId: alpha, resource: 'Claire', capacity: 11 });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
  await b.call('finance.setCapacity', { projectId: alpha, resource: 'Claire', capacity: 12 });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, received: 1, receivedFailed: 0 });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, received: 0 });
  b.dispose();
  a.dispose();

  const { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(dirB);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const nav = (name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
  // Lou est le titulaire du jeton du point confirmé : il prend son compte sans invitation (D-G), code personnel posé.
  await prendreCompteParJeton(page, lou.id, tokenLou);
  await nav('Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Lou');

  // Écran de charge de B : la capacité est celle du point (11), jamais la valeur refusée (12).
  const workload = async () => {
    await page.getByRole('button', { name: 'Alpha' }).first().click();
    await page.getByRole('tab', { name: 'Charge', exact: true }).click();
    return page.locator('tr[data-resource="Claire"]').getByLabel('Capacité de Claire (j par semaine)');
  };
  await expect(await workload()).toHaveValue('11');
  await shot(page, 'sync-capacites-01');

  // Conflit présenté : capacité visée nommée, projet et saisie dans le message, valeurs des deux postes.
  await nav('Point de synchronisation');
  const section = page.getByRole('region', { name: 'Conflits de synchronisation' });
  await expect(section).toContainText('1 conflit(s) à arbitrer');
  const conflict = section.getByTestId('sync-conflict');
  await expect(conflict).toContainText('même champ modifié sur deux postes');
  await expect(conflict.getByTestId('sync-conflict-entity')).toHaveText('Capacité de la ressource « Claire » dans le projet');
  await expect(conflict).toContainText('Projet « Alpha »');
  await expect(conflict).toContainText('Capacité de Claire : 12 j par semaine');
  const values = conflict.getByRole('table', { name: 'Valeurs en conflit' });
  await expect(values.getByRole('row').nth(1)).toHaveText(/capacité\s*\(vide\)\s*12\s*11/);
  // Seuls les choix qui écrivent vraiment : jamais « Garder la mienne » ni « Garder celle du point ».
  await expect(conflict.getByRole('button', { name: 'Garder la mienne' })).toHaveCount(0);
  await expect(conflict.getByRole('button', { name: 'Garder celle du point' })).toHaveCount(0);
  await expect(conflict.getByRole('button', { name: 'Prendre acte : la valeur du point est gardée' })).toBeVisible();
  await conflict.scrollIntoViewIfNeeded();
  await shot(page, 'sync-capacites-02');

  // « Saisir… » : la valeur de ce poste est proposée (jamais un vide non vu), puis enregistrée par une saisie ordinaire.
  await conflict.getByRole('button', { name: 'Saisir…' }).click();
  await expect(conflict.getByLabel('Valeur choisie pour capacité')).toHaveValue('12');
  await conflict.getByRole('button', { name: 'Enregistrer et envoyer la valeur choisie' }).click();
  await expect(section).toContainText('Aucun conflit à arbitrer');
  await expect(page.getByRole('region', { name: 'Journal de ce poste' })).toContainText('finance.setCapacity');
  await expect(await workload()).toHaveValue('12');
  await shot(page, 'sync-capacites-03');

  await app.close();
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
  authority.close();
  env.cleanup();
});

/**
 * Relecture du tour 2 de T6 (sonde R6) : droit d'écriture de Lou retiré pendant qu'il pose hors ligne la capacité de
 * Claire (7), puis rendu. Dans l'application assemblée, sur B : la charge affiche la saisie restée sur ce poste ; le
 * conflit « droit retiré » nomme la capacité et offre « Renvoyer ma saisie » (jamais « Garder celle du point ») ; le
 * renvoi, saisie ordinaire de la valeur déjà présente ici, est capté (sans coffre, gardé « local : poste non inscrit »).
 * Puis B est rouvert en processus avec son coffre : le renvoi part au point depuis le journal (« renvoyer »), et le point
 * et A ont la saisie de Lou.
 */
test('droit retiré puis rendu : « Renvoyer ma saisie » sur B, envoyée au point', async () => {
  const s = sandbox();
  const env = testEnv();
  const secretsB = new MemorySecretStore();
  const mk = (name: string, secrets = new MemorySecretStore()) => env.makeApp({ settingsDir: join(s.root, `reglages-${name}`), defaultWorkspacesDir: s.workspaces, defaultUserName: name, secrets });
  const a = mk('Camille');
  await a.call('workspace.create', { directory: join(s.workspaces, 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Claire', charge: 3, echeance: '2026-10-07' } });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  const ro = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  const louRw = await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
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
  const b = mk('Lou', secretsB);
  const dirB = join(s.workspaces, 'B');
  const tokenLou = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  await b.call('sync.join', { url, profile: 'poste', token: tokenLou, directory: dirB });
  await b.call('access.selectAccount', { accountId: lou.id });

  // Lou pose 7 hors ligne ; Camille ne lui laisse que la lecture ; B synchronise : refus « droit retiré ». Droit rendu,
  // reçu par B.
  await b.call('finance.setCapacity', { projectId: alpha, resource: 'Claire', capacity: 7 });
  const roAssign = await a.call('access.assign', { accountId: lou.id, roleId: ro.id, scope: { kind: 'workspace' } });
  await a.call('access.unassign', { id: louRw.id });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1 });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  await a.call('access.unassign', { id: roAssign.id });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
  b.dispose();

  const { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(dirB);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const nav = (name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
  // Lou est le titulaire du jeton du point confirmé : il prend son compte sans invitation (D-G), code personnel posé.
  await prendreCompteParJeton(page, lou.id, tokenLou);
  await nav('Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Lou');
  // Charge de B : la saisie de Lou, restée sur ce poste (non synchronisée).
  await page.getByRole('button', { name: 'Alpha' }).first().click();
  await page.getByRole('tab', { name: 'Charge', exact: true }).click();
  await expect(page.locator('tr[data-resource="Claire"]').getByLabel('Capacité de Claire (j par semaine)')).toHaveValue('7');

  await nav('Point de synchronisation');
  const section = page.getByRole('region', { name: 'Conflits de synchronisation' });
  const conflict = section.getByTestId('sync-conflict');
  await expect(conflict).toContainText('droit retiré pendant le travail hors ligne');
  await expect(conflict.getByTestId('sync-conflict-entity')).toHaveText('Capacité de la ressource « Claire » dans le projet');
  await expect(conflict).toContainText('Projet « Alpha »');
  await expect(conflict).toContainText('Capacité de Claire : 7 j par semaine');
  await expect(conflict.getByRole('button', { name: 'Garder celle du point' })).toHaveCount(0);
  await expect(conflict.getByRole('button', { name: 'Prendre acte : ma saisie reste sur ce poste seulement (non synchronisée)' })).toBeVisible();
  await conflict.scrollIntoViewIfNeeded();
  await shot(page, 'sync-capacites-04');
  await conflict.getByRole('button', { name: 'Renvoyer ma saisie au point (droit d’écriture rendu)' }).click();
  await expect(section).toContainText('Aucun conflit à arbitrer');
  await expect(page.getByRole('region', { name: 'Journal de ce poste' })).toContainText('finance.setCapacity');
  // Renvoi depuis le journal, par l'application elle-même (poste inscrit, coffre de test) : appliqué au point, reçu par A.
  const envoi = await envoyerDepuisLePoste(page, ['finance.setCapacity']);
  expect(envoi.ops).toHaveLength(1);
  expect(envoi.result).toMatchObject({ ok: true, sent: 1, refused: 0 });
  await app.close();

  // B rouvert en processus, en lecture : la saisie y est bien celle de Lou.
  const b2 = mk('Lou', secretsB);
  await b2.call('workspace.open', { directory: dirB });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1, receivedFailed: 0 });
  for (const x of [p, a, b2]) {
    expect(x.requireSession().db.get<{ capacity: number; updated_by: string }>('SELECT capacity, updated_by FROM finance_capacities WHERE project_id = ? AND resource = ?', alpha, 'Claire')).toMatchObject({ capacity: 7, updated_by: 'Lou' });
  }
  b2.dispose();
  a.dispose();
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
  authority.close();
  env.cleanup();
});

/**
 * Relecture du tour 2 de T6 (défaut R7) : la méthode du projet Alpha est migrée sur A (unité de charge « j » → « h ») et
 * synchronisée pendant que Lou, sur B, qui n'a pas tiré, pose 5 « j par semaine ». Au point, la même saisie aurait pris un
 * autre sens (5 « h ») : refusée par un conflit présenté. Dans l'application assemblée, sur B : le conflit nomme la
 * capacité, dit l'unité de la saisie et celle que le point écrirait (ligne « unité (même saisie, au point) »), « Saisir… »
 * ne fait saisir que la capacité (l'unité suit la méthode du projet reçue du point) ; la nouvelle saisie est enregistrée
 * en « h par semaine » et la charge l'applique.
 */
test('méthode migrée pendant une saisie : conflit « autre sens » présenté sur B, nouvelle saisie selon la méthode reçue', async () => {
  const s = sandbox();
  const env = testEnv();
  const mk = (name: string) => env.makeApp({ settingsDir: join(s.root, `reglages-${name}`), defaultWorkspacesDir: s.workspaces, defaultUserName: name, secrets: new MemorySecretStore() });
  const a = mk('Camille');
  await a.call('workspace.create', { directory: join(s.workspaces, 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Claire', charge: 3, echeance: '2026-10-07' } });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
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
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = mk('Lou');
  const dirB = join(s.workspaces, 'B');
  const tokenLou = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  await b.call('sync.join', { url, profile: 'poste', token: tokenLou, directory: dirB });
  await b.call('access.selectAccount', { accountId: lou.id });

  // A : version 1.1.0 de la méthode (charge en heures), Alpha migré, synchronisé. B, sans avoir tiré, pose 5 « j ».
  const v2 = structuredClone(pilotageSimpleMethod()) as unknown as { version: string; modules: { finance: { workload: { unit: string } } } };
  v2.version = '1.1.0';
  v2.modules.finance.workload.unit = 'h';
  await a.call('methods.importDefinition', { definition: v2 as never });
  const project = await a.call('projects.get', { id: alpha });
  await a.call('projects.migrate', { id: alpha, rev: project.project.rev, toVersion: '1.1.0' });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
  await b.call('finance.setCapacity', { projectId: alpha, resource: 'Claire', capacity: 5 });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 1, receivedFailed: 0 });
  expect(p.requireSession().db.get('SELECT 1 AS x FROM finance_capacities WHERE project_id = ?', alpha)).toBeUndefined();
  b.dispose();
  a.dispose();

  const { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(dirB);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const nav = (name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
  // Lou est le titulaire du jeton du point confirmé : il prend son compte sans invitation (D-G), code personnel posé.
  await prendreCompteParJeton(page, lou.id, tokenLou);
  await nav('Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Lou');

  await nav('Point de synchronisation');
  const section = page.getByRole('region', { name: 'Conflits de synchronisation' });
  const conflict = section.getByTestId('sync-conflict');
  await expect(conflict).toContainText('même champ modifié sur deux postes');
  await expect(conflict.getByTestId('sync-conflict-entity')).toHaveText('Capacité de la ressource « Claire » dans le projet');
  await expect(conflict).toContainText('votre saisie y prendrait un autre sens');
  await expect(conflict.getByTestId('sync-conflict-context')).toBeVisible();
  const values = conflict.getByRole('table', { name: 'Valeurs en conflit' });
  const row = (label: RegExp) => values.getByRole('row').filter({ hasText: label });
  await expect(row(/^capacité/)).toHaveText(/capacité\s*\(vide\)\s*5\s*\(vide\)/);
  await expect(row(/^unité \(même saisie, au point\)/)).toHaveText(/unité \(même saisie, au point\)\s*\(vide\)\s*j\s*h/);
  await expect(conflict.getByRole('button', { name: 'Garder la mienne' })).toHaveCount(0);
  await expect(conflict.getByRole('button', { name: 'Prendre acte : ma saisie reste sur ce poste seulement (non synchronisée)' })).toBeVisible();
  await conflict.scrollIntoViewIfNeeded();
  await shot(page, 'sync-capacites-05');

  // « Saisir… » : seule la capacité se saisit ; l'unité suit la méthode du projet reçue du point.
  await conflict.getByRole('button', { name: 'Saisir…' }).click();
  await expect(conflict.getByLabel('Valeur choisie pour capacité')).toHaveValue('5');
  await expect(conflict.getByLabel(/Valeur choisie pour unité/)).toHaveCount(0);
  await expect(row(/^unité \(même saisie, au point\)/)).toContainText('selon la méthode du projet');
  await conflict.getByLabel('Valeur choisie pour capacité').fill('40');
  await conflict.getByRole('button', { name: 'Enregistrer et envoyer la valeur choisie' }).click();
  await expect(section).toContainText('Aucun conflit à arbitrer');
  await expect(page.getByRole('region', { name: 'Journal de ce poste' })).toContainText('finance.setCapacity');
  await page.getByRole('button', { name: 'Alpha' }).first().click();
  await page.getByRole('tab', { name: 'Charge', exact: true }).click();
  await expect(page.locator('tr[data-resource="Claire"]').getByLabel('Capacité de Claire (h par semaine)')).toHaveValue('40');
  await shot(page, 'sync-capacites-06');

  await app.close();
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
  authority.close();
  env.cleanup();
});

/**
 * Troisième tour de T6 (relecture du second tour, exigence (5)) : écrans de charge. Droit d'écriture de Lou retiré
 * pendant qu'il pose hors ligne 7 j (capacité du projet Alpha et capacité partagée de Claire), refus « droit retiré »
 * pris acte, droit rendu. Dans l'application assemblée, sur B : la valeur restée sur ce poste (7) est affichée ;
 * « Enregistrer » y reste **actif** sur cette valeur inchangée (espace d'équipe), avec l'aide « Enregistrer de nouveau
 * envoie la valeur au point », et la nouvelle saisie identique est captée (sans coffre : gardée « locale : poste non
 * inscrit »). B rouvert en processus avec son coffre : les deux saisies partent au point ; point, A et B ont 7 par Lou.
 * Mode individuel inchangé : sur un espace individuel, « Enregistrer » reste inactif tant que la valeur ne change pas.
 * Rouge sur le code du second tour (bouton inactif sur une valeur inchangée).
 */
test('écrans de charge en équipe : « Enregistrer » renvoie au point une valeur inchangée après un refus ; mode individuel inchangé', async () => {
  const s = sandbox();
  const env = testEnv();
  const secretsB = new MemorySecretStore();
  const mk = (name: string, secrets = new MemorySecretStore()) => env.makeApp({ settingsDir: join(s.root, `reglages-${name}`), defaultWorkspacesDir: s.workspaces, defaultUserName: name, secrets });
  const a = mk('Camille');
  await a.call('workspace.create', { directory: join(s.workspaces, 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Claire', charge: 3, echeance: '2026-10-07' } });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  const ro = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  const louRw = await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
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
  const b = mk('Lou', secretsB);
  const dirB = join(s.workspaces, 'B');
  const tokenLou = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  await b.call('sync.join', { url, profile: 'poste', token: tokenLou, directory: dirB });
  await b.call('access.selectAccount', { accountId: lou.id });

  // Lou pose 7 hors ligne (projet et capacité partagée) ; droit retiré, refus présentés, pris acte ; droit rendu, reçu.
  await b.call('finance.setCapacity', { projectId: alpha, resource: 'Claire', capacity: 7 });
  await b.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 7 });
  const roAssign = await a.call('access.assign', { accountId: lou.id, roleId: ro.id, scope: { kind: 'workspace' } });
  await a.call('access.unassign', { id: louRw.id });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 0, refused: 2 });
  for (const c of await b.call('sync.conflicts')) await b.call('sync.resolveConflict', { id: c.id, choice: 'acknowledge' });
  await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
  await a.call('access.unassign', { id: roAssign.id });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(await b.call('sync.conflicts')).toEqual([]);
  b.dispose();

  const help = 'Enregistrer de nouveau envoie la valeur au point de synchronisation (après un refus, par exemple).';
  let { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(dirB);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const nav = (name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
  // Lou est le titulaire du jeton du point confirmé : il prend son compte sans invitation (D-G), code personnel posé.
  await prendreCompteParJeton(page, lou.id, tokenLou);
  await nav('Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Lou');

  // Charge du projet : 7 restée sur ce poste ; « Enregistrer » actif sur la valeur inchangée, aide dite.
  await page.getByRole('button', { name: 'Alpha' }).first().click();
  await page.getByRole('tab', { name: 'Charge', exact: true }).click();
  const claire = page.locator('tr[data-resource="Claire"]');
  await expect(claire.getByLabel('Capacité de Claire (j par semaine)')).toHaveValue('7');
  const save = claire.getByRole('button', { name: 'Enregistrer' });
  await expect(save).toBeEnabled();
  await expect(save).toHaveAccessibleDescription(help);
  await save.click();
  await expect(page.getByText('Capacité de Claire enregistrée')).toBeVisible();
  await shot(page, 'sync-capacites-07');

  // Charge partagée : même règle.
  await page.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await page.getByRole('tab', { name: 'Charge partagée' }).click();
  const shared = page.locator('tr[data-resource="Claire"]');
  await expect(shared.getByLabel('Capacité partagée de Claire (j par semaine)')).toHaveValue('7');
  const saveShared = shared.getByRole('button', { name: 'Enregistrer' });
  await expect(saveShared).toBeEnabled();
  await expect(saveShared).toHaveAccessibleDescription(help);
  await saveShared.click();
  await expect(page.getByText('Capacité partagée de Claire enregistrée')).toBeVisible();
  await shot(page, 'sync-capacites-08');
  // Les deux saisies identiques, captées, partent au point depuis l'application elle-même (poste inscrit, coffre de test) ; A les reçoit.
  const envoi = await envoyerDepuisLePoste(page, ['finance.setCapacity', 'portfolio.setCapacity']);
  expect(envoi.ops.map((r) => r.method).sort()).toEqual(['finance.setCapacity', 'portfolio.setCapacity']);
  expect(envoi.result).toMatchObject({ ok: true, sent: 2, refused: 0 });
  await app.close();

  // B rouvert en processus, en lecture : les deux saisies y sont bien celles de Lou.
  const b2 = mk('Lou', secretsB);
  await b2.call('workspace.open', { directory: dirB });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, received: 2, receivedFailed: 0 });
  for (const x of [p, a, b2]) {
    expect(x.requireSession().db.get<{ capacity: number; updated_by: string }>('SELECT capacity, updated_by FROM finance_capacities WHERE project_id = ? AND resource = ?', alpha, 'Claire')).toMatchObject({ capacity: 7, updated_by: 'Lou' });
    expect(x.requireSession().db.get<{ capacity: number; updated_by: string }>(`SELECT capacity, updated_by FROM portfolio_capacities WHERE resource = 'Claire' AND unit = 'j' AND period = 'week'`)).toMatchObject({ capacity: 7, updated_by: 'Lou' });
  }
  b2.dispose();
  a.dispose();

  // Mode individuel : « Enregistrer » inactif sur une valeur inchangée, actif dès qu'elle change (comme avant). Profil
  // d'application à part (l'application rouvrirait sinon le dernier espace ouvert, celui de B).
  const s2 = sandbox();
  const solo = env.makeApp({ settingsDir: join(s2.root, 'reglages-Solo'), defaultWorkspacesDir: s2.workspaces, defaultUserName: 'Solo', secrets: new MemorySecretStore() });
  const dirSolo = join(s2.workspaces, 'Solo');
  await solo.call('workspace.create', { directory: dirSolo, name: 'Individuel' });
  await solo.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const gamma = (await solo.call('projects.create', { name: 'Gamma', methodKey: 'exemple.simple_pilotage' })).id;
  await solo.call('items.create', { projectId: gamma, typeKey: 'action', title: 'Bascule', fields: { responsable: 'Claire', charge: 2, echeance: '2026-10-07' } });
  await solo.call('finance.setCapacity', { projectId: gamma, resource: 'Claire', capacity: 4 });
  await solo.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 4 });
  solo.dispose();
  ({ app, page } = await launch(s2));
  await page.getByLabel('Chemin d’un espace existant').fill(dirSolo);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await page.getByRole('button', { name: 'Gamma' }).first().click();
  await page.getByRole('tab', { name: 'Charge', exact: true }).click();
  const soloRow = page.locator('tr[data-resource="Claire"]');
  await expect(soloRow.getByLabel('Capacité de Claire (j par semaine)')).toHaveValue('4');
  await expect(soloRow.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await soloRow.getByLabel('Capacité de Claire (j par semaine)').fill('5');
  await expect(soloRow.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
  await page.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await page.getByRole('tab', { name: 'Charge partagée' }).click();
  const soloShared = page.locator('tr[data-resource="Claire"]');
  await expect(soloShared.getByLabel('Capacité partagée de Claire (j par semaine)')).toHaveValue('4');
  await expect(soloShared.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await app.close();

  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
  authority.close();
  env.cleanup();
});
