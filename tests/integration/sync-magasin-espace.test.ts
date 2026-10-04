/**
 * C5 : magasin des contenus de l'espace (`WorkspaceContentStore`, implémentation de K de `FilesPort`,
 * `docs/CONTRACTS.md` §9.1 points 3 et 9) sur un vrai dossier d'espace :
 * - `stage` : contenu rangé à plat sous `files/.contents/<sha256>`, en lecture seule, empreinte et taille exactes ;
 *   même référence la seconde fois, rangé remplacé par la copie vérifiée (MC48-K-6) ; chemin absolu exigé ; fichier
 *   absent → `NOT_FOUND` ; au-delà de `maxBytes` → `VALIDATION`, rien de copié ; nom affiché conforme à `fileRefSchema` ;
 * - `has`, `pathOf` : présence par empreinte et taille ; référence invalide refusée avant tout accès au disque ;
 * - `materialize` : copie sous `files/…`, empreinte vérifiée (contenu altéré dans le magasin : rien d'écrit),
 *   `readOnly`, remplacement d'un fichier en lecture seule ; refus de `CONTENTS_DIR` et de ses alias reconnus, d'un
 *   dossier propre au poste, d'un segment non portable, d'un chemin hors de `files/`, d'un lien en chemin ou en cible,
 *   d'un parent remplacé par un lien pendant la copie (revue MC48) ; aucun fichier temporaire laissé ;
 * - temporaires d'un arrêt brutal retirés par `cleanTemporaries()` seulement, jamais un contenu.
 */
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fsError, WorkspaceContentStore } from '../../src/backend/content-store/store';
import type { BackendModule } from '../../src/backend/modules/types';
import { fileRefSchema } from '../../src/core/contracts/capture';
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
  it('stage : rangé par empreinte, lecture seule, même référence la seconde fois ; absent, trop gros, nom non portable', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'Compte rendu.docx');
    writeFileSync(file, 'contenu du fichier');
    const ref = await store.stage(file);
    expect(ref).toEqual({ sha256: sha('contenu du fichier'), size: 18, fileName: 'Compte rendu.docx' });
    const stored = join(ws, 'files', '.contents', ref.sha256);
    expect(readFileSync(stored, 'utf8')).toBe('contenu du fichier');
    expect(statSync(stored).mode & 0o222).toBe(0);
    // Second dépôt : même référence ; le rangé est remplacé par la copie vérifiée (MC48-K-6), contenu identique.
    expect(await store.stage(file)).toEqual(ref);
    expect(readFileSync(stored, 'utf8')).toBe('contenu du fichier');
    expect(readdirSync(join(ws, 'files', '.contents'))).toEqual([ref.sha256]);
    expect(store.has(ref)).toBe(true);
    expect(store.pathOf(ref)).toBe(stored);
    expect(store.has({ ...ref, size: 17 })).toBe(false);
    expect(() => store.pathOf({ ...ref, size: 17 })).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));

    await expect(store.stage(join(src, 'absent.txt'))).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Fichier introuvable : "absent.txt".' });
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

  it('MC48-K-7, K-10 : temporaires retirés par `cleanTemporaries()` seulement, jamais un contenu ; le constructeur ne touche pas au disque', async () => {
    const { ws, src } = setup();
    const dir = join(ws, 'files', '.contents');
    mkdirSync(join(dir, '.pos-tmp-dossier'), { recursive: true });
    writeFileSync(join(dir, '.pos-tmp-0123'), 'partiel');
    const store = new WorkspaceContentStore(ws);
    expect(existsSync(join(dir, '.pos-tmp-0123'))).toBe(true);
    const file = join(src, 'garde.txt');
    writeFileSync(file, 'contenu réel');
    const ref = await store.stage(file);
    expect(store.cleanTemporaries()).toBe(2);
    expect(readdirSync(dir)).toEqual([ref.sha256]);
    expect(store.has(ref)).toBe(true);
    // Constructeur sur un `.contents` qui est un fichier : aucune erreur à la construction (MC48-K-8).
    const other = join(env.root, 'autre');
    mkdirSync(join(other, 'files'), { recursive: true });
    writeFileSync(join(other, 'files', '.contents'), 'x');
    expect(() => new WorkspaceContentStore(other)).not.toThrow();
    await expect(new WorkspaceContentStore(other).stage(file)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('MC48-K-5, K-6, K-9, K-11 : nom affiché conforme au contrat ; rangé altéré réparé ; chemin relatif refusé ; dépôts concurrents', async () => {
    const { ws, src, store } = setup();
    for (const n of ['a\u202etxt.exe', 'zero\u200bwidth.txt', 'iso\u2066.txt', 'del\u007f.txt']) {
      const f = join(src, n);
      writeFileSync(f, n);
      const ref = await store.stage(f);
      expect(fileRefSchema.safeParse(ref).success, JSON.stringify(n)).toBe(true);
      expect(store.has(ref)).toBe(true);
    }
    const f = join(src, 'origine.txt');
    writeFileSync(f, 'texte d’origine');
    const ref = await store.stage(f);
    const stored = store.pathOf(ref);
    chmodSync(stored, 0o644);
    writeFileSync(stored, 'texte altéré !!');
    expect(statSync(stored).size).toBe(ref.size);
    await store.stage(f);
    expect(readFileSync(stored, 'utf8')).toBe('texte d’origine');
    await store.materialize(ref, 'files/reparé.txt');
    await expect(store.stage('origine.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: 'Chemin absolu du fichier attendu.' });
    const refs = await Promise.all([store.stage(f), store.stage(f), store.stage(f)]);
    expect(new Set(refs.map((r) => r.sha256)).size).toBe(1);
    expect(readdirSync(join(ws, 'files', '.contents')).filter((n) => n.startsWith('.pos-tmp-'))).toEqual([]);
  });

  it('MC48-K-1 à K-3, K-8, K-10, K-12, K-14 : liens, voisin `files-x`, cible lien ou dossier, segment occupé, longueur, message', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    const outside = join(env.root, 'dehors');
    mkdirSync(outside);
    // K-2 : lien vers l'extérieur au milieu du chemin : refusé, rien de créé dehors.
    symlinkSync(outside, join(ws, 'files', 'lien'), 'dir');
    await expect(store.materialize(ref, 'files/lien/sous/profond/a.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/lien/) });
    expect(readdirSync(outside)).toEqual([]);
    // K-10 : lien vers un voisin dont le nom prolonge `files` : refusé.
    const neighbour = join(ws, 'files-x');
    mkdirSync(neighbour);
    symlinkSync(neighbour, join(ws, 'files', 'voisin'), 'dir');
    await expect(store.materialize(ref, 'files/voisin/a.txt')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readdirSync(neighbour)).toEqual([]);
    // K-1 : cible qui est un lien vers un fichier privé : refusée, mode du fichier extérieur inchangé.
    const secret = join(outside, 'cle-privee');
    writeFileSync(secret, 'secret', { mode: 0o600 });
    symlinkSync(secret, join(ws, 'files', 'cible.txt'));
    await expect(store.materialize(ref, 'files/cible.txt')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(statSync(secret).mode & 0o777).toBe(0o600);
    expect(readFileSync(secret, 'utf8')).toBe('secret');
    // Cible qui est un dossier ; segment occupé par un fichier (K-8 : jamais une erreur Node brute).
    mkdirSync(join(ws, 'files', 'dossier.txt'));
    await expect(store.materialize(ref, 'files/dossier.txt')).rejects.toMatchObject({ code: 'VALIDATION' });
    writeFileSync(join(ws, 'files', 'occupe.txt'), 'x');
    await expect(store.materialize(ref, 'files/occupe.txt/b.txt')).rejects.toMatchObject({ code: 'VALIDATION' });
    // Longueur au-delà de la borne ; message qui montre le segment refusé tel quel (K-12).
    await expect(store.materialize(ref, `files/${'a/'.repeat(520)}x.txt`)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(store.materialize(ref, 'files/CON')).rejects.toMatchObject({ message: 'Segment de chemin non portable : "CON".' });
    // K-3 : dossier parent remplacé par un lien pendant la copie : refusé, rien d'écrit dehors.
    const big = join(src, 'gros.bin');
    writeFileSync(big, Buffer.alloc(8 * 1024 * 1024, 7));
    const bigRef = await store.stage(big);
    mkdirSync(join(ws, 'files', 'd'));
    const pending = store.materialize(bigRef, 'files/d/autostart.desktop');
    renameSync(join(ws, 'files', 'd'), join(ws, 'files', 'd-ancien'));
    symlinkSync(outside, join(ws, 'files', 'd'), 'dir');
    await expect(pending).rejects.toMatchObject({ code: 'VALIDATION', message: 'Dossier de destination remplacé par un lien : refusé.' });
    expect(readdirSync(outside).sort()).toEqual(['cle-privee']);
    expect(readdirSync(join(ws, 'files', 'd-ancien'))).toEqual([]);
    // Même course vers un voisin dont le nom prolonge `files` (`files-x`) : comparaison exacte des chemins réels.
    mkdirSync(join(ws, 'files', 'e'));
    const pendingNeighbour = store.materialize(bigRef, 'files/e/a.bin');
    renameSync(join(ws, 'files', 'e'), join(ws, 'files', 'e-ancien'));
    symlinkSync(neighbour, join(ws, 'files', 'e'), 'dir');
    await expect(pendingNeighbour).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readdirSync(neighbour)).toEqual([]);
    // K-1 : cible ordinaire liée physiquement à un fichier privé (deux liens) : remplacée par le renommage, jamais
    // `chmod` : le fichier privé garde son mode et son contenu.
    const privateFile = join(env.root, 'prive-lien');
    writeFileSync(privateFile, 'privé', { mode: 0o600 });
    linkSync(privateFile, join(ws, 'files', 'lien-physique.txt'));
    await store.materialize(ref, 'files/lien-physique.txt');
    expect(statSync(privateFile).mode & 0o777).toBe(0o600);
    expect(readFileSync(privateFile, 'utf8')).toBe('privé');
    expect(readFileSync(join(ws, 'files', 'lien-physique.txt'), 'utf8')).toBe('a');
    // K-7 : pendant la copie, aucun temporaire sous `files/…` (il est dans le magasin).
    mkdirSync(join(ws, 'files', 'f'));
    let seenUnderFiles = false;
    let done = false;
    const copying = store.materialize(bigRef, 'files/f/a.bin').finally(() => {
      done = true;
    });
    while (!done) {
      if (readdirSync(join(ws, 'files', 'f')).some((n) => n.startsWith('.pos-tmp-'))) seenUnderFiles = true;
      await new Promise((r) => setImmediate(r));
    }
    await copying;
    expect(seenUnderFiles).toBe(false);
    expect(readdirSync(join(ws, 'files', 'f'))).toEqual(['a.bin']);
    // Aucun temporaire laissé, ni dans le magasin ni sous `files/…` (MC48-K-7).
    expect(readdirSync(join(ws, 'files', '.contents')).filter((n) => n.startsWith('.pos-tmp-'))).toEqual([]);
    // K-14 : magasin qui est un lien : refusé.
    const ws2 = join(env.root, 'espace-2');
    mkdirSync(join(ws2, 'files'), { recursive: true });
    symlinkSync(outside, join(ws2, 'files', '.contents'), 'dir');
    await expect(new WorkspaceContentStore(ws2).stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/lien/) });
    expect(readdirSync(outside).sort()).toEqual(['cle-privee']);
  });

  it('MC48-K-8 : erreurs du système de fichiers rendues au contrat, jamais brutes', () => {
    env = testEnv();
    const err = (code: string) => Object.assign(new Error(`${code}: brut /chemin/absolu`), { code });
    for (const c of ['EEXIST', 'ENOTDIR', 'EISDIR']) expect(fsError(err(c), 'Écriture')).toMatchObject({ code: 'VALIDATION', message: 'Écriture : un fichier ou un dossier occupe déjà ce chemin.' });
    expect(fsError(err('ENOENT'), 'Écriture')).toMatchObject({ code: 'NOT_FOUND' });
    expect(fsError(err('EIO'), 'Écriture')).toMatchObject({ code: 'INTERNAL', message: 'Écriture : erreur du système de fichiers (EIO).' });
  });
});
