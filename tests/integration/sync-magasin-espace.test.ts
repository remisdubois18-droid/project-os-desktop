/**
 * C5 : magasin des contenus de l'espace (`WorkspaceContentStore`, implémentation de K de `FilesPort`,
 * `docs/CONTRACTS.md` §9.1 points 3 et 9) sur un vrai dossier d'espace :
 * - `stage` : contenu rangé à plat et chiffré sous `files/.contents/`, en lecture seule, empreinte et taille exactes ;
 *   même référence la seconde fois, rangé remplacé par la copie vérifiée (MC48-K-6) ; chemin absolu exigé ; fichier
 *   absent → `NOT_FOUND` ; au-delà de `maxBytes` → `VALIDATION`, rien de copié ; nom affiché conforme à `fileRefSchema` ;
 * - `has`, `find`, `blocks` : présence par empreinte et taille ; référence invalide refusée avant tout accès au disque ;
 * - `materialize` : copie sous `files/…`, empreinte vérifiée (contenu altéré dans le magasin : rien d'écrit),
 *   `readOnly`, remplacement d'un fichier en lecture seule ; refus de `CONTENTS_DIR` et de ses alias reconnus, d'un
 *   dossier propre au poste, d'un segment non portable, d'un chemin hors de `files/`, d'un lien en chemin ou en cible,
 *   d'un parent remplacé par un lien pendant la copie (revue MC48) ; aucun fichier temporaire laissé ;
 * - temporaires d'un arrêt brutal retirés par `cleanTemporaries()` seulement, jamais un contenu.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, { chmodSync, chownSync, existsSync, lchownSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPONENT_TOO_LONG_MESSAGE, componentTooLong, fsError, pathComponentTooLong, requireTrustedAncestry } from '../../src/backend/content-store/store';
import type { BackendModule } from '../../src/backend/modules/types';
import { fileRefSchema } from '../../src/core/contracts/capture';
import { testEnv, type TestEnv } from '../helpers/backend';
import { texteDe } from '../helpers/lire-fichier';
import { lire, magasin, nomChiffre, poserPiege } from '../helpers/magasin';

let env: TestEnv;
afterEach(() => env.cleanup());

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
const STATION: BackendModule = { id: 'poste-seul', migrations: [], replication: { stationFileDirs: ['recordings'] } };

/** Change le dernier octet : même taille, même en-tête. */
function alterer(path: string): void {
  const bytes = readFileSync(path);
  bytes[bytes.length - 1]! ^= 1;
  chmodSync(path, 0o644);
  writeFileSync(path, bytes);
}

/**
 * Mode attendu d'un fichier (recette Windows RW2-K-2) : exact sous POSIX. Sous Windows, NTFS ne garde pas les droits
 * POSIX ; Node y rend `0o444` pour un fichier en lecture seule et `0o666` sinon : seul l'attribut « lecture seule »,
 * c'est-à-dire l'absence du droit d'écriture du propriétaire, est vérifié (même règle que RW-R-1).
 */
function expectMode(path: string, posixMode: number): void {
  const mode = statSync(path).mode & 0o777;
  if (process.platform === 'win32') expect(mode, path).toBe(posixMode & 0o200 ? 0o666 : 0o444);
  else expect(mode, path).toBe(posixMode);
}

/**
 * Substitution d'un dossier du magasin pendant une copie (recette Windows RW2-K-3). Sous Windows, le système refuse de
 * renommer un dossier qui contient un fichier ouvert (`EPERM`, `EBUSY` ou `EACCES`) : la substitution est impossible, et
 * l'essai prouve alors ce qui reste vrai (refus du système, copie intacte, rien d'écrit dehors). Ailleurs, tout refus
 * est une erreur de l'essai : jamais sauté ni affaibli sous POSIX.
 */
