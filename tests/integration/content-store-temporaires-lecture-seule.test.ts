/**
 * Magasin des contenus (C5, UC-30) : retrait des temporaires `.pos-tmp-…` en lecture seule — constat M4 de l'audit des
 * retraits récursifs.
 *
 * Constaté sous Windows réel (recette du 2026-10-15, export XLSB) : dans le processus principal d'Electron 44.7.0,
 * `rmSync` a levé EPERM sur un dossier de fichiers en lecture seule (cause déduite des sources, non exécutée : l'attribut lecture seule) ; déduit aussi : `node` (STL de Microsoft) supprime
 * ces fichiers, les essais lancés sous `node` ne le voient pas.
 * Déduit du code, non exécuté sous Windows : le temporaire d'un dépôt passe en 0o400 (`fchmod`) avant le renommage, celui
 * d'une sortie `readOnly` en 0o444 ; `removeQuietly` (rmSync récursif, refus avalé) laissait donc, après un dépôt refusé,
 * une copie du fichier de la personne dans `files/.contents`, et `cleanTemporaries` la comptait comme retirée sans jamais
 * l'enlever.
 *
 * Panne injectée à la frontière du système de fichiers (aucun NTFS sous Linux) :
 * - `libcxx` imite ce `rmSync` : EPERM tant que l'arborescence visée contient un fichier sans droit d'écriture ;
 * - `locked` : verrou durable (antivirus, indexation) sur les chemins qui lui correspondent (`unlinkSync`, EBUSY).
 * Les refus d'un dépôt ou d'une sortie sont réels (un dossier occupe la cible) : aucun n'est simulé. Essais « réels »
 * (aucune panne injectée, l'enveloppe délègue au vrai `node:fs`) : à rejouer sous Windows avec le Node d'Electron.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const fault = vi.hoisted(() => ({ libcxx: false, locked: null as RegExp | null, refusals: 0, lockedCalls: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const readOnly = (path: string): boolean => {
    try {
      const st = real.lstatSync(path);
      return st.isFile() && (st.mode & 0o200) === 0;
    } catch {
      return false;
    }
  };
  const readOnlyInside = (path: string): boolean => {
    if (readOnly(path)) return true;
    try {
      return (real.readdirSync(path, { recursive: true }) as string[]).some((name) => readOnly(`${path}/${name}`));
    } catch {
      return false;
    }
  };
  const rmSync: typeof real.rmSync = (path, options) => {
    if (fault.libcxx && readOnlyInside(String(path))) {
      fault.refusals++;
      throw Object.assign(new Error(`EPERM, Permission denied: ${String(path)}`), { code: 'EPERM', syscall: 'rm', path: String(path) });
    }
    return real.rmSync(path, options);
  };
  const unlinkSync: typeof real.unlinkSync = (path) => {
    if (fault.locked?.test(String(path))) {
      fault.lockedCalls++;
      throw Object.assign(new Error(`EBUSY: resource busy or locked, unlink '${String(path)}'`), { code: 'EBUSY', syscall: 'unlink', path: String(path) });
    }
    return real.unlinkSync(path);
  };
  return { ...real, default: { ...real, rmSync, unlinkSync }, rmSync, unlinkSync };
});

import { type WorkspaceContentStore } from '../../src/backend/content-store/store';
import { magasin, nomChiffre } from '../helpers/magasin';
import { removeTreeSync } from '../../src/backend/util/files';

// Racines retirées par `removeTreeSync`, jamais par `rmSync` : rejoué sous le Node d'Electron, le nettoyage de l'essai
// échouerait sinon sur les contenus en 0o400 qu'il laisse.
const roots: string[] = [];
beforeEach(() => Object.assign(fault, { libcxx: false, locked: null, refusals: 0, lockedCalls: 0 }));
afterEach(() => {
  Object.assign(fault, { libcxx: false, locked: null });
  for (const r of roots.splice(0)) removeTreeSync(r);
});

const sha = (b: string) => createHash('sha256').update(b).digest('hex');

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'pos-magasin-ro-'));
  roots.push(root);
  const ws = join(root, 'espace');
  mkdirSync(join(ws, 'files'), { recursive: true });
  const src = join(root, 'source');
  mkdirSync(src, { recursive: true });
  return { ws, src, contents: join(ws, 'files', '.contents'), store: magasin(ws) };
}

const temporaries = (contents: string) => readdirSync(contents).filter((n) => n.startsWith('.pos-tmp-'));

/** Restes d'un arrêt brutal : temporaire de dépôt en 0o400, et dossier temporaire contenant un fichier en 0o400. */
function crashLeftovers(contents: string): void {
  writeFileSync(join(contents, '.pos-tmp-0123456789abcdef'), 'copie de la personne', { mode: 0o400 });
  mkdirSync(join(contents, '.pos-tmp-dossier', 'sous-dossier'), { recursive: true });
  writeFileSync(join(contents, '.pos-tmp-dossier', 'sous-dossier', 'partiel'), 'partiel', { mode: 0o400 });
}

