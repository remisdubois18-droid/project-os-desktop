/**
 * TL2, étape 2 : entrées des menus du tableau et de la colonne (calcul pur, `src/core/domain/board-menu.ts`). Aucune entrée
 * « bientôt », aucune entrée qui répète « Filtrer » ou « Exporter », aucune entrée d'archivage (T4).
 */
import { describe, expect, it } from 'vitest';
import { boardMenuEntries, boardMenuNote, columnMenuEntries, type BoardMenuState, type ColumnMenuState } from '../../src/core/domain/board-menu';

const col = (o: Partial<ColumnMenuState> = {}): ColumnMenuState => ({ provisional: false, locked: false, canRename: true, canAddTop: true, canLimit: true, ...o });
const board = (o: Partial<BoardMenuState> = {}): BoardMenuState => ({ status: 'active', copy: false, canColumns: true, canLabels: true, canClose: true, canReopen: true, ...o });

describe('menu de la colonne', () => {
  it('renommer puis ajouter en haut, selon les droits', () => {
    expect(columnMenuEntries(col())).toEqual(['rename', 'addTop', 'limit']);
    expect(columnMenuEntries(col({ canRename: false }))).toEqual(['addTop', 'limit']);
    expect(columnMenuEntries(col({ canAddTop: false }))).toEqual(['rename', 'limit']);
    expect(columnMenuEntries(col({ canLimit: false }))).toEqual(['rename', 'addTop']);
  });
  it('un menu sans entrée est vide (le composant ne l’affiche pas)', () => {
    expect(columnMenuEntries(col({ canRename: false, canAddTop: false, canLimit: false }))).toEqual([]);
  });
  it('colonne provisoire et lecture seule : aucune entrée, quels que soient les droits', () => {
    expect(columnMenuEntries(col({ provisional: true }))).toEqual([]);
    expect(columnMenuEntries(col({ locked: true }))).toEqual([]);
  });
});

describe('menu du tableau', () => {
  it('projet actif : étiquettes, historique, clôture', () => {
    expect(boardMenuEntries(board())).toEqual(['columns', 'labels', 'history', 'close']);
  });
  it('sans droit de clôture ni d’étiquettes : l’historique reste, comme l’onglet', () => {
    expect(boardMenuEntries(board({ canColumns: false, canLabels: false, canClose: false }))).toEqual(['history']);
  });
  it('projet clos : rouvrir (si permis) et l’historique ; ni étiquettes ni clôture', () => {
    expect(boardMenuEntries(board({ status: 'closed' }))).toEqual(['history', 'reopen']);
    expect(boardMenuEntries(board({ status: 'closed', canReopen: false }))).toEqual(['history']);
  });
  it('projet archivé : l’historique seulement, et une phrase le dit', () => {
    expect(boardMenuEntries(board({ status: 'archived' }))).toEqual(['history']);
    expect(boardMenuNote({ status: 'archived', copy: false })).toBe('archived');
    expect(boardMenuNote({ status: 'active', copy: false })).toBeNull();
  });
  it('copie partielle : l’historique seulement, quels que soient les droits', () => {
    expect(boardMenuEntries(board({ copy: true }))).toEqual(['history']);
    expect(boardMenuEntries(board({ copy: true, status: 'closed' }))).toEqual(['history']);
    expect(boardMenuNote({ status: 'archived', copy: true })).toBeNull();
  });
  it('aucune clé de « Filtrer », « Exporter », « Archiver » ni d’entrée à venir', () => {
    const all = new Set<string>();
    for (const status of ['active', 'closed', 'archived'] as const)
      for (const copy of [false, true]) for (const k of boardMenuEntries(board({ status, copy }))) all.add(k);
    for (const k of columnMenuEntries(col())) all.add(k);
    expect([...all].sort()).toEqual(['addTop', 'close', 'columns', 'history', 'labels', 'limit', 'rename', 'reopen']);
  });
});
