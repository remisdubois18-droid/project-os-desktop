/**
 * RESTES-D281, relance 1 (UC-25) — `pvDialogProps` : une liste du modèle dont le type n'est pas dans la restriction rendue par
 * `campaignRestriction` est laissée vide (`{ typeKey, itemIds: [] }`) et la fenêtre le dit ; jamais `@etapes` ni une clé hors du motif
 * du contrat ; un type et une phrase une seule fois, plus de 20 types : phrase exacte et refus du contrat ; phrases exactes quand les correspondances ne sont pas lues.
 */
import { describe, expect, it } from 'vitest';
import { documentsParams, type Binding, type ListBinding } from '../../src/core/contracts/api/documents';
import type { Item } from '../../src/core/contracts/entities';
import { resolveQualityConfig } from '../../src/core/quality';
import { campaignRestriction, pvDialogProps } from '../../src/core/quality/proces-verbal';
import { item } from '../fixtures/bao14/items';
import { methodeRecette } from '../fixtures/bao14/methode';

const def = methodeRecette();
const config = resolveQualityConfig(def).config!;
const C1 = item('c1', 'campagne', 'en_cours', {}, { ref: 'CP-1', title: 'Titre c1' });
const ITEMS: Item[] = [
  C1,
  item('t1', 'cas_test', 'a_executer', {}, { ref: 'CT-1' }),
  item('e1', 'execution', 'reussie', { cas_test: 't1', campagne: 'c1' }, { ref: 'EXE-1' }),
  item('r1', 'reserve', 'ouverte', { campagne: 'c1' }, { ref: 'RS-1' }),
  item('r2', 'reserve', 'ouverte', { campagne: 'c2' }, { ref: 'RS-2' }),
];
const FIRST = 'Listes limitées à la campagne « CP-1 — Titre c1 ».';
const TEMPLATES = [{ id: 'pv', originRef: 'generique.pv_recette v1', typeKey: 'document', publishedVersion: 1 }];
const list = (slot: string, typeKey: string, label = slot): ListBinding => ({ slot, kind: 'list', typeKey, label, filter: 'all', columns: [{ column: 'ref', source: 'ref', label: 'Réf.' }] });
const sansReserves = { ...config, reserves: undefined };
const props = (cfg: typeof config, bindings: readonly Binding[] | null, extra: { listBindings?: readonly Binding[] | null } = {}) =>
  pvDialogProps({ def, config: cfg, items: ITEMS, campaign: C1, templates: TEMPLATES, docTypes: ['document'], bindings, ...extra });

