/**
 * D234-CHANGEMENT-DOSSIER, étape a (UC-02, UC-42) — lire ce qui a été contrôlé, sans rouvrir le chemin : `sha256Fd` (empreinte
 * d'un descripteur, lue depuis 0, jamais fermé), options `sourceFd` et `beforePublish` de `copyFileAtomic` (copie du nœud
 * ouvert ; contrôle entre la copie dans le temporaire et la publication). Sans ces options, rien ne change (essais
 * `files.test.ts`, `files-ancetres.test.ts`, `d233-reception-signal`, `d231-reception-place` rejoués sans modification).
 * Fichiers réels sous un dossier temporaire ; ordre des appels espionné comme `d233-reception-signal` (exports de `node:fs`
 * et `node:fs/promises` remplacés, puis `syncBuiltinESMExports`).
 */
import { createRequire } from 'node:module';
import * as nodeModule from 'node:module';
import { closeSync, existsSync, fstatSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { replaceFile } from '../helpers/remplacer-fichier';
import { TEMP_SUFFIX, copyFileAtomic } from '../../src/backend/util/files';
import * as hash from '../../src/backend/util/hash';

const requireNode = createRequire(import.meta.url);
const realFs = requireNode('node:fs') as Record<string, (...args: unknown[]) => unknown>;
const realFsPromises = requireNode('node:fs/promises') as Record<string, (...args: unknown[]) => unknown>;
const unspy: Array<() => void> = [];

/** Espionne des fonctions de `node:fs` (`fs`) et de `node:fs/promises` (`promises`) : rend la suite ordonnée des appels. */
function spyCalls(spec: Array<['fs' | 'promises', string]>): string[] {
  const calls: string[] = [];
  for (const [where, name] of spec) {
    const mod = where === 'fs' ? realFs : realFsPromises;
    const original = mod[name]!;
    mod[name] = (...args: unknown[]) => {
      calls.push(`${name} ${String(args[0])}`);
      return original.apply(mod, args);
    };
    unspy.push(() => {
      mod[name] = original;
    });
  }
  nodeModule.syncBuiltinESMExports();
  return calls;
}
function stopSpies(): void {
  for (const f of unspy.splice(0).reverse()) f();
  nodeModule.syncBuiltinESMExports();
}

let dir: string;
const fds: number[] = [];
const openFd = (path: string): number => {
  const fd = openSync(path, 'r');
  fds.push(fd);
  return fd;
};
const isOpen = (fd: number): boolean => {
  try {
    fstatSync(fd);
    return true;
  } catch {
    return false;
  }
};
const temporaries = (folder: string) => readdirSync(folder).filter((n) => n.endsWith(TEMP_SUFFIX));
const sha256Fd = (fd: number): Promise<string> => {
  const f = (hash as { sha256Fd?: (fd: number) => Promise<string> }).sha256Fd;
  expect(typeof f, 'sha256Fd est exportée par util/hash.ts').toBe('function');
  return f!(fd);
};

/** Octets reconnaissables de `n` octets (plusieurs Mio : plus d'un morceau lu). */
const bytes = (n: number, seed = 7): Buffer => {
  const b = Buffer.alloc(n);
  for (let i = 0; i < n; i += 1) b[i] = (i * 31 + seed) & 0xff;
  return b;
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-d234-flux-'));
});
afterEach(() => {
  stopSpies();
  for (const fd of fds.splice(0)) {
    try {
      closeSync(fd);
    } catch {
      /* déjà fermé (mutation) */
    }
  }
  rmSync(dir, { recursive: true, force: true });
});

describe('sha256Fd — empreinte d’un descripteur, lue depuis 0, jamais fermé', () => {
  it.each([
    ['vide', 0],
    ['petit', 11],
    ['plusieurs Mio', 3 * 1024 * 1024 + 123],
  ])('même empreinte que sha256File (%s)', async (_nom, n) => {
    const file = join(dir, 'f.bin');
    writeFileSync(file, bytes(n));
    const fd = openFd(file);
    expect(await sha256Fd(fd)).toBe(await hash.sha256File(file));
    expect(await hash.sha256File(file)).toBe(hash.sha256(bytes(n)));
  });

  it('lue depuis 0 même après une lecture du descripteur ; descripteur encore ouvert après', async () => {
    const file = join(dir, 'f.bin');
    const content = bytes(2 * 1024 * 1024 + 5);
    writeFileSync(file, content);
    const fd = openFd(file);
    readSync(fd, Buffer.alloc(1000), 0, 1000, null); // position courante déplacée
    expect(await sha256Fd(fd)).toBe(hash.sha256(content));
    expect(isOpen(fd)).toBe(true);
    // Second usage du même descripteur : même empreinte (rien n'a été fermé ni décalé).
    expect(await sha256Fd(fd)).toBe(hash.sha256(content));
  });
});

