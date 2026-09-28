/**
 * Chantier L, relance 3 (R2-L-2) — l'adaptateur ODF demande réellement le stockage sans compression de `mimetype` :
 * espion sur `writeEntries` de la couche commune, appelée par le rendu et par la copie anonymisée.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { odtAdapter } from '../../src/backend/modules/documents/odt';
import * as pkg from '../../src/backend/modules/documents/package';
import { identifyingMeta, writeOdt } from '../fixtures/formats/odf-builder';

vi.mock('../../src/backend/modules/documents/package', async (original) => {
  const real = await original<typeof import('../../src/backend/modules/documents/package')>();
  return { ...real, writeEntries: vi.fn(real.writeEntries) };
});

const dir = mkdtempSync(join(tmpdir(), 'formats-write-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('adaptateur ODF : écriture du paquet (formats:odt:generate)', () => {
  it('rendu et copie anonymisée : `mimetype` en tête ET stocké (arguments passés à writeEntries)', () => {
    const spy = vi.mocked(pkg.writeEntries);
    const file = writeOdt(join(dir, 'm.odt'), { meta: identifyingMeta() });
    odtAdapter.render(file, { scalars: {}, lists: {} }, join(dir, 'rendu.odt'));
    odtAdapter.anonymizedCopy(file, join(dir, 'copie.odt'));
    expect(spy).toHaveBeenCalledTimes(2);
    for (const call of spy.mock.calls) {
      expect(call[2]).toEqual(['mimetype']);
      expect(call[3]).toEqual(['mimetype']);
    }
  });
});
