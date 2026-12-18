/** Packs de méthode (UC-13), constructeur de conditions (UC-10) et aides d'édition (UC-07/08/09). */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../../src/core/domain/canonical';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod, simpleMethod_1_0_0 } from '../../src/core/methods/builtin';
import {
  buildPack,
  changeFieldType,
  declareAllTransitions,
  describeConditions,
  describeExpression,
  fromBuilder,
  makeFree,
  move,
  newField,
  newObjectType,
  newWorkflow,
  parsePack,
  removeObjectType,
  removeState,
  removeTypeField,
  removeWorkflow,
  serializePack,
  toBuilder,
  uniqueFieldKey,
  uniqueRefPrefix,
  type ConditionBuilder,
} from '../../src/core/studio';

const checksumOf = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex');
const meta = { author: 'Camille', exportedAt: '2026-09-26T10:00:00.000Z', software: { name: 'Project OS', version: '0.1.0' } };

describe('pack de méthode', () => {
  const def = { ...structuredClone(simpleMethod), key: 'user.partage', name: 'Méthode partagée' };

  it('aller-retour : la définition relue est identique', () => {
    const text = serializePack(buildPack(def, meta, checksumOf));
    const parsed = parsePack(text, checksumOf);
    expect(parsed.issues).toEqual([]);
    expect(canonicalJson(parsed.pack.method)).toBe(canonicalJson(def));
    expect(parsed.pack).toMatchObject({ format: 'project-os/method-pack', formatVersion: 1, author: 'Camille', dependencies: [] });
    expect(parsed.pack.checksum).toBe(checksumOf(def));
    // Accepte une marque d'ordre d'octets (fichier enregistré par un éditeur Windows).
    expect(parsePack(`﻿${text}`, checksumOf).pack.checksum).toBe(parsed.pack.checksum);
  });

  it('détecte un pack altéré après export', () => {
    const pack = JSON.parse(serializePack(buildPack(def, meta, checksumOf)));
    pack.method.name = 'Nom modifié à la main';
    expect(() => parsePack(JSON.stringify(pack), checksumOf)).toThrow(/Le fichier est abîmé ou a été modifié/);
  });

  it('refuse les fichiers inexploitables avec un message explicite', () => {
    expect(() => parsePack('pas du json', checksumOf)).toThrow(/Le fichier est abîmé ou a été modifié/);
    expect(() => parsePack(JSON.stringify({ format: 'autre' }), checksumOf)).toThrow(/n’est pas un fichier de méthode/);
    const pack = buildPack(def, meta, checksumOf);
    // SM-13 : l'enveloppe 2 est lue (elle porte une méthode au format 2) ; « version plus récente » commence à l'enveloppe 3.
    expect(() => parsePack(JSON.stringify({ ...pack, formatVersion: 3 }), checksumOf)).toThrow(/version plus récente/);
    expect(() => parsePack(JSON.stringify({ ...pack, formatVersion: 2 }), checksumOf)).toThrow(/mal formé/);
    expect(() => parsePack(JSON.stringify({ ...pack, checksum: 'abc' }), checksumOf)).toThrow(/mal formé/);
    expect(() => parsePack(JSON.stringify({ ...pack, dependencies: [{ kind: 'template' }] }), checksumOf)).toThrow(/dépendances/);
    const broken = { ...def, objectTypes: 'x' };
    expect(() => parsePack(JSON.stringify({ ...pack, method: broken, checksum: checksumOf(broken) }), checksumOf)).toThrow(/mal formée/);
  });

  it('retourne les incohérences de la méthode sans lever (aperçu)', () => {
    const incoherent = structuredClone(def);
    incoherent.views.push({ key: 'x', label: 'X', kind: 'list', typeKeys: ['inconnu'] });
    const parsed = parsePack(serializePack(buildPack(incoherent, meta, checksumOf)), checksumOf);
    expect(parsed.issues.map((i) => i.message)).toEqual(['La vue « X » cite un type inconnu : inconnu.']);
  });
});

describe('constructeur de conditions', () => {
  it('aller-retour « et » et « ou »', () => {
    const and: ConditionBuilder = {
      combinator: 'and',
      rows: [
        { field: 'responsable', op: 'filled' },
        { field: 'priorite', op: 'in', values: ['haute'] },
        { field: 'charge', op: 'gte', value: 2, message: 'Charge minimale : 2 jours.' },
        { field: 'description', op: 'empty' },
      ],
    };
    const conds = fromBuilder(and)!;
    expect(conds).toEqual([
      { op: 'filled', field: 'responsable' },
      { op: 'in', field: 'priorite', values: ['haute'] },
      { op: 'gte', field: 'charge', value: 2, message: 'Charge minimale : 2 jours.' },
      { op: 'not', condition: { op: 'filled', field: 'description' } },
    ]);
    expect(toBuilder(conds)).toEqual(and);
    const or: ConditionBuilder = { combinator: 'or', rows: and.rows.slice(0, 2) };
    expect(fromBuilder(or)).toEqual([{ op: 'any', conditions: conds.slice(0, 2) }]);
    expect(toBuilder(fromBuilder(or))).toEqual(or);
    expect(fromBuilder({ combinator: 'and', rows: [] })).toBeUndefined();
    expect(toBuilder(undefined)).toEqual({ combinator: 'and', rows: [] });
  });

  it('signale les structures trop complexes pour la forme à plat', () => {
    expect(toBuilder([{ op: 'any', conditions: [{ op: 'all', conditions: [{ op: 'filled', field: 'a' }] }] }])).toBeNull();
    expect(toBuilder([{ op: 'not', condition: { op: 'eq', field: 'a', value: 1 } }])).toBeNull();
  });

  it('décrit les conditions en français', () => {
    const fields = simpleMethod.objectTypes[0]!.fields;
    expect(describeConditions([{ op: 'filled', field: 'responsable' }, { op: 'eq', field: 'priorite', value: 'haute' }], { fields })).toBe(
      'Responsable est renseigné et Priorité est égal à « Haute »',
    );
    expect(describeConditions(undefined, { fields })).toBe('sans condition');
  });
});

