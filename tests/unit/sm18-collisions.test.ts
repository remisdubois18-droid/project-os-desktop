/**
 * SM-18 (§27) critère (4) — un essai par collision, puis dépendances et modules exigés. Logique pure.
 */
import { describe, expect, it } from 'vitest';
import { checkDependencies, classifyCollision, importRoute, unknownModules, type CollisionFacts } from '../../src/core/studio/pack-import';

const FILE = { key: 'user.atelier', name: 'Atelier', version: '1.1.0', checksum: 'c1'.repeat(32), uid: 'uid-a' };
const facts = (over: Partial<CollisionFacts> = {}): CollisionFacts => ({ sameKey: [], uidOfKey: null, otherKeyOfUid: null, ...over });
const v = (version: string, checksum: string, status: 'published' | 'draft' = 'published') => ({ version, status, checksum });

describe('SM-18 (4) — collisions', () => {
  it('clé absente, identité absente : méthode nouvelle', () => {
    expect(classifyCollision(FILE, facts())).toMatchObject({ install: 'absent', collision: 'none' });
  });
  it('même clé et même version, même contenu : rien ne change', () => {
    expect(classifyCollision(FILE, facts({ sameKey: [v('1.1.0', FILE.checksum)], uidOfKey: 'uid-a' }))).toMatchObject({ install: 'identical' });
  });
  it('même clé et même version, autre contenu : refus', () => {
    const r = classifyCollision(FILE, facts({ sameKey: [v('1.1.0', 'autre')], uidOfKey: 'uid-a' }));
    expect(r).toMatchObject({ install: 'conflict' });
    expect(r.message).toContain('jamais remplacée');
  });
  it('même clé et même version, brouillon : refus', () => {
    const r = classifyCollision(FILE, facts({ sameKey: [v('1.1.0', FILE.checksum, 'draft')] }));
    expect(r).toMatchObject({ install: 'conflict' });
    expect(r.message).toContain('brouillon');
  });
  it('même identité, version absente : nouvelle version de la méthode existante', () => {
    const r = classifyCollision(FILE, facts({ sameKey: [v('1.0.0', 'x')], uidOfKey: 'uid-a' }));
    expect(r).toMatchObject({ install: 'absent', collision: 'new_version' });
    expect(r.message).toContain('Atelier');
    expect(r.message).toContain('1.1.0');
  });
  it('autre identité, même clé : autre méthode, refus tant qu’une autre clé n’est pas choisie', () => {
    const r = classifyCollision(FILE, facts({ sameKey: [v('1.0.0', 'x')], uidOfKey: 'uid-b' }));
    expect(r).toMatchObject({ install: 'conflict', collision: 'other_method' });
    expect(r.message).toContain('autre nom court');
  });
  it('identité absente du fichier : règle actuelle, par clé et version', () => {
    expect(classifyCollision({ ...FILE, uid: null }, facts({ sameKey: [v('1.0.0', 'x')], uidOfKey: 'uid-a' }))).toMatchObject({ install: 'absent', collision: 'unknown' });
  });
  it('identité absente de l’espace : règle actuelle, par clé et version', () => {
    expect(classifyCollision(FILE, facts({ sameKey: [v('1.0.0', 'x')], uidOfKey: null }))).toMatchObject({ install: 'absent', collision: 'unknown' });
  });
  it('même identité déjà portée par une autre clé de l’espace : refus', () => {
    const r = classifyCollision(FILE, facts({ otherKeyOfUid: 'user.autre' }));
    expect(r).toMatchObject({ install: 'conflict', collision: 'other_key' });
    expect(r.message).toContain('user.autre');
  });
  it('même clé, même version et même contenu mais autre identité : rien ne change (le contenu est déjà là)', () => {
    expect(classifyCollision(FILE, facts({ sameKey: [v('1.1.0', FILE.checksum)], uidOfKey: 'uid-b' }))).toMatchObject({ install: 'identical' });
  });
});

describe('SM-18 — dépendances par empreinte (§22)', () => {
  const dep = (typeKey: string, sha256: string) => ({ kind: 'document_template' as const, typeKey, sha256 });
  const label = (k: string) => (k === 'document' ? 'Document' : k);
  it('modèle présent avec la même empreinte : rien à dire', () => {
    expect(checkDependencies([dep('document', 'aa')], () => ({ published: ['zz', 'aa'] }), label)).toEqual({ blocking: [], toCheck: [] });
  });
  it('aucun modèle de ce type : à vérifier, jamais bloquant', () => {
    const r = checkDependencies([dep('document', 'aa')], () => null, label);
    expect(r.blocking).toEqual([]);
    expect(r.toCheck).toHaveLength(1);
    expect(r.toCheck[0]).toContain('Document');
    expect(r.toCheck[0]).not.toContain('aa');
  });
  it('modèle présent avec une autre empreinte : bloquant, sans empreinte à l’écran', () => {
    const r = checkDependencies([dep('document', 'aa')], () => ({ published: ['bb'] }), label);
    expect(r.toCheck).toEqual([]);
    expect(r.blocking).toHaveLength(1);
    expect(r.blocking[0]).toContain('Document');
    expect(r.blocking[0]).not.toMatch(/aa|bb/);
  });
  it('plusieurs : chacune dans sa liste', () => {
    const lookup = (k: string) => (k === 'a' ? { published: ['x'] } : k === 'b' ? null : { published: ['bon'] });
    const r = checkDependencies([dep('a', 'bon'), dep('b', 'bon'), dep('c', 'bon')], lookup, label);
    expect(r.blocking).toHaveLength(1);
    expect(r.toCheck).toHaveLength(1);
  });
});

describe('SM-18 — modules exigés', () => {
  it('rend ceux que ce poste ne connaît pas, dans l’ordre du fichier', () => {
    expect(unknownModules(['risks', 'futur', 'finance', 'autre'], (id) => id === 'risks' || id === 'finance')).toEqual(['futur', 'autre']);
    expect(unknownModules([], () => false)).toEqual([]);
  });
});

describe('SM-18 (7) — chemin d’import et avertissement « sur ce poste seulement » (droits de SM-12 (3))', () => {
  it('témoin : avec le droit de partager et un fichier v1, l’import est celui d’avant (répliqué)', () => {
    expect(importRoute({ canShare: true, envelope: 1, hasIdentity: false, hasDefinition: true })).toEqual({ call: 'methods.importDefinition', localOnly: false });
  });
  it('sans le droit de partager : fichier local, avertissement', () => {
    expect(importRoute({ canShare: false, envelope: 1, hasIdentity: false, hasDefinition: true })).toEqual({ call: 'studio.importPack', localOnly: true });
    expect(importRoute({ canShare: false, envelope: 2, hasIdentity: true, hasDefinition: true })).toEqual({ call: 'studio.importPack', localOnly: true });
  });
  it('enveloppe 2 avec identité : le fichier porte ce que la définition seule perdrait, donc import local, avertissement', () => {
    expect(importRoute({ canShare: true, envelope: 2, hasIdentity: true, hasDefinition: true })).toEqual({ call: 'studio.importPack', localOnly: true });
  });
  it('enveloppe 2 sans identité : comme une v1', () => {
    expect(importRoute({ canShare: true, envelope: 2, hasIdentity: false, hasDefinition: true })).toEqual({ call: 'methods.importDefinition', localOnly: false });
  });
  it('aperçu sans définition (erreurs) : toujours le chemin du fichier', () => {
    expect(importRoute({ canShare: true, envelope: 1, hasIdentity: false, hasDefinition: false })).toEqual({ call: 'studio.importPack', localOnly: true });
  });
});
