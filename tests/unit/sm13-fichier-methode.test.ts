/**
 * SM-13 (11) — fichier de méthode : enveloppe 1 ou 2 (`src/core/studio/pack.ts`, fiche point 8).
 * Une v1 s'exporte en enveloppe 1, octet pour octet comme avant le Studio ; une v2 en enveloppe 2, refusée par un poste « avant
 * Studio » avec son message existant. Le critère est prouvé contre une COPIE FIGÉE des règles de lecture et de fabrication d'avant
 * Studio (`git show e70d7d68:src/core/studio/pack.ts`, lignes 47-65 et 76-95), jamais par l'exécution d'un logiciel d'avant Studio.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { KNOWN_FORMATS, checkCompatibility } from '../../src/core/extensions/manifest';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { METHOD_PACK_FORMAT_VERSION, METHOD_PACK_FORMAT_VERSION_MAX, buildPack, parsePack, serializePack } from '../../src/core/studio/pack';

const checksumOf = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex');
const meta = { author: 'Camille', exportedAt: '2026-11-10T10:00:00.000Z', software: { name: 'Project OS', version: '0.9.0' } };
const PHRASE = 'Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié.';
type Json = Record<string, any>;

const v1 = (): MethodDefinition => ({ ...structuredClone(phasesMethod), key: 'user.sm13_fichier', version: '1.0.0' });
const v2 = (): MethodDefinition => {
  const d = v1() as MethodDefinition & Json;
  d.formatVersion = 2;
  d.durationUnit = 'work';
  d.deliverables = [{ id: 'doc_note', label: 'Note', phase: null, typeKey: d.objectTypes[0]!.key, obligation: 'optional' }];
  return d;
};

/* Copie figée de `e70d7d68:src/core/studio/pack.ts` (fabrication : lignes 47-65). */
function fabricationAvantStudio(definition: unknown): string {
  const pack = { format: 'project-os/method-pack', formatVersion: 1, exportedAt: meta.exportedAt, author: meta.author, software: { ...meta.software }, checksum: checksumOf(definition), method: definition, dependencies: [] };
  return `${JSON.stringify(pack, null, 2)}\n`;
}
/* Copie figée de `e70d7d68:src/core/studio/pack.ts` (lecture : lignes 76-95, jusqu'au jugement de l'enveloppe). */
function lectureAvantStudio(text: string): { formatVersion: number; method: unknown } {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new Error('Le fichier n’est pas un fichier de méthode lisible (JSON invalide).');
  }
  const head = raw as { format?: unknown; formatVersion?: unknown } | null;
  if (typeof head !== 'object' || head === null || head.format !== 'project-os/method-pack') throw new Error('Ce fichier n’est pas un fichier de méthode Project OS.');
  if (typeof head.formatVersion === 'number' && head.formatVersion > 1) {
    throw new Error(`Ce pack a été créé par une version plus récente du logiciel (format ${head.formatVersion}) : mettez à jour Project OS pour l’importer.`);
  }
  if (head.formatVersion !== 1) throw new Error('Le fichier de méthode est mal formé.');
  return raw as { formatVersion: number; method: unknown };
}
const refus = (text: string): { message: string; details?: unknown } => {
  try {
    parsePack(text, checksumOf);
  } catch (e) {
    return e as { message: string; details?: unknown };
  }
  throw new Error('fichier accepté');
};
/** Enveloppe 1 : les membres d'avant ; enveloppe 2 (SM-18) : tous ses membres, sous l'empreinte de toute l'enveloppe ; autre : celle d'avant. */
const enveloppe = (formatVersion: number, method: unknown): string => {
  if (formatVersion !== 2) return JSON.stringify({ format: 'project-os/method-pack', formatVersion, exportedAt: meta.exportedAt, author: '', software: meta.software, checksum: checksumOf(method), method, dependencies: [] });
  const body = {
    format: 'project-os/method-pack', formatVersion: 2, exportedAt: meta.exportedAt, author: '', software: meta.software,
    requires: { methodFormat: 2, modules: [] }, method, methodChecksum: checksumOf(method), release: { publishedAt: null, note: '' },
    about: { appliesTo: '' }, lineage: { uid: null, derivedFrom: null }, dependencies: [],
  };
  return JSON.stringify({ ...body, checksum: checksumOf(body) });
};