describe('copyFileAtomic — option sourceFd', () => {
  it('copie le nœud ouvert même si le chemin source a été remplacé après l’ouverture ; descripteur laissé ouvert', async (ctx) => {
    const source = join(dir, 'source.bin');
    const original = bytes(1024 * 1024 + 77, 3);
    const remplacant = bytes(4096, 99);
    writeFileSync(source, original);
    const fd = openFd(source);
    writeFileSync(join(dir, 'autre.bin'), remplacant);
    // Le chemin désigne désormais un autre nœud (sous Windows, l'ancien est retiré d'abord ; refus de Windows : sauté avec sa raison).
    const refus = replaceFile(join(dir, 'autre.bin'), source);
    if (refus !== null) ctx.skip(refus);
    const target = join(dir, 'cible', 'copie.bin');
    const r = await copyFileAtomic(source, target, { failure: 'échec', sourceFd: fd });
    expect(r).toEqual({ size: original.length, sha256: hash.sha256(original) });
    expect(readFileSync(target).equals(original)).toBe(true);
    expect(isOpen(fd)).toBe(true);
    expect(temporaries(join(dir, 'cible'))).toEqual([]);
  });

  it('lue depuis 0 après un sha256Fd sur le même descripteur', async () => {
    const source = join(dir, 'source.bin');
    const content = bytes(2 * 1024 * 1024 + 9, 5);
    writeFileSync(source, content);
    const fd = openFd(source);
    expect(await sha256Fd(fd)).toBe(hash.sha256(content));
    readSync(fd, Buffer.alloc(10), 0, 10, null);
    const r = await copyFileAtomic(source, join(dir, 'copie.bin'), { failure: 'échec', sourceFd: fd });
    expect(r.size).toBe(content.length);
    expect(r.sha256).toBe(hash.sha256(content));
    expect(readFileSync(join(dir, 'copie.bin')).equals(content)).toBe(true);
    expect(isOpen(fd)).toBe(true);
  });

  it('maxBytes et CONFLICT inchangés avec un descripteur', async () => {
    const source = join(dir, 'source.bin');
    writeFileSync(source, bytes(3 * 1024 * 1024));
    const fd = openFd(source);
    await expect(copyFileAtomic(source, join(dir, 'trop.bin'), { failure: 'échec', sourceFd: fd, maxBytes: 2 * 1024 * 1024 })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { maxBytes: 2 * 1024 * 1024 },
    });
    expect(existsSync(join(dir, 'trop.bin'))).toBe(false);
    writeFileSync(join(dir, 'deja.bin'), 'déjà là');
    await expect(copyFileAtomic(source, join(dir, 'deja.bin'), { failure: 'échec', sourceFd: fd })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(join(dir, 'deja.bin'), 'utf8')).toBe('déjà là');
    expect(temporaries(dir)).toEqual([]);
    expect(isOpen(fd)).toBe(true);
  });
});

