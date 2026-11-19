/**
 * BAO-2 (D-259), étape 2 — arbre du découpage (UC-16) : enfants rangés par `rank` (règle de `rank.ts`), numéro hiérarchique,
 * niveau, position parmi les frères ; données fausses (boucle, parent absent, supprimé, hors de la liste) : l'élément remonte
 * à la racine avec son motif, sans boucle infinie. Valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import { buildWbsTree, visibleWbsRows, type WbsNode, type WbsTreeInput } from '../../src/core/domain/wbs-tree';

const it_ = (id: string, ref: string, parentId?: string, rank?: string, deletedAt: string | null = null): WbsTreeInput => ({
  id,
  ref,
  typeKey: 'action',
  ...(rank ? { rank } : {}),
  ...(parentId ? { parentId } : {}),
  deletedAt,
});
/** Lecture compacte : « numéro ref niveau pos/taille [motif] ». */
const flat = (roots: WbsNode<WbsTreeInput>[]): string[] =>
  visibleWbsRows(roots, () => true).map((n) => `${n.number} ${n.item.ref} n${n.level} ${n.posInSet}/${n.setSize}${n.detached ? ` ${n.detached}` : ''}`);

describe('BAO-2 — arbre', () => {
  it('trois niveaux, frères rangés par rank puis sans rang après, puis ref', () => {
    const items = [
      it_('c', 'A-3', 'a', 'B0'),
      it_('a', 'A-1', undefined, 'Z0'),
      it_('b', 'A-2', 'a', 'A0'),
      it_('d', 'A-4', 'b'),
      it_('e', 'A-5', 'a'), // sans rang : après B0 et A0
      it_('f', 'A-6', undefined, 'M0'),
      it_('g', 'A-7', 'b'),
    ];
    const t = buildWbsTree(items);
    expect(flat(t.roots)).toEqual([
      '1 A-6 n1 1/2',
      '2 A-1 n1 2/2',
      '2.1 A-2 n2 1/3',
      '2.1.1 A-4 n3 1/2',
      '2.1.2 A-7 n3 2/2',
      '2.2 A-3 n2 2/3',
      '2.3 A-5 n2 3/3',
    ]);
    expect(t.byId.get('d')!.number).toBe('2.1.1');
    expect(t.byId.size).toBe(7);
  });

  it('parent absent, supprimé (dans la liste ou connu), hors de la liste : racine avec motif ; les enfants suivent', () => {
    const items = [
      it_('p', 'A-1', undefined, undefined, '2026-11-01T00:00:00Z'),
      it_('x', 'A-2', 'p'),
      it_('y', 'A-3', 'inconnu'),
      it_('z', 'A-4', 'sup'),
      it_('w', 'A-5', 'autre-type'),
      it_('w2', 'A-6', 'w'),
    ];
    const t = buildWbsTree(items, { deletedIds: new Set(['sup']), outsideIds: new Set(['autre-type']) });
    expect(flat(t.roots)).toEqual([
      '1 A-1 n1 1/5',
      '2 A-2 n1 2/5 parent_deleted',
      '3 A-3 n1 3/5 parent_missing',
      '4 A-4 n1 4/5 parent_deleted',
      '5 A-5 n1 5/5 parent_outside',
      '5.1 A-6 n2 1/1',
    ]);
  });

  it('boucle reçue (deux, trois éléments, soi-même) : jamais de boucle infinie ; le premier rangé de la boucle remonte', () => {
    const items = [it_('a', 'A-1', 'b'), it_('b', 'A-2', 'a'), it_('c', 'A-3', 'e'), it_('d', 'A-4', 'c'), it_('e', 'A-5', 'd'), it_('s', 'A-6', 's'), it_('k', 'A-7', 'b')];
    const t = buildWbsTree(items);
    expect(flat(t.roots)).toEqual([
      '1 A-1 n1 1/3 cycle',
      '1.1 A-2 n2 1/1',
      '1.1.1 A-7 n3 1/1',
      '2 A-3 n1 2/3 cycle',
      '2.1 A-4 n2 1/1',
      '2.1.1 A-5 n3 1/1',
      '3 A-6 n1 3/3 cycle',
    ]);
  });

  it('boucle atteinte par un élément extérieur : c’est le premier rangé DE LA BOUCLE qui remonte, pas celui par où on y entre', () => {
    // k (A-1) → c (A-3) → b (A-2) → c : la remontée depuis k entre dans la boucle par c ; b est rangé avant c.
    const t = buildWbsTree([it_('k', 'A-1', 'c'), it_('b', 'A-2', 'c'), it_('c', 'A-3', 'b')]);
    expect(flat(t.roots)).toEqual(['1 A-2 n1 1/1 cycle', '1.1 A-3 n2 1/1', '1.1.1 A-1 n3 1/1']);
  });

  it('lignes visibles : un nœud replié cache ses descendants ; liste vide', () => {
    const t = buildWbsTree([it_('a', 'A-1'), it_('b', 'A-2', 'a'), it_('c', 'A-3', 'b'), it_('d', 'A-4')]);
    expect(visibleWbsRows(t.roots, (id) => id !== 'b').map((n) => n.item.ref)).toEqual(['A-1', 'A-2', 'A-4']);
    expect(visibleWbsRows(t.roots, () => false).map((n) => n.item.ref)).toEqual(['A-1', 'A-4']);
    expect(buildWbsTree([]).roots).toEqual([]);
  });
});
