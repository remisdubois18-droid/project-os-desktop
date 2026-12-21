/**
 * RCD-07 (audit du 21/12/2026, chantier Fiabilité des données) — sous Windows, un antivirus retient un instant les fichiers neufs :
 * le renommage du temporaire sur la cible échoue (EPERM, EBUSY, EACCES). Les écritures atomiques (`writeFileAtomic`, fichier de
 * clé, manifeste, réglages) réessaient maintenant comme le module des sauvegardes (`renameWithRetrySync`, déplacé dans
 * `util/files.ts`). Le blocage est simulé sur `renameSync` (comme `backup-restore-lecture-seule.test.ts`).
 */
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const F = vi.hoisted(() => ({ failures: 0, code: 'EPERM', calls: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const renameSync: typeof real.renameSync = (from, to) => {
    F.calls++;
    if (F.failures > 0) {
      F.failures--;
      throw Object.assign(new Error(`${F.code}: operation not permitted, rename`), { code: F.code, syscall: 'rename' });
    }
    real.renameSync(from, to);
  };
  return { ...real, renameSync, default: { ...real, renameSync } };
});

const { renameWithRetrySync, writeFileAtomic, writePrivateFileDurable, removeTreeSync } = await import('../../src/backend/util/files');

const dirs: string[] = [];
afterEach(() => {
  F.failures = 0;
  F.calls = 0;
  for (const d of dirs.splice(0)) removeTreeSync(d);
});
const dir = () => {
  const d = mkdtempSync(join(tmpdir(), 'pos-rcd07-'));
  dirs.push(d);
  return d;
};

describe('RCD-07 — renommage réessayé sur erreur passagère', () => {
  it('writeFileAtomic : deux EPERM puis succès ; la cible est écrite, aucun temporaire ne reste', () => {
    const d = dir();
    F.failures = 2;
    writeFileAtomic(join(d, 'project-os-key.json'), '{"cle":1}', { failure: 'échec' });
    expect(readFileSync(join(d, 'project-os-key.json'), 'utf8')).toBe('{"cle":1}');
    expect(F.calls).toBe(3);
    expect(readdirSync(d)).toEqual(['project-os-key.json']);
  });

  it('writePrivateFileDurable (réglages du poste) : EBUSY passager puis succès', () => {
    const d = dir();
    F.failures = 1;
    F.code = 'EBUSY';
    writePrivateFileDurable(join(d, 'settings.json'), '{}');
    expect(readFileSync(join(d, 'settings.json'), 'utf8')).toBe('{}');
    F.code = 'EPERM';
  });

  it('blocage durable : abandon après 8 nouveaux essais, erreur rendue, rien de remplacé ; autre erreur : pas de nouvel essai', () => {
    const d = dir();
    F.failures = 100;
    expect(() => writeFileAtomic(join(d, 'manifest.json'), 'x', { failure: 'Le manifeste n’a pas pu être écrit.' })).toThrow('Le manifeste n’a pas pu être écrit.');
    expect(F.calls).toBe(9);
    expect(readdirSync(d)).toEqual([]);
    F.failures = 1;
    F.code = 'ENOSPC';
    F.calls = 0;
    expect(() => renameWithRetrySync(join(d, 'a'), join(d, 'b'))).toThrow('ENOSPC');
    expect(F.calls).toBe(1);
    F.code = 'EPERM';
  });
});
