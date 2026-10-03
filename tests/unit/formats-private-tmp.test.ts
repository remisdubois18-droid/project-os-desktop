/**
 * Aide d'essai `withPrivateTmp` (`tests/fixtures/formats/private-tmp.ts`) : dossier temporaire redirigé sur toute
 * plateforme (`TMPDIR`, `TEMP`, `TMP`), puis variables rétablies, y compris quand l'observateur ne peut pas être créé
 * (MC39-L-1).
 */
import { mkdtempSync, readdirSync, rmSync, watch } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { withPrivateTmp } from '../fixtures/formats/private-tmp';

const dir = mkdtempSync(join(tmpdir(), 'formats-private-tmp-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const VARS = ['TMPDIR', 'TEMP', 'TMP'] as const;
const snapshot = () => Object.fromEntries(VARS.map((k) => [k, process.env[k]]));

describe('withPrivateTmp', () => {
  it('redirige TMPDIR, TEMP et TMP pendant l’essai, observe les créations, puis rétablit les variables', async () => {
    const before = snapshot();
    const { result, tmp, created } = await withPrivateTmp(dir, async (t) => {
      expect(tmpdir()).toBe(t);
      for (const k of VARS) expect(process.env[k]).toBe(t);
      rmSync(mkdtempSync(join(tmpdir(), 'cree-par-essai-')), { recursive: true });
      return 'fait';
    });
    expect(result).toBe('fait');
    expect(created.some((n) => n.startsWith('cree-par-essai-'))).toBe(true);
    expect(readdirSync(tmp)).toEqual([]);
    expect(snapshot()).toEqual(before);
  });

  it('observateur impossible à créer : erreur rendue, essai non lancé, variables rétablies (MC39-L-1)', async () => {
    const before = snapshot();
    let ran = false;
    const failing = (() => {
      throw new Error('observateur refusé par l’essai');
    }) as unknown as typeof watch;
    await expect(
      withPrivateTmp(
        dir,
        async () => {
          ran = true;
        },
        failing,
      ),
    ).rejects.toThrow('observateur refusé par l’essai');
    expect(ran).toBe(false);
    expect(snapshot()).toEqual(before);
  });
});
