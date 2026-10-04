/**
 * C5 : magasin des contenus de l'espace (`WorkspaceContentStore`, implémentation de K de `FilesPort`,
 * `docs/CONTRACTS.md` §9.1 points 3 et 9) sur un vrai dossier d'espace :
 * - `stage` : contenu rangé à plat sous `files/.contents/<sha256>`, en lecture seule, empreinte et taille exactes,
 *   sans effet la seconde fois ; fichier absent → `NOT_FOUND` ; au-delà de `maxBytes` → `VALIDATION`, rien de copié ;
 *   nom affiché portable (jamais un segment de chemin) ;
 * - `has`, `pathOf` : présence par empreinte et taille ; référence invalide refusée avant tout accès au disque ;
 * - `materialize` : copie atomique sous `files/…`, empreinte vérifiée (contenu altéré dans le magasin : rien d'écrit),
 *   `readOnly`, remplacement d'un fichier en lecture seule ; refus de `CONTENTS_DIR` (casse et alias de Windows,
 *   chemins normalisés), d'un dossier propre au poste, d'un segment non portable, d'un chemin hors de `files/`, d'un
 *   lien qui en sortirait ; aucun fichier temporaire laissé ;
 * - fichiers temporaires d'un arrêt brutal retirés à l'ouverture du magasin.
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WorkspaceContentStore } from '../../src/backend/content-store/store';
import type { BackendModule } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
const STATION: BackendModule = { id: 'poste-seul', migrations: [], replication: { stationFileDirs: ['recordings'] } };

function setup() {
  env = testEnv();
  const ws = join(env.root, 'espace');
  mkdirSync(join(ws, 'files'), { recursive: true });
  const src = join(env.root, 'source');
  mkdirSync(src, { recursive: true });
  return { ws, src, store: new WorkspaceContentStore(ws, [STATION]) };
}

describe('C5 : magasin des contenus de l’espace (FilesPort)', () => {
  it('stage : rangé par empreinte, lecture seule, sans effet la seconde fois ; absent, trop gros, nom non portable', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'Compte rendu.docx');
    writeFileSync(file, 'contenu du fichier');
    const ref = await store.stage(file);
    expect(ref).toEqual({ sha256: sha('contenu du fichier'), size: 18, fileName: 'Compte rendu.docx' });
    const stored = join(ws, 'files', '.contents', ref.sha256);
    expect(readFileSync(stored, 'utf8')).toBe('contenu du fichier');
    expect(statSync(stored).mode & 0o222).toBe(0);
    const mtime = statSync(stored).mtimeMs;
    expect(await store.stage(file)).toEqual(ref);
    expect(statSync(stored).mtimeMs).toBe(mtime);
    expect(readdirSync(join(ws, 'files', '.contents'))).toEqual([ref.sha256]);
    expect(store.has(ref)).toBe(true);
    expect(store.pathOf(ref)).toBe(stored);
    expect(store.has({ ...ref, size: 17 })).toBe(false);
    expect(() => store.pathOf({ ...ref, size: 17 })).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));

    await expect(store.stage(join(src, 'absent.txt'))).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Fichier introuvable : « absent.txt ».' });
    await expect(store.stage(src)).rejects.toMatchObject({ code: 'VALIDATION' });
    const big = join(src, 'gros.bin');
    writeFileSync(big, Buffer.alloc(1000, 1));
    await expect(store.stage(big, { maxBytes: 999 })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Fichier trop volumineux (1000 octets, 999 au plus) : rien n’est copié.' });
    expect(readdirSync(join(ws, 'files', '.contents'))).toEqual([ref.sha256]);
    // Nom affiché portable (fichier du poste au nom non portable sous Windows) : jamais un segment de chemin.
    const odd = join(src, 'con');
    writeFileSync(odd, 'x');
    expect((await store.stage(odd)).fileName).toBe('con_');
  });

  it('référence invalide refusée avant tout accès au disque', () => {
    const { store } = setup();
    expect(() => store.has({ sha256: '../../etc/passwd', size: 1, fileName: 'x' })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => store.pathOf({ sha256: 'A'.repeat(64), size: 1, fileName: 'x' })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => store.has({ sha256: 'a'.repeat(64), size: 1, fileName: 'a/b' })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
  });

  it('materialize : copie vérifiée, lecture seule, remplacement ; contenu altéré : rien d’écrit ; aucun temporaire laissé', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'plan.pdf');
    writeFileSync(file, 'version 1');
    const ref = await store.stage(file);
    await store.materialize(ref, 'files/documents/Projet A/plan.pdf', { readOnly: true });
    const out = join(ws, 'files', 'documents', 'Projet A', 'plan.pdf');
    expect(readFileSync(out, 'utf8')).toBe('version 1');
    expect(statSync(out).mode & 0o222).toBe(0);
    writeFileSync(file, 'version 2');
    const ref2 = await store.stage(file);
    await store.materialize(ref2, 'files/documents/Projet A/plan.pdf');
    expect(readFileSync(out, 'utf8')).toBe('version 2');
    expect(statSync(out).mode & 0o200).not.toBe(0);
    expect(readdirSync(join(ws, 'files', 'documents', 'Projet A'))).toEqual(['plan.pdf']);

    // Contenu altéré dans le magasin (même taille) : refus, fichier en place inchangé.
    const stored = store.pathOf(ref);
    chmodSync(stored, 0o644);
    writeFileSync(stored, 'version X');
    await expect(store.materialize(ref, 'files/documents/Projet A/plan.pdf')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Contenu altéré/) });
    expect(readFileSync(out, 'utf8')).toBe('version 2');
    expect(readdirSync(join(ws, 'files', 'documents', 'Projet A'))).toEqual(['plan.pdf']);
    // Contenu absent du magasin : `NOT_FOUND` (sync en fait un nouvel essai pendant un rejeu).
    await expect(store.materialize({ sha256: sha('jamais'), size: 6, fileName: 'x.txt' }, 'files/x.txt')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('materialize : chemins refusés (magasin, alias, normalisation, poste, non portable, hors de files/, lien)', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    for (const p of [
      'files/.contents/x',
      'files/.Contents/x',
      'files/.contents./x',
      'files/.contents /x',
      'files/.contents::$DATA/x',
      'files/docs/../.contents/x',
      'files/./.contents/x',
      'files/recordings/x.txt',
      'files/Recordings/x.txt',
      'files/a:b.txt',
      'files/fin.',
      'files/con',
      'files/x‮y.txt',
      'files/a\\b.txt',
      'files//x.txt',
      'files/',
      'x.txt',
      'db.sqlite',
      '../dehors.txt',
      '/files/x.txt',
    ]) {
      await expect(store.materialize(ref, p), p).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(readdirSync(join(ws, 'files'))).toEqual(['.contents']);
    // Lien qui ferait sortir de `files/` : refusé, rien d'écrit dehors.
    const outside = join(env.root, 'dehors');
    mkdirSync(outside);
    symlinkSync(outside, join(ws, 'files', 'lien'), 'dir');
    await expect(store.materialize(ref, 'files/lien/a.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/lien/) });
    expect(readdirSync(outside)).toEqual([]);
  });

  it('fichiers temporaires d’un arrêt brutal retirés à l’ouverture', async () => {
    const { ws } = setup();
    const dir = join(ws, 'files', '.contents');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '.pos-tmp-0123'), 'partiel');
    new WorkspaceContentStore(ws);
    expect(existsSync(join(dir, '.pos-tmp-0123'))).toBe(false);
  });
});
