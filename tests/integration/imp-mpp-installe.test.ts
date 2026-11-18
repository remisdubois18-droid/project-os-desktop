/**
 * IMP-MPP, relance 1 (constat I5) — application installée : le lecteur `.mpp` n'est jamais fourni avec l'installateur
 * (question IMP-MPP-Q1 au propriétaire), donc `resources/mpp` n'existe pas. Le refus ne doit pas renvoyer l'utilisateur à
 * une préparation de développeur (« n'est pas préparé », `npm run prepare:mpp`) : il dit que le lecteur n'est pas fourni
 * avec cette installation et donne la conduite (XML de projet). Sans Java non plus, c'est ce refus qui prime.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/backend/app/packaged', () => ({ appIsPackaged: () => true }));

import { PosError } from '../../src/core/contracts/errors';
import { MPP_FALLBACK, mppStatus, readMpp } from '../../src/backend/modules/imports/mpp';

let resources: string;
const saved = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
beforeEach(() => {
  resources = mkdtempSync(join(tmpdir(), 'imp-mpp-installe-'));
  (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath = resources; // installation sans `mpp/`
});
afterEach(() => {
  (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath = saved;
  rmSync(resources, { recursive: true, force: true });
});
async function refused(promise: Promise<unknown>): Promise<PosError> {
  try { await promise; } catch (e) { if (e instanceof PosError) return e; throw e; }
  throw new Error('aucun refus');
}

describe('application installée sans lecteur .mpp', () => {
  it.each([
    ['Java présent', process.execPath],
    ['Java absent', null],
  ] as const)('%s : « non fourni avec cette installation », jamais « préparé », conduite XML de projet', async (_, java) => {
    const status = await mppStatus({ java });
    expect(status.state).toBe('missing');
    const e = await refused(readMpp(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), 10, { java }));
    expect(e.code).toBe('UNSUPPORTED');
    for (const message of [status.message, e.message]) {
      expect(message).toContain('n’est pas fourni avec cette installation');
      expect(message).toContain('enregistrez le planning en XML de projet depuis Microsoft Project');
      expect(message).not.toMatch(/préparé|prepare:mpp|Java 21/);
      expect(message).not.toContain(MPP_FALLBACK);
    }
  });
});
