/**
 * STU-05 (audit du 21/12/2026, D-470) — conversion d'une méthode au format 2 (`src/core/domain/method-convert.ts`) : sans perte, pour
 * toutes les méthodes livrées ; et ce qu'un logiciel qui ne lit que le format 1 dit du fichier.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { toFormat2 } from '../../src/core/domain/method-convert';
import { diffMethods } from '../../src/core/domain/method-diff';
import { interpretMethod, minimalForm } from '../../src/core/domain/method-reader';
import { methodBoundIssues, validateMethodDefinition } from '../../src/core/domain/method-validation';
import { BUILTIN_METHODS, phasesMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { buildPack, parsePack, serializePack, withSignature } from '../../src/core/studio/pack';

type Json = Record<string, any>;
const LIVREES: readonly MethodDefinition[] = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)];
const FORMAT_1 = LIVREES.filter((d) => d.formatVersion === 1);
const nom = (d: MethodDefinition) => `${d.key}@${d.version}`;
const checksumOf = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex');
const meta = { author: 'Camille', exportedAt: '2026-12-22T10:00:00.000Z', software: { name: 'Project OS', version: '0.9.1' } };
const sansModele = (d: MethodDefinition) => {
  const { definition: _d, formatVersion: _f, ...reste } = interpretMethod(d);
  void _d;
  void _f;
  return reste;
};

describe('STU-05 : conversion au format 2 sans perte', () => {
  it('chaque méthode livrée au format 1 : seul le numéro de format change ; valide, dans les bornes, entrée intacte', () => {
    expect(FORMAT_1.length).toBeGreaterThan(40);
    for (const def of FORMAT_1) {
      const avant = canonicalJson(def);
      const apres = toFormat2(def);
      expect(apres, nom(def)).toEqual({ ...def, formatVersion: 2 });
      expect(canonicalJson(def)).toBe(avant);
      const v = validateMethodDefinition(apres);
      expect(v.issues, nom(def)).toEqual([]);
      // Ce que le schéma relit est exactement ce qui est écrit : rien d'ajouté, rien de perdu.
      expect(canonicalJson(v.definition)).toBe(canonicalJson(apres));
      expect(methodBoundIssues(apres)).toEqual(methodBoundIssues(def));
    }
  });

  it('même méthode pour le moteur, et « Ce qui change » ne montre rien', () => {
    for (const def of FORMAT_1) {
      const apres = toFormat2(def);
      expect(sansModele(apres), nom(def)).toEqual(sansModele(def));
      expect(diffMethods(def, apres).changes, nom(def)).toEqual([]);
    }
  });

  it('déjà au format 2 : rendue telle quelle, aux membres vides près ; idempotente', () => {
    for (const def of LIVREES) {
      const une = toFormat2(def);
      expect(toFormat2(une)).toEqual(une);
      if (def.formatVersion === 2) expect(une, nom(def)).toEqual(minimalForm(def).formatVersion === 2 ? minimalForm(def) : { ...minimalForm(def), formatVersion: 2 });
    }
    const vides = { ...structuredClone(phasesMethod), formatVersion: 2, deliverables: [], durationUnit: 'calendar' } as MethodDefinition;
    expect(toFormat2(vides)).toEqual({ ...phasesMethod, formatVersion: 2 });
  });

  it('définition ancienne d’une forme inattendue : jamais d’exception, jamais déclarée au format 2 si elle n’y est pas valide', () => {
    const base = () => structuredClone(phasesMethod) as Json;
    for (const pose of [(d: Json) => (d.cleFuture = 1), (d: Json) => (d.name = ''), (d: Json) => (d.phases = 'a'), (d: Json) => (d.phases = [null]), (d: Json) => delete d.formatVersion, (d: Json) => (d.formatVersion = '1')]) {
      const d = base();
      pose(d);
      expect(toFormat2(d as never)).toEqual(d);
    }
    expect(toFormat2({} as never)).toEqual({});
  });
});

describe('STU-05 : fichier d’une méthode convertie', () => {
  const convertie = { ...toFormat2(phasesMethod), key: 'user.stu05', version: '1.1.0' };

  it('enveloppe 2 : elle peut porter une signature ; relue à l’identique', () => {
    const pack = buildPack(convertie, meta, checksumOf);
    expect(pack.formatVersion).toBe(2);
    expect(() => withSignature(pack, { v: 1 })).not.toThrow();
    expect(parsePack(serializePack(pack), checksumOf)).toMatchObject({ issues: [], pack: { method: convertie } });
  });

  it('un fichier au format 1 reste lu et rendu au format 1', () => {
    const texte = serializePack(buildPack({ ...phasesMethod, key: 'user.stu05' }, meta, checksumOf));
    expect(parsePack(texte, checksumOf).pack).toMatchObject({ formatVersion: 1, method: { formatVersion: 1 } });
  });

  it('un logiciel qui ne lit que le format 1 : sa règle (copie figée de `d9773dcaa^:src/core/studio/pack.ts`) rend la phrase « version plus récente », avant toute lecture du contenu', () => {
    const lectureFormat1 = (text: string): void => {
      const head = JSON.parse(text) as { formatVersion?: unknown };
      if (typeof head.formatVersion === 'number' && head.formatVersion > 1) {
        throw new Error(`Ce pack a été créé par une version plus récente du logiciel (format ${head.formatVersion}) : mettez à jour Project OS pour l’importer.`);
      }
    };
    expect(() => lectureFormat1(serializePack(buildPack(convertie, meta, checksumOf)))).toThrow('Ce pack a été créé par une version plus récente du logiciel (format 2) : mettez à jour Project OS pour l’importer.');
  });
});
