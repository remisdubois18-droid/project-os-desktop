/**
 * SEC-D-7 (lot SEC-01, chantier CH-81) : bornes résiduelles des entrées qui traversent la frontière JSON/IPC.
 * Les refus surviennent à la validation du schéma, avant tout gestionnaire — comme les contraintes déjà posées
 * sur les autres paramètres. Chaque borne est calibrée très au-delà de l'usage réel (listes d'un projet, clés
 * d'une méthode, contenu partageable) : seule une entrée anormale ou fabriquée est refusée.
 */
import { describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { FIELD_KEY_MAX, FIELD_VALUES_MAX_KEYS, FIELD_VALUE_OPTIONS_MAX, FIELD_VALUE_TEXT_MAX, METHOD_DEFINITION_MAX_BYTES } from '../../src/core/contracts/api/common';
import { IMPORT_MAX_ROWS } from '../../src/core/contracts/api/imports';
import { PROJECT_STATUSES, PROPOSAL_STATUSES } from '../../src/core/contracts/entities';
import { SHARED_CONTENT_MAX_BYTES } from '../../src/core/sync/protocol';

const parse = (method: string, params: unknown) => API_PARAM_SCHEMAS[method]!.safeParse(params).success;
const chars = (n: number) => 'x'.repeat(n);
const entries = (n: number, value: unknown = 'v') => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, value]));

describe('documents JSON transmis bornés (définitions, blocs de modules)', () => {
  /** Document sérialisé au-delà de la borne d'une définition (comme les packs qui les transportent). */
  const huge = () => ({ pad: chars(METHOD_DEFINITION_MAX_BYTES) });
  it('methods.validate / updateDraft / importDefinition : définition trop grande ou cyclique refusée', () => {
    expect(parse('methods.validate', { definition: huge() })).toBe(false);
    expect(parse('methods.updateDraft', { key: 'm', version: '1.0.0', definition: huge() })).toBe(false);
    expect(parse('methods.importDefinition', { definition: huge() })).toBe(false);
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(parse('methods.validate', { definition: cyclic })).toBe(false);
    // Une définition ordinaire reste transmise (la validation métier juge ensuite sa forme).
    expect(parse('methods.validate', { definition: { format: 'project-os/method' } })).toBe(true);
    expect(parse('methods.importDefinition', { definition: { format: 'project-os/method' } })).toBe(true);
  });
  it('methods.updateDraft : clé et version bornées comme la référence de méthode', () => {
    const base = { definition: {} };
    expect(parse('methods.updateDraft', { ...base, key: '', version: '1.0.0' })).toBe(false);
    expect(parse('methods.updateDraft', { ...base, key: chars(121), version: '1.0.0' })).toBe(false);
    expect(parse('methods.updateDraft', { ...base, key: 'm', version: chars(33) })).toBe(false);
    expect(parse('methods.updateDraft', { ...base, key: 'm', version: '1.0.0' })).toBe(true);
  });
  it('blocs de configuration des modules : même borne documentaire à la frontière', () => {
    expect(parse('risks.validateConfig', { block: huge() })).toBe(false);
    expect(parse('meetings.validateConfig', { block: huge() })).toBe(false);
    expect(parse('finance.validateConfig', { block: huge(), definition: huge() })).toBe(false);
    expect(parse('risks.validateConfig', { block: {}, definition: { format: 'project-os/method' } })).toBe(true);
    expect(parse('meetings.validateConfig', { block: {} })).toBe(true);
    expect(parse('finance.validateConfig', { block: {}, definition: { format: 'project-os/method' } })).toBe(true);
  });
});

