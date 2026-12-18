/**
 * SM-18 (§27, UC-13) — Enveloppe 2 du fichier de méthode : tous ses membres, empreinte de toute l'enveloppe, phrases d'ARB-I-24,
 * enveloppe 1 inchangée à l'octet. Logique pure (aucun espace, aucun écran).
 */
import { describe, expect, it } from 'vitest';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { buildPack, parsePack, serializePack, type MethodPack } from '../../src/core/studio/pack';
import { definitionV2Essai } from '../helpers/journal-technique';

const ABIME = 'Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié.';
const FUTUR = 'Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié.';
const UID = '8f3c2f0e-1b7a-4d55-9a0e-2f6f6c1d7a10';
const META = { author: 'Camille Martin', exportedAt: '2026-11-10T08:00:00.000Z', software: { name: 'Project OS', version: '0.9.0' } };
const V2 = {
  uid: UID,
  derivedFrom: { key: 'builtin.phases', version: '1.0.0' },
  note: 'Première version publiée',
  appliesTo: 'Projets de moins de 50 000 €',
  publishedAt: '2026-11-09T09:00:00.000Z',
  dependencies: [{ kind: 'document_template' as const, typeKey: 'document', sha256: 'a'.repeat(64) }],
};
const def2 = (): MethodDefinition => definitionV2Essai('user.sm18') as MethodDefinition;
const def1 = (): MethodDefinition => ({ ...structuredClone(phasesMethod), key: 'user.sm18_v1', version: '1.0.0', name: 'Méthode v1' }) as MethodDefinition;
const refus = (f: () => unknown): string => {
  try {
    f();
  } catch (e) {
    return (e as { message: string }).message;
  }
  throw new Error('aucun refus');
};
const withoutChecksum = (p: MethodPack): Record<string, unknown> => {
  const { checksum: _c, ...rest } = p as MethodPack & { checksum: string };
  return rest;
};
/** Refait l'empreinte de toute l'enveloppe après une retouche : un fichier modifié par quelqu'un qui sait la recalculer. */
const reseal = (p: Record<string, unknown>): string => serializePack({ ...p, checksum: checksumOf(withoutChecksum(p as unknown as MethodPack)) } as unknown as MethodPack);

describe('SM-18 — enveloppe 2 : tous ses membres', () => {
  const pack = buildPack(def2(), { ...META, v2: V2 }, checksumOf);
  it('une méthode au format 2 s’exporte en enveloppe 2 avec requires, empreinte de la méthode, version publiée, À quels projets, identité, filiation, dépendances', () => {
    expect(pack.formatVersion).toBe(2);
    expect(pack.author).toBe('Camille Martin');
    expect(pack.requires).toEqual({ methodFormat: 2, modules: expect.any(Array) });
    expect(pack.methodChecksum).toBe(checksumOf(def2()));
    expect(pack.release).toEqual({ publishedAt: V2.publishedAt, note: V2.note });
    expect(pack.about).toEqual({ appliesTo: V2.appliesTo });
    expect(pack.lineage).toEqual({ uid: UID, derivedFrom: V2.derivedFrom });
    expect(pack.dependencies).toEqual(V2.dependencies);
  });
  it('l’empreinte couvre toute l’enveloppe, pas la définition seule', () => {
    expect(pack.checksum).toBe(checksumOf(withoutChecksum(pack)));
    expect(pack.checksum).not.toBe(checksumOf(def2()));
  });
  it('sans rien de plus que la méthode : les valeurs vides du format (aucune identité, aucune note)', () => {
    const bare = buildPack(def2(), META, checksumOf);
    expect(bare.lineage).toEqual({ uid: null, derivedFrom: null });
    expect(bare.release).toEqual({ publishedAt: null, note: '' });
    expect(bare.about).toEqual({ appliesTo: '' });
    expect(bare.dependencies).toEqual([]);
  });
  it('relu : mêmes membres, même méthode, même empreinte', () => {
    const read = parsePack(serializePack(pack), checksumOf).pack;
    expect(read.lineage).toEqual(pack.lineage);
    expect(read.release).toEqual(pack.release);
    expect(read.checksum).toBe(pack.checksum);
    expect(checksumOf(read.method)).toBe(pack.methodChecksum);
  });
  it('une dépendance mal formée est refusée', () => {
    const bad = { ...pack, dependencies: [{ kind: 'document_template', typeKey: 'document', sha256: 'pas-une-empreinte' }] };
    expect(refus(() => parsePack(reseal(bad as unknown as Record<string, unknown>), checksumOf))).toBe('Le fichier de méthode est mal formé.');
  });
});

