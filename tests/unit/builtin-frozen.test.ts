/**
 * Les versions fournies déjà diffusées sont figées : leur empreinte ne doit jamais changer.
 * Pour faire évoluer une méthode fournie, créer une nouvelle version (voir simple.ts).
 * Les versions courantes sont aussi épinglées : elles sont composées de configurations recommandées de modules,
 * dont toute modification doit donner lieu à une nouvelle version (et non modifier une version déjà diffusée).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../../src/core/domain/canonical';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';

const FROZEN: Record<string, string> = {
  'builtin.simple@1.0.0': '2c24eeeb63af8aa2891374a4bb721ab79610986a16799174cf4c1c0c1df0cfc7',
  'builtin.simple@1.1.0': '060c3c3e6d9af7934fd85b2b22a337bd240ab73e0e06c0e07b9e6dbfba117506',
  'builtin.simple@1.2.0': '3071d59028d89d3a605133020989176a53691339362c2d8e5a9542711282b4fc',
  'builtin.simple@1.3.0': 'bf95f8736bef0c60f3b81fe857a4d49577ee3cfc56f7a370b832ef2ac1e5b171',
  'builtin.simple@1.4.0': '1ca015bdc8d11a17303cdade13e5a12b18cc71d24bc9dfe637737f4193aec9f8',
  'builtin.phases@1.0.0': '22a5bce0acc729e2ac64252f50261f50fabc195c42f798c32f08cdb622889e72',
  'builtin.phases@1.1.0': '9357b62f708ac303410899ade5b59cbeed99080959c23b56d0752f2628ed181e',
  'builtin.blank@1.0.0': '266b9e025006d32fc30ba5a03b56c9ad7171a74f204f85269c6166da0b309023',
};

/** Versions courantes (empreinte mise à jour uniquement en même temps que le numéro de version). */
const CURRENT: Record<string, string> = {
  'builtin.simple@1.5.0': '3cc99991403daf96ca836548dcd184aa5a41bb9083a0f4fb08385a9b640ed70d',
  'builtin.phases@1.2.0': '5d762eac71eb2df08d15a186ac204b2e371a13c0337023c7078eeec1eb1a0b52',
};

describe('méthodes fournies figées', () => {
  it('chaque version figée garde son empreinte', () => {
    for (const [id, expected] of Object.entries(FROZEN)) {
      const def = BUILTIN_METHODS.find((m) => `${m.key}@${m.version}` === id);
      expect(def, id).toBeDefined();
      expect(createHash('sha256').update(canonicalJson(def)).digest('hex'), id).toBe(expected);
    }
  });

  it('chaque version courante garde son empreinte tant que son numéro ne change pas', () => {
    for (const [id, expected] of Object.entries(CURRENT)) {
      const def = BUILTIN_METHODS.find((m) => `${m.key}@${m.version}` === id);
      expect(def, id).toBeDefined();
      expect(createHash('sha256').update(canonicalJson(def)).digest('hex'), id).toBe(expected);
    }
  });

  it('toutes les versions fournies sont épinglées', () => {
    const pinned = new Set([...Object.keys(FROZEN), ...Object.keys(CURRENT)]);
    expect(BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`).filter((id) => !pinned.has(id))).toEqual([]);
  });

  it('aucune version fournie en double', () => {
    const ids = BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
