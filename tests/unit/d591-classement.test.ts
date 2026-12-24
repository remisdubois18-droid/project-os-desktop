/** D-591 — arbre des dossiers, chemins et tri, sans base. */
import { describe, expect, it } from 'vitest';
import type { DocumentSummary } from '../../src/core/contracts/api/documents';
import type { DocumentFolder } from '../../src/core/contracts/api/documents-folders';
import { findFolder, folderPaths, folderTree, heightOf, sortDocuments, withInside } from '../../src/core/documents/shelves';

const f = (id: string, parentId: string | null, name = id): DocumentFolder => ({ id, parentId, name, projectId: 'p' });

describe('D-591 — arbre des dossiers', () => {
  it('trie par nom, nombres compris, et donne chaque chemin', () => {
    const tree = folderTree([f('a', null, 'Lot 10'), f('b', null, 'Lot 2'), f('c', 'a', 'Plans')]);
    expect(folderPaths(tree).map((x) => x.path)).toEqual(['Lot 2', 'Lot 10', 'Lot 10 › Plans']);
    expect(withInside(findFolder(tree, 'a')!)).toEqual(['a', 'c']);
    expect(heightOf(findFolder(tree, 'a')!)).toBe(2);
  });
  it('parent disparu ou boucle née de deux postes : tous les dossiers restent visibles, une seule fois', () => {
    for (const list of [[f('a', 'absent')], [f('a', 'b'), f('b', 'a'), f('c', 'b')], [f('a', 'a')], [f('b', 'c'), f('c', 'd'), f('d', 'b'), f('a', 'b')]]) {
      expect(folderPaths(folderTree(list)).map((x) => x.id).sort()).toEqual(list.map((x) => x.id).sort());
    }
  });
  it('tri des documents', () => {
    const d = (ref: string, title: string, stateLabel: string, updatedAt: string) => ({ item: { ref, title }, stateLabel, updatedAt }) as unknown as DocumentSummary;
    const list = [d('N-10', 'Étude', 'Validé', '2026-01-02'), d('N-2', 'Zone', 'Brouillon', '2026-01-03'), d('N-1', 'Eau', 'Validé', '2026-01-01')];
    const refs = (sort: Parameters<typeof sortDocuments>[1]) => sortDocuments(list, sort, (x) => x).map((x) => x.item.ref);
    expect(refs('recent')).toEqual(['N-2', 'N-10', 'N-1']);
    expect(refs('title')).toEqual(['N-1', 'N-10', 'N-2']);
    expect(refs('ref')).toEqual(['N-1', 'N-2', 'N-10']);
    expect(refs('state')).toEqual(['N-2', 'N-1', 'N-10']);
  });
});