describe('pvDialogProps : une liste non limitée par la recette est laissée vide', () => {
  it('rôle « réserves » non déclaré : la liste des réserves du modèle est vide, et la fenêtre le dit', () => {
    const p = props(sansReserves, [list('reserves_campagne', 'reserve', 'Réserves')]);
    expect(p.restrictLists).toEqual([...campaignRestriction(def, sansReserves, ITEMS, 'c1'), { typeKey: 'reserve', itemIds: [] }]);
    expect(p.restrictNotes).toEqual([FIRST, 'Liste « Réserves » laissée vide : la recette ne limite pas ce type à une campagne.']);
  });

  it('libellé vide : le nom du type ; type déjà restreint : rien de plus (rôles tous déclarés : inchangé)', () => {
    expect(props(sansReserves, [list('r', 'reserve', '')]).restrictNotes[1]).toMatch(/^Liste « .+ » laissée vide/);
    const tout = props(config, [list('verifications', 'execution'), list('reserves_campagne', 'reserve')]);
    expect(tout.restrictLists).toEqual(campaignRestriction(def, config, ITEMS, 'c1'));
    expect(tout.restrictNotes).toEqual([FIRST]);
  });

  it('type que la recette ne limite jamais (exigence) ou cas de test sans exécutions déclarées : vide aussi', () => {
    expect(props(config, [list('ex', 'exigence', 'Exigences')]).restrictLists.at(-1)).toEqual({ typeKey: 'exigence', itemIds: [] });
    const sansExec = { ...config, executions: undefined };
    const p = props(sansExec, [list('ct', 'cas_test', 'Cas de test')]);
    expect(p.restrictLists).toContainEqual({ typeKey: 'cas_test', itemIds: [] });
  });

  it('@etapes et clé hors du motif : jamais ajoutés ; génération possible, étapes complètes', () => {
    const p = props(config, [list('etapes', '@etapes', 'Étapes'), list('x', 'Mauvaise-Clé'), list('y', '1abc')]);
    expect(p.restrictLists).toEqual(campaignRestriction(def, config, ITEMS, 'c1'));
    expect(p.restrictLists.length).toBeGreaterThan(0);
    expect(p.restrictNotes).toEqual([FIRST]);
  });

  it('deux listes du même type : une seule restriction et une seule phrase', () => {
    const p = props(sansReserves, [list('a', 'reserve', 'Réserves A'), list('b', 'reserve', 'Réserves B')]);
    expect(p.restrictLists.filter((r) => r.typeKey === 'reserve')).toHaveLength(1);
    expect(p.restrictNotes).toHaveLength(2);
  });

  it('R1 : plus de 20 types : phrase exacte, restriction rendue telle quelle (jamais une liste complète), refus propre du contrat', () => {
    const many = Array.from({ length: 30 }, (_, i) => list(`s${i}`, `type_${i}`));
    const p = props(config, many);
    const base = campaignRestriction(def, config, ITEMS, 'c1');
    expect(p.restrictLists).toHaveLength(base.length + 30);
    expect(new Set(p.restrictLists.map((r) => r.typeKey)).size).toBe(p.restrictLists.length);
    // Chaque type ajouté est vide : aucune liste ne montre tous les éléments du projet.
    expect(p.restrictLists.slice(base.length).every((r) => r.itemIds.length === 0)).toBe(true);
    expect(p.restrictNotes).toContain('Ce modèle a plus de 20 types de liste : la génération limitée à une campagne sera refusée.');
    expect(p.restrictNotes.filter((n) => n.startsWith('Ce modèle a plus de 20')).length).toBe(1);
    const refus = documentsParams['documents.generate'].safeParse({ projectId: 'p1', templateId: 't1', fields: {}, restrictLists: p.restrictLists });
    expect(refus.success).toBe(false);
    expect(JSON.stringify(refus.error?.issues)).toContain('Une génération restreinte porte sur 20 types au plus.');
  });

  it('R1 : exactement 20 types : pas de phrase de dépassement', () => {
    const base = campaignRestriction(def, config, ITEMS, 'c1');
    const p = props(config, Array.from({ length: 20 - base.length }, (_, i) => list(`s${i}`, `type_${i}`)));
    expect(p.restrictLists).toHaveLength(20);
    expect(p.restrictNotes.some((n) => n.includes('plus de 20'))).toBe(false);
  });

  it('R2 : deux types au même libellé : la phrase n’est dite qu’une fois', () => {
    const p = props(config, [list('a', 'type_a', 'Doublon'), list('b', 'type_b', 'Doublon')]);
    expect(p.restrictLists.filter((r) => r.typeKey.startsWith('type_'))).toHaveLength(2);
    expect(p.restrictNotes).toEqual([FIRST, 'Liste « Doublon » laissée vide : la recette ne limite pas ce type à une campagne.']);
  });

  it('versions publiées plus anciennes : leurs listes comptent (une liste absente de la dernière version est vide aussi)', () => {
    const p = props(sansReserves, [], { listBindings: [list('reserves_campagne', 'reserve', 'Réserves')] });
    expect(p.restrictLists).toContainEqual({ typeKey: 'reserve', itemIds: [] });
  });
});

describe('pvDialogProps : correspondances non lues', () => {
  it('phrase construite sur la restriction réellement rendue', () => {
    expect(props(sansReserves, null).restrictNotes).toEqual(['Listes des exécutions, des cas de test et des anomalies limitées à la campagne « CP-1 — Titre c1 » ; une autre liste du modèle n’est pas limitée.']);
    expect(props(config, null).restrictNotes).toEqual(['Listes des exécutions, des cas de test, des anomalies et des réserves limitées à la campagne « CP-1 — Titre c1 » ; une autre liste du modèle n’est pas limitée.']);
  });

  it('restriction vide : une phrase claire, génération refusée', () => {
    const vide = { ...config, executions: undefined, tests: undefined, anomalies: undefined, reserves: undefined };
    const p = props(vide, null);
    expect(p.restrictLists).toEqual([]);
    expect(p.restrictNotes).toEqual(['Aucune liste ne peut être limitée à la campagne « CP-1 — Titre c1 » : la génération sera refusée.']);
  });
});
