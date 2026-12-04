/**
 * BAO-14 étape 4 (UC-25) — restriction des listes d'un document aux éléments d'une campagne, logique pure :
 * - `listItems` et `buildRenderModel` (`src/core/documents/sources.ts`) : sans restriction, modèle de rendu **égal** à celui
 *   d'avant ; avec, une liste du type restreint ne garde que les identifiants reçus parmi les éléments vivants de ce type,
 *   dans l'ordre des références ; un identifiant d'un autre type ou supprimé est ignoré ; une liste d'un autre type est intacte ;
 * - `campaignRestriction` (`src/core/quality/proces-verbal.ts`) : exécutions, cas de test, anomalies (selon la portée
 *   déclarée) et réserves de la campagne, rien d'une autre campagne ;
 * - choix du modèle proposé et avertissement « signataires ».
 */
import { describe, expect, it } from 'vitest';
import type { Binding, ListBinding } from '../../src/core/contracts/api/documents';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { buildRenderModel, listItems, type DataContext } from '../../src/core/documents/sources';
import { resolveQualityConfig } from '../../src/core/quality';
import { campaignRestriction, PV_LIBRARY_KEY, pvDialogProps, pvTemplateChoice, signatairesWarning } from '../../src/core/quality/proces-verbal';
import { BLOC_RECETTE, methodeRecette } from '../fixtures/bao14/methode';
import { item } from '../fixtures/bao14/items';

const def = methodeRecette();
const config = resolveQualityConfig(def).config!;

const C1 = item('c1', 'campagne', 'en_cours', {}, { ref: 'CP-1' });
const C2 = item('c2', 'campagne', 'en_cours', {}, { ref: 'CP-2' });
const T1 = item('t1', 'cas_test', 'a_executer', {}, { ref: 'CT-1' });
const T2 = item('t2', 'cas_test', 'a_executer', {}, { ref: 'CT-2' });
const T3 = item('t3', 'cas_test', 'a_executer', {}, { ref: 'CT-3' });
const E1 = item('e1', 'execution', 'reussie', { cas_test: 't1', campagne: 'c1' }, { ref: 'EXE-1' });
const E2 = item('e2', 'execution', 'en_echec', { cas_test: 't2', campagne: 'c1' }, { ref: 'EXE-2' });
const E3 = item('e3', 'execution', 'reussie', { cas_test: 't3', campagne: 'c2' }, { ref: 'EXE-3' });
const E4 = item('e4', 'execution', 'reussie', { cas_test: 't1', campagne: 'c1' }, { ref: 'EXE-4', deletedAt: '2026-11-02T00:00:00.000Z' });
const A1 = item('a1', 'anomalie', 'ouverte', { cas_test: 't2' }, { ref: 'ANO-1' });
const A2 = item('a2', 'anomalie', 'ouverte', { cas_test: 't3' }, { ref: 'ANO-2' });
const R1 = item('r1', 'reserve', 'ouverte', { campagne: 'c1' }, { ref: 'RS-1' });
const R2 = item('r2', 'reserve', 'ouverte', { campagne: 'c2' }, { ref: 'RS-2' });
const ITEMS: Item[] = [C1, C2, T1, T2, T3, E3, E2, E1, E4, A1, A2, R1, R2];

const ctx = (restrict?: DataContext['restrict']): DataContext => ({
  def,
  project: { id: 'p1', name: 'Projet', code: 'P', description: '', methodKey: def.key, methodVersion: def.version, fields: {} } as unknown as DataContext['project'],
  methodName: def.name,
  doc: null,
  docType: def.objectTypes.find((t) => t.key === 'document')!,
  items: ITEMS.filter((i) => !i.deletedAt),
  generation: { date: '2026-11-27', author: 'Alice', version: 1 },
  ...(restrict ? { restrict } : {}),
});

