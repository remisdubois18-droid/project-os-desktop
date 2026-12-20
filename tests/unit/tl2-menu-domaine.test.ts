/**
 * TL2, étape 2 : entrées des menus du tableau et de la colonne (calcul pur, `src/core/domain/board-menu.ts`). Aucune entrée
 * « bientôt », aucune entrée qui répète « Filtrer » ou « Exporter », aucune entrée d'archivage (T4). C6 (audit du 18/12/2026) :
 * seulement des gestes du tableau (ni historique, ni clôture, ni export du projet) ; le choix « Déplacer une carte change son statut ».
 */
import { describe, expect, it } from 'vitest';
import { boardMenuEntries, columnMenuEntries, type BoardMenuState, type ColumnMenuState } from '../../src/core/domain/board-menu';

const col = (o: Partial<ColumnMenuState> = {}): ColumnMenuState => ({ provisional: false, locked: false, canRename: true, canAddTop: true, canLimit: true, ...o });
const board = (o: Partial<BoardMenuState> = {}): BoardMenuState => ({ status: 'active', copy: false, canColumns: true, canLabels: true, ...o });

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
  it('projet actif : colonnes et étiquettes', () => {
    expect(boardMenuEntries(board())).toEqual(['columns', 'labels']);
  });
  it('C6 : ni historique, ni clôture, ni réouverture, ni export du projet, quel que soit l’état', () => {
    for (const status of ['active', 'closed', 'archived'] as const)
      for (const copy of [false, true]) {
        const keys: string[] = boardMenuEntries(board({ status, copy }));
        for (const k of ['history', 'close', 'reopen', 'exportProject']) expect(keys).not.toContain(k);
      }
  });
  it('sans droit de colonnes ni d’étiquettes : menu vide (le composant ne l’affiche pas)', () => {
    expect(boardMenuEntries(board({ canColumns: false, canLabels: false }))).toEqual([]);
  });
  it('projet clos ou archivé : ni colonnes ni étiquettes', () => {
    expect(boardMenuEntries(board({ status: 'closed' }))).toEqual([]);
    expect(boardMenuEntries(board({ status: 'archived' }))).toEqual([]);
  });
  it('C6 : « Choisir si déplacer une carte change son statut… » juste après « Colonnes… », jamais sur une copie reçue', () => {
    expect(boardMenuEntries(board({ canStatusFollow: true }))).toEqual(['columns', 'statusFollow', 'labels']);
    expect(boardMenuEntries(board({ canStatusFollow: true, copy: true }))).toEqual([]);
  });
  it('copie partielle : aucune entrée, quels que soient les droits', () => {
    expect(boardMenuEntries(board({ copy: true }))).toEqual([]);
    expect(boardMenuEntries(board({ copy: true, status: 'closed' }))).toEqual([]);
  });
  it('aucune clé de « Filtrer », « Exporter », « Archiver » ni d’entrée à venir', () => {
    const all = new Set<string>();
    for (const status of ['active', 'closed', 'archived'] as const)
      for (const copy of [false, true]) for (const k of boardMenuEntries(board({ status, copy }))) all.add(k);
    for (const k of columnMenuEntries(col())) all.add(k);
    expect([...all].sort()).toEqual(['addTop', 'columns', 'labels', 'limit', 'rename']);
  });
});