describe('valeurs de champs bornées (items, projets, propositions, documents)', () => {
  const create = { projectId: 'p', typeKey: 'tache', title: 'T' };
  it('chaîne trop longue, options trop nombreuses, trop de clés, clé trop longue : refus', () => {
    expect(parse('items.create', { ...create, fields: { f: chars(FIELD_VALUE_TEXT_MAX + 1) } })).toBe(false);
    expect(parse('items.create', { ...create, fields: { f: Array(FIELD_VALUE_OPTIONS_MAX + 1).fill('o') } })).toBe(false);
    expect(parse('items.create', { ...create, fields: { f: [chars(FIELD_VALUE_TEXT_MAX + 1)] } })).toBe(false);
    expect(parse('items.create', { ...create, fields: entries(FIELD_VALUES_MAX_KEYS + 1) })).toBe(false);
    expect(parse('items.create', { ...create, fields: { [chars(FIELD_KEY_MAX + 1)]: 'v' } })).toBe(false);
    // Formes ordinaires — texte long réaliste, liste, nombre, booléen, effacement — acceptées.
    expect(parse('items.create', { ...create, fields: { f: 'v', g: ['a', 'b'], h: 12.5, i: true, j: null, k: chars(10_000) } })).toBe(true);
  });
});

describe('listes et clés des requêtes bornées', () => {
  it('items.list : `typeKeys` et `ids` de cardinalité bornée, clés de type bornées', () => {
    expect(parse('items.list', { projectId: 'p', ids: Array(5001).fill('i') })).toBe(false);
    expect(parse('items.list', { projectId: 'p', typeKeys: Array(501).fill('t') })).toBe(false);
    expect(parse('items.list', { projectId: 'p', typeKeys: [chars(201)] })).toBe(false);
    expect(parse('items.list', { projectId: 'p', typeKeys: ['tache'], ids: ['i1'] })).toBe(true);
  });
  it('clés de types, états et phases bornées (200 caractères, comme les clés de champs)', () => {
    expect(parse('items.create', { projectId: 'p', typeKey: chars(201), title: 'T' })).toBe(false);
    expect(parse('items.create', { projectId: 'p', typeKey: 'tache', title: 'T', phase: chars(201) })).toBe(false);
    expect(parse('items.transition', { id: 'i', rev: 1, to: chars(201) })).toBe(false);
    expect(parse('phases.decide', { projectId: 'p', rev: 1, phaseKey: chars(201), kind: 'approved' })).toBe(false);
    expect(parse('phases.plan', { projectId: 'p', phaseKey: chars(201), plannedEnd: null })).toBe(false);
    expect(parse('proposals.create', { projectId: 'p', sourceKind: 'import', targetTypeKey: chars(201), payload: { title: 'T' } })).toBe(false);
    expect(parse('items.transition', { id: 'i', rev: 1, to: 'en_cours' })).toBe(true);
    expect(parse('phases.decide', { projectId: 'p', rev: 1, phaseKey: 'cadrage', kind: 'approved' })).toBe(true);
  });
  it('filtres de statuts bornés au nombre d’états connus ; natures bornées comme à l’écriture', () => {
    expect(parse('projects.list', { status: Array(PROJECT_STATUSES.length + 1).fill('active') })).toBe(false);
    expect(parse('projects.list', { status: ['active', 'closed'] })).toBe(true);
    expect(parse('proposals.list', { projectId: 'p', status: Array(PROPOSAL_STATUSES.length + 1).fill('pending') })).toBe(false);
    expect(parse('proposals.list', { projectId: 'p', status: ['pending'], sourceKind: chars(65) })).toBe(false);
    expect(parse('proposals.list', { projectId: 'p', status: ['pending'], sourceKind: 'ai' })).toBe(true);
    expect(parse('links.list', { projectId: 'p', kind: chars(65) })).toBe(false);
    expect(parse('links.list', { projectId: 'p', kind: 'depends_on' })).toBe(true);
    expect(parse('history.list', { entityId: chars(65) })).toBe(false);
    expect(parse('history.list', { entityId: 'abc' })).toBe(true);
  });
  it('projects.migrate : correspondances d’états bornées en cardinalité et en clés', () => {
    const base = { id: 'p', rev: 1, toVersion: '1.0.0' };
    expect(parse('projects.migrate', { ...base, stateMappings: entries(201, { a: 'b' }) })).toBe(false);
    expect(parse('projects.migrate', { ...base, stateMappings: { tache: entries(201) } })).toBe(false);
    expect(parse('projects.migrate', { ...base, stateMappings: { [chars(201)]: { a: 'b' } } })).toBe(false);
    expect(parse('projects.migrate', { ...base, stateMappings: { tache: { a: chars(201) } } })).toBe(false);
    expect(parse('projects.migrate', { ...base, stateMappings: { tache: { ouvert: 'ferme' } } })).toBe(true);
  });
});