describe('aides d’édition', () => {
  it('clés et préfixes uniques', () => {
    expect(uniqueFieldKey('Charge (j)', [])).toBe('charge_j');
    expect(uniqueFieldKey('Charge', [{ key: 'charge', label: 'x', type: 'text' }])).toBe('charge_2');
    expect(uniqueFieldKey('Titre', [])).toBe('titre');
    expect(uniqueFieldKey('Title', [])).toBe('title_2'); // clé réservée par le noyau
    expect(uniqueRefPrefix('Risque', ['A', 'D'])).toBe('R');
    expect(uniqueRefPrefix('Réunion', ['R'])).toBe('RE');
    expect(uniqueRefPrefix('1er jalon', [])).toBe('X');
  });

  it('change le type d’un champ sans garder de propriété incompatible', () => {
    const f = changeFieldType({ key: 'p', label: 'P', type: 'enum', options: [{ key: 'a', label: 'A' }], defaultValue: 'a' }, 'number');
    expect(f).toEqual({ key: 'p', label: 'P', type: 'number' });
    expect(newField([], 'Niveau', 'enum').options).toHaveLength(1);
  });

  it('réordonne sans perte', () => {
    expect(move(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
  });

  it('passe un workflow libre en transitions déclarées sans changer son comportement', () => {
    const wf = simpleMethod.workflows[0]!;
    const declared = declareAllTransitions(wf);
    expect(declared.transitions).toHaveLength(wf.states.length);
    expect(declared.transitions!.every((t) => t.from === '*')).toBe(true);
    expect(makeFree(declared)).toEqual(wf);
  });

  it('retire un état et les transitions qui en dépendent', () => {
    const wf = simpleMethod.workflows.find((w) => w.key === 'decision')!;
    const r = removeState(wf, 'prise');
    expect(r.states.map((s) => s.key)).toEqual(['a_instruire', 'abandonnee']);
    expect(r.transitions!.map((t) => [t.from, t.to])).toEqual([
      [['a_instruire'], 'abandonnee'],
      [['abandonnee'], 'a_instruire'],
    ]);
    expect(removeState(wf, 'a_instruire').initial).toBe('prise');
  });

  it('retire champs, types et workflows en gardant une méthode valide', () => {
    let def = removeTypeField(simpleMethod_1_0_0, 'action', 'echeance');
    expect(def.objectTypes[0]!.roles).not.toHaveProperty('due');
    expect(def.views[0]!.columns).not.toContain('echeance');
    // Incohérence restante laissée à la validation, qui l'explique : le calendrier n'a plus de date.
    expect(validateMethodDefinition(def).issues.map((i) => i.path)).toEqual(['views[3]']);
    def = removeTypeField(simpleMethod, 'action', 'priorite');
    expect(validateMethodDefinition(def).ok).toBe(true);
    def = removeObjectType(def, 'reunion');
    expect(def.views.find((v) => v.key === 'calendrier')!.typeKeys).toEqual(['action', 'mise_en_production']);
    expect(def.views.some((v) => v.key === 'reunions')).toBe(false);
    def = removeWorkflow(def, 'reunion');
    expect(validateMethodDefinition(def).ok).toBe(true);
    const def2 = removeWorkflow(simpleMethod, 'decision');
    expect(def2.objectTypes.find((t) => t.key === 'decision')!.workflow).toBeUndefined();
  });

  it('crée un type et un workflow génériques valides', () => {
    const wf = newWorkflow(simpleMethod.workflows, 'Suivi des opportunités');
    const t = newObjectType(simpleMethod, 'Opportunité', wf.key);
    const def = { ...simpleMethod, workflows: [...simpleMethod.workflows, wf], objectTypes: [...simpleMethod.objectTypes, t] };
    expect(t).toMatchObject({ key: 'opportunite', refPrefix: 'O', workflow: 'suivi_des_opportunites' });
    expect(validateMethodDefinition(def).ok).toBe(true);
  });
});

describe('constructeur : comparaison entre champs et formules (UC-11)', () => {
  it('conserve otherField dans l’aller-retour et le décrit', () => {
    const conds = [{ op: 'gte' as const, field: 'echeance', otherField: 'debut' }];
    const b = toBuilder(conds)!;
    expect(b.rows[0]).toEqual({ field: 'echeance', op: 'gte', otherField: 'debut' });
    expect(fromBuilder(b)).toEqual(conds);
    const fields = simpleMethod.objectTypes[0]!.fields;
    expect(describeConditions(conds, { fields })).toBe('Échéance est supérieur ou égal à Début');
  });
  it('décrit une formule en français', () => {
    const duree = simpleMethod.objectTypes[0]!.fields.find((f) => f.key === 'duree')!;
    expect(describeExpression(duree.formula!, { fields: simpleMethod.objectTypes[0]!.fields })).toBe('(jours entre Début et Échéance + 1)');
  });
});
