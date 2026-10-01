/**
 * Fichiers d'essai tiers (décision du propriétaire R-44) : intacts (empreintes de `PROVENANCE.md`), accompagnés de leur
 * licence et de leur provenance, sans fichier non listé ; rangés sous `tests/` seulement (l'installateur ne reprend que
 * `dist/**` et `package.json`).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LIBVISIO_SAMPLES, TIERS_DIR } from '../fixtures/formats/tiers';

const provenance = readFileSync(join(TIERS_DIR, 'PROVENANCE.md'), 'utf8');

describe('fichiers d’essai tiers repris sous licence libre (R-44)', () => {
  it('libvisio : chaque fichier listé dans PROVENANCE.md, empreinte identique (fichier intact), licence MPL 2.0 à côté, aucun fichier en plus', () => {
    const listed = [...provenance.matchAll(/^\| `([^`]+)` \|.*\| `([0-9a-f]{64})` \|$/gmu)].map((m) => ({ file: m[1]!, sha256: m[2]! }));
    expect(listed.map((l) => l.file).sort()).toEqual([...LIBVISIO_SAMPLES.map((s) => s.file), 'COPYING.MPL'].sort());
    for (const { file, sha256 } of listed) {
      expect(createHash('sha256').update(readFileSync(join(TIERS_DIR, file))).digest('hex'), file).toBe(sha256);
    }
    expect(readdirSync(TIERS_DIR).sort()).toEqual([...listed.map((l) => l.file), 'PROVENANCE.md'].sort());
    expect(readFileSync(join(TIERS_DIR, 'COPYING.MPL'), 'utf8')).toMatch(/^Mozilla Public License Version 2\.0/u);
    expect(provenance).toContain('49fb9d3a9d21d4374cad782925e48c577a41f5be');
  });

  it('jamais dans le produit livré : la configuration de l’installateur ne reprend que dist/** et package.json', () => {
    const builder = readFileSync(join(__dirname, '..', '..', 'electron-builder.yml'), 'utf8');
    const files = /^files:\n((?: {2}- .*\n)+)/mu.exec(builder)![1]!.trim().split('\n').map((l) => l.replace(/^\s*- /u, '').replace(/^'|'$/gu, ''));
    expect(files).toEqual(['dist/**/*', '!dist/**/*.map', 'package.json']);
  });
});
