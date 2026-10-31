/**
 * T4b, étape 7 (UC-16) — la colonne qui reçoit les cartes nouvelles, rendu statique : l'entrée du menu de la colonne (modèle pur,
 * libellé, inactive avec sa raison quand la colonne l'est déjà), la mention dans la fenêtre « Colonnes », les phrases exactes (celle du
 * guide : fiche, import, réunion). Le comportement (clic, clavier, focus) est prouvé par `tests/e2e/t4-colonne-accueil.spec.ts`.
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import { columnMenuEntries } from '../../src/core/domain/board-menu';
import { ToastProvider } from '../../src/renderer/components/toast';
import { KanbanColumnMenu } from '../../src/renderer/features/projects/views/KanbanColumnMenu';
import { KanbanColumnsPanel } from '../../src/renderer/features/projects/views/KanbanColumnsPanel';
import * as A from '../../src/renderer/features/projects/views/kanban-archive-messages';
import { COLUMN_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';
import { archiveAccess } from '../../src/renderer/features/projects/views/use-archive-state';
import { buildColumns } from '../../src/renderer/features/projects/views/use-board-state';
import type { BoardState } from '../../src/core/contracts/api/boards';
import type { Item } from '../../src/core/contracts/entities';

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, node));
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('entrée « Faire de cette colonne celle des cartes nouvelles »', () => {
  const on = { provisional: false, locked: false, canRename: true, canAddTop: true, canLimit: true, canMoveAll: true, canArchiveCards: true, canIntake: true, canArchive: true };
  it('dans l’ordre : après « Archiver toutes les cartes », avant « Archiver la colonne » ; absente sans le droit, en lecture seule, colonne provisoire', () => {
    expect(columnMenuEntries(on)).toEqual(['rename', 'addTop', 'limit', 'moveAll', 'archiveCards', 'intake', 'archive']);
    expect(columnMenuEntries({ ...on, canIntake: false })).not.toContain('intake');
    expect(columnMenuEntries({ ...on, locked: true })).toEqual([]);
    expect(columnMenuEntries({ ...on, provisional: true })).toEqual([]);
  });
  it('le libellé est celui de la fiche ; la colonne qui reçoit déjà garde l’entrée, inactive, avec sa raison dite au lecteur d’écran', () => {
    expect(COLUMN_ENTRY.intake).toBe('Faire de cette colonne celle des cartes nouvelles');
    const out = html(createElement(KanbanColumnMenu, { label: 'À faire', keys: ['rename', 'intake'], onSelect: () => undefined, defaultOpen: true, disabled: { intake: A.INTAKE_ALREADY } }));
    expect(out).toContain('Faire de cette colonne celle des cartes nouvelles');
    expect(out).toMatch(/aria-disabled="true"/);
    expect(text(out)).toContain('Cette colonne reçoit déjà les cartes nouvelles.');
    const other = html(createElement(KanbanColumnMenu, { label: 'En cours', keys: ['rename', 'intake'], onSelect: () => undefined, defaultOpen: true }));
    expect(other).not.toMatch(/aria-disabled="true"/);
  });
  it('le droit demande le réglage du projet, lu sans trace', () => {
    const rights = { archive: 'yes', restore: 'yes', intake: 'yes' } as const;
    expect(archiveAccess({ readOnly: false, read: 'yes', ...rights }).canIntake).toBe(true);
    expect(archiveAccess({ readOnly: false, read: 'yes', ...rights, intake: 'no' }).canIntake).toBe(false);
    expect(archiveAccess({ readOnly: true, read: 'yes', ...rights }).canIntake).toBe(false);
    expect(archiveAccess({ readOnly: false, read: 'partial', ...rights }).canIntake).toBe(false);
  });
});

describe('fenêtre « Colonnes » : la colonne qui reçoit les cartes nouvelles est nommée', () => {
  const columns = [{ id: 'k1', label: 'À faire', rank: 'G' }, { id: 'k2', label: 'En cours', rank: 'P' }];
  const win = (over: Record<string, unknown> = {}) => html(createElement(KanbanColumnsPanel, { projectId: 'p', viewKey: 'kanban', columns, placements: [], items: [{ id: 'x' }], onArchive: async () => undefined, onClose: () => undefined, ...over }));
  it('sans réglage, la première ; avec le réglage, la colonne choisie (elle seule porte la mention, elle compte les cartes sans rangement)', () => {
    const first = win();
    expect(text(first.slice(first.indexOf('data-col-row="k1"'), first.indexOf('data-col-row="k2"')))).toContain('reçoit les cartes nouvelles');
    expect(text(first.slice(first.indexOf('data-col-row="k2"')))).not.toContain('reçoit les cartes nouvelles');
    const chosen = win({ intakeId: 'k2' });
    expect(text(chosen.slice(chosen.indexOf('data-col-row="k1"'), chosen.indexOf('data-col-row="k2"')))).not.toContain('reçoit les cartes nouvelles');
    expect(text(chosen.slice(chosen.indexOf('data-col-row="k2"')))).toContain('1 carte');
    expect(text(chosen.slice(chosen.indexOf('data-col-row="k2"')))).toContain('reçoit les cartes nouvelles');
  });
});

describe('colonnes affichées avec la colonne d’accueil', () => {
  const item = (id: string): Item => ({ id, ref: id, title: id, typeKey: 't', rank: id } as unknown as Item);
  const board: BoardState = {
    projectId: 'p',
    viewKey: 'kanban',
    mode: 'free',
    columns: [{ id: 'a', label: 'À faire', rank: '1' }, { id: 'b', label: 'En cours', rank: '2' }],
    placements: [{ itemId: 'y', columnId: 'a' }],
    display: [],
  };
  const items = [item('x'), item('y'), item('z')];
  const cardsOf = (intakeId?: string | null) =>
    buildColumns({ mode: 'free', workflow: null, items, board, limited: false, ...(intakeId !== undefined ? { intakeId } : {}) }).columns.map((c) => c.cards.map((i) => i.id));
  it('sans réglage : la première colonne (comportement d’avant) ; avec : les cartes sans rangement vont à la colonne choisie, les rangées restent', () => {
    expect(cardsOf()).toEqual([['x', 'y', 'z'], []]);
    expect(cardsOf(null)).toEqual([['x', 'y', 'z'], []]);
    expect(cardsOf('b')).toEqual([['y'], ['x', 'z']]);
  });
});

describe('phrases', () => {
  it('exactes', () => {
    expect(A.INTAKE_ENTRY).toBe('Faire de cette colonne celle des cartes nouvelles');
    expect(A.INTAKE_HELP).toBe('Les cartes créées en dehors du tableau (fiche, import, réunion) arrivent dans cette colonne.');
    expect(A.intakeSetAnnouncement('En cours')).toBe('La colonne « En cours » reçoit maintenant les cartes nouvelles. Les cartes créées en dehors du tableau (fiche, import, réunion) arrivent dans cette colonne.');
    expect(A.intakeTooMany(600)).toBe('600 cartes n’ont pas de colonne : on n’en range pas plus de 500 à la fois. Rangez-en d’abord une partie dans une colonne, puis recommencez.');
  });
  it('un nom long est coupé de façon idempotente', () => {
    const long = 'é'.repeat(80) + ' fin';
    const once = cutColumnName(long);
    expect(A.intakeSetAnnouncement(once)).toBe(A.intakeSetAnnouncement(long));
    expect(A.intakeFailed(once, 'R.')).toBe(A.intakeFailed(long, 'R.'));
  });
  it('aucun jargon, aucun identifiant, aucun « (s) »', () => {
    for (const s of [A.INTAKE_ENTRY, A.INTAKE_HELP, A.INTAKE_ALREADY, A.INTAKE_BADGE, A.intakeSetAnnouncement('X'), A.intakeFailed('X', 'R.'), A.intakeTooMany(600)]) {
      expect(s, s).not.toMatch(/workflow|objet\b|trait\b|Studio|dérogation|\brang\b|identifiant|[0-9a-f]{8}-[0-9a-f]{4}|\(s\)/i);
    }
  });
});
