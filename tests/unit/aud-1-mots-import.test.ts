/**
 * AUD-1 : le message d’un import qui rencontre un brouillon de même clé et de même version doit proposer un geste qui existe à l’écran.
 * Le Studio n’a aucun geste « Supprimer » pour un brouillon : il s’archive.
 */
import { describe, expect, it } from 'vitest';
import { classifyCollision } from '../../src/core/studio/pack-import';

describe('AUD-1 : message d’un brouillon en place à l’import', () => {
  it('propose d’archiver le brouillon, jamais de le supprimer', () => {
    const r = classifyCollision(
      { key: 'user.m', name: 'M', version: '1.0.0', checksum: 'a'.repeat(64), uid: null },
      { sameKey: [{ version: '1.0.0', status: 'draft', checksum: 'b'.repeat(64) }], uidOfKey: null, otherKeyOfUid: null },
    );
    expect(r.install).toBe('conflict');
    expect(r.message).toContain('archivez');
    expect(r.message).not.toMatch(/supprim/);
  });
});