describe('dialogues du shell bornés', () => {
  it('filtres : cardinalité et longueurs bornées ; titre et chemins bornés', () => {
    const file = (over: object) => parse('shell.chooseFile', { filters: [{ name: 'F', extensions: ['txt'] }], ...over });
    expect(file({ filters: Array(51).fill({ name: 'F', extensions: ['txt'] }) })).toBe(false);
    expect(file({ filters: [{ name: chars(201), extensions: ['txt'] }] })).toBe(false);
    expect(file({ filters: [{ name: 'F', extensions: Array(51).fill('txt') }] })).toBe(false);
    expect(file({ filters: [{ name: 'F', extensions: [chars(21)] }] })).toBe(false);
    expect(file({ title: chars(1025) })).toBe(false);
    expect(file({ defaultPath: chars(1025) })).toBe(false);
    expect(parse('shell.openPath', { path: chars(4097) })).toBe(false);
    expect(parse('shell.showItemInFolder', { path: chars(4097) })).toBe(false);
    // Usage ordinaire : inchangé.
    expect(file({ title: 'Choisir', defaultPath: 'C:/docs' })).toBe(true);
    expect(parse('shell.openPath', { path: 'C:/docs/a.txt' })).toBe(true);
  });
});

describe('paramètres d’import bornés', () => {
  const target = { projectId: 'p' };
  it('valueMappings : cibles et valeurs lues bornées ; decisions : une par ligne importée', () => {
    const wide = entries(501, { a: 'b' });
    expect(parse('imports.preview', { target, sourcePath: 'C:/a.csv', typeKey: 't', settings: { valueMappings: wide } })).toBe(false);
    const deep = { state: entries(IMPORT_MAX_ROWS + 1) };
    expect(parse('imports.preview', { target, sourcePath: 'C:/a.csv', typeKey: 't', settings: { valueMappings: deep } })).toBe(false);
    const decisions = entries(IMPORT_MAX_ROWS + 1, 'skip');
    expect(parse('imports.preview', { target, sourcePath: 'C:/a.csv', typeKey: 't', settings: { decisions } })).toBe(false);
    expect(parse('imports.preview', { target, sourcePath: 'C:/a.csv', typeKey: 't', settings: { valueMappings: { state: { ouvert: 'open' } }, decisions: { 0: 'create' } } })).toBe(true);
  });
});

describe('autres entrées résiduelles bornées', () => {
  it('sync.resolveConflict : valeurs bornées au contenu partageable, cardinalité bornée', () => {
    const base = { id: 'c1', choice: 'manual' as const };
    expect(parse('sync.resolveConflict', { ...base, values: { f: chars(SHARED_CONTENT_MAX_BYTES + 10) } })).toBe(false);
    expect(parse('sync.resolveConflict', { ...base, values: entries(FIELD_VALUES_MAX_KEYS + 1) })).toBe(false);
    expect(parse('sync.resolveConflict', { ...base, values: { title: 'T', fields: { a: 1 } } })).toBe(true);
    expect(parse('sync.resolveConflict', { ...base, choice: 'mine' })).toBe(true);
  });
  it('extensions.panelAction : valeurs saisies bornées en nombre', () => {
    const base = { id: 'ext', placement: 'project' as const };
    expect(parse('extensions.panelAction', { ...base, values: entries(101) })).toBe(false);
    expect(parse('extensions.panelAction', { ...base, values: { champ: 'v' } })).toBe(true);
  });
});
