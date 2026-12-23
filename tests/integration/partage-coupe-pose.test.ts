/** Poser et reconnaître une sauvegarde sur un serveur : gestes du programme à part, essayés un par un, sans application. */
import { mkdirSync, mkdtempSync, openSync, closeSync, readdirSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));
const reseau = vi.hoisted(() => ({ racine: '' }));
// Comme sous Windows et Linux : un dossier absent ne dit pas qu'il est sur un réseau.
vi.mock('../../src/backend/workspace/network', async () => {
  const { existsSync } = await import('node:fs');
  return { isNetworkDirectory: (d: string) => d.startsWith(reseau.racine) && existsSync(d) };
});

import { isHeaderUnread, readPosencHeader } from '../../src/backend/modules/backup/posenc-header';
import { depositWhole, settleCopy } from '../../src/backend/shared/backup-files';
import { copyToNew } from '../../src/backend/shared/files-io';
import { lookAtPlace } from '../../src/backend/shared/place';
import { NO_TICK } from '../../src/backend/shared/tick';
import { partage, retablirPartage } from '../helpers/partage-coupe';

let racine: string;
let serveur: string;
beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), 'pos-pose-'));
  serveur = join(racine, 'serveur');
  mkdirSync(serveur);
  partage.racine = serveur;
});
afterEach(() => {
  retablirPartage();
  rmSync(racine, { recursive: true, force: true });
});

it('serveur sans lien physique, renommage refusé : aucun fichier vide ne reste sous le nom choisi', async () => {
  const source = join(racine, 'faite.posbackup');
  writeFileSync(source, 'archive entière');
  const target = join(serveur, 'espace.posbackup');
  Object.assign(partage, { sansLien: true, tenu: target });
  await expect(depositWhole({ source, target, replacing: null }, NO_TICK)).rejects.toMatchObject({ code: 'EPERM' });
  expect(readdirSync(serveur)).toEqual([]);
  partage.tenu = '';
  expect(await depositWhole({ source, target, replacing: null }, NO_TICK)).toEqual({ path: target });
  expect(readdirSync(serveur)).toEqual(['espace.posbackup']);
});

it('gros fichier : écrit pour de bon au fil de la copie, jamais en une seule longue attente', async () => {
  const source = join(racine, 'gros');
  writeFileSync(source, '');
  truncateSync(source, 70 * 1024 * 1024);
  const temoin = await open(join(racine, 'temoin'), 'w');
  const vidages = vi.spyOn(Object.getPrototypeOf(temoin) as typeof temoin, 'sync');
  await temoin.close();
  await copyToNew(source, join(racine, 'copie'));
  expect(vidages).toHaveBeenCalledTimes(3);
  vidages.mockRestore();
});

it('copie envoyée : arrivée, pas arrivée, ou illisible pour l’instant ; jamais l’un pour l’autre', async () => {
  const copy = { directory: serveur, name: 'a.posbackup', size: 3, createdAt: '2026-12-23T00:00:00.000Z', salt: 's', noncePrefix: 'n' };
  expect(await settleCopy({ reserved: null, copy }, NO_TICK)).toBeNull();
  writeFileSync(join(serveur, 'a.posbackup'), 'abc');
  expect(await settleCopy({ reserved: null, copy }, NO_TICK)).toBeNull();
  // Coupé à l'ouverture, puis à la lecture de l'en-tête.
  for (const coupeAu of [2, 4]) {
    Object.assign(partage, { appels: [], coupe: false, coupeAu });
    expect(await settleCopy({ reserved: null, copy }, NO_TICK), `appel ${coupeAu}`).toBe('unreadable');
  }
});

it('en-tête coupé pendant sa lecture : « on ne sait pas », jamais « un autre fichier »', () => {
  const fd = openSync(racine, 'r');
  try {
    readPosencHeader(fd);
    expect.unreachable();
  } catch (e) {
    expect(isHeaderUnread(e)).toBe(true);
  } finally {
    closeSync(fd);
  }
});

it('dossier absent sur un serveur : reconnu comme étant sur un serveur', async () => {
  reseau.racine = serveur;
  expect(await lookAtPlace({ path: join(serveur, 'absent', 'encore', 'x.posbackup'), workspace: null }, NO_TICK)).toMatchObject({ network: true, folder: 'absent' });
  expect(await lookAtPlace({ path: join(racine, 'absent', 'x.posbackup'), workspace: null }, NO_TICK)).toMatchObject({ network: false });
});