/** Dépôt refusé après l'écriture du temporaire (0o400) : un dossier occupe la cible à l'empreinte. */
async function refusedStage(src: string, contents: string, store: WorkspaceContentStore) {
  const file = join(src, 'piece.txt');
  writeFileSync(file, 'pièce de la personne');
  mkdirSync(join(contents, nomChiffre(sha('pièce de la personne'))));
  return expect(store.stage(file)).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le magasin des contenus contient un dossier à cette empreinte : refusé.' });
}

/** Sortie `readOnly` refusée après l'écriture du temporaire (0o444) : un dossier occupe la cible. */
async function refusedMaterialize(src: string, ws: string, store: WorkspaceContentStore) {
  const file = join(src, 'sortie.txt');
  writeFileSync(file, 'sortie de la personne');
  const ref = await store.stage(file);
  mkdirSync(join(ws, 'files', 'sorties', 'version.txt'), { recursive: true });
  return expect(store.materialize(ref, 'files/sorties/version.txt', { readOnly: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Un lien ou un dossier occupe déjà ce chemin/) });
}

describe('M4 — temporaires du magasin en lecture seule (rmSync de libc++ imité)', () => {
  it('cleanTemporaries : temporaire 0o400 et dossier temporaire retirés et comptés, contenu gardé, sans rmSync', async () => {
    const { src, contents, store } = setup();
    const file = join(src, 'garde.txt');
    writeFileSync(file, 'contenu réel');
    const ref = await store.stage(file);
    crashLeftovers(contents);
    fault.libcxx = true;
    expect(store.cleanTemporaries()).toBe(2);
    expect(readdirSync(contents)).toEqual([nomChiffre(ref.sha256)]);
    expect(store.has(ref)).toBe(true);
    expect(fault.refusals).toBe(0);
  });

  it('cleanTemporaries dit vrai : un temporaire retenu (verrou) n’est pas compté, il reste, et part au nettoyage suivant', async () => {
    const { src, contents, store } = setup();
    writeFileSync(join(src, 'a.txt'), 'a');
    await store.stage(join(src, 'a.txt'));
    crashLeftovers(contents);
    fault.libcxx = true;
    fault.locked = /\.pos-tmp-0123456789abcdef$/;
    expect(store.cleanTemporaries()).toBe(1);
    expect(temporaries(contents)).toEqual(['.pos-tmp-0123456789abcdef']);
    fault.locked = null;
    expect(store.cleanTemporaries()).toBe(1);
    expect(temporaries(contents)).toEqual([]);
  });

  it('dépôt refusé après l’écriture du temporaire (0o400) : aucun temporaire laissé dans le magasin', async () => {
    const { src, contents, store } = setup();
    mkdirSync(contents, { recursive: true, mode: 0o700 });
    fault.libcxx = true;
    await refusedStage(src, contents, store);
    expect(temporaries(contents)).toEqual([]);
    expect(fault.refusals).toBe(0);
  });

  it('sortie en lecture seule refusée après l’écriture du temporaire (0o444) : aucun temporaire laissé', async () => {
    const { src, ws, contents, store } = setup();
    fault.libcxx = true;
    await refusedMaterialize(src, ws, store);
    expect(temporaries(contents)).toEqual([]);
    expect(fault.refusals).toBe(0);
  });
});

describe('essais réels (aucune panne injectée) : vrais fichiers en lecture seule, à rejouer sous Windows avec le Node d’Electron', () => {
  it('cleanTemporaries : temporaire 0o400 et dossier temporaire retirés et comptés', async () => {
    const { src, contents, store } = setup();
    writeFileSync(join(src, 'garde.txt'), 'contenu réel');
    const ref = await store.stage(join(src, 'garde.txt'));
    crashLeftovers(contents);
    expect(store.cleanTemporaries()).toBe(2);
    expect(readdirSync(contents)).toEqual([nomChiffre(ref.sha256)]);
  });

  it('dépôt refusé après l’écriture du temporaire (0o400) : aucun temporaire laissé', async () => {
    const { src, contents, store } = setup();
    mkdirSync(contents, { recursive: true, mode: 0o700 });
    await refusedStage(src, contents, store);
    expect(temporaries(contents)).toEqual([]);
  });

  it('sortie en lecture seule refusée après l’écriture du temporaire (0o444) : aucun temporaire laissé', async () => {
    const { src, ws, contents, store } = setup();
    await refusedMaterialize(src, ws, store);
    expect(temporaries(contents)).toEqual([]);
    expect(existsSync(join(ws, 'files', 'sorties', 'version.txt'))).toBe(true);
  });
});
