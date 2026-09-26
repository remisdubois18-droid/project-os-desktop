/**
 * Les versions fournies déjà diffusées sont figées : leur empreinte ne doit jamais changer.
 * Pour faire évoluer une méthode fournie, créer une nouvelle version (voir simple.ts).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../../src/core/domain/canonical';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';

const FROZEN: Record<string, string> = {
  'builtin.simple@1.0.0': '2c24eeeb63af8aa2891374a4bb721ab79610986a16799174cf4c1c0c1df0cfc7',
  'builtin.simple@1.1.0': '060c3c3e6d9af7934fd85b2b22a337bd240ab73e0e06c0e07b9e6dbfba117506',
  'builtin.simple@1.2.0': '3071d59028d89d3a605133020989176a53691339362c2d8e5a9542711282b4fc',
  'builtin.phases@1.0.0': '22a5bce0acc729e2ac64252f50261f50fabc195c42f798c32f08cdb622889e72',
  'builtin.blank@1.0.0': '266b9e025006d32fc30ba5a03b56c9ad7171a74f204f85269c6166da0b309023',
};

describe('méthodes fournies figées', () => {
  it('chaque version figée garde son empreinte', () => {
    for (const [id, expected] of Object.entries(FROZEN)) {
      const def = BUILTIN_METHODS.find((m) => `${m.key}@${m.version}` === id);
      expect(def, id).toBeDefined();
      expect(createHash('sha256').update(canonicalJson(def)).digest('hex'), id).toBe(expected);
    }
  });

  it('aucune version fournie en double', () => {
    const ids = BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
