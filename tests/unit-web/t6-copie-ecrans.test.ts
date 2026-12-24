/**
 * T6c, étape 7 : l'écran de la copie, rendu statique (le geste à la souris, le focus et la persistance sont prouvés par
 * `tests/e2e/t6-copier-colonne.spec.ts`) et les phrases, exactes (leçon 8) avec troncature idempotente (leçon 7).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import { columnMenuEntries, type ColumnMenuState } from '../../src/core/domain/board-menu';
import { KanbanCopyColumnDialog } from '../../src/renderer/features/projects/views/KanbanCopyColumnDialog';
import * as copy from '../../src/renderer/features/projects/views/kanban-copy-messages';
import { COLUMN_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';

const fenetre = (over: Partial<Parameters<typeof KanbanCopyColumnDialog>[0]> = {}) =>
  renderToStaticMarkup(createElement(KanbanCopyColumnDialog, { label: 'À faire', cardCount: 4, filtering: false, busy: false, onConfirm: () => undefined, onClose: () => undefined, ...over }));

describe('la fenêtre « Copier la colonne »', () => {
  it('le nom proposé « Copie de X » au champ du nom, qui a le focus initial ; « Seulement la colonne » d’abord et coché', () => {
    const html = fenetre();
    expect(html).toContain('Copier la colonne « À faire »');
    expect(html).toMatch(/<input[^>]*data-autofocus=""[^>]*data-testid="kanban-copy-name"[^>]*value="Copie de À faire"|<input[^>]*value="Copie de À faire"[^>]*data-testid="kanban-copy-name"/);
    expect(html.indexOf('Seulement la colonne')).toBeLessThan(html.indexOf('La colonne avec ses cartes'));
    expect(html).toMatch(/<input[^>]*data-testid="kanban-copy-only"[^>]*checked=""/);
    expect(html).toContain('>Copier<');
    expect(html).toContain('>Annuler<');
  });
  it('« avec ses cartes » est actif jusqu’à la borne de T5 (25), inactif avec sa raison au-delà, ou sans carte', () => {
    expect(fenetre({ cardCount: 25 })).not.toMatch(/<input[^>]*disabled=""[^>]*data-testid="kanban-copy-with"|<input[^>]*data-testid="kanban-copy-with"[^>]*disabled=""/);
    const trop = fenetre({ cardCount: 26 });
    expect(trop).toMatch(/<input[^>]*data-testid="kanban-copy-with"[^>]*disabled=""|<input[^>]*disabled=""[^>]*data-testid="kanban-copy-with"/);
    expect(trop).toContain('Cette colonne a plus de 25 cartes : la copie de cartes en compte 25 au plus.');
    expect(trop).toContain('aria-describedby="kanban-copy-why"');
    expect(fenetre({ cardCount: 0 })).toContain('Cette colonne n’a aucune carte à copier.');
  });
  it('les promesses : place, limite copiée, cartes archivées non copiées ; filtre ignoré seulement quand un filtre est actif', () => {
    const html = fenetre();
    expect(html).toContain('La copie se place juste à droite de la colonne.');
    expect(html).toContain('La limite de cartes de la colonne est copiée.');
    expect(html).toContain('Les cartes archivées ne sont pas copiées.');
    expect(html).not.toContain('Le filtre est ignoré');
    expect(fenetre({ filtering: true })).toContain('Le filtre est ignoré : toutes les cartes de la colonne sont copiées.');
    expect(html).not.toContain('kanban-copy-cards-help');
  });
  it('une phrase d’échec est dite dans la fenêtre', () => {
    expect(fenetre({ error: 'La colonne n’a pas été copiée : raison' })).toContain('data-testid="kanban-copy-error"');
    expect(fenetre()).not.toContain('kanban-copy-error');
  });
});

describe('l’entrée « Copier la colonne… » du menu', () => {
  const colonne = (over: Partial<ColumnMenuState> = {}): ColumnMenuState => ({ provisional: false, locked: false, canRename: false, canAddTop: false, canLimit: false, ...over });
  it('sans drapeau, la liste est celle d’avant ; « Copier » vient après le repli et avant la limite', () => {
    expect(columnMenuEntries(colonne({ canRename: true, canAddTop: true, canLimit: true }))).toEqual(['rename', 'addTop', 'limit']);
    expect(columnMenuEntries(colonne({ canRename: true, canSort: true, canInsert: true, canMoveLeft: true, canFold: true, canCopy: true, canLimit: true }))).toEqual(['rename', 'sort', 'insertLeft', 'insertRight', 'moveLeft', 'fold', 'copy', 'limit']);
  });
  it('lecture seule ou colonne provisoire : aucune entrée de copie', () => {
    expect(columnMenuEntries(colonne({ locked: true, canCopy: true }))).toEqual([]);
    expect(columnMenuEntries(colonne({ provisional: true, canCopy: true }))).toEqual([]);
    expect(COLUMN_ENTRY.copy).toBe('Copier la colonne…');
  });
});

describe('phrases de la copie', () => {
  it('exactes', () => {
    expect(copy.COPY_ENTRY).toBe('Copier la colonne…');
    expect(copy.copyTitle('À faire')).toBe('Copier la colonne « À faire »');
    expect(copy.COPY_ONLY).toBe('Seulement la colonne');
    expect(copy.COPY_WITH).toBe('La colonne avec ses cartes');
    expect(copy.columnCopied('À faire', 'Copie de À faire')).toBe('Colonne « À faire » copiée : « Copie de À faire ».');
    expect(copy.columnCopyFailed('raison')).toBe('La colonne n’a pas été copiée : raison');
    // Un seul lot (DATA-01, D-351) : jamais une colonne à moitié copiée.
    expect(copy.COPY_CARDS_HELP).toContain('Tout ou rien : si une carte est refusée, rien n’est créé, pas même la colonne.');
    expect(copy.COPY_CARDS_HELP).toContain('ne s’annule pas d’un geste');
    expect(copy.COPY_CARDS_HELP).toContain('Copier l’élément reprend le titre');
  });
  it('un nom cité est coupé de façon idempotente ; aucun mot interdit', () => {
    const long = `${'x'.repeat(59)}éé`;
    for (const text of [copy.copyTitle(long), copy.columnCopied(long, long)]) {
      for (const cited of [...text.matchAll(/« (.*?) »/g)].map((m) => m[1]!)) {
        expect(cutColumnName(cited)).toBe(cited);
        expect(cited.length).toBeLessThanOrEqual(60);
      }
    }
    for (const text of Object.values(copy).filter((v) => typeof v === 'string') as string[]) for (const word of ['workflow', 'objet', 'trait', 'Studio', 'dérogation']) expect(text.toLowerCase()).not.toContain(word.toLowerCase());
  });
});
