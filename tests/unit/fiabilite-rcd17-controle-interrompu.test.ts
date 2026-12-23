/**
 * RCD-17 (audit du 21/12/2026, chantier Fiabilité des données) — le contrôle des empreintes lancé à l'ouverture tourne en
 * arrière-plan. Arrêté par une erreur, il était montré comme terminé (« 0 fichier en attente »). Il est maintenant dit
 * « interrompu », avec le nombre de fichiers non relus ; un arrêt voulu (fermeture) n'est pas une interruption.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../../src/backend/db/sqlite';
import { removeTreeSync } from '../../src/backend/util/files';
import { fileCheckProgress, stopFileChecks, verifyInBackground, type VerifiedFiles } from '../../src/backend/workspace/file-checks';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) removeTreeSync(d);
});

function workspaceWithFiles(n: number) {
  const dir = mkdtempSync(join(tmpdir(), 'pos-rcd17-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'files'));
  return Array.from({ length: n }, (_, i) => {
    const content = `contenu ${i}`;
    writeFileSync(join(dir, 'files', `f${i}.txt`), content);
    return { dir, file: { path: `files/f${i}.txt`, sha256: createHash('sha256').update(content).digest('hex'), size: content.length, table: 'card_files' } };
  });
}

describe('RCD-17 — contrôle des fichiers interrompu', () => {
  it('erreur en cours de contrôle : « interrompu », fichiers non relus comptés, plus rien en attente', async () => {
    const files = workspaceWithFiles(3);
    const dir = files[0]!.dir;
    const db = { get: () => undefined } as unknown as Db;
    // Mémoire du poste qui échoue (disque plein, accès refusé) au premier fichier relu.
    const verified = { remember: () => { throw Object.assign(new Error('EIO'), { code: 'EIO' }); }, forget: () => undefined } as unknown as VerifiedFiles;
    const required = files.map((f) => f.file);
    await expect(verifyInBackground(db, dir, 'espace', verified, required, required)).rejects.toThrow('EIO');
    expect(fileCheckProgress(db)).toMatchObject({ pending: 0, total: 3, interrupted: true, unchecked: 3 });
  });

  it('arrêt voulu (fermeture de l’espace) : pas une interruption', async () => {
    const files = workspaceWithFiles(2);
    const db = {} as Db;
    const verified = { remember: () => undefined, forget: () => undefined } as unknown as VerifiedFiles;
    const required = files.map((f) => f.file);
    const run = verifyInBackground(db, files[0]!.dir, 'espace', verified, required, required);
    stopFileChecks(db);
    await run;
    expect(fileCheckProgress(db)).toMatchObject({ pending: 0, interrupted: false, unchecked: 0 });
  });
});
