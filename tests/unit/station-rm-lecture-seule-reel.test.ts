/**
 * `rmWithRetry` et `pruneUndesignatedContents` (sync/station.ts, constat B2) sur de vrais fichiers en lecture seule,
 * sans aucune imitation ni enveloppe de `node:fs`. Sous `node`, ces essais passent avant comme après la correction ; ils
 * sont faits pour être rejoués sous Windows avec le Node d'Electron, où le `rmSync` d'avant la correction refusait ces
 * fichiers (hypothèse, non exécuté : ils y échouent avant la correction, passent après) :
 * `ELECTRON_RUN_AS_NODE=1 node_modules\electron\dist\electron.exe node_modules\vitest\vitest.mjs run tests/unit/station-rm-lecture-seule-reel.test.ts`.
 * Essais avec l'imitation de ce `rmSync` sous Linux : `tests/unit/station-rm-lecture-seule.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pruneUndesignatedContents, rmWithRetry } from '../../src/backend/modules/sync/station';
import { removeTreeSync } from '../../src/backend/util/files';

const roots: string[] = [];
const root = () => {
  const d = mkdtempSync(join(tmpdir(), 'pos-station-rm-reel-'));
  roots.push(d);
  return d;
};
afterEach(() => {
  for (const d of roots.splice(0)) removeTreeSync(d);
});

describe('rmWithRetry — vrais fichiers en lecture seule', () => {
  it('copie d’espace (contenus 0o400, version 0o444, sous-dossiers) : retirée au premier essai', () => {
    const dir = join(root(), '.Espace.realign-ancien');
    mkdirSync(join(dir, 'files', '.contents'), { recursive: true, mode: 0o700 });
    writeFileSync(join(dir, 'files', '.contents', 'a'.repeat(64)), 'contenu', { mode: 0o400 });
    mkdirSync(join(dir, 'files', 'documents', 'v1'), { recursive: true });
    writeFileSync(join(dir, 'files', 'documents', 'v1', 'note.docx'), 'version');
    chmodSync(join(dir, 'files', 'documents', 'v1', 'note.docx'), 0o444);
    writeFileSync(join(dir, 'project.db'), 'base');
    expect(lstatSync(join(dir, 'files', '.contents', 'a'.repeat(64))).mode & 0o200).toBe(0);
    const t0 = performance.now();
    rmWithRetry(dir);
    expect(existsSync(dir)).toBe(false);
    // Aucune reprise : un fichier en lecture seule n'est pas un verrou (avant, sous Windows : ~1,4 s puis EPERM).
    expect(performance.now() - t0).toBeLessThan(500);
  });

  it('fichier seul en 0o400 : retiré', () => {
    const file = join(root(), 'seul.bin');
    writeFileSync(file, 'x', { mode: 0o400 });
    rmWithRetry(file);
    expect(existsSync(file)).toBe(false);
  });

  it('`pruneUndesignatedContents` : contenus non désignés en 0o400 retirés, contenu désigné gardé', async () => {
    const dir = join(root(), 'espace');
    const contents = join(dir, 'files', '.contents');
    mkdirSync(contents, { recursive: true, mode: 0o700 });
    const kept = 'b'.repeat(64);
    writeFileSync(join(contents, kept), 'gardé', { mode: 0o400 });
    writeFileSync(join(contents, 'c'.repeat(64)), 'orphelin', { mode: 0o400 });
    writeFileSync(join(contents, 'pas-une-empreinte'), 'x', { mode: 0o400 });
    expect(await pruneUndesignatedContents(dir, new Set([kept]))).toBe(2);
    expect(existsSync(join(contents, kept))).toBe(true);
    expect(existsSync(join(contents, 'c'.repeat(64)))).toBe(false);
    expect(existsSync(join(contents, 'pas-une-empreinte'))).toBe(false);
  });
});