describe('SM-13 (11) : fichier de méthode, enveloppe 1 ou 2', () => {
  it('une v2 s’exporte en enveloppe 2, relue à l’identique', () => {
    expect([METHOD_PACK_FORMAT_VERSION, METHOD_PACK_FORMAT_VERSION_MAX]).toEqual([1, 2]);
    const pack = buildPack(v2(), meta, checksumOf);
    expect(pack.formatVersion).toBe(2);
    // SM-18 : l'enveloppe 2 porte tous ses membres ; l'enveloppe 1 garde les siens (témoin plus bas).
    expect(Object.keys(pack)).toEqual(['format', 'formatVersion', 'exportedAt', 'author', 'software', 'requires', 'method', 'methodChecksum', 'release', 'about', 'lineage', 'dependencies', 'checksum']);
    const relu = parsePack(serializePack(pack), checksumOf);
    expect(relu.issues).toEqual([]);
    expect(relu.pack.formatVersion).toBe(2);
    expect(relu.pack.method).toEqual(v2());
    expect(relu.pack.methodChecksum).toBe(checksumOf(v2()));
  });

  it('la règle de lecture d’avant Studio (copie figée, `e70d7d68`) refuse l’enveloppe 2 par son message « …version plus récente… »', () => {
    const texte = serializePack(buildPack(v2(), meta, checksumOf));
    expect(() => lectureAvantStudio(texte)).toThrow('Ce pack a été créé par une version plus récente du logiciel (format 2) : mettez à jour Project OS pour l’importer.');
  });

  it('enveloppe et définition doivent s’accorder : enveloppe 1 porteuse d’une v2, enveloppe 2 porteuse d’une v1 → « mal formé »', () => {
    expect(refus(enveloppe(1, v2())).message).toBe('Le fichier de méthode est mal formé.');
    expect(refus(enveloppe(2, v1())).message).toBe('Le fichier de méthode est mal formé.');
    // Une v1 dont seul `formatVersion` vaut 2 est une v2 : elle voyage en enveloppe 2.
    const declaree2 = { ...v1(), formatVersion: 2 as const };
    expect(buildPack(declaree2, meta, checksumOf).formatVersion).toBe(2);
    expect(parsePack(enveloppe(2, declaree2), checksumOf).pack.method).toEqual(declaree2);
  });

  it('enveloppe 3 : la phrase d’ARB-I-24 (SM-18)', () => {
    // SM-18 (critère (3)) : la phrase d'ARB-I-24, la même que pour un format de méthode inconnu.
    expect(refus(enveloppe(3, v2())).message).toBe(PHRASE);
    expect(refus(enveloppe(99, v1())).message).toBe(PHRASE);
  });

  it('format de définition inconnu (3, ou clé inconnue) dans une enveloppe lue : phrase unique, seule', () => {
    for (const methode of [{ ...v2(), formatVersion: 3 }, { ...v2(), cleFuture: 1 }, { ...v1(), formatVersion: 2, cleFuture: 1 }]) {
      const e = refus(enveloppe(2, methode));
      expect(e.message).toBe(PHRASE);
      expect(JSON.stringify(e.details ?? [])).not.toMatch(/Unrecognized|Invalid/);
    }
    // Enveloppe 1 dont la définition déclare un format 3 : la phrase aussi (jamais un message technique).
    expect(refus(enveloppe(1, { ...v1(), formatVersion: 3 })).message).toBe(PHRASE);
  });

  it('définition sans `formatVersion` (ou seulement mal formée) dans une enveloppe 1 : « mal formée », comme aujourd’hui', () => {
    const sans: Json = { ...v1() };
    delete sans.formatVersion;
    expect(refus(enveloppe(1, sans)).message).toBe('La méthode contenue dans le fichier de méthode est mal formée.');
    expect(refus(enveloppe(1, { ...v1(), formatVersion: '2' })).message).toBe('La méthode contenue dans le fichier de méthode est mal formée.');
    expect(refus(enveloppe(1, { ...v1(), cleFuture: 1 })).message).toBe('La méthode contenue dans le fichier de méthode est mal formée.');
    expect(refus(enveloppe(1, { ...v1(), formatVersion: 1, durationUnit: 'work' })).message).toBe('La méthode contenue dans le fichier de méthode est mal formée.');
    expect(refus(enveloppe(2, { ...v2(), name: '' })).message).toBe('La méthode contenue dans le fichier de méthode est mal formée.');
  });

  it('TÉMOIN : une v1 exportée est identique à l’octet à la fabrication d’avant Studio, donc lisible par un poste « avant Studio »', () => {
    for (const def of [v1(), simpleMethod]) {
      const texte = serializePack(buildPack(def, meta, checksumOf));
      expect(texte).toBe(fabricationAvantStudio(def));
      const lu = lectureAvantStudio(texte);
      expect(lu.formatVersion).toBe(1);
      expect(lu.method).toEqual(def);
      expect(parsePack(texte, checksumOf).pack.method).toEqual(def);
    }
  });

  it('extensions : `KNOWN_FORMATS` lit 2, refuse 3', () => {
    expect(KNOWN_FORMATS['project-os/method-pack']).toBe(2);
    expect(KNOWN_FORMATS['project-os/method']).toBe(2);
    const m = (formats: Record<string, number>) => ({ compatibility: { minAppVersion: '0.0.0', formats } }) as never;
    expect(checkCompatibility(m({ 'project-os/method-pack': 2, 'project-os/method': 2 }), '0.9.0')).toEqual([]);
    expect(checkCompatibility(m({ 'project-os/method-pack': 1, 'project-os/method': 1 }), '0.9.0')).toEqual([]);
    expect(checkCompatibility(m({ 'project-os/method-pack': 3 }), '0.9.0')[0]!.message).toMatch(/version 3.*jusqu’à la version 2/);
    expect(checkCompatibility(m({ 'project-os/method': 3 }), '0.9.0')[0]!.message).toMatch(/version 3.*jusqu’à la version 2/);
  });
});
