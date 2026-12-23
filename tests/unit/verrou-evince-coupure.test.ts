/**
 * V-09 (vérification des corrections de l'audit du 21/12/2026) : `stillOwned` distingue un verrou repris (même si l'autre poste
 * a déjà refermé l'espace) d'un espace momentanément injoignable. Une reprise constatée tient jusqu'à la fermeture ; une
 * coupure n'évince personne et ne rend pas la main à un poste évincé.
 */
import { mkdirSync, mkdtempSync, readdirSync, renameSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Partage lent : chemins qui répondent « introuvable » à leurs premières lectures (nombre restant), puis comme le disque. */
const lent = vi.hoisted(() => new Map<string, number>());
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>();
  const ralentir = <T extends (...a: never[]) => unknown>(f: T) =>
    ((...a: Parameters<T>) => {
      const reste = lent.get(String(a[0])) ?? 0;
      if (reste > 0) {
        lent.set(String(a[0]), reste - 1);
        throw Object.assign(new Error('ENOENT (essai)'), { code: 'ENOENT' });
      }
      return f(...a);
    }) as unknown as T;
  return { ...fs, lstatSync: ralentir(fs.lstatSync), readdirSync: ralentir(fs.readdirSync) };
});
import { removeTreeSync } from '../../src/backend/util/files';
import { DB_FILE, LOCK_FILE } from '../../src/backend/workspace/layout';
import { WorkspaceLock } from '../../src/backend/workspace/lock';

const SINCE = '2026-12-22T08:00:00.000Z';
let root: string;
let dir: string;
let path: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-v09-'));
  dir = join(root, 'espace');
  path = join(dir, LOCK_FILE);
  mkdirSync(dir);
  writeFileSync(join(dir, DB_FILE), '');
});
afterEach(() => {
  lent.clear();
  removeTreeSync(root);
});

const prendre = (station: string, takeOver?: { host: string; since: string }) => WorkspaceLock.acquire(path, '0.0.0-test', SINCE, { station, ...(takeOver ? { takeOver } : {}) });
const reprendre = () => prendre('poste-b', { host: 'poste-a', since: SINCE });

describe('verrou repris puis refermé ailleurs', () => {
  it('reprise vue pendant que l’autre poste tient l’espace : évincé, et encore après sa fermeture', () => {
    const a = prendre('poste-a');
    expect(a.stillOwned()).toBe(true);
    const b = reprendre();
    expect(a.stillOwned()).toBe(false);
    b.release();
    expect(a.stillOwned()).toBe(false);
  });

  it('reprise et fermeture passées inaperçues : évincé dès la première lecture, dossier du verrou retiré ou resté vide', () => {
    const a = prendre('poste-a');
    reprendre().release();
    expect(a.stillOwned()).toBe(false);
    a.release();
    const c = prendre('poste-a');
    reprendre().release();
    mkdirSync(path);
    expect(c.stillOwned()).toBe(false);
  });

  it('reprise échouée ailleurs, verrou remis : la main est rendue, même si l’éviction avait été constatée', () => {
    const a = prendre('poste-a');
    const b = reprendre();
    expect(a.stillOwned()).toBe(false);
    expect(b.restoreTakenOver()).toBe(true);
    expect(a.stillOwned()).toBe(true);
  });
});

describe('espace momentanément injoignable', () => {
  /** Rend chaque forme de coupure, puis le retour. */
  const coupures: [string, () => () => void][] = [
    ['dossier de l’Espace de travail introuvable', () => {
      renameSync(dir, `${dir}-ailleurs`);
      return () => renameSync(`${dir}-ailleurs`, dir);
    }],
    ['point de montage resté vide', () => {
      renameSync(dir, `${dir}-ailleurs`);
      mkdirSync(dir);
      return () => {
        rmdirSync(dir);
        renameSync(`${dir}-ailleurs`, dir);
      };
    }],
  ];
  // Erreur du système autre que « introuvable » (ELOOP) : un lien sur lui-même ; les liens demandent un droit sous Windows.
  if (process.platform !== 'win32') {
    coupures.push(['erreur du système', () => {
      renameSync(path, `${path}-ailleurs`);
      symlinkSync(path, path);
      return () => {
        unlinkSync(path);
        renameSync(`${path}-ailleurs`, path);
      };
    }]);
  }

  it.each(coupures)('%s : personne n’est évincé, pendant ni après', (_nom, couper) => {
    const a = prendre('poste-a');
    const revenir = couper();
    expect(a.stillOwned()).toBe(true);
    expect(a.stillOwned()).toBe(true);
    revenir();
    expect(a.stillOwned()).toBe(true);
  });

  it('partage lent, qui revient entre deux lectures : personne n’est évincé', () => {
    const a = prendre('poste-a');
    const jeton = join(path, readdirSync(path)[0]!);
    // Le jeton seul, puis le jeton et le dossier du verrou, ne répondent pas à la première lecture.
    for (const dossier of [0, 1]) {
      lent.set(jeton, 1).set(path, dossier);
      expect(a.stillOwned(), `dossier du verrou : ${dossier}`).toBe(true);
      expect([...lent.values()]).toEqual([0, 0]);
      expect(a.stillOwned()).toBe(true);
    }
  });

  it.each(coupures)('%s : un poste déjà évincé ne reprend pas la main', (_nom, couper) => {
    const a = prendre('poste-a');
    const b = reprendre();
    expect(a.stillOwned()).toBe(false);
    const revenir = couper();
    expect(a.stillOwned()).toBe(false);
    revenir();
    b.release();
    expect(a.stillOwned()).toBe(false);
  });
});