describe('SM-18 critère (2) — fichier abîmé ou modifié : la phrase, rien d’autre', () => {
  const pack = buildPack(def2(), { ...META, v2: V2 }, checksumOf);
  const text = serializePack(pack);
  it.each([
    ['la note de version', (t: string) => t.replace('Première version publiée', 'Version retouchée')],
    ['À quels projets', (t: string) => t.replace('Projets de moins de 50 000 €', 'Tous les projets')],
    ['l’identité', (t: string) => t.replace(UID, '11111111-2222-4333-8444-555555555555')],
    ['le nom de la personne', (t: string) => t.replace('Camille Martin', 'Une autre personne')],
    ['la définition', (t: string) => t.replace('Méthode SM-13', 'Méthode retouchée')],
  ])('%s changé(e) sans refaire l’empreinte', (_n, edit) => {
    const edited = edit(text);
    expect(edited).not.toBe(text);
    expect(refus(() => parsePack(edited, checksumOf))).toBe(ABIME);
  });
  it('fichier coupé : la même phrase', () => {
    expect(refus(() => parsePack(text.slice(0, Math.floor(text.length / 2)), checksumOf))).toBe(ABIME);
  });
  it('enveloppe 1 : empreinte de la définition seule, même phrase', () => {
    const t = serializePack(buildPack(def1(), META, checksumOf)).replace('Méthode v1', 'Méthode retouchée');
    expect(refus(() => parsePack(t, checksumOf))).toBe(ABIME);
  });
  it('empreinte de la méthode incohérente avec la méthode, enveloppe refaite : la même phrase', () => {
    const forged = { ...pack, methodChecksum: 'b'.repeat(64) };
    expect(refus(() => parsePack(reseal(forged as unknown as Record<string, unknown>), checksumOf))).toBe(ABIME);
  });
});

describe('SM-18 critère (3) — version future : la phrase d’ARB-I-24', () => {
  const pack = buildPack(def2(), { ...META, v2: V2 }, checksumOf);
  it('enveloppe de version 3', () => {
    const t = serializePack({ ...pack, formatVersion: 3 } as unknown as MethodPack);
    expect(refus(() => parsePack(t, checksumOf))).toBe(FUTUR);
  });
  it('enveloppe 2 qui exige un format de méthode plus récent', () => {
    const future = { ...pack, requires: { ...pack.requires, methodFormat: 3 } };
    expect(refus(() => parsePack(reseal(future as unknown as Record<string, unknown>), checksumOf))).toBe(FUTUR);
  });
  it('définition d’un format inconnu : la même phrase, seule', () => {
    const def3 = { ...def2(), formatVersion: 3 } as unknown as MethodDefinition;
    const sealed = { ...pack, method: def3, methodChecksum: checksumOf(def3) };
    expect(refus(() => parsePack(reseal(sealed as unknown as Record<string, unknown>), checksumOf))).toBe(FUTUR);
  });
});

describe('SM-18 — enveloppe 1 : inchangée à l’octet', () => {
  /** Copie figée de la fabrication d'avant ce lot : un poste « avant Studio » lit ce que ce poste écrit pour une méthode v1. */
  const frozen = (def: MethodDefinition): string =>
    `${JSON.stringify({ format: 'project-os/method-pack', formatVersion: 1, exportedAt: META.exportedAt, author: META.author, software: META.software, checksum: checksumOf(def), method: def, dependencies: [] }, null, 2)}\n`;
  it('une v1 s’exporte exactement comme avant, même avec des membres de l’enveloppe 2 fournis', () => {
    expect(serializePack(buildPack(def1(), META, checksumOf))).toBe(frozen(def1()));
    expect(serializePack(buildPack(def1(), { ...META, v2: V2 }, checksumOf))).toBe(frozen(def1()));
  });
  it('une enveloppe 1 qui déclare des dépendances reste refusée', () => {
    const p = { ...buildPack(def1(), META, checksumOf), dependencies: [{ kind: 'document_template' }] };
    expect(refus(() => parsePack(serializePack(p as unknown as MethodPack), checksumOf))).toContain('dépendances');
  });
});
