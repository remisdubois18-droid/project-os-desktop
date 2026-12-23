/**
 * SM-19 (§27, STU-5 b) — Dépendances de modèle du fichier de méthode : champ `deliverable`, document cité vérifié, empreinte qui
 * fait foi (constat 2 de D-196). Logique pure.
 */
import { describe, expect, it } from 'vitest';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { checkDependencies } from '../../src/core/studio/pack-import';
import { buildPack, parsePack, serializePack } from '../../src/core/studio/pack';
import { definitionV2Essai } from '../helpers/journal-technique';

const META = { author: 'Essai', exportedAt: '2026-11-11T08:00:00.000Z', software: { name: 'Project OS', version: '0.0.0' } };
const UID = '8f3c2f0e-1b7a-4d55-9a0e-2f6f6c1d7a10';
const def2 = (): MethodDefinition => definitionV2Essai('user.sm19') as MethodDefinition;
const dep = (typeKey: string, sha256: string, deliverable?: string) => ({ kind: 'document_template' as const, typeKey, sha256, ...(deliverable ? { deliverable } : {}) });
const label = (k: string) => (k === 'document' ? 'Document' : k);

describe('SM-19 — enveloppe : le champ « deliverable » d’une dépendance', () => {
  it('une dépendance rattachée à un document attendu s’exporte et se relit, empreinte comprise', () => {
    const pack = buildPack(def2(), { ...META, v2: { uid: UID, dependencies: [dep('document', 'a'.repeat(64), 'pv_recette')] } }, checksumOf);
    const read = parsePack(serializePack(pack), checksumOf).pack;
    expect((read as { dependencies: unknown[] }).dependencies).toEqual([dep('document', 'a'.repeat(64), 'pv_recette')]);
  });
  it('une enveloppe 2 déjà écrite, sans « deliverable », reste lisible', () => {
    const pack = buildPack(def2(), { ...META, v2: { uid: UID, dependencies: [dep('document', 'a'.repeat(64))] } }, checksumOf);
    expect(() => parsePack(serializePack(pack), checksumOf)).not.toThrow();
  });
});

describe('SM-19 — document cité par la dépendance', () => {
  const docs = (id: string) => ({ pv_recette: 'document' })[id];
  it('un document du fichier, de la même sorte : rien à dire', () => {
    expect(checkDependencies([dep('document', 'aa', 'pv_recette')], () => ({ published: ['aa'] }), label, docs)).toEqual({ blocking: [], toCheck: [] });
  });
  it('un document absent du fichier : bloquant, fichier incohérent', () => {
    const r = checkDependencies([dep('document', 'aa', 'inconnu')], () => ({ published: ['aa'] }), label, docs);
    expect(r.blocking).toHaveLength(1);
    expect(r.blocking[0]).toContain('Le fichier est incohérent');
    expect(r.blocking[0]).toContain('« Document »');
  });
  it('un document d’une autre sorte : bloquant', () => {
    expect(checkDependencies([dep('note', 'aa', 'pv_recette')], () => ({ published: ['aa'] }), label, docs).blocking).toHaveLength(1);
  });
});

describe('SM-19 — quelle empreinte fait foi (constat 2 de D-196, proposition réversible)', () => {
  it('égale à la dernière version publiée : rien à dire', () => {
    expect(checkDependencies([dep('document', 'v2')], () => ({ published: ['v1', 'v2'], latest: ['v2'] }), label)).toEqual({ blocking: [], toCheck: [] });
  });
  it('égale à une version publiée plus ancienne : « à vérifier », la méthode s’importe', () => {
    const r = checkDependencies([dep('document', 'v1')], () => ({ published: ['v1', 'v2'], latest: ['v2'] }), label);
    expect(r.blocking).toEqual([]);
    expect(r.toCheck).toEqual(['Une version plus récente du modèle de document « Document » existe dans cet Espace de travail : la méthode est importée, à vérifier après l’import.']);
  });
  it('égale à aucune version publiée : bloquant, comme avant', () => {
    expect(checkDependencies([dep('document', 'zz')], () => ({ published: ['v1', 'v2'], latest: ['v2'] }), label).blocking).toHaveLength(1);
  });
  it('plusieurs modèles de la même sorte : la dernière version de l’un d’eux suffit', () => {
    expect(checkDependencies([dep('document', 'b2')], () => ({ published: ['a1', 'a2', 'b2'], latest: ['a2', 'b2'] }), label)).toEqual({ blocking: [], toCheck: [] });
  });
  it('sans « latest » (appel d’avant) : toute empreinte publiée reste acceptée', () => {
    expect(checkDependencies([dep('document', 'v1')], () => ({ published: ['v1', 'v2'] }), label)).toEqual({ blocking: [], toCheck: [] });
  });
});