describe('copyFileAtomic — option beforePublish', () => {
  it('appelée après la copie dans le temporaire, avant la publication, avec taille, empreinte et temporaire', async () => {
    const source = join(dir, 'source.bin');
    const content = bytes(1500, 8);
    writeFileSync(source, content);
    const target = join(dir, 'cible.bin');
    const seen: Array<{ size: number; sha256: string; temp: string; tempBytes: Buffer; targetThere: boolean }> = [];
    const r = await copyFileAtomic(source, target, {
      failure: 'échec',
      beforePublish: async (copy) => {
        seen.push({ ...copy, tempBytes: readFileSync(copy.temp), targetThere: existsSync(target) });
        return true;
      },
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ size: content.length, sha256: hash.sha256(content), targetThere: false });
    expect(seen[0]!.temp.startsWith(`${target}.`) && seen[0]!.temp.endsWith(TEMP_SUFFIX)).toBe(true);
    expect(seen[0]!.tempBytes.equals(content)).toBe(true);
    expect(r).toEqual({ size: content.length, sha256: hash.sha256(content) });
    expect(readFileSync(target).equals(content)).toBe(true);
    expect(temporaries(dir)).toEqual([]);
  });

  it('faux : cible absente, temporaire retiré, résultat null ; le descripteur reçu reste ouvert', async () => {
    const source = join(dir, 'source.bin');
    writeFileSync(source, bytes(2048));
    const fd = openFd(source);
    const target = join(dir, 'cible.bin');
    const r = await copyFileAtomic(source, target, { failure: 'échec', sourceFd: fd, beforePublish: async () => false });
    expect(r).toBeNull();
    expect(existsSync(target)).toBe(false);
    expect(temporaries(dir)).toEqual([]);
    expect(isOpen(fd)).toBe(true);
  });

  it('avec readOnly : le temporaire est encore inscriptible dans le rappel (contrôle avant la mise en lecture seule) ; faux : il est retiré', async () => {
    // Suite de la relecture de l'étape a (décision d'ORCH) : un temporaire refusé doit rester retirable, sous Windows aussi.
    const source = join(dir, 'source.bin');
    writeFileSync(source, bytes(2048));
    const target = join(dir, 'cible.bin');
    const writable: boolean[] = [];
    const r = await copyFileAtomic(source, target, {
      failure: 'échec',
      readOnly: true,
      beforePublish: async (copy) => {
        writable.push((statSync(copy.temp).mode & 0o200) !== 0);
        return true;
      },
    });
    expect(writable).toEqual([true]);
    expect(r).toMatchObject({ size: 2048 });
    expect(statSync(target).mode & 0o222).toBe(0);
    const refusedTarget = join(dir, 'refusee.bin');
    const refused = await copyFileAtomic(source, refusedTarget, {
      failure: 'échec',
      readOnly: true,
      beforePublish: async (copy) => {
        writable.push((statSync(copy.temp).mode & 0o200) !== 0);
        return false;
      },
    });
    expect(writable).toEqual([true, true]);
    expect(refused).toBeNull();
    expect(existsSync(refusedTarget)).toBe(false);
    expect(temporaries(dir)).toEqual([]);
  });

  it('exception : erreur INTERNAL avec le message demandé, rien publié, temporaire retiré', async () => {
    const source = join(dir, 'source.bin');
    writeFileSync(source, bytes(2048));
    const target = join(dir, 'cible.bin');
    await expect(
      copyFileAtomic(source, target, {
        failure: 'La copie a échoué.',
        beforePublish: async () => {
          throw new Error('contrôle impossible');
        },
      }),
    ).rejects.toMatchObject({ code: 'INTERNAL', message: 'La copie a échoué.' });
    expect(existsSync(target)).toBe(false);
    expect(temporaries(dir)).toEqual([]);
  });
});

describe('copyFileAtomic — ordre interne gardé', () => {
  const spec: Array<['fs' | 'promises', string]> = [
    ['fs', 'mkdirSync'],
    ['fs', 'lstatSync'],
    ['fs', 'open'],
    ['promises', 'open'],
  ];
  const kinds = (calls: string[], target: string) =>
    calls
      .filter((c) => c.includes(dir))
      .map((c) => {
        const [fn, path] = [c.slice(0, c.indexOf(' ')), c.slice(c.indexOf(' ') + 1)];
        if (fn === 'open') return path.endsWith(TEMP_SUFFIX) ? 'open temporaire' : 'open source';
        return path === target ? `${fn} cible` : `${fn} dossier`;
      });

  it('sans les options : mkdirSync → relevé de la cible → ouverture de la source → temporaire', async () => {
    const source = join(dir, 'source.bin');
    writeFileSync(source, 'abc');
    const target = join(dir, 'sous', 'cible.bin');
    const calls = spyCalls(spec);
    await copyFileAtomic(source, target, { failure: 'échec' });
    stopSpies();
    expect(kinds(calls, target).slice(0, 4)).toEqual(['mkdirSync dossier', 'lstatSync cible', 'open source', 'open temporaire']);
  });

  it('avec sourceFd et beforePublish : mkdirSync avant toute ouverture, la source n’est jamais ouverte, beforePublish avant la publication', async () => {
    const source = join(dir, 'source.bin');
    writeFileSync(source, 'abc');
    const fd = openFd(source);
    const target = join(dir, 'sous', 'cible.bin');
    const calls = spyCalls(spec);
    await copyFileAtomic(source, target, {
      failure: 'échec',
      sourceFd: fd,
      beforePublish: async () => {
        calls.push(`beforePublish ${dir}`);
        return true;
      },
    });
    stopSpies();
    const seq = kinds(calls, target).filter((k) => k !== 'lstatSync dossier');
    expect(seq.slice(0, 4)).toEqual(['mkdirSync dossier', 'lstatSync cible', 'open temporaire', 'beforePublish dossier']);
    expect(seq).not.toContain('open source');
    expect(existsSync(target)).toBe(true);
  });
});
