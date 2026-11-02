/**
 * T6a, étape 2 : replier et déplier, rendu statique (le geste à la souris et au clavier est prouvé par `tests/e2e/t6-repli-colonnes.spec.ts`).
 * La bande (nom accessible entier, nombre de cartes écrit, limite en mots), les entrées de menu et leurs conditions, les règles du repli.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { boardMenuEntries, columnMenuEntries, type BoardMenuState, type ColumnMenuState } from '../../src/core/domain/board-menu';
import { effectiveFolded, foldRules } from '../../src/core/domain/board-arrange';
import { KanbanFoldedColumn } from '../../src/renderer/features/projects/views/KanbanFoldedColumn';
import { BOARD_ENTRY, COLUMN_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';

const bande = (over: Partial<Parameters<typeof KanbanFoldedColumn>[0]> = {}) =>
  renderToStaticMarkup(createElement(KanbanFoldedColumn, { columnId: 'c1', label: 'En cours', cards: 3, limit: null, counted: 3, done: 0, onUnfold: () => undefined, ...over }));

describe('la bande repliée', () => {
  it('un bouton au nom accessible entier : le nom de la colonne et le nombre de cartes', () => {
    const html = bande();
    expect(html).toContain('aria-label="Déplier la colonne « En cours » (3 cartes)"');
    expect(html).toContain('data-testid="kanban-fold-open"');
    expect(html).toContain('data-folded=""');
  });
  it('un texte visible : le nom et le nombre de cartes sont écrits dans la bande', () => {
    const html = bande();
    expect(html).toMatch(/kanban-fold-label">En cours</);
    expect(html).toMatch(/kanban-fold-count">3</);
  });
  it('au singulier avec une carte, et une colonne vide dit « 0 carte »', () => {
    expect(bande({ cards: 1, counted: 1 })).toContain('(1 carte)');
    expect(bande({ cards: 0, counted: 0 })).toContain('(0 carte)');
  });
  it('la limite est écrite en mots, jamais la couleur seule', () => {
    expect(bande({ limit: 5, counted: 3 })).toContain('3 cartes sur 5');
    expect(bande({ limit: 3, counted: 3 })).toContain('limite atteinte');
    expect(bande({ limit: 2, counted: 3 })).toContain('limite dépassée');
    expect(bande()).not.toContain('kanban-fold-limit');
  });
  it('un nom très long est coupé par la règle des noms de colonne, pas à la main (idempotent)', () => {
    const long = 'é'.repeat(80);
    const html = bande({ label: long });
    const name = /aria-label="Déplier la colonne « ([^»]*) »/.exec(html)![1]!;
    expect(name.length).toBeLessThanOrEqual(60);
  });
  it('l’aide est reliée au bouton', () => {
    const html = bande();
    expect(html).toContain('aria-describedby="kanban-fold-help-c1"');
    expect(html).toContain('Replier ne change rien aux nombres ni au projet.');
  });
  it('une bande qui se glisse porte la prise ; sans droit, aucun attribut de glisser', () => {
    expect(bande({ dragProps: { draggable: true } })).toContain('draggable="true"');
    expect(bande()).not.toContain('draggable');
  });
});

describe('les entrées de menu du repli', () => {
  const colonne = (over: Partial<ColumnMenuState> = {}): ColumnMenuState => ({ provisional: false, locked: false, canRename: false, canAddTop: false, canLimit: false, ...over });
  it('sans drapeau, la liste est celle d’avant T6 (aucune entrée neuve)', () => {
    expect(columnMenuEntries(colonne({ canRename: true, canAddTop: true, canLimit: true }))).toEqual(['rename', 'addTop', 'limit']);
  });
  it('« Replier la colonne » vient après les déplacements et avant la limite', () => {
    expect(columnMenuEntries(colonne({ canRename: true, canLimit: true, canFold: true, canMoveLeft: true, canInsert: true }))).toEqual(['rename', 'insertLeft', 'insertRight', 'moveLeft', 'fold', 'limit']);
  });
  it('lecture seule : le repli seul, quand il a un sens', () => {
    expect(columnMenuEntries(colonne({ locked: true, canFold: true, canRename: true }))).toEqual(['fold']);
    expect(columnMenuEntries(colonne({ locked: true }))).toEqual([]);
  });
  it('aucune entrée sur la colonne provisoire « Cartes »', () => {
    expect(columnMenuEntries(colonne({ provisional: true, canFold: true, canInsert: true }))).toEqual([]);
  });
  it('le menu du tableau : tout replier et tout déplier, même en lecture seule', () => {
    const tableau = (over: Partial<BoardMenuState> = {}): BoardMenuState => ({ status: 'active', canColumns: false, copy: false, canLabels: false, canClose: false, canReopen: false, ...over });
    expect(boardMenuEntries(tableau())).toEqual(['history']);
    expect(boardMenuEntries(tableau({ canFoldAll: true, canUnfoldAll: true }))).toEqual(['foldAll', 'unfoldAll', 'history']);
    expect(boardMenuEntries(tableau({ status: 'closed', copy: true, canFoldAll: true }))).toEqual(['foldAll', 'history']);
  });
  it('chaque clé a son libellé', () => {
    for (const k of ['insertLeft', 'insertRight', 'moveLeft', 'moveRight', 'fold'] as const) expect(COLUMN_ENTRY[k]).toBeTruthy();
    for (const k of ['foldAll', 'unfoldAll'] as const) expect(BOARD_ENTRY[k]).toBeTruthy();
  });
});

describe('les règles du repli', () => {
  const ids = ['a', 'b', 'c'];
  it('on ne replie pas la dernière colonne visible dépliée', () => {
    expect(foldRules(ids, new Set()).canFold('b')).toBe(true);
    expect(foldRules(ids, new Set(['a', 'b'])).canFold('c')).toBe(false);
    expect(foldRules(['a'], new Set()).canFold('a')).toBe(false);
  });
  it('un état qui replierait tout est ramené à rien ; une colonne disparue est oubliée', () => {
    expect([...effectiveFolded(ids, new Set(ids))]).toEqual([]);
    expect([...effectiveFolded(ids, new Set(['b', 'disparue']))]).toEqual(['b']);
  });
  it('« Tout replier » garde la première colonne ; « Tout déplier » n’est offert que s’il y a un repli', () => {
    expect(foldRules(ids, new Set()).foldAllIds).toEqual(['b', 'c']);
    expect(foldRules(ids, new Set(['b'])).foldAllIds).toEqual(['c']);
    expect(foldRules(ids, new Set()).canUnfoldAll).toBe(false);
    expect(foldRules(ids, new Set(['b'])).canUnfoldAll).toBe(true);
  });
});
