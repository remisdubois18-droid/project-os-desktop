/**
 * Écrans C7 (d) « point déménagé » et C7 (e) « sortie de ce poste » (ADR-K10, LIV-20261002-0940-K) dans l'application
 * Electron réelle, sur un point réel lancé par le test :
 * - un compte sans les droits, ou qui ne les a que sur un projet (MC30-K-4), voit un refus explicite dans les deux sections ;
 * - déménagement refusé vers un autre point (identité différente), adresse inchangée ;
 * - déménagement accepté vers le même point servi à une autre adresse (même identité) ;
 * - sortie confirmée : conséquences dites avant, message rendu, opération non envoyée toujours présentée.
 * Coffre de l'application (recette Windows RW-K-1) : l'inscription de B est faite par le test dans un coffre en mémoire ;
 * l'application ouvre l'espace avec **son** coffre. Indisponible (Linux sans trousseau) : nœud illisible ici ; lisible
 * (Windows : DPAPI ; Linux avec trousseau) : nœud absent de ce coffre alors que l'espace a été inscrit. Dans les deux cas,
 * « non détaché au point », jamais « aucun nœud à détacher » ; l'attente suit l'état réel lu par l'application, lui-même
 * comparé à la disponibilité du chiffrement d'Electron (`safeStorage`, oracle indépendant, revue MC56-K-5). Le
 * détachement au point (MC11-K-4) est prouvé par `tests/integration/sync-move-leave.test.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { launch, sandbox, shot } from './app';
import { testEnv } from '../helpers/backend';
import { appelPont, choisirCompteALEcran, emettreInvitation, prendreCompteALEcran, prendreCompteParJeton } from './helpers/compte-equipe';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

async function serve(authority: PointAuthority): Promise<{ server: Server; url: string }> {
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function stop(server: Server): Promise<void> {
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
}

test('point déménagé et sortie de ce poste, depuis l’écran', async () => {
  const s = sandbox();
  const env = testEnv();
  const mk = (name: string) => env.makeApp({ settingsDir: join(s.root, `reglages-${name}`), defaultWorkspacesDir: s.workspaces, defaultUserName: name, secrets: new MemorySecretStore() });
  const a = mk('Camille');
  await a.call('workspace.create', { directory: join(s.workspaces, 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const item = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Préparer le comité', fields: { description: 'Base' } });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  // Lou : lecture seule (aucun droit d'administration du point).
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'workspace' } });
  // Noé : toutes les capacités, sur le projet Alpha seulement (décision « partielle » pour le point : refus).
  const noe = await a.call('access.createAccount', { name: 'Noé' });
  const projectAdmin = await a.call('access.createRole', { name: 'Tout sur Alpha', permissions: [{ grant: { kind: 'all' }, scope: { kind: 'project', projectId: alpha } }] });
  await a.call('access.assign', { accountId: noe.id, roleId: projectAdmin.id, scope: { kind: 'workspace' } });
  const archive = join(s.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  // Le point, servi à deux adresses (même identité : même autorité), et un autre point (identité différente).
  const p = mk('Point');
  await openPointWorkspace(p, join(s.root, 'point'), archive);
  const authority = new PointAuthority(p, join(s.root, 'point'));
  const first = await serve(authority);
  const moved = await serve(authority);
  const q = mk('Autre-point');
  await openPointWorkspace(q, join(s.root, 'autre-point'), archive);
  const other = await serve(new PointAuthority(q, join(s.root, 'autre-point')));

  await a.call('sync.configure', { url: first.url, profile: 'poste' });
  const token = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
  const b = mk('Second-poste');
  const dirB = join(s.workspaces, 'B');
  await b.call('sync.join', { url: first.url, profile: 'poste', token, directory: dirB });
  await b.call('access.selectAccount', { accountId: camille.id });
  b.dispose();
  a.dispose();

  const { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(dirB);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const nav = (name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
  // Camille, titulaire du jeton du point confirmé, prend son compte sans invitation (D-G) ; elle invite ensuite Lou et Noé
  // (invitation propre à ce poste, émise par une administratrice) ; chacun prend son compte à l'écran, Camille y revient par son code.
  await prendreCompteParJeton(page, camille.id, token);
  // Une écriture de ce poste non envoyée (écrite ici, après l'inscription, faute de pouvoir la garder hors ligne depuis le harnais) :
  // elle doit rester présentée après la sortie.
  const courant = await appelPont<{ rev: number }>(page, 'items.get', { id: item.id });
  await appelPont(page, 'items.update', { id: item.id, rev: courant.rev, fields: { description: 'Version non envoyée' } });
  const invitations: Record<string, string> = {};
  for (const compte of [lou, noe]) invitations[compte.name] = await emettreInvitation(page, compte.id);
  const useAccount = async (name: string) => {
    await nav('Membres et rôles');
    if (invitations[name] !== undefined) await prendreCompteALEcran(page, name, invitations[name]);
    else await choisirCompteALEcran(page, name);
    await nav('Point de synchronisation');
  };
  const moveSection = (pg: Page) => pg.getByRole('region', { name: 'Point déménagé' });
  const leaveSection = (pg: Page) => pg.getByRole('region', { name: 'Sortie de ce poste' });

  // Compte sans droit, puis compte qui n'a les droits que sur un projet : refus explicite, aucune action proposée.
  for (const name of ['Lou', 'Noé']) {
    await useAccount(name);
    await expect(moveSection(page)).toContainText('Réservé aux comptes qui ont la permission « Suivre le point déménagé à une nouvelle adresse »');
    await expect(moveSection(page).getByRole('button', { name: 'Suivre le point à cette adresse' })).toHaveCount(0);
    await expect(leaveSection(page)).toContainText('Réservé aux comptes qui ont la permission « Faire quitter l’équipe à ce poste »');
    await expect(leaveSection(page).getByRole('button', { name: 'Faire quitter l’équipe à ce poste…' })).toHaveCount(0);
  }

  await useAccount(camille.name);
  const move = moveSection(page);
  await expect(move.getByRole('note', { name: 'Limite de la vérification' })).toContainText('l’identité du point est publique');
  // Autre point : refus exact, adresse inchangée.
  await move.getByLabel('Nouvelle adresse du point').fill(other.url);
  await move.getByRole('button', { name: 'Suivre le point à cette adresse' }).click();
  await expect(move.getByRole('alert')).toContainText('La nouvelle adresse est un autre point (identité différente)');
  await expect(move.getByRole('alert')).toContainText('rejoignez l’espace de nouveau');
  // MC30-K-1 : l'assistant de P est nommé, et la page ne dit plus que rejoindre ne se fait que par l'API.
  await expect(page.getByTestId('sync-move-join-hint')).toContainText('assistant « Rejoindre une équipe » (section « Mise en place de l’équipe »');
  await expect(page.getByRole('note', { name: 'Limites de la synchronisation' })).not.toContainText('que par l’API');
  await expect(page.getByTestId('sync-move-progress')).toHaveText('');
  await expect(page.getByLabel('Adresse', { exact: true })).toHaveValue(first.url);
  await shot(page, 'sync-move-01-refus', { hideNotifications: true });
  // Même point à une autre adresse : adresse changée, file conservée.
  await move.getByLabel('Nouvelle adresse du point').fill(moved.url);
  await move.getByRole('button', { name: 'Suivre le point à cette adresse' }).click();
  await expect(page.getByTestId('sync-move-result')).toContainText(`Adresse changée : ${moved.url}`);
  await expect(page.getByTestId('sync-move-result')).toContainText('file d’envoi conservée');
  await expect(page.getByLabel('Adresse', { exact: true })).toHaveValue(moved.url);
  await expect(page.getByRole('region', { name: 'Journal de ce poste' })).toContainText('items.update');
  await shot(page, 'sync-move-02-accepte', { hideNotifications: true });

  // Sortie : confirmation qui dit les conséquences, puis message rendu et état qui suit.
  await leaveSection(page).getByRole('button', { name: 'Faire quitter l’équipe à ce poste…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Faire quitter l’équipe à ce poste ?' });
  const consequences = dialog.getByRole('list', { name: 'Conséquences de la sortie' });
  await expect(consequences).toContainText('nœud de ce poste est détaché au point');
  await expect(consequences).toContainText('jeton et l’adresse du point sont effacés sur ce poste');
  await expect(consequences).toContainText('opérations non encore envoyées sont gardées ici et présentées au journal');
  await expect(consequences).toContainText('copies de contenus partagés par l’équipe (transcriptions) reçues sur ce poste en sont retirées');
  await expect(consequences).toContainText('aucune autre donnée de l’espace n’est effacée');
  await expect(consequences).toContainText('retour au mode individuel reste possible');
  await shot(page, 'sync-leave-01-confirmation', { hideNotifications: true });
  // État du nœud lu par l'application avec son propre coffre (RW-K-1) : il décide du message attendu.
  const nodeState = await page.evaluate(async () => {
    const bridge = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<{ ok: boolean; data?: { node?: { state?: string } } }> } }).projectOs;
    const r = await bridge.invoke('sync.status', {});
    return r.ok ? r.data?.node?.state : undefined;
  });
  expect(['unavailable', 'not-registered', 'registered']).toContain(nodeState);
  // Oracle indépendant (revue MC56-K-5) : disponibilité du chiffrement d'Electron lue dans le processus principal (sous
  // Linux, un stockage `basic_text` ou inconnu n'est pas un chiffrement) ; l'état rapporté par le produit doit y répondre.
  const encryption = await app.evaluate(({ safeStorage }) => ({
    available: safeStorage.isEncryptionAvailable(),
    backend: process.platform === 'linux' ? (safeStorage as { getSelectedStorageBackend?: () => string }).getSelectedStorageBackend?.() ?? 'unknown' : null,
  }));
  const vaultUsable = encryption.available && (encryption.backend === null || (encryption.backend !== 'basic_text' && encryption.backend !== 'unknown'));
  if (nodeState !== 'registered') expect(nodeState).toBe(vaultUsable ? 'not-registered' : 'unavailable');
  await dialog.getByRole('button', { name: 'Quitter l’équipe' }).click();
  const result = page.getByTestId('sync-leave-result');
  await expect(result).toContainText('Ce poste a quitté l’équipe');
  await expect(result).toContainText('1 opération non envoyée gardée ici');
  // MC30-K-2 : coffre indisponible ici : le nœud n'est pas lu ; RW-K-1 : coffre lisible sans ce nœud alors que l'espace a
  // été inscrit : dit tel quel. Jamais « aucun nœud à détacher » : le nœud de B reste attribué au point. Sous l'exigence de code,
  // le poste est inscrit dans le coffre de test de l'application pour prendre son compte (D-G) : nœud lisible, détaché au point.
  await expect(result).toContainText(
    nodeState === 'registered'
      ? 'nœud détaché au point'
      : nodeState === 'unavailable'
        ? 'nœud de ce poste illisible ici : non détaché au point'
        : 'nœud de ce poste absent du coffre de ce poste alors que l’espace a été inscrit au point : non détaché au point',
  );
  await expect(result).not.toContainText('aucun nœud à détacher');
  // MC30-K-5 : focus donné au résultat (le bouton d'ouverture a disparu).
  await expect(result).toBeFocused();
  await expect(result).toContainText('aucune adresse de point');
  await expect(page.getByLabel('Adresse', { exact: true })).toHaveValue('');
  // L'opération non envoyée est toujours présentée au journal.
  await expect(page.getByRole('region', { name: 'Journal de ce poste' })).toContainText('items.update');
  // Le journal compte aussi les opérations « secret du poste » de la prise des comptes (invitations, prise du compte) : l'écriture
  // non envoyée de ce test y est exactement une, locale.
  // Forme exacte du nombre lu au journal (singulier à 1, sinon pluriel), jamais l'une ou l'autre.
  const locales = (await appelPont<{ counts: { local: number } }>(page, 'sync.journal', { limit: 1 })).counts.local;
  expect(locales).toBeGreaterThan(0);
  await expect(page.getByRole('region', { name: 'Journal de ce poste' })).toContainText(new RegExp(`(?<!\\d)${locales} ${locales > 1 ? 'écrites' : 'écrite'} localement`));
  const ecrites = (await appelPont<{ entries: { method: string; state: string }[] }>(page, 'sync.journal', { limit: 1000 })).entries.filter((e) => e.method === 'items.update');
  expect(ecrites.map((e) => e.state)).toEqual(['local']);
  // MC30-K-3 : motif juste pour une opération écrite pendant l'inscription puis gardée à la sortie.
  await expect(page.getByRole('region', { name: 'Journal de ce poste' })).toContainText('sorti de l’équipe avant l’envoi');
  await shot(page, 'sync-leave-02-resultat', { hideNotifications: true });

  await app.close();
  for (const x of [first, moved, other]) await stop(x.server);
  env.cleanup();
});