async function trySwap(pending: Promise<unknown>, from: string, to: string, after: () => void): Promise<'swapped' | 'refused-by-system'> {
  // Revues MC66-KW-6, MC66-K-7 : seul un refus du **renommage** par Windows mène à la branche « refusé par le système » ;
  // l'étape en échec est nommée dans le diagnostic ; la copie en cours est attendue avant de relancer une erreur.
  let step = 'renommage';
  try {
    renameSync(from, to);
    step = 'après le renommage';
    after();
    return 'swapped';
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (step === 'renommage' && process.platform === 'win32' && (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES')) return 'refused-by-system';
    await pending.catch(() => {});
    throw Object.assign(new Error(`Échange du dossier, étape « ${step} » : ${(e as Error).message}`), { code, cause: e });
  }
}

function setup() {
  env = testEnv();
  const ws = join(env.root, 'espace');
  mkdirSync(join(ws, 'files'), { recursive: true });
  const src = join(env.root, 'source');
  mkdirSync(src, { recursive: true });
  return { ws, src, store: magasin(ws, [STATION]) };
}

describe('C5 : magasin des contenus de l’espace (FilesPort)', () => {
  it('stage : rangé par empreinte, lecture seule, même référence la seconde fois ; absent, trop gros, nom non portable', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'Compte rendu.docx');
    writeFileSync(file, 'contenu du fichier');
    const ref = await store.stage(file);
    expect(ref).toEqual({ sha256: sha('contenu du fichier'), size: 18, fileName: 'Compte rendu.docx' });
    const stored = join(ws, 'files', '.contents', nomChiffre(ref.sha256));
    // Chiffré (D-500) : ni le texte ni l'empreinte ne s'y lisent ; le magasin, lui, rend le contenu.
    expect(readFileSync(stored, 'latin1')).not.toMatch(new RegExp(`contenu du fichier|${ref.sha256}`));
    expect(lire(store, ref)).toBe('contenu du fichier');
    expect(statSync(stored).mode & 0o222).toBe(0);
    // Second dépôt : même référence ; le rangé est remplacé par la copie vérifiée (MC48-K-6), contenu identique.
    expect(await store.stage(file)).toEqual(ref);
    expect(lire(store, ref)).toBe('contenu du fichier');
    expect(readdirSync(join(ws, 'files', '.contents'))).toEqual([nomChiffre(ref.sha256)]);
    expect(store.has(ref)).toBe(true);
    expect(store.has({ ...ref, size: 17 })).toBe(false);
    expect(store.find(ref.sha256)).toEqual({ size: 18, mtime: statSync(stored).mtime });
    expect(store.find(sha('jamais'))).toBeNull();
    expect(() => lire(store, { sha256: sha('jamais') })).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));

    await expect(store.stage(join(src, 'absent.txt'))).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Fichier introuvable : "absent.txt".' });
    await expect(store.stage(src)).rejects.toMatchObject({ code: 'VALIDATION' });
    const big = join(src, 'gros.bin');
    writeFileSync(big, Buffer.alloc(1000, 1));
    await expect(store.stage(big, { maxBytes: 999 })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Fichier trop volumineux (1000 octets, 999 au plus) : rien n’est copié.' });
    expect(readdirSync(join(ws, 'files', '.contents'))).toEqual([nomChiffre(ref.sha256)]);
    // Nom affiché portable (fichier du poste au nom non portable sous Windows) : jamais un segment de chemin.
    const odd = join(src, 'con');
    writeFileSync(odd, 'x');
    expect((await store.stage(odd)).fileName).toBe('con_');
  });

  it('référence invalide refusée avant tout accès au disque', () => {
    const { store } = setup();
    expect(() => store.has({ sha256: '../../etc/passwd', size: 1, fileName: 'x' })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => lire(store, { sha256: 'A'.repeat(64) })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => store.has({ sha256: 'a'.repeat(64), size: 1, fileName: 'a/b' })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
  });

  it('materialize : copie vérifiée, lecture seule, remplacement ; contenu altéré : rien d’écrit ; aucun temporaire laissé', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'plan.pdf');
    writeFileSync(file, 'version 1');
    const ref = await store.stage(file);
    await store.materialize(ref, 'files/documents/Projet A/plan.pdf', { readOnly: true });
    const out = join(ws, 'files', 'documents', 'Projet A', 'plan.pdf');
    expect(texteDe(out)).toBe('version 1');
    expect(statSync(out).mode & 0o222).toBe(0);
    writeFileSync(file, 'version 2');
    const ref2 = await store.stage(file);
    await store.materialize(ref2, 'files/documents/Projet A/plan.pdf');
    expect(texteDe(out)).toBe('version 2');
    expect(statSync(out).mode & 0o200).not.toBe(0);
    expect(readdirSync(join(ws, 'files', 'documents', 'Projet A'))).toEqual(['plan.pdf']);

    // Contenu altéré dans le magasin (même taille) : refus, fichier en place inchangé.
    alterer(join(ws, 'files', '.contents', nomChiffre(ref.sha256)));
    await expect(store.materialize(ref, 'files/documents/Projet A/plan.pdf')).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: 'Ce contenu est abîmé dans l’Espace de travail : il n’est pas rendu.' });
    expect(texteDe(out)).toBe('version 2');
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
    const store = magasin(ws);
    expect(existsSync(join(dir, '.pos-tmp-0123'))).toBe(true);
    const file = join(src, 'garde.txt');
    writeFileSync(file, 'contenu réel');
    const ref = await store.stage(file);
    expect(store.cleanTemporaries()).toBe(2);
    expect(readdirSync(dir)).toEqual([nomChiffre(ref.sha256)]);
    expect(store.has(ref)).toBe(true);
    // Constructeur sur un `.contents` qui est un fichier : aucune erreur à la construction (MC48-K-8).
    const other = join(env.root, 'autre');
    mkdirSync(join(other, 'files'), { recursive: true });
    writeFileSync(join(other, 'files', '.contents'), 'x');
    expect(() => magasin(other)).not.toThrow();
    await expect(magasin(other).stage(file)).rejects.toMatchObject({ code: 'VALIDATION' });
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
    alterer(join(ws, 'files', '.contents', nomChiffre(ref.sha256)));
    expect(store.has(ref)).toBe(true);
    expect(() => lire(store, ref)).toThrow(expect.objectContaining({ code: 'WORKSPACE_INVALID' }));
    await store.stage(f);
    expect(lire(store, ref)).toBe('texte d’origine');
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
    expectMode(secret, 0o600);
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
    await expect(pending).rejects.toMatchObject({ code: 'VALIDATION', message: 'Dossier de destination remplacé ou déplacé : refusé.' });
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
    expectMode(privateFile, 0o600);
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
    await expect(magasin(ws2).stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/lien/) });
    expect(readdirSync(outside).sort()).toEqual(['cle-privee']);
  });

  it('MC48-K-8 : erreurs du système de fichiers rendues au contrat, jamais brutes', () => {
    env = testEnv();
    const err = (code: string) => Object.assign(new Error(`${code}: brut /chemin/absolu`), { code });
    for (const c of ['EEXIST', 'ENOTDIR', 'EISDIR']) expect(fsError(err(c), 'Écriture')).toMatchObject({ code: 'VALIDATION', message: 'Écriture : un fichier ou un dossier occupe déjà ce chemin.' });
    expect(fsError(err('ENOENT'), 'Écriture')).toMatchObject({ code: 'NOT_FOUND' });
    expect(fsError(err('EIO'), 'Écriture')).toMatchObject({ code: 'INTERNAL', message: 'Écriture : erreur du système de fichiers (EIO).' });
    // MC53-L-4 : refus du système expliqué, sans code brut.
    expect(fsError(err('EACCES'), 'Lecture')).toMatchObject({ code: 'VALIDATION', message: 'Lecture : accès refusé par le système (droits d’un dossier du chemin).' });
    // MC54-L-5 : `EPERM`/`EBUSY` (fichier ouvert ailleurs, sous Windows) et `EROFS` expliqués.
    for (const c of ['EPERM', 'EBUSY']) expect(fsError(err(c), 'Dépôt')).toMatchObject({ code: 'VALIDATION', message: 'Dépôt : opération refusée par le système (fichier ou dossier peut-être ouvert par un autre programme, ou droits insuffisants).' });
    expect(fsError(err('EROFS'), 'Dépôt')).toMatchObject({ code: 'VALIDATION', message: 'Dépôt : système de fichiers en lecture seule.' });
    expect(fsError(err('ENAMETOOLONG'), 'Lecture')).toMatchObject({ code: 'VALIDATION', message: 'Lecture : nom ou chemin trop long pour le système.' });
  });

  it('MC49-K-1 : temporaire remplacé par un lien pendant la copie : refus, mode et contenu du fichier extérieur intacts', async () => {
    const { ws, src, store } = setup();
    const outside = join(env.root, 'dehors');
    mkdirSync(outside);
    const big = join(src, 'gros.bin');
    writeFileSync(big, Buffer.alloc(16 * 1024 * 1024, 3));
    const dir = join(ws, 'files', '.contents');
    const swapTemp = async (pending: Promise<unknown>, victim: string) => {
      let swapped = false;
      let done = false;
      const watched = pending.finally(() => {
        done = true;
      });
      while (!done && !swapped) {
        const tmp = existsSync(dir) ? readdirSync(dir).find((n) => n.startsWith('.pos-tmp-')) : undefined;
        if (tmp) {
          rmSync(join(dir, tmp));
          symlinkSync(victim, join(dir, tmp));
          swapped = true;
        }
        await new Promise((r) => setImmediate(r));
      }
      return { swapped, result: watched };
    };
    // Dépôt.
    const victimA = join(outside, 'cle-a');
    writeFileSync(victimA, 'privé A', { mode: 0o600 });
    const a = await swapTemp(store.stage(big), victimA);
    expect(a.swapped).toBe(true);
    await expect(a.result).rejects.toMatchObject({ code: 'VALIDATION', message: 'Fichier temporaire du magasin remplacé pendant la copie : refusé.' });
    expectMode(victimA, 0o600);
    expect(readFileSync(victimA, 'utf8')).toBe('privé A');
    // Écriture dans `files/`.
    const ref = await store.stage(big);
    const victimB = join(outside, 'cle-b');
    writeFileSync(victimB, 'privé B', { mode: 0o600 });
    const b = await swapTemp(store.materialize(ref, 'files/sortie.bin', { readOnly: true }), victimB);
    expect(b.swapped).toBe(true);
    await expect(b.result).rejects.toMatchObject({ code: 'VALIDATION', message: 'Fichier temporaire du magasin remplacé pendant la copie : refusé.' });
    expectMode(victimB, 0o600);
    expect(readFileSync(victimB, 'utf8')).toBe('privé B');
    expect(existsSync(join(ws, 'files', 'sortie.bin'))).toBe(false);
    expect(readdirSync(dir).filter((n) => n.startsWith('.pos-tmp-'))).toEqual([]);
  });

  it('MC49-K-2, MC50-K-2 : `files/` ou un parent inscriptible par tous (sans bit collant) : refus ; groupe admis (autre compte : test « (root) »)', async () => {
    if (process.platform === 'win32') return;
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    chmodSync(ws, 0o777);
    // Message : le dossier en cause, chemin entier ou sa fin, jamais coupé au milieu (MC50-K-2).
    await expect(store.materialize(ref, 'files/a.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: `Dossier ${JSON.stringify(ws).length > 122 ? '…' : ''}${JSON.stringify(ws).length > 122 ? JSON.stringify([...ws].slice(-119).join('')) : JSON.stringify(ws)} inscriptible par tous les comptes : écriture refusée (un autre compte pourrait la détourner).` });
    await expect(store.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/inscriptible par tous les comptes/) });
    chmodSync(ws, 0o1777);
    await store.materialize(ref, 'files/a.txt');
    chmodSync(ws, 0o755);
    // MC50-K-2 : écriture par le groupe admise (umask 002, groupe privé, dossier de groupe 2775).
    chmodSync(join(ws, 'files'), 0o2775);
    await store.materialize(ref, 'files/b.txt');
    chmodSync(join(ws, 'files'), 0o777);
    await expect(store.materialize(ref, 'files/b2.txt')).rejects.toMatchObject({ code: 'VALIDATION' });
    chmodSync(join(ws, 'files'), 0o755);
    await store.materialize(ref, 'files/d.txt');
    expect(readFileSync(join(ws, 'files', 'd.txt'), 'utf8')).toBe('a');
  });

  it('MC49-C-1, C-5, C-10, K-3, K-7 : alias des dossiers propres au poste et du magasin, nom court, octets, `files` fichier, message échappé', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    for (const p of ['files/recordingſ/x', 'files/ｒｅｃｏｒｄｉｎｇｓ/x', 'files/recordıngs/x', 'files/recordings\ufe0f/x', 'files/.contentſ/x', 'files/RECORD~1/x']) {
      await expect(store.materialize(ref, p), p).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    await expect(store.materialize(ref, 'files/CONTEN~1/x')).rejects.toMatchObject({ code: 'VALIDATION', message: 'Nom court de Windows (forme 8.3, `~N`) refusé au premier niveau de files/.' });
    // C-10 : 128 caractères de deux octets (256 octets) : refusé, jamais `ENAMETOOLONG`.
    await expect(store.materialize(ref, `files/${'é'.repeat(128)}`)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Segment de chemin non portable/) });
    // K-7 : caractère de sens d'écriture échappé dans le message.
    const refused = store.materialize(ref, 'files/a\u202eb.txt');
    await expect(refused).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(refused).rejects.toMatchObject({ message: expect.stringContaining('\\u202e') });
    expect(readdirSync(join(ws, 'files')).sort()).toEqual(['.contents']);
    // K-3 : `files` qui est un fichier : jamais une erreur Node brute.
    const ws2 = join(env.root, 'espace-fichier');
    mkdirSync(ws2);
    writeFileSync(join(ws2, 'files'), 'x');
    const s2 = magasin(ws2);
    // MC50-BR-1 : chaque opération, lectures comprises, refuse un magasin qui n'est pas un vrai dossier.
    expect(() => s2.has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => lire(s2, ref)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    await expect(s2.materialize(ref, 'files/a.txt')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(s2.stage(file)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('MC49-K-5 : `files/` lien, nettoyage d’un magasin lien, lien rangé à l’empreinte, contrôle d’après le renommage', async () => {
    const { ws, src, store } = setup();
    const outside = join(env.root, 'dehors');
    mkdirSync(outside);
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    // Lien rangé à l'empreinte : absent pour `has`, refusé au dépôt, rien d'écrit dans la cible du lien.
    const other = join(src, 'b.txt');
    writeFileSync(other, 'b');
    const shaB = createHash('sha256').update('b').digest('hex');
    symlinkSync(join(outside, 'cible-b'), join(ws, 'files', '.contents', nomChiffre(shaB)));
    expect(store.has({ sha256: shaB, size: 1, fileName: 'b.txt' })).toBe(false);
    // MC50-K-3 : le lien rangé est **remplacé** par le dépôt (jamais suivi) : contenu rangé, rien d'écrit dans sa cible.
    const refB = await store.stage(other);
    expect(lstatSync(join(ws, 'files', '.contents', nomChiffre(shaB))).isFile()).toBe(true);
    expect(store.has(refB)).toBe(true);
    expect(readdirSync(outside)).toEqual([]);
    // Contrôle d'après le renommage : parent remplacé par un lien juste après le renommage → fichier retiré, refus.
    mkdirSync(join(ws, 'files', 'd'));
    const real = fs.renameSync.bind(fs);
    const hook = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      real(from, to);
      if (String(to).endsWith(join('d', 'apres.txt'))) {
        renameSync(join(ws, 'files', 'd'), join(outside, 'd-deplace'));
        symlinkSync(join(outside, 'd-deplace'), join(ws, 'files', 'd'), 'dir');
      }
    });
    try {
      await expect(store.materialize(ref, 'files/d/apres.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: 'Dossier de destination remplacé ou déplacé pendant l’écriture : fichier retiré, refusé.' });
    } finally {
      hook.mockRestore();
    }
    expect(readdirSync(join(outside, 'd-deplace'))).toEqual([]);
    // `files/` lien : `materialize` refusé ; magasin lien : nettoyage refusé.
    // Contenu bien rangé, puis `files/` déplacé dehors et remplacé par un lien : le contenu est lisible par le lien, mais
    // l'écriture est refusée et rien n'est écrit dehors.
    const ws2 = join(env.root, 'espace-lien');
    mkdirSync(join(ws2, 'files'), { recursive: true });
    const s2 = magasin(ws2);
    await s2.stage(file);
    renameSync(join(ws2, 'files'), join(outside, 'files-dehors'));
    symlinkSync(join(outside, 'files-dehors'), join(ws2, 'files'), 'dir');
    // MC50-BR-1 : lectures refusées aussi (jamais un chemin rendu hors de l'espace).
    expect(() => s2.has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/lien/) }));
    expect(() => lire(s2, ref)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    await expect(s2.materialize(ref, 'files/a.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/lien/) });
    expect(readdirSync(join(outside, 'files-dehors'))).toEqual(['.contents']);
    const ws3 = join(env.root, 'espace-magasin-lien');
    mkdirSync(join(ws3, 'files'), { recursive: true });
    mkdirSync(join(outside, 'magasin'));
    writeFileSync(join(outside, 'magasin', '.pos-tmp-x'), 'à garder');
    symlinkSync(join(outside, 'magasin'), join(ws3, 'files', '.contents'), 'dir');
    expect(() => magasin(ws3).cleanTemporaries()).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(existsSync(join(outside, 'magasin', '.pos-tmp-x'))).toBe(true);
  });

  it('MC50-K-1, K-2 : sous-dossiers traversés ou créés et magasin contrôlés ; parent par un lien admis ; umask 000 sans dossier 777', async () => {
    if (process.platform === 'win32') return;
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    // Sous-dossier traversé inscriptible par tous : refus, rien d'écrit.
    mkdirSync(join(ws, 'files', 'partage'), { mode: 0o755 });
    chmodSync(join(ws, 'files', 'partage'), 0o777);
    await expect(store.materialize(ref, 'files/partage/sous/a.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/partage" inscriptible par tous les comptes/) });
    expect(readdirSync(join(ws, 'files', 'partage'))).toEqual([]);
    chmodSync(join(ws, 'files', 'partage'), 0o755);
    // Magasin inscriptible par tous : dépôt et écriture refusés.
    chmodSync(join(ws, 'files', '.contents'), 0o777);
    await expect(store.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/\.contents" inscriptible par tous les comptes/) });
    await expect(store.materialize(ref, 'files/b.txt')).rejects.toMatchObject({ code: 'VALIDATION' });
    chmodSync(join(ws, 'files', '.contents'), 0o700);
    // umask 000 : dossiers créés en 755, magasin en 700, jamais 777.
    const ws2 = join(env.root, 'espace-umask');
    mkdirSync(ws2, { mode: 0o755 });
    const previous = process.umask(0);
    try {
      await store.materialize(ref, 'files/u0/v0/a.txt');
      await magasin(ws2).stage(file);
      expectMode(join(ws2, 'files'), 0o755);
      expectMode(join(ws2, 'files', '.contents'), 0o700);
    } finally {
      process.umask(previous);
    }
    expectMode(join(ws, 'files', 'u0'), 0o755);
    expectMode(join(ws, 'files', 'u0', 'v0'), 0o755);
    // Espace ouvert par un chemin dont un parent est un lien (macOS `/tmp`, Fedora Atomic `/home`) : admis.
    const via = join(env.root, 'par-lien');
    symlinkSync(env.root, via, 'dir');
    const store2 = magasin(join(via, 'espace'));
    await store2.materialize(ref, 'files/par-lien.txt');
    expect(readFileSync(join(ws, 'files', 'par-lien.txt'), 'utf8')).toBe('a');
  });

  it('MC50-K-3, K-4 : temporaire remplacé par un lien dur ; lien posé à la cible après le renommage ; homonyme jamais retiré ; dépôt sous `files/` lien', async () => {
    const { ws, src, store } = setup();
    const outside = join(env.root, 'dehors');
    mkdirSync(outside);
    const big = join(src, 'gros.bin');
    writeFileSync(big, Buffer.alloc(16 * 1024 * 1024, 5));
    const dir = join(ws, 'files', '.contents');
    // K-4 : temporaire remplacé par un **lien dur** vers un fichier privé pendant la copie : refus (`dev`/`ino`).
    const victim = join(outside, 'cle');
    writeFileSync(victim, 'privé', { mode: 0o600 });
    let swapped = false;
    let done = false;
    const pending = store.stage(big).finally(() => {
      done = true;
    });
    while (!done && !swapped) {
      const tmp = existsSync(dir) ? readdirSync(dir).find((n) => n.startsWith('.pos-tmp-')) : undefined;
      if (tmp) {
        rmSync(join(dir, tmp));
        linkSync(victim, join(dir, tmp));
        swapped = true;
      }
      await new Promise((r) => setImmediate(r));
    }
    expect(swapped).toBe(true);
    await expect(pending).rejects.toMatchObject({ code: 'VALIDATION', message: 'Fichier temporaire du magasin remplacé pendant la copie : refusé.' });
    expectMode(victim, 0o600);
    expect(readFileSync(victim, 'utf8')).toBe('privé');
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    // K-3 : lien posé à la cible juste après le renommage (crochet) : lien retiré (jamais sa cible), refus.
    const real = fs.renameSync.bind(fs);
    let hook = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      real(from, to);
      if (String(to).endsWith('cible.txt')) {
        rmSync(String(to));
        symlinkSync(victim, String(to));
      }
    });
    try {
      await expect(store.materialize(ref, 'files/cible.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: 'Fichier remplacé au moment du renommage : refusé.' });
    } finally {
      hook.mockRestore();
    }
    expect(existsSync(join(ws, 'files', 'cible.txt'))).toBe(false);
    expect(readFileSync(victim, 'utf8')).toBe('privé');
    // Même chose au dépôt : le magasin n'est pas bloqué, un nouveau dépôt range le contenu.
    hook = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      real(from, to);
      if (String(to).endsWith(nomChiffre(ref.sha256))) {
        rmSync(String(to));
        symlinkSync(victim, String(to));
      }
    });
    try {
      await expect(store.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Fichier remplacé au moment du renommage : refusé.' });
    } finally {
      hook.mockRestore();
    }
    expect(store.has(ref)).toBe(false);
    await store.stage(file);
    expect(store.has(ref)).toBe(true);
    // K-4 : homonyme dehors jamais retiré : parent déplacé dehors après le renommage, notre fichier remplacé par un autre.
    mkdirSync(join(ws, 'files', 'd'));
    hook = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      real(from, to);
      if (String(to).endsWith(join('d', 'homonyme.txt'))) {
        renameSync(join(ws, 'files', 'd'), join(outside, 'd-deplace'));
        // Notre fichier gardé sous un autre nom (son numéro d'inode n'est pas réemployé), homonyme posé à sa place.
        renameSync(join(outside, 'd-deplace', 'homonyme.txt'), join(outside, 'd-deplace', 'le-notre.txt'));
        writeFileSync(join(outside, 'd-deplace', 'homonyme.txt'), 'à garder');
        symlinkSync(join(outside, 'd-deplace'), join(ws, 'files', 'd'), 'dir');
      }
    });
    try {
      await expect(store.materialize(ref, 'files/d/homonyme.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/pendant l’écriture/) });
    } finally {
      hook.mockRestore();
    }
    expect(readFileSync(join(outside, 'd-deplace', 'homonyme.txt'), 'utf8')).toBe('à garder');
    // K-4 : dépôt sous un `files/` lien sans magasin préalable : refus, rien de créé dehors.
    const ws3 = join(env.root, 'espace-3');
    mkdirSync(ws3);
    mkdirSync(join(outside, 'files-3'));
    symlinkSync(join(outside, 'files-3'), join(ws3, 'files'), 'dir');
    await expect(magasin(ws3).stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/lien/) });
    expect(readdirSync(join(outside, 'files-3'))).toEqual([]);
  });

  it('MC50-K-5, K-6, C-3, CO-3 : message échappé et tronqué ; modes ; FIFO non bloquante ; segment de 255 octets ; noms affichés', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a', { mode: 0o600 });
    const ref = await store.stage(file);
    // K-6 : rangé en 400 ; sortie en 644, ou 444 en lecture seule.
    expectMode(join(ws, 'files', '.contents', nomChiffre(ref.sha256)), 0o400);
    await store.materialize(ref, 'files/sortie.txt');
    expectMode(join(ws, 'files', 'sortie.txt'), 0o644);
    await store.materialize(ref, 'files/sortie-ls.txt', { readOnly: true });
    expectMode(join(ws, 'files', 'sortie-ls.txt'), 0o444);
    // K-6 : source FIFO : refusée sans bloquer.
    if (process.platform !== 'win32') {
      const fifo = join(src, 'tube');
      try {
        execFileSync('mkfifo', [fifo]);
      } catch {
        /* mkfifo absent : cas sauté */
      }
      if (existsSync(fifo)) {
        // Écrivain tardif (2 s) : une ouverture bloquante attendrait jusque-là ; la nôtre rend la main aussitôt.
        const writer = spawn('sh', ['-c', `sleep 2; echo x > '${fifo}'`], { stdio: 'ignore' });
        const t0 = Date.now();
        await expect(store.stage(fifo)).rejects.toMatchObject({ code: 'VALIDATION', message: '"tube" n’est pas un fichier.' });
        expect(Date.now() - t0).toBeLessThan(1000);
        writer.kill();
      }
    }
    // K-5 : ignorables échappés (U+00AD, U+2060, U+E0041) ; troncature avant l'échappement (jamais un échappement coupé).
    const refused = store.materialize(ref, 'files/a\u00adb\u2060c\u{e0041}d.txt');
    await expect(refused).rejects.toMatchObject({ message: expect.stringContaining('\\u00ad') });
    await expect(refused).rejects.toMatchObject({ message: expect.stringContaining('\\u2060') });
    await expect(refused).rejects.toMatchObject({ message: expect.stringContaining('\\u{e0041}') });
    const long = `files/${'\u200b'.repeat(70)}x`;
    const msg = await store.materialize(ref, long).then(() => '', (e: { message: string }) => e.message);
    expect(msg).toMatch(/^Segment de chemin non portable : "(\\u200b){60}"…\.$/);
    // C-3 : segment de 255 octets UTF-8 admis et écrit.
    const seg255 = `${'é'.repeat(127)}a`;
    expect(Buffer.byteLength(seg255)).toBe(255);
    await store.materialize(ref, `files/${seg255}`);
    expect(readFileSync(join(ws, 'files', seg255), 'utf8')).toBe('a');
    // CO-3 : noms affichés nettoyés par `withoutInvisibleChars` (jamais `fichier`).
    for (const [n, expected] of [['rapport\ufe0f.txt', 'rapport.txt'], ['coo\u00adpération.pdf', 'coopération.pdf']] as const) {
      const f = join(src, n);
      writeFileSync(f, n);
      expect((await store.stage(f)).fileName).toBe(expected);
    }
  });

  it('MC51-K-3 (M1, M2, M3, M6), K-4 : lien posé dans un dossier 777 ; chemin réel par un dossier 777 ; lectures et nettoyage contrôlés ; rien de créé avant le contrôle', async () => {
    if (process.platform === 'win32') return;
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    // M1 : espace désigné par un lien posé dans un dossier inscriptible par tous (sans bit collant) : refus.
    const open777 = join(env.root, 'ouvert');
    mkdirSync(open777);
    chmodSync(open777, 0o777);
    symlinkSync(ws, join(open777, 'espace'), 'dir');
    const viaOpen = magasin(join(open777, 'espace'));
    await expect(viaOpen.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/ouvert" inscriptible par tous les comptes/) });
    // M2 : chemin donné sûr, chemin réel sous un dossier inscriptible par tous : refus.
    const realUnder = join(open777, 'reel');
    mkdirSync(join(realUnder, 'files'), { recursive: true, mode: 0o755 });
    chmodSync(realUnder, 0o755);
    const safe = join(env.root, 'sur');
    mkdirSync(safe, { mode: 0o755 });
    symlinkSync(realUnder, join(safe, 'espace'), 'dir');
    await expect(magasin(join(safe, 'espace')).stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/ouvert" inscriptible par tous les comptes/) });
    // K-4 : espace 777 sans `files/` : refus **avant** toute création.
    const bare = join(env.root, 'nu');
    mkdirSync(bare);
    chmodSync(bare, 0o777);
    await expect(magasin(bare).stage(file)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readdirSync(bare)).toEqual([]);
    // M3, K-2 : `has` et la lecture contrôlent magasin et dossiers sûrs ; M6 : `cleanTemporaries` aussi.
    chmodSync(join(ws, 'files', '.contents'), 0o777);
    expect(() => store.has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/inscriptible par tous les comptes/) }));
    expect(() => lire(store, ref)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => store.cleanTemporaries()).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    chmodSync(join(ws, 'files', '.contents'), 0o700);
    expect(store.has(ref)).toBe(true);
  });

  it('MC51-K-6 : magasin remplacé pendant le dépôt', async () => {
    const { ws, src, store } = setup();
    const outside = join(env.root, 'dehors');
    mkdirSync(outside, { mode: 0o755 });
    // K-6 : magasin remplacé par un lien pendant la copie : refus, rien d'arrivé dehors.
    const big = join(src, 'gros.bin');
    writeFileSync(big, Buffer.alloc(16 * 1024 * 1024, 9));
    await store.stage(big);
    const dir = join(ws, 'files', '.contents');
    let swapped = false;
    let done = false;
    const other = join(src, 'autre.bin');
    writeFileSync(other, Buffer.alloc(16 * 1024 * 1024, 8));
    const pending = store.stage(other).finally(() => {
      done = true;
    });
    let outcome: 'swapped' | 'refused-by-system' | null = null;
    while (!done && !swapped) {
      if (readdirSync(dir).some((n) => n.startsWith('.pos-tmp-'))) {
        outcome = await trySwap(pending, dir, join(outside, 'magasin'), () => symlinkSync(join(outside, 'magasin'), dir, 'dir'));
        swapped = true;
      }
      await new Promise((r) => setImmediate(r));
    }
    expect(swapped).toBe(true);
    if (outcome === 'swapped') {
      await expect(pending).rejects.toMatchObject({ code: 'VALIDATION', message: 'Magasin des contenus remplacé pendant le dépôt : refusé.' });
      expect(readdirSync(join(outside, 'magasin')).filter((n) => !n.startsWith('.pos-tmp-')).length).toBe(1);
    } else {
      // Windows : renommage refusé par le système ; copie intacte, rien d'écrit dehors.
      const ref = await pending;
      expect(ref.sha256).toBe(sha(Buffer.alloc(16 * 1024 * 1024, 8)));
      expect(store.has(ref)).toBe(true);
      expect(readdirSync(outside)).toEqual([]);
    }
  });

  // MC52-K-2 : socket créé par un processus enfant sous un chemin **relatif** (`cwd`) : un `TMPDIR` long (au-delà de 107
  // octets, limite des chemins de socket) ne fait plus échouer l'essai.
  it.skipIf(process.platform === 'win32')('MC51-K-8, MC52-K-2 : socket : « n’est pas un fichier », quel que soit la longueur de TMPDIR', async () => {
    const { src, store } = setup();
    const child = spawn(process.execPath, ['-e', "require('node:net').createServer().listen('prise', () => process.stdout.write('ok'))"], { cwd: src, stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      await new Promise<void>((res, rej) => {
        child.stdout!.once('data', () => res());
        child.once('exit', (c) => rej(new Error(`serveur de socket arrêté (${c})`)));
      });
      expect(lstatSync(join(src, 'prise')).isSocket()).toBe(true);
      await expect(store.stage(join(src, 'prise'))).rejects.toMatchObject({ code: 'VALIDATION', message: '"prise" n’est pas un fichier.' });
    } finally {
      child.kill();
    }
  });

  it('MC51-C-1 : déclaration en majuscules et forme décomposée', async () => {
    const { src } = setup();
    // C-1 : déclaration en majuscules et forme décomposée : le magasin refuse le dossier en minuscules composées.
    const nfd = magasin(join(env.root, 'espace-nfd'), [{ id: 'nfd', migrations: [], replication: { stationFileDirs: ['ENREGISTRE\u0301S'] } }]);
    mkdirSync(join(env.root, 'espace-nfd', 'files'), { recursive: true, mode: 0o755 });
    const small = join(src, 'petit.txt');
    writeFileSync(small, 'p');
    const ref = await nfd.stage(small);
    await expect(nfd.materialize(ref, 'files/enregistrés/x.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/dossier propre au poste/) });
  });

  // MC52-C-3 : cas « autre compte » marqués **sautés** hors root, jamais réussis sans contrôle (MC49-K-2, MC50-K-1, MC51-K-1).
  const asRoot = process.platform !== 'win32' && process.getuid?.() === 0;

  it.skipIf(!asRoot)('MC49-K-2, MC50-K-1 (root) : `files/` ou un sous-dossier traversé d’un autre compte : refus', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    chownSync(join(ws, 'files'), 4321, 4321);
    await expect(store.materialize(ref, 'files/c.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/files" d’un autre compte : écriture refusée/) });
    chownSync(join(ws, 'files'), 0, 0);
    mkdirSync(join(ws, 'files', 'partage'), { mode: 0o755 });
    chownSync(join(ws, 'files', 'partage'), 4321, 4321);
    await expect(store.materialize(ref, 'files/partage/c.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/partage" d’un autre compte/) });
    expect(readdirSync(join(ws, 'files', 'partage'))).toEqual([]);
  });

  it.skipIf(!asRoot)('MC51-K-1, MC52-K-1, K-5 (root) : lien d’un autre compte, dans le chemin donné ou caché derrière un lien (cible absolue, relative, chaîne) : refus', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    const sticky = join(env.root, 'collant');
    mkdirSync(sticky);
    chmodSync(sticky, 0o1777);
    const other = join(sticky, 'autre');
    symlinkSync(ws, other, 'dir');
    lchownSync(other, 4321, 4321);
    // MC51-K-1 : lien du chemin donné.
    const direct = magasin(other);
    await expect(direct.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Lien .*autre" d’un autre compte dans le chemin de l’Espace de travail : écriture refusée/) });
    // MC52-K-5 : une lecture refusée dit « accès refusé ».
    expect(() => direct.has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/autre" d’un autre compte dans le chemin de l’Espace de travail : accès refusé/) }));
    // MC52-K-1 : lien de l'utilisateur (ici root) vers le lien de l'autre compte : cible absolue, relative, chaîne.
    const mine = join(env.root, 'mes-liens');
    mkdirSync(mine);
    symlinkSync(other, join(mine, 'absolu'), 'dir');
    symlinkSync(join('..', 'collant', 'autre'), join(mine, 'relatif'), 'dir');
    symlinkSync('relatif', join(mine, 'chaine'), 'dir');
    for (const n of ['absolu', 'relatif', 'chaine']) {
      const hidden = magasin(join(mine, n));
      await expect(hidden.stage(file), n).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Lien .*collant\/autre" d’un autre compte dans le chemin de l’Espace de travail : écriture refusée/) });
      expect(() => hidden.has(ref), n).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/accès refusé/) }));
      expect(() => lire(hidden, ref), n).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
      await expect(hidden.materialize(ref, 'files/x.txt'), n).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(existsSync(join(ws, 'files', 'x.txt'))).toBe(false);
    // Le même lien rendu à root : admis par chacun des chemins.
    lchownSync(other, 0, 0);
    expect((await direct.stage(file)).sha256).toBe(ref.sha256);
    for (const n of ['absolu', 'relatif', 'chaine']) expect(magasin(join(mine, n)).has(ref), n).toBe(true);
    // MC53-K-1 : « `..` » physique après un lien caché : `remonte` → `detour/../espace`, `detour` → `collant/haut/source`,
    // `haut` (lien de l'autre compte) → la racine de l'essai : `..` se résout sur le chemin réel, à travers son lien.
    const up = join(sticky, 'haut');
    symlinkSync(env.root, up, 'dir');
    lchownSync(up, 4321, 4321);
    symlinkSync(join(up, 'source'), join(mine, 'detour'), 'dir');
    symlinkSync('detour/../espace', join(mine, 'remonte'), 'dir');
    const climb = magasin(join(mine, 'remonte'));
    await expect(climb.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Lien .*collant\/haut" d’un autre compte/) });
    expect(() => climb.has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/collant\/haut" d’un autre compte/) }));
    expect(() => lire(climb, ref)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    await expect(climb.materialize(ref, 'files/haut.txt')).rejects.toMatchObject({ code: 'VALIDATION' });
    lchownSync(up, 0, 0);
    expect(climb.has(ref)).toBe(true);
  });

  it.skipIf(!asRoot)('MC52-K-4 (M1, root) : liens de root admis, cible relative ou absolue, pour un utilisateur ordinaire (getuid simulé)', async () => {
    const { ws, src } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const links = join(env.root, 'liens-root');
    mkdirSync(links);
    symlinkSync(ws, join(links, 'absolu'), 'dir');
    symlinkSync(join('..', 'espace'), join(links, 'relatif'), 'dir');
    const uid = vi.spyOn(process, 'getuid').mockReturnValue(4321);
    try {
      for (const n of ['absolu', 'relatif']) {
        const s = magasin(join(links, n));
        const ref = await s.stage(file);
        expect(s.has(ref), n).toBe(true);
        await s.materialize(ref, `files/${n}.txt`);
      }
    } finally {
      uid.mockRestore();
    }
    expect(readFileSync(join(ws, 'files', 'relatif.txt'), 'utf8')).toBe('a');
  });

  it.skipIf(process.platform === 'win32')('MC52-K-3 : espace désigné par un lien sans cible : absent, jamais un ENOENT brut', async () => {
    const { src } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const dangling = join(env.root, 'espace-perdu');
    symlinkSync(join(env.root, 'absent'), dangling, 'dir');
    const s = magasin(dangling);
    const ref = { sha256: sha('a'), size: 1, fileName: 'a.txt' };
    expect(s.has(ref)).toBe(false);
    // MC53-L-4 : c'est l'espace entier qui manque, pas un contenu.
    expect(() => lire(s, ref)).toThrow(expect.objectContaining({ code: 'NOT_FOUND', message: 'Dossier de l’Espace de travail introuvable (déplacé, retiré, ou lien sans cible) : rien n’est lu ni écrit.' }));
    await expect(s.materialize(ref, 'files/a.txt')).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Dossier de l’Espace de travail introuvable (déplacé, retiré, ou lien sans cible) : rien n’est lu ni écrit.' });
    await expect(s.stage(file)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Dossier de l’Espace de travail introuvable (déplacé, retiré, ou lien sans cible) : rien n’est lu ni écrit.' });
    expect(s.cleanTemporaries()).toBe(0);
    expect(existsSync(join(env.root, 'absent'))).toBe(false);
    // `files/` lien sans cible : refusé comme lien.
    const ws2 = join(env.root, 'espace-files-perdu');
    mkdirSync(ws2);
    symlinkSync(join(env.root, 'absent'), join(ws2, 'files'), 'dir');
    expect(() => magasin(ws2).has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    // Boucle de liens : refus borné, jamais une boucle sans fin.
    const loop = join(env.root, 'boucle');
    symlinkSync('boucle', loop, 'dir');
    await expect(magasin(loop).stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Chemin de l’Espace de travail : plus de 40 liens enchaînés, refusé.' });
    expect(() => magasin(loop).has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    // MC53-K-6 : le nettoyage aussi (`VALIDATION`, jamais `INTERNAL (ELOOP)`).
    expect(() => magasin(loop).cleanTemporaries()).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/plus de 40 liens/) }));
  });

  it.skipIf(process.platform === 'win32')('MC52-K-5, C-1 : lecture refusée « accès refusé » ; `files/.contents` lien vers un magasin extérieur : lectures refusées', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    chmodSync(join(ws, 'files', '.contents'), 0o777);
    const msg = (() => {
      try {
        store.has(ref);
        return '';
      } catch (e) {
        return (e as Error).message;
      }
    })();
    expect(msg).toMatch(/\.contents" inscriptible par tous les comptes : accès refusé/);
    expect(msg).not.toMatch(/écriture/);
    // MC53-K-3 : la lecture aussi.
    const pathMsg = (() => {
      try {
        lire(store, ref);
        return '';
      } catch (e) {
        return (e as Error).message;
      }
    })();
    expect(pathMsg).toMatch(/\.contents" inscriptible par tous les comptes : accès refusé/);
    expect(pathMsg).not.toMatch(/écriture/);
    chmodSync(join(ws, 'files', '.contents'), 0o700);
    // C-1 : magasin extérieur qui contient bien le contenu ; jamais lu par le lien.
    const outside = join(env.root, 'dehors');
    mkdirSync(join(outside, 'magasin'), { recursive: true });
    writeFileSync(join(outside, 'magasin', ref.sha256), 'a');
    const ws2 = join(env.root, 'espace-c1');
    mkdirSync(join(ws2, 'files'), { recursive: true });
    symlinkSync(join(outside, 'magasin'), join(ws2, 'files', '.contents'), 'dir');
    const s2 = magasin(ws2);
    expect(() => s2.has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/est un lien/) }));
    expect(() => lire(s2, ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/est un lien/) }));
  });

  it('MC52-K-4 (M4) : magasin remplacé juste après le renommage du dépôt (crochet) : contenu retiré, refus', async () => {
    const { ws, src, store } = setup();
    const outside = join(env.root, 'dehors');
    mkdirSync(outside, { mode: 0o755 });
    writeFileSync(join(src, 'a.txt'), 'a');
    await store.stage(join(src, 'a.txt'));
    const file = join(src, 'm4.txt');
    writeFileSync(file, 'm4');
    const dir = join(ws, 'files', '.contents');
    const real = fs.renameSync.bind(fs);
    const hook = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      real(from, to);
      if (String(to).endsWith(nomChiffre(sha('m4')))) {
        renameSync(dir, join(outside, 'magasin'));
        symlinkSync(join(outside, 'magasin'), dir, 'dir');
      }
    });
    try {
      await expect(store.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Magasin des contenus remplacé pendant le dépôt : contenu retiré, refusé.' });
    } finally {
      hook.mockRestore();
    }
    expect(existsSync(join(outside, 'magasin', nomChiffre(sha('m4'))))).toBe(false);
    expect(existsSync(join(outside, 'magasin', nomChiffre(sha('a'))))).toBe(true);
  });

  it('MC52-K-4 (M5) : parent du magasin (`files/`) remplacé par un lien pendant la copie : chemin réel comparé, refus', async () => {
    const { ws, src, store } = setup();
    const outside = join(env.root, 'dehors');
    mkdirSync(outside, { mode: 0o755 });
    const small = join(src, 'a.txt');
    writeFileSync(small, 'a');
    await store.stage(small);
    const big = join(src, 'gros.bin');
    writeFileSync(big, Buffer.alloc(16 * 1024 * 1024, 7));
    const dir = join(ws, 'files', '.contents');
    let swapped = false;
    let done = false;
    const pending = store.stage(big).finally(() => {
      done = true;
    });
    let outcome: 'swapped' | 'refused-by-system' | null = null;
    while (!done && !swapped) {
      if (readdirSync(dir).some((n) => n.startsWith('.pos-tmp-'))) {
        // Le magasin reste un vrai dossier (pas un lien) ; seul son chemin réel change.
        outcome = await trySwap(pending, join(ws, 'files'), join(outside, 'files-deplace'), () => symlinkSync(join(outside, 'files-deplace'), join(ws, 'files'), 'dir'));
        swapped = true;
      }
      await new Promise((r) => setImmediate(r));
    }
    expect(swapped).toBe(true);
    if (outcome === 'swapped') {
      await expect(pending).rejects.toMatchObject({ code: 'VALIDATION', message: 'Magasin des contenus remplacé pendant le dépôt : refusé.' });
      expect(readdirSync(join(outside, 'files-deplace', '.contents')).filter((n) => !n.startsWith('.pos-tmp-'))).toEqual([nomChiffre(sha('a'))]);
    } else {
      // Windows : renommage refusé par le système ; copie intacte, rien d'écrit dehors.
      const ref = await pending;
      expect(ref.sha256).toBe(sha(Buffer.alloc(16 * 1024 * 1024, 7)));
      expect(store.has(ref)).toBe(true);
      expect(readdirSync(outside)).toEqual([]);
    }
  });

  it.skipIf(process.platform === 'win32')('MC52-K-4 (M8) : `files/` rendu inscriptible par tous juste après sa création (crochet) : second contrôle, refus', async () => {
    const { src } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ws2 = join(env.root, 'espace-m8');
    mkdirSync(ws2, { mode: 0o755 });
    const real = fs.mkdirSync.bind(fs);
    const hook = vi.spyOn(fs, 'mkdirSync').mockImplementation(((path: fs.PathLike, opts?: fs.MakeDirectoryOptions) => {
      const r = real(path, opts);
      if (String(path) === join(fs.realpathSync.native(ws2), 'files')) chmodSync(String(path), 0o777);
      return r;
    }) as typeof fs.mkdirSync);
    try {
      await expect(magasin(ws2).stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/files" inscriptible par tous les comptes : écriture refusée/) });
    } finally {
      hook.mockRestore();
    }
    expect(readdirSync(join(ws2, 'files', '.contents'))).toEqual([]);
  });

  // MC53-L-1 : marche incomplète : jamais de lecture par le chemin donné. Course : le dossier d'un autre compte (uid 4321,
  // contenu substitué) apparaît et disparaît dans un dossier collant, à la place de l'espace absent (bascule menée par un
  // processus root : le dossier de l'essai, privé, n'est pas accessible à l'uid 4321 ; le dossier basculé reste à lui).
  it.skipIf(!asRoot)('MC53-L-1 (root) : espace absent remplacé par le dossier d’un autre compte pendant les lectures : 0 lecture admise', async () => {
    setup();
    const sticky = join(env.root, 'collant');
    mkdirSync(sticky);
    chmodSync(sticky, 0o1777);
    const fake = join(sticky, '.piege');
    const body = 'FAUX-contenu-substitue';
    const ref = { sha256: sha(body), size: body.length, fileName: 'a.txt' };
    mkdirSync(join(fake, 'files', '.contents'), { recursive: true, mode: 0o755 });
    const piege = poserPiege(join(fake, 'files', '.contents'), body);
    for (const p of [fake, join(fake, 'files'), join(fake, 'files', '.contents'), ...piege]) chownSync(p, 4321, 4321);
    const mine = join(env.root, 'mes-liens');
    mkdirSync(mine);
    symlinkSync(join(sticky, 'projet'), join(mine, 'espace'), 'dir');
    const flip = spawn(process.execPath, ['-e', `const fs=require('node:fs');const a=${JSON.stringify(fake)},b=${JSON.stringify(join(sticky, 'projet'))};const end=Date.now()+20000;process.stdout.write('go');while(Date.now()<end){try{fs.renameSync(a,b);fs.renameSync(b,a);}catch{}}`], { stdio: ['ignore', 'pipe', 'ignore'] });
    let admitted = 0;
    let refused = 0;
    let absent = 0;
    const count = (op: () => unknown) => {
      try {
        if (op() !== false) admitted += 1;
        else absent += 1;
      } catch (e) {
        if ((e as { code?: string }).code === 'NOT_FOUND') absent += 1;
        else refused += 1;
      }
    };
    try {
      await new Promise<void>((r) => flip.stdout!.once('data', () => r()));
      for (const store of [magasin(join(sticky, 'projet')), magasin(join(mine, 'espace'))]) {
        for (let i = 0; i < 1000; i += 1) {
          count(() => lire(store, ref));
          count(() => store.has(ref));
        }
      }
    } finally {
      flip.kill();
    }
    expect(admitted).toBe(0);
    // La course a bien eu lieu (dossier de l'autre compte vu et refusé, et absent).
    expect(refused).toBeGreaterThan(0);
    expect(absent).toBeGreaterThan(0);
  });

  it.skipIf(process.platform === 'win32')('MC53-L-1, L-4 : espace absent : rien de lu ni de créé ; `files/` absent : créé par le chemin réel de la marche', async () => {
    const { src } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = { sha256: sha('a'), size: 1, fileName: 'a.txt' };
    const gone = magasin(join(env.root, 'deplace'));
    expect(gone.has(ref)).toBe(false);
    expect(() => lire(gone, ref)).toThrow(expect.objectContaining({ code: 'NOT_FOUND', message: expect.stringMatching(/^Dossier de l’Espace de travail introuvable/) }));
    await expect(gone.stage(file)).rejects.toMatchObject({ code: 'NOT_FOUND', message: expect.stringMatching(/^Dossier de l’Espace de travail introuvable/) });
    expect(existsSync(join(env.root, 'deplace'))).toBe(false);
    // Espace atteint par un lien, sans `files/` : `files/` et le magasin créés dans le vrai dossier, contenu lisible.
    const real = join(env.root, 'vrai-espace');
    mkdirSync(real, { mode: 0o755 });
    symlinkSync(real, join(env.root, 'par-lien'), 'dir');
    const via = magasin(join(env.root, 'par-lien'));
    expect(via.has(ref)).toBe(false);
    expect(() => lire(via, ref)).toThrow(expect.objectContaining({ code: 'NOT_FOUND', message: 'Contenu absent du magasin de l’Espace de travail.' }));
    const made: string[] = [];
    const realMkdir = fs.mkdirSync.bind(fs);
    const hook = vi.spyOn(fs, 'mkdirSync').mockImplementation(((path: fs.PathLike, opts?: fs.MakeDirectoryOptions) => {
      made.push(String(path));
      return realMkdir(path, opts);
    }) as typeof fs.mkdirSync);
    // Fixture explicite : la création demandée en 0755 dépend de l’umask du processus.
    const previousUmask = process.umask(0o022);
    try {
      expect((await via.stage(file)).sha256).toBe(ref.sha256);
    } finally {
      process.umask(previousUmask);
      hook.mockRestore();
    }
    // Créés par le chemin réel de la marche, jamais par une nouvelle résolution du chemin donné.
    expect(made).toEqual([join(fs.realpathSync.native(real), 'files'), join(fs.realpathSync.native(real), 'files', '.contents')]);
    expect(lstatSync(join(real, 'files', '.contents', nomChiffre(ref.sha256))).isFile()).toBe(true);
    expectMode(join(real, 'files'), 0o755);
    expectMode(join(real, 'files', '.contents'), 0o700);
    expect(via.has(ref)).toBe(true);
  });

  it.skipIf(process.platform === 'win32')('MC53-L-2 : cible de lien hors UTF-8 (`caf\\xe9`) : refus « nom de lien illisible », jamais « absent »', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    const latin1 = Buffer.concat([Buffer.from(`${env.root}/caf`), Buffer.from([0xe9])]);
    try {
      symlinkSync(ws, latin1, 'dir');
    } catch {
      return; // système de fichiers qui impose l'UTF-8 (APFS) : sans objet
    }
    symlinkSync(latin1, join(env.root, 'lien-latin1'), 'dir');
    const s = magasin(join(env.root, 'lien-latin1'));
    expect(() => s.has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/lien-latin1" : nom de lien illisible \(cible hors UTF-8\), accès refusé/) }));
    expect(() => lire(s, ref)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    await expect(s.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/nom de lien illisible/) });
    await expect(s.materialize(ref, 'files/x.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/nom de lien illisible/) });
    expect(existsSync(join(ws, 'files', 'x.txt'))).toBe(false);
    // MC54-K-2 : cible hors UTF-8 au **deuxième** lien d'une chaîne.
    symlinkSync('lien-latin1', join(env.root, 'lien-chaine'), 'dir');
    expect(() => magasin(join(env.root, 'lien-chaine')).has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/lien-latin1" : nom de lien illisible/) }));
  });

  it.skipIf(process.platform === 'win32')('MC53-K-2, L-3 : marche exacte contre `realpathSync.native` (`..` physique après un lien) ; garde M5 effective ; 40 liens admis, 41 refusés', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    // `remonte` → `detour/../espace`, `detour` → `source` : `..` physique = racine de l'essai ; leurre `mes/espace` au
    // chemin logique (vide).
    const mine = join(env.root, 'mes');
    mkdirSync(join(mine, 'espace', 'files', '.contents'), { recursive: true });
    symlinkSync(src, join(mine, 'detour'), 'dir');
    symlinkSync('detour/../espace', join(mine, 'remonte'), 'dir');
    const climbPath = join(mine, 'remonte');
    expect(fs.realpathSync.native(climbPath)).toBe(fs.realpathSync.native(ws));
    const climb = magasin(climbPath);
    expect(climb.has(ref)).toBe(true);
    expect(lire(climb, ref)).toBe('a');
    const other = join(src, 'b.txt');
    writeFileSync(other, 'b');
    expect((await climb.stage(other)).sha256).toBe(sha('b'));
    await climb.materialize(ref, 'files/sous/remonte.txt');
    expect(readFileSync(join(ws, 'files', 'sous', 'remonte.txt'), 'utf8')).toBe('a');
    expect(readdirSync(join(mine, 'espace', 'files', '.contents'))).toEqual([]);
    expect(existsSync(join(mine, 'espace', 'files', 'sous'))).toBe(false);
    // Garde M5 par ce chemin : `files/` remplacé par un lien pendant la copie → refus.
    const outside = join(env.root, 'dehors');
    mkdirSync(outside, { mode: 0o755 });
    const big = join(src, 'gros.bin');
    writeFileSync(big, Buffer.alloc(16 * 1024 * 1024, 3));
    const dir = join(ws, 'files', '.contents');
    let swapped = false;
    let done = false;
    const pending = climb.stage(big).finally(() => {
      done = true;
    });
    while (!done && !swapped) {
      if (readdirSync(dir).some((n) => n.startsWith('.pos-tmp-'))) {
        renameSync(join(ws, 'files'), join(outside, 'files-deplace'));
        symlinkSync(join(outside, 'files-deplace'), join(ws, 'files'), 'dir');
        swapped = true;
      }
      await new Promise((r) => setImmediate(r));
    }
    expect(swapped).toBe(true);
    await expect(pending).rejects.toMatchObject({ code: 'VALIDATION', message: 'Magasin des contenus remplacé pendant le dépôt : refusé.' });
    // Chaînes : 40 liens admis (comme le noyau), 41 refusés.
    const chain = join(env.root, 'chaine');
    mkdirSync(chain);
    symlinkSync(join(outside, 'files-deplace', '..', '..', 'espace'), join(chain, 'l0'), 'dir');
    for (let i = 1; i <= 40; i += 1) symlinkSync(`l${i - 1}`, join(chain, `l${i}`), 'dir');
    rmSync(join(ws, 'files'));
    renameSync(join(outside, 'files-deplace'), join(ws, 'files'));
    expect(magasin(join(chain, 'l39')).has(ref)).toBe(true);
    expect(() => magasin(join(chain, 'l40')).has(ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: 'Chemin de l’Espace de travail : plus de 40 liens enchaînés, refusé.' }));
  });

  // MC53-L-3, MC54-L-3 : hors root, le propriétaire de **chaque** lien est contrôlé : `/proc/self` (lien de root) admis,
  // puis `/proc/<pid>/root` (lien du compte courant) refusé quand la marche admet un autre compte (`uid` passé en
  // paramètre : les dossiers restent comparés au compte du processus). Sauté si `/proc/self` n'appartient pas à root
  // (espace de noms utilisateur) et en root (les liens de root sont toujours admis).
  const procSelfIsRootLink = (() => {
    try {
      const l = lstatSync('/proc/self');
      return process.platform === 'linux' && l.isSymbolicLink() && l.uid === 0;
    } catch {
      return false;
    }
  })();
  it.skipIf(asRoot || !procSelfIsRootLink)('MC53-L-3, MC54-L-3 (hors root) : lien du compte courant derrière un lien de root, vu d’un autre compte : refus', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    const viaProc = `/proc/self/root${ws}/files/.contents`;
    const me = process.getuid!();
    expect(requireTrustedAncestry(viaProc, 'read', me)?.stoppedAt).toBe(null);
    expect(magasin(`/proc/self/root${ws}`).has(ref)).toBe(true);
    expect(() => requireTrustedAncestry(viaProc, 'read', me + 1)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/\/root" d’un autre compte dans le chemin de l’Espace de travail : accès refusé/) }));
  });

  // MC54-L-3 (root) : le paramètre `uid` de la marche désigne bien le compte dont les liens sont admis.
  it.skipIf(!asRoot)('MC54-L-3 (root) : lien de l’uid 4321 admis par une marche pour 4321, refusé par défaut', () => {
    const { ws } = setup();
    mkdirSync(join(ws, 'files', '.contents'), { recursive: true });
    const link = join(env.root, 'lien-4321');
    symlinkSync(ws, link, 'dir');
    lchownSync(link, 4321, 4321);
    const path = join(link, 'files', '.contents');
    expect(requireTrustedAncestry(path, 'read', 4321)?.stoppedAt).toBe(null);
    expect(() => requireTrustedAncestry(path, 'read')).toThrow(expect.objectContaining({ code: 'VALIDATION', message: expect.stringMatching(/lien-4321" d’un autre compte/) }));
  });

  it('MC53-K-4 : composant de plus de 255 octets : `PosError`, jamais une erreur Node brute', async () => {
    const { src } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = { sha256: sha('a'), size: 1, fileName: 'a.txt' };
    const s = magasin(join(env.root, 'x'.repeat(300)));
    const isPos = (e: unknown) => (e as { name?: string }).name === 'PosError';
    for (const [n, op] of [['has', () => s.has(ref)], ['lecture', () => lire(s, ref)], ['cleanTemporaries', () => s.cleanTemporaries()]] as const) {
      let caught: unknown = null;
      try {
        op();
      } catch (e) {
        caught = e;
      }
      expect(isPos(caught), n).toBe(true);
    }
    for (const [n, op] of [['stage', () => s.stage(file)], ['materialize', () => s.materialize(ref, 'files/a.txt')]] as const) {
      const caught = await op().then(() => null, (e: unknown) => e);
      expect(isPos(caught), n).toBe(true);
    }
  });

  it('MC66-K-1 : borne d’un composant selon le système (unités UTF-16 sous Windows, octets UTF-8 ailleurs)', () => {
    for (const [component, linux, win32] of [
      ['a'.repeat(255), false, false],
      ['a'.repeat(256), true, true],
      ['é'.repeat(127), false, false], // 254 octets
      ['é'.repeat(128), true, false], // 256 octets, 128 unités
      ['’'.repeat(85), false, false], // 255 octets
      ['’'.repeat(86), true, false], // 258 octets
      ['😀'.repeat(64), true, false], // 256 octets, 128 unités
      ['😀'.repeat(127) + 'a', true, false], // 255 unités
      ['😀'.repeat(128), true, true], // 256 unités
      ['é'.repeat(256), true, true],
    ] as const) {
      expect(componentTooLong(component, 'linux'), `linux ${component.length}`).toBe(linux);
      expect(componentTooLong(component, 'darwin'), `darwin ${component.length}`).toBe(linux);
      expect(componentTooLong(component, 'win32'), `win32 ${component.length}`).toBe(win32);
    }
    // MC67-K-1 : chemin découpé selon le système ; `\` est un caractère du nom hors Windows.
    const backslashed = 'a'.repeat(200) + '\\' + 'a'.repeat(100);
    expect(pathComponentTooLong(`/espaces/${backslashed}`, 'linux')).toBe(true);
    expect(pathComponentTooLong(`C:\\espaces\\${backslashed}`, 'win32')).toBe(false);
    expect(pathComponentTooLong(`C:\\espaces/${'a'.repeat(256)}`, 'win32')).toBe(true);
    expect(pathComponentTooLong(`/espaces/${'a'.repeat(255)}/x`, 'linux')).toBe(false);
    // MC67-K-2 : texte du message épinglé (règle de chaque système, remède).
    expect(COMPONENT_TOO_LONG_MESSAGE).toBe(
      'un nom de dossier du chemin de l’Espace de travail dépasse la longueur admise par le système (255 caractères sous Windows, 255 octets ailleurs) ; raccourcissez ce nom.',
    );
  });

  // MC66-K-3 : dossier parent absent avant le composant long : sans la borne, le système rendrait « absent » (`has` faux,
  // `cleanTemporaries` 0), comme Windows à la recette ; avec elle, la même `VALIDATION` partout.
  it('MC66-K-3 : composant trop long derrière un dossier absent : `VALIDATION` dite pour les cinq opérations ; limite 255/256', async () => {
    const { src } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = { sha256: sha('a'), size: 1, fileName: 'a.txt' };
    const refused = (what: string) => ({ code: 'VALIDATION', message: `${what} : ${COMPONENT_TOO_LONG_MESSAGE}` });
    const s = magasin(join(env.root, 'absent', 'x'.repeat(300)));
    expect(() => s.has(ref)).toThrow(expect.objectContaining(refused('Lecture du magasin des contenus')));
    expect(() => lire(s, ref)).toThrow(expect.objectContaining(refused('Lecture du magasin des contenus')));
    expect(() => s.cleanTemporaries()).toThrow(expect.objectContaining(refused('Nettoyage du magasin des contenus')));
    await expect(s.stage(file)).rejects.toMatchObject(refused('Dépôt de "a.txt"'));
    await expect(s.materialize(ref, 'files/a.txt')).rejects.toMatchObject(refused('Écriture du fichier'));
    // Limite : 255 admis (espace absent : `has` faux, rien à nettoyer) ; 256 refusé ; 128 « é » selon le système.
    const at = (name: string) => magasin(join(env.root, 'absent', name));
    expect(at('x'.repeat(255)).has(ref)).toBe(false);
    expect(at('x'.repeat(255)).cleanTemporaries()).toBe(0);
    expect(() => at('x'.repeat(256)).has(ref)).toThrow(expect.objectContaining(refused('Lecture du magasin des contenus')));
    if (process.platform === 'win32') expect(at('é'.repeat(128)).has(ref)).toBe(false);
    else expect(() => at('é'.repeat(128)).has(ref)).toThrow(expect.objectContaining(refused('Lecture du magasin des contenus')));
    // MC67-K-1 : contre-oblique dans un composant : un seul nom de 301 octets hors Windows (refusé), deux sous Windows.
    const backslashed = at('a'.repeat(200) + '\\' + 'a'.repeat(100));
    if (process.platform === 'win32') expect(backslashed.has(ref)).toBe(false);
    else expect(() => backslashed.has(ref)).toThrow(expect.objectContaining(refused('Lecture du magasin des contenus')));
    expect(existsSync(join(env.root, 'absent'))).toBe(false);
  });

  // MC54-L-1 : les gardes comparent l'identité des dossiers, jamais des chaînes : un `realpathSync.native` qui rend les
  // noms du disque (casse d'un volume insensible à la casse, forme NFD de HFS+, comme sous macOS) ne fait rien refuser.
  it.skipIf(process.platform === 'win32')('MC54-L-1 : noms du disque différents des noms donnés (macOS simulé) : dépôt et écriture admis', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const realNative = fs.realpathSync.native.bind(fs.realpathSync);
    const disk = (p: string) => p.replace('/espace', '/ESPACE').normalize('NFD');
    const hook = vi.spyOn(fs.realpathSync, 'native').mockImplementation(((p: fs.PathLike, o?: unknown) => disk(String(realNative(p, o as BufferEncoding)))) as typeof fs.realpathSync.native);
    try {
      const ref = await store.stage(file);
      await store.materialize(ref, 'files/Réunions/compte rendu.txt');
      await store.materialize(ref, 'files/a.txt');
      expect(store.has(ref)).toBe(true);
    } finally {
      hook.mockRestore();
    }
    expect(readFileSync(join(ws, 'files', 'Réunions', 'compte rendu.txt'), 'utf8')).toBe('a');
  });

  it('MC54-L-1 : magasin remplacé par un autre **vrai** dossier pendant la copie (même chemin) : identité changée, refus', async () => {
    const { ws, src, store } = setup();
    const outside = join(env.root, 'dehors');
    mkdirSync(outside, { mode: 0o755 });
    writeFileSync(join(src, 'a.txt'), 'a');
    await store.stage(join(src, 'a.txt'));
    const big = join(src, 'gros.bin');
    writeFileSync(big, Buffer.alloc(16 * 1024 * 1024, 4));
    const dir = join(ws, 'files', '.contents');
    let swapped = false;
    let done = false;
    const pending = store.stage(big).finally(() => {
      done = true;
    });
    let outcome: 'swapped' | 'refused-by-system' | null = null;
    while (!done && !swapped) {
      if (readdirSync(dir).some((n) => n.startsWith('.pos-tmp-'))) {
        outcome = await trySwap(pending, dir, join(outside, 'magasin-deplace'), () => mkdirSync(dir, { mode: 0o700 }));
        swapped = true;
      }
      await new Promise((r) => setImmediate(r));
    }
    expect(swapped).toBe(true);
    if (outcome === 'swapped') {
      await expect(pending).rejects.toMatchObject({ code: 'VALIDATION', message: 'Magasin des contenus remplacé pendant le dépôt : refusé.' });
      expect(readdirSync(dir)).toEqual([]);
    } else {
      // Windows : renommage refusé par le système ; copie intacte, rien d'écrit dehors.
      const ref = await pending;
      expect(ref.sha256).toBe(sha(Buffer.alloc(16 * 1024 * 1024, 4)));
      expect(store.has(ref)).toBe(true);
      expect(readdirSync(outside)).toEqual([]);
    }
  });

  // MC54-K-1 = MC54-L-2 : marche arrêtée à `files/` alors que l'espace existe : jamais de lecture par le chemin donné.
  // Course : espace de l'utilisateur en 1777 sans `files/` ; le `files/` d'un autre compte (uid 4321, contenu substitué)
  // y apparaît et disparaît par renommages (processus root : le dossier d'essai, privé, est fermé à l'uid 4321).
  it.skipIf(!asRoot)('MC54-K-1, L-2 (root) : `files/` d’un autre compte basculé dans un espace 1777 : 0 lecture admise', async () => {
    setup();
    const host = join(env.root, 'espace-ouvert');
    mkdirSync(host);
    chmodSync(host, 0o1777);
    const fake = join(host, '.piege');
    const body = 'FAUX-contenu-files';
    const ref = { sha256: sha(body), size: body.length, fileName: 'a.txt' };
    mkdirSync(join(fake, '.contents'), { recursive: true, mode: 0o755 });
    for (const p of [fake, join(fake, '.contents'), ...poserPiege(join(fake, '.contents'), body)]) chownSync(p, 4321, 4321);
    const flip = spawn(process.execPath, ['-e', `const fs=require('node:fs');const a=${JSON.stringify(fake)},b=${JSON.stringify(join(host, 'files'))};const end=Date.now()+20000;process.stdout.write('go');while(Date.now()<end){try{fs.renameSync(a,b);fs.renameSync(b,a);}catch{}}`], { stdio: ['ignore', 'pipe', 'ignore'] });
    let admitted = 0;
    let refused = 0;
    let absent = 0;
    const count = (op: () => unknown) => {
      try {
        if (op() !== false) admitted += 1;
        else absent += 1;
      } catch (e) {
        if ((e as { code?: string }).code === 'NOT_FOUND') absent += 1;
        else refused += 1;
      }
    };
    const store = magasin(host);
    try {
      await new Promise<void>((r) => flip.stdout!.once('data', () => r()));
      for (let i = 0; i < 2000; i += 1) {
        count(() => lire(store, ref));
        count(() => store.has(ref));
      }
    } finally {
      flip.kill();
    }
    expect(admitted).toBe(0);
    expect(refused).toBeGreaterThan(0);
    expect(absent).toBeGreaterThan(0);
  });

  it.skipIf(process.platform === 'win32')('MC54-L-5 : fichier ordinaire à la place du dossier de l’espace : dit tel quel', async () => {
    const { src } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = { sha256: sha('a'), size: 1, fileName: 'a.txt' };
    const asFile = join(env.root, 'espace-fichier-ordinaire');
    writeFileSync(asFile, 'pas un dossier');
    const s = magasin(asFile);
    const NOT_DIR = 'Le chemin de l’Espace de travail mène à un fichier, pas à un dossier : rien n’est lu ni écrit.';
    expect(s.has(ref)).toBe(false);
    expect(() => lire(s, ref)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: NOT_DIR }));
    await expect(s.materialize(ref, 'files/a.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_DIR });
    await expect(s.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_DIR });
    expect(readFileSync(asFile, 'utf8')).toBe('pas un dossier');
  });

  // MC55-K-2 : messages exacts quand un dossier est remplacé par un autre **vrai** dossier juste après le renommage : rien
  // n'est retiré (notre fichier est resté dans le dossier déplacé), et le message le dit.
  it('MC55-K-2 : dossier remplacé par un vrai dossier après le renommage : « laissé dans le dossier déplacé », fichier intact', async () => {
    const { ws, src, store } = setup();
    const outside = join(env.root, 'dehors');
    mkdirSync(outside, { mode: 0o755 });
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const ref = await store.stage(file);
    mkdirSync(join(ws, 'files', 'sous'));
    const real = fs.renameSync.bind(fs);
    let hook = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      real(from, to);
      if (String(to).endsWith(join('sous', 'x.txt'))) {
        renameSync(join(ws, 'files', 'sous'), join(outside, 'sous-deplace'));
        mkdirSync(join(ws, 'files', 'sous'), { mode: 0o755 });
      }
    });
    try {
      await expect(store.materialize(ref, 'files/sous/x.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: 'Dossier de destination remplacé ou déplacé pendant l’écriture : fichier laissé dans le dossier déplacé, refusé.' });
    } finally {
      hook.mockRestore();
    }
    expect(readFileSync(join(outside, 'sous-deplace', 'x.txt'), 'utf8')).toBe('a');
    expect(readdirSync(join(ws, 'files', 'sous'))).toEqual([]);
    // Même chose au dépôt : magasin déplacé et remplacé par un vrai dossier juste après le renommage.
    const other = join(src, 'b.txt');
    writeFileSync(other, 'b');
    const dir = join(ws, 'files', '.contents');
    hook = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      real(from, to);
      if (String(to).endsWith(nomChiffre(sha('b')))) {
        renameSync(dir, join(outside, 'magasin-deplace'));
        mkdirSync(dir, { mode: 0o700 });
      }
    });
    try {
      await expect(store.stage(other)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Magasin des contenus remplacé ou déplacé pendant le dépôt : contenu laissé dans le magasin déplacé, refusé.' });
    } finally {
      hook.mockRestore();
    }
    expect(readdirSync(join(outside, 'magasin-deplace'))).toContain(nomChiffre(sha('b')));
    expect(readdirSync(dir)).toEqual([]);
  });

  // MC55-K-3, K-4 : marche éteinte (comme sous Windows) : `process.getuid` retiré le temps de l'essai. Espace absent ou
  // fichier à sa place : dit tel quel ; usage ordinaire inchangé (identités relevées par `lstat`).
  it.skipIf(process.platform === 'win32')('MC55-K-3, K-4, MC56-K-4, MC57-K-3 : marche éteinte : espace absent, fichier, lien vers un fichier ou boucle à sa place, usage ordinaire', async () => {
    const { ws, src, store } = setup();
    const file = join(src, 'a.txt');
    writeFileSync(file, 'a');
    const asFile = join(env.root, 'espace-fichier');
    writeFileSync(asFile, 'pas un dossier');
    const getuid = Object.getOwnPropertyDescriptor(process, 'getuid')!;
    Object.defineProperty(process, 'getuid', { value: undefined, configurable: true, writable: true });
    try {
      expect(requireTrustedAncestry(join(ws, 'files', '.contents'))).toBe(null);
      const ref = await store.stage(file);
      await store.materialize(ref, 'files/eteinte/a.txt');
      expect(store.has(ref)).toBe(true);
      const ref0 = { sha256: sha('a'), size: 1, fileName: 'a.txt' };
      const gone = magasin(join(env.root, 'absent'));
      expect(() => lire(gone, ref0)).toThrow(expect.objectContaining({ code: 'NOT_FOUND', message: expect.stringMatching(/^Dossier de l’Espace de travail introuvable/) }));
      await expect(gone.materialize(ref0, 'files/a.txt')).rejects.toMatchObject({ code: 'NOT_FOUND', message: expect.stringMatching(/^Dossier de l’Espace de travail introuvable/) });
      const NOT_DIR = 'Le chemin de l’Espace de travail mène à un fichier, pas à un dossier : rien n’est lu ni écrit.';
      const f = magasin(asFile);
      expect(() => lire(f, ref0)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: NOT_DIR }));
      expect(f.has(ref0)).toBe(false);
      // MC56-K-4 : `stage` aussi, et un lien vers un fichier à la place de l'espace (nature lue en suivant le lien).
      await expect(f.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_DIR });
      const linkToFile = join(env.root, 'lien-vers-fichier');
      symlinkSync(asFile, linkToFile);
      const lf = magasin(linkToFile);
      expect(() => lire(lf, ref0)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: NOT_DIR }));
      await expect(lf.materialize(ref0, 'files/a.txt')).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_DIR });
      await expect(lf.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: NOT_DIR });
      await expect(gone.stage(file)).rejects.toMatchObject({ code: 'NOT_FOUND', message: expect.stringMatching(/^Dossier de l’Espace de travail introuvable/) });
      // MC57-K-3 : boucle de liens à la place de l'espace : refus dit, jamais `INTERNAL (ELOOP)`.
      const loop = join(env.root, 'boucle-eteinte');
      symlinkSync('boucle-eteinte', loop, 'dir');
      const looped = magasin(loop);
      expect(() => lire(looped, ref0)).toThrow(expect.objectContaining({ code: 'VALIDATION', message: 'Chemin de l’Espace de travail : boucle de liens, refusé.' }));
      await expect(looped.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Chemin de l’Espace de travail : boucle de liens, refusé.' });
      // MC58-K-2 : nettoyage aussi ; espace absent ou fichier à sa place : rien à nettoyer.
      expect(() => looped.cleanTemporaries()).toThrow(expect.objectContaining({ code: 'VALIDATION', message: 'Chemin de l’Espace de travail : boucle de liens, refusé.' }));
      expect(gone.cleanTemporaries()).toBe(0);
      expect(f.cleanTemporaries()).toBe(0);
      // Espace atteint par un lien vers un dossier : admis (la nature est lue en suivant le lien).
      const linkToWs = join(env.root, 'lien-vers-espace');
      symlinkSync(ws, linkToWs, 'dir');
      const viaLink = magasin(linkToWs);
      expect(viaLink.has(ref)).toBe(true);
      expect((await viaLink.stage(file)).sha256).toBe(ref.sha256);
      expect(readFileSync(asFile, 'utf8')).toBe('pas un dossier');
    } finally {
      Object.defineProperty(process, 'getuid', getuid);
    }
    expect(readFileSync(join(ws, 'files', 'eteinte', 'a.txt'), 'utf8')).toBe('a');
  });
});
