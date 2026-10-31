/**
 * T4b, étape 5 (UC-16, UC-37) — l'écran de l'archive des colonnes, rendu statique (modèle : `t4-ecrans.test.ts`) : l'entrée
 * « Archiver la colonne » du menu de la colonne (modèle pur et rendu), le panneau « Éléments archivés » avec ses colonnes, la fenêtre
 * « Colonnes » (« Retirer » remplacé, D-87), le tableau sans ses colonnes archivées (`withoutArchivedColumns`), les phrases exactes. Le
 * comportement (clic, clavier, focus) est prouvé par `tests/e2e/t4-archiver-colonnes.spec.ts`. Essai écrit dans la même passe que le
 * code (écart à la règle « essais d'abord », dit au journal de la fiche). Aucun import d'un `.tsx` dans un essai du projet node.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BoardState } from '../../src/core/contracts/api/boards';
import { cutColumnName } from '../../src/core/domain/board';
import { columnMenuEntries } from '../../src/core/domain/board-menu';
import { ToastProvider } from '../../src/renderer/components/toast';
import { ArchivePanel } from '../../src/renderer/features/projects/views/KanbanArchivePanel';
import { KanbanColumnMenu } from '../../src/renderer/features/projects/views/KanbanColumnMenu';
import { KanbanColumnsPanel } from '../../src/renderer/features/projects/views/KanbanColumnsPanel';
import * as A from '../../src/renderer/features/projects/views/kanban-archive-messages';
import { COLUMN_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';
import { archiveAccess } from '../../src/renderer/features/projects/views/use-archive-state';
import { withoutArchivedColumns } from '../../src/renderer/features/projects/views/use-board-state';

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, node));
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('entrée « Archiver la colonne » du menu de la colonne (modèle pur)', () => {
  const on = { provisional: false, locked: false, canRename: true, canAddTop: true, canLimit: true, canArchive: true };
  it('offerte avec le droit, après la limite ; absente sans le droit, pour la colonne provisoire et en lecture seule', () => {
    expect(columnMenuEntries(on)).toEqual(['rename', 'addTop', 'limit', 'archive']);
    expect(columnMenuEntries({ ...on, canArchive: false })).not.toContain('archive');
    expect(columnMenuEntries({ ...on, canArchive: undefined })).not.toContain('archive');
    expect(columnMenuEntries({ ...on, provisional: true })).toEqual([]);
    expect(columnMenuEntries({ ...on, locked: true })).toEqual([]);
  });
  it('le mot visible est « Archiver la colonne » : l’objet est nommé', () => {
    expect(COLUMN_ENTRY.archive).toBe('Archiver la colonne');
    const out = html(createElement(KanbanColumnMenu, { label: 'En cours', keys: ['rename', 'archive'], onSelect: () => undefined, defaultOpen: true }));
    expect(out).toContain('Archiver la colonne');
    expect(out).toContain('data-testid="kanban-col-menu-archive"');
    expect(out).not.toContain('Retirer');
  });
});

describe('droits de l’archive des colonnes (modèle pur)', () => {
  const rights = { archive: 'yes', restore: 'yes', archiveColumn: 'yes', restoreColumn: 'yes', bulk: 'yes', move: 'yes' } as const;
  it('archiver et restaurer une colonne demandent les deux droits ; lecture refusée ou partielle ou seule : rien', () => {
    expect(archiveAccess({ readOnly: false, read: 'yes', ...rights })).toMatchObject({ canColumns: true, canWrite: true, canArchiveAll: true, canMoveAll: true });
    expect(archiveAccess({ readOnly: false, read: 'yes', ...rights, restoreColumn: 'no' }).canColumns).toBe(false);
    expect(archiveAccess({ readOnly: false, read: 'yes', ...rights, archiveColumn: 'no' }).canColumns).toBe(false);
    expect(archiveAccess({ readOnly: true, read: 'yes', ...rights }).canColumns).toBe(false);
    expect(archiveAccess({ readOnly: false, read: 'partial', ...rights })).toMatchObject({ limited: true, canColumns: false, canArchiveAll: false, canMoveAll: false });
    expect(archiveAccess({ readOnly: false, read: 'no', ...rights }).canColumns).toBe(false);
  });
});

describe('tableau sans ses colonnes archivées', () => {
  const board: BoardState = {
    projectId: 'p',
    viewKey: 'kanban',
    mode: 'free',
    columns: [{ id: 'a', label: 'À faire', rank: '1' }, { id: 'b', label: 'En cours', rank: '2' }, { id: 'c', label: 'Fait', rank: '3' }],
    placements: [{ itemId: 'x', columnId: 'b' }],
    display: [],
    limits: [{ columnKey: 'b', limit: 2 }, { columnKey: 'c', limit: 5 }],
  };
  it('les colonnes archivées et leur limite sont écartées ; les rangements restent (la carte est masquée avec sa colonne, jamais déplacée)', () => {
    const out = withoutArchivedColumns(board, new Set(['b']))!;
    expect(out.columns.map((c) => c.id)).toEqual(['a', 'c']);
    expect(out.limits).toEqual([{ columnKey: 'c', limit: 5 }]);
    expect(out.placements).toEqual(board.placements);
    expect(board.columns).toHaveLength(3);
  });
  it('rien d’archivé ou aucun tableau lu : le même objet', () => {
    expect(withoutArchivedColumns(board, new Set())).toBe(board);
    expect(withoutArchivedColumns(null, new Set(['b']))).toBeNull();
  });
});

describe('panneau « Éléments archivés » : colonnes archivées', () => {
  const columns = [{ id: 'a', label: 'À faire' }];
  const all = [{ id: 'a', label: 'À faire' }, { id: 'b', label: 'En cours' }];
  const base = {
    cards: [],
    items: [],
    columns,
    allColumns: all,
    archivedColumns: [{ columnId: 'b', archivedAt: '2026-11-12T10:00:00.000Z', archivedBy: 'Marie', cardIds: ['x', 'y'] }],
    canRestoreColumns: true,
    onRestoreColumn: async () => undefined,
    ready: true,
    failed: false,
    canRestore: true,
    readOnly: false,
    onRestore: async () => undefined,
    onClose: () => undefined,
  };
  const panel = (over: Record<string, unknown> = {}) => html(createElement(ArchivePanel, { ...base, ...over } as never));
  it('la colonne est nommée (nom pris dans toutes les colonnes), compte ses cartes, dit qui et quand ; « Restaurer » nomme la colonne', () => {
    const out = panel();
    const said = text(out);
    expect(said).toContain('1 colonne archivée');
    expect(said).toContain('En cours');
    expect(said).toContain('2 cartes');
    expect(said).toContain('Archivée par Marie le');
    expect(out).toContain('aria-label="Restaurer la colonne « En cours »"');
    expect(out).toContain('data-testid="archive-restore-column"');
    expect(said).not.toContain('Rien n’est archivé sur ce tableau.');
  });
  it('vide : la phrase du panneau ; lecture seule : « Restaurer » absent, raison dite ; sans droit : raison dite', () => {
    expect(text(panel({ archivedColumns: [] }))).toContain('Rien n’est archivé sur ce tableau.');
    const ro = panel({ readOnly: true });
    expect(ro).not.toContain('archive-restore-column');
    expect(text(ro)).toContain('Ce tableau est en lecture seule');
    const none = panel({ canRestoreColumns: false });
    expect(none).not.toContain('archive-restore-column');
    expect(text(none)).toContain('Votre compte ne peut pas restaurer de colonnes.');
  });
  it('une colonne inconnue ne casse pas le panneau', () => {
    expect(text(panel({ allColumns: [] }))).toContain('Colonne introuvable');
  });
});

describe('fenêtre « Colonnes » : « Archiver la colonne » remplace « Retirer » (D-87)', () => {
  const columns = [{ id: 'k1', label: 'À faire', rank: 'G' }, { id: 'k2', label: 'En cours', rank: 'P' }];
  const win = (over: Record<string, unknown> = {}) =>
    html(createElement(KanbanColumnsPanel, { projectId: 'p', viewKey: 'kanban', columns, placements: [], items: [], onArchive: async () => undefined, onClose: () => undefined, ...over }));
  it('un bouton par colonne qui nomme la colonne ; la colonne des cartes nouvelles est inactive et dit pourquoi ; aucun « Retirer » ni « définitif »', () => {
    const out = win();
    expect(out).toContain('aria-label="Archiver la colonne « À faire »"');
    expect(out).toContain('aria-label="Archiver la colonne « En cours »"');
    expect(out).toMatch(/aria-describedby="kanban-archive-why-k1"/);
    expect(out).not.toMatch(/aria-describedby="kanban-archive-why-k2"/);
    expect(text(out)).toContain('Cette colonne reçoit les cartes nouvelles : choisissez d’abord une autre colonne pour cela.');
    expect(text(out)).not.toMatch(/Retirer|définitif/);
  });
  it('avec l’intake choisi, c’est elle qui est inactive ; la dernière colonne visible dit « Gardez au moins une colonne visible. »', () => {
    expect(win({ intakeId: 'k2' })).toMatch(/aria-describedby="kanban-archive-why-k2"/);
    const one = win({ columns: [columns[0]] });
    expect(text(one)).toContain('Gardez au moins une colonne visible.');
  });
  it('sans le droit (pas de commande d’archivage) : aucun bouton', () => {
    expect(win({ onArchive: undefined })).not.toContain('data-col-action="archive"');
  });
});

describe('phrases (exactes) et noms coupés de façon idempotente', () => {
  it('phrases de l’archive des colonnes', () => {
    expect(A.ARCHIVE_COLUMN_ENTRY).toBe('Archiver la colonne');
    expect(A.archiveColumnName('Idées')).toBe('Archiver la colonne « Idées »');
    expect(A.restoreColumnName('Idées')).toBe('Restaurer la colonne « Idées »');
    expect(A.columnsHeading(1)).toBe('1 colonne archivée');
    expect(A.columnsHeading(3)).toBe('3 colonnes archivées');
    expect(A.columnCards(1)).toBe('1 carte');
    expect(A.columnArchivedAnnouncement('Idées')).toBe('Colonne « Idées » archivée. Vous la retrouvez dans « Éléments archivés » du menu du tableau.');
    expect(A.columnRestoredAnnouncement('Idées')).toBe('Colonne « Idées » restaurée.');
  });
  it('un nom long est coupé par `cutColumnName`, idempotent : couper deux fois = couper une fois', () => {
    const long = 'é'.repeat(80) + ' fin';
    const once = cutColumnName(long);
    expect(cutColumnName(once)).toBe(once);
    for (const f of [A.archiveColumnName, A.restoreColumnName, A.columnArchivedAnnouncement, A.columnRestoredAnnouncement]) expect(f(once)).toBe(f(long));
  });
  it('aucun identifiant technique, aucun mot de jargon dans les phrases', () => {
    const sentences = [A.ARCHIVE_COLUMN_ENTRY, A.archiveColumnName('X'), A.restoreColumnName('X'), A.columnsHeading(2), A.columnArchivedAnnouncement('X'), A.columnRestoredAnnouncement('X'), A.archiveColumnFailed('X', 'Raison.'), A.restoreColumnFailed('X', 'Raison.'), A.PANEL_NO_COLUMN_RIGHT];
    for (const s of sentences) expect(s, s).not.toMatch(/workflow|objet\b|trait\b|Studio|dérogation|\brang\b|identifiant|[0-9a-f]{8}-[0-9a-f]{4}|\(s\)/i);
  });
});