const list = (slot: string, typeKey: string): ListBinding => ({
  slot,
  kind: 'list',
  typeKey,
  label: slot,
  filter: 'all',
  columns: [
    { column: 'ref', source: 'ref', label: 'Réf.' },
    { column: 'titre', source: 'title', label: 'Titre' },
  ],
});
const BINDINGS: Binding[] = [{ slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Nom' }, list('verifications', 'execution'), list('reserves_campagne', 'reserve')];

describe('listItems et buildRenderModel avec une restriction par type', () => {
  it('sans restriction : modèle de rendu égal à celui d’avant (champ absent ou carte vide)', () => {
    const before = buildRenderModel(BINDINGS, ctx());
    expect(buildRenderModel(BINDINGS, ctx(new Map()))).toEqual(before);
    expect(before.rows).toEqual({ verifications: ['EXE-1', 'EXE-2', 'EXE-3'], reserves_campagne: ['RS-1', 'RS-2'] });
  });

  it('restriction : seules les lignes reçues du type restreint, dans l’ordre des références ; autre type intact', () => {
    const restrict = new Map([['execution', new Set(['e2', 'e1'])]]);
    const built = buildRenderModel(BINDINGS, ctx(restrict));
    expect(built.rows).toEqual({ verifications: ['EXE-1', 'EXE-2'], reserves_campagne: ['RS-1', 'RS-2'] });
    expect(Object.keys(built.values).filter((k) => k.includes('EXE-3'))).toEqual([]);
  });

  it('identifiant d’un autre type, supprimé ou inconnu : ignoré sans le dire ; aucun identifiant retenu : liste vide', () => {
    const restrict = new Map([['execution', new Set(['r1', 'e4', 'inconnu'])]]);
    expect(listItems(list('verifications', 'execution'), ctx(restrict))).toEqual([]);
    const mixed = new Map([['execution', new Set(['e3', 'r1'])], ['reserve', new Set<string>()]]);
    const built = buildRenderModel(BINDINGS, ctx(mixed));
    expect(built.rows).toEqual({ verifications: ['EXE-3'], reserves_campagne: [] });
    expect(built.missing).toEqual([]);
  });
});

describe('campaignRestriction : listes d’une campagne', () => {
  it('exécutions, cas de test, anomalies (portée « cas de test ») et réserves de la campagne seulement', () => {
    expect(campaignRestriction(def, config, ITEMS, 'c1')).toEqual([
      { typeKey: 'execution', itemIds: ['e1', 'e2'] },
      { typeKey: 'cas_test', itemIds: ['t1', 't2'] },
      { typeKey: 'anomalie', itemIds: ['a1'] },
      { typeKey: 'reserve', itemIds: ['r1'] },
    ]);
    expect(campaignRestriction(def, config, ITEMS, 'c2')).toEqual([
      { typeKey: 'execution', itemIds: ['e3'] },
      { typeKey: 'cas_test', itemIds: ['t3'] },
      { typeKey: 'anomalie', itemIds: ['a2'] },
      { typeKey: 'reserve', itemIds: ['r2'] },
    ]);
  });

  it('anomalies reliées à une exécution (portée « campagne ») : seulement celles des exécutions de la campagne', () => {
    const d = methodeRecette('test.recette', { ...BLOC_RECETTE, anomalies: { ...BLOC_RECETTE.anomalies, linkField: 'execution' } });
    d.objectTypes.find((t) => t.key === 'anomalie')!.fields.push({ key: 'execution', label: 'Exécution', type: 'reference', refType: 'execution' });
    const cfg = resolveQualityConfig(d).config!;
    const items = [...ITEMS, item('a3', 'anomalie', 'ouverte', { execution: 'e3' }, { ref: 'ANO-3' }), item('a4', 'anomalie', 'ouverte', { execution: 'e2' }, { ref: 'ANO-4' })];
    expect(campaignRestriction(d, cfg, items, 'c1').find((r) => r.typeKey === 'anomalie')).toEqual({ typeKey: 'anomalie', itemIds: ['a4'] });
  });

  it('rôle vide : liste vide demandée (jamais toute la liste du projet) ; rôle non déclaré : absent', () => {
    const vide = item('c3', 'campagne', 'preparee', {}, { ref: 'CP-3' });
    expect(campaignRestriction(def, config, [...ITEMS, vide], 'c3')).toEqual([
      { typeKey: 'execution', itemIds: [] },
      { typeKey: 'cas_test', itemIds: [] },
      { typeKey: 'anomalie', itemIds: [] },
      { typeKey: 'reserve', itemIds: [] },
    ]);
    const sansReserves = { ...config, reserves: undefined };
    expect(campaignRestriction(def, sansReserves, ITEMS, 'c1').map((r) => r.typeKey)).toEqual(['execution', 'cas_test', 'anomalie']);
  });
});

describe('modèle proposé et avertissement « signataires »', () => {
  const tpl = (id: string, originRef: string | null, typeKey = 'document') => ({ id, originRef, typeKey, publishedVersion: 1 });
  it('un seul modèle issu du procès-verbal générique : proposé ; aucun ou plusieurs : la personne choisit', () => {
    expect(pvTemplateChoice([tpl('a', `${PV_LIBRARY_KEY} v1`), tpl('b', 'generique.note v1')], ['document'])).toBe('a');
    expect(pvTemplateChoice([tpl('a', `${PV_LIBRARY_KEY} v1`), tpl('b', `${PV_LIBRARY_KEY} v1`)], ['document'])).toBeNull();
    expect(pvTemplateChoice([tpl('b', 'generique.note v1')], ['document'])).toBeNull();
    expect(pvTemplateChoice([tpl('a', `${PV_LIBRARY_KEY}x v1`)], ['document'])).toBeNull();
    expect(pvTemplateChoice([{ ...tpl('a', `${PV_LIBRARY_KEY} v1`), publishedVersion: null }], ['document'])).toBeNull();
  });

  it('signataires relié à un champ « personne » : rien ; à un autre champ ou une autre source : avertissement, jamais un refus', () => {
    const d: MethodDefinition = structuredClone(def);
    d.objectTypes.find((t) => t.key === 'document')!.fields.push({ key: 'signataires', label: 'Signataires', type: 'person' }, { key: 'sign_texte', label: 'Signataires (texte)', type: 'text' });
    const b = (source: string): Binding[] => [{ slot: 'signataires', kind: 'scalar', source, label: source }];
    expect(signatairesWarning(d, 'document', b('doc.fields.signataires'))).toBeNull();
    expect(signatairesWarning(d, 'document', b('doc.fields.sign_texte'))).toMatch(/personne/);
    expect(signatairesWarning(d, 'document', b('generation.author'))).toMatch(/personne/);
    expect(signatairesWarning(d, 'document', [])).toBeNull();
  });
});

describe('pvDialogProps : de quoi ouvrir la fenêtre depuis une campagne', () => {
  it('modèle proposé, restriction de la campagne, phrase, avertissement du modèle proposé ; aucune valeur de formulaire', () => {
    const templates = [{ id: 'pv', originRef: `${PV_LIBRARY_KEY} v1`, typeKey: 'document', publishedVersion: 1 }];
    const bindings: Binding[] = [{ slot: 'signataires', kind: 'scalar', source: 'generation.author', label: 'x' }];
    const props = pvDialogProps({ def, config, items: ITEMS, campaign: C1, templates, docTypes: ['document'], bindings });
    expect(props.templateId).toBe('pv');
    expect(props.restrictLists).toEqual(campaignRestriction(def, config, ITEMS, 'c1'));
    expect(props.restrictNotes[0]).toBe('Listes limitées à la campagne « CP-1 — Titre c1 ».');
    expect(props.restrictNotes[1]).toMatch(/personne/);
    expect(Object.keys(props).sort()).toEqual(['restrictLists', 'restrictNotes', 'templateId']);
    expect(pvDialogProps({ def, config, items: ITEMS, campaign: C1, templates: [], docTypes: ['document'], bindings: null })).toMatchObject({ templateId: null, restrictNotes: ['Listes des exécutions, des cas de test, des anomalies et des réserves limitées à la campagne « CP-1 — Titre c1 » ; une autre liste du modèle n’est pas limitée.'] });
  });
});
