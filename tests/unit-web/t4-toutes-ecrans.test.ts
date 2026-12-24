/**
 * T4b, étape 6 (UC-16, UC-37) — « Archiver toutes les cartes de cette colonne » et « Déplacer toutes les cartes… », rendu statique :
 * entrées du menu de la colonne (modèle pur et libellés), fenêtre de confirmation (le nombre est dit), fenêtre de déplacement (focus
 * initial, limite dite dans la fenêtre même, bouton inactif avec sa raison), message « Annuler » de plusieurs cartes, phrases
 * exactes et noms coupés de façon idempotente. Le comportement (clic, clavier, focus rendu) est prouvé par
 * `tests/e2e/t4-archiver-toutes.spec.ts`. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord »).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cutColumnName } from '../../src/core/domain/board';
import { columnMenuEntries } from '../../src/core/domain/board-menu';
import { ToastProvider } from '../../src/renderer/components/toast';
import { ArchiveUndoBar } from '../../src/renderer/features/projects/views/KanbanArchivePanel';
import { ArchiveAllDialog, MoveAllDialog } from '../../src/renderer/features/projects/views/KanbanMoveAllDialog';
import * as A from '../../src/renderer/features/projects/views/kanban-archive-messages';
import { COLUMN_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, node));
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('entrées du menu de la colonne (modèle pur)', () => {
  const on = { provisional: false, locked: false, canRename: true, canAddTop: true, canLimit: true, canMoveAll: true, canArchiveCards: true, canArchive: true };
  it('dans l’ordre : renommer, ajouter, limite, déplacer toutes, archiver toutes, archiver la colonne ; chacune demande son droit', () => {
    expect(columnMenuEntries(on)).toEqual(['rename', 'addTop', 'limit', 'moveAll', 'archiveCards', 'archive']);
    expect(columnMenuEntries({ ...on, canMoveAll: false })).not.toContain('moveAll');
    expect(columnMenuEntries({ ...on, canArchiveCards: false })).not.toContain('archiveCards');
    expect(columnMenuEntries({ ...on, locked: true })).toEqual([]);
    expect(columnMenuEntries({ ...on, provisional: true })).toEqual([]);
  });
  it('libellés : l’objet est toujours nommé', () => {
    expect(COLUMN_ENTRY.archiveCards).toBe('Archiver toutes les cartes de cette colonne');
    expect(COLUMN_ENTRY.moveAll).toBe('Déplacer toutes les cartes…');
  });
});

describe('fenêtre « Archiver toutes les cartes »', () => {
  const dialog = (count: number) => html(createElement(ArchiveAllDialog, { label: 'À faire', count, busy: false, onConfirm: () => undefined, onClose: () => undefined }));
  it('dit le nombre et que l’on restaure une à une ; le bouton reprend le nombre', () => {
    const out = dialog(12);
    expect(text(out)).toContain('Archiver les 12 cartes de « À faire » ? Vous pourrez les restaurer une à une.');
    expect(out).toContain('>Archiver les 12 cartes<');
    expect(out).toContain('>Annuler<');
    expect(text(dialog(1))).toContain('Archiver la carte de « À faire » ? Vous pourrez la restaurer.');
  });
  it('au-delà de 500 cartes : la phrase dit de procéder en deux fois, aucun bouton d’archivage', () => {
    const out = dialog(501);
    expect(text(out)).toContain('Cette colonne compte 501 cartes : on n’en archive pas plus de 500 à la fois. Archivez-en d’abord une partie, puis recommencez.');
    expect(out).not.toContain('archive-all-confirm');
    expect(out).toContain('>Fermer<');
  });
});

describe('fenêtre « Déplacer toutes les cartes »', () => {
  const dests = [{ id: 'b', label: 'En cours', counted: 2, limit: 4 }, { id: 'c', label: 'Fait', counted: 0 }];
  const dialog = (over: Record<string, unknown> = {}) => html(createElement(MoveAllDialog, { label: 'À faire', count: 3, addedTo: () => 3, keptBy: () => 0, destinations: dests, busy: false, onConfirm: () => undefined, onClose: () => undefined, ...over } as never));
  it('le focus initial est le choix de la colonne d’arrivée ; la colonne de départ n’est jamais proposée ; l’ordre et l’étape sont dits', () => {
    const out = dialog();
    expect(out).toMatch(/<select[^>]*data-autofocus=""/);
    expect(out).toContain('Colonne d’arrivée');
    expect(out).toContain('>En cours<');
    expect(out).not.toContain('>À faire<</option>');
    expect(text(out)).toContain('Les cartes arrivent à la fin de la colonne choisie, dans l’ordre d’avant. Elles gardent leur statut.');
    expect(out).toContain('>Déplacer les 3 cartes<');
    expect(out).toContain('Déplacer les cartes de « À faire »');
  });
  it('la limite de la colonne d’arrivée est dite dans la fenêtre même, avant toute écriture : atteinte, dépassée, sans limite rien', () => {
    expect(text(dialog({ addedTo: () => 2 }))).toContain('« En cours » atteindra sa limite de 4 cartes.');
    expect(text(dialog())).toContain('« En cours » dépassera sa limite : 5 cartes sur 4. Les cartes seront déplacées quand même.');
    expect(dialog({ addedTo: () => 1 })).not.toContain('move-all-limit');
    expect(dialog({ destinations: [dests[1]] })).not.toContain('move-all-limit');
  });
  it('sans autre colonne visible, ou plus de 500 cartes : le bouton est inactif et dit sa raison au lecteur d’écran', () => {
    const none = dialog({ destinations: [] });
    expect(none).toMatch(/data-testid="move-all-confirm"/);
    expect(none).toMatch(/disabled=""[^>]*aria-describedby="move-all-why"|aria-describedby="move-all-why"[^>]*disabled=""/);
    expect(text(none)).toContain('Aucune autre colonne visible');
    const many = dialog({ count: 501 });
    expect(text(many)).toContain('Cette colonne compte 501 cartes : on n’en déplace pas plus de 500 à la fois.');
    expect(many).toMatch(/disabled=""/);
  });
});

describe('message « Annuler » de plusieurs cartes', () => {
  it('une région d’état qui dit le nombre ; le nom du bouton cite la colonne', () => {
    const out = html(createElement(ArchiveUndoBar, { itemRef: '', title: '', busy: false, onUndo: () => undefined, onClose: () => undefined, many: { count: 12, column: 'À faire' } }));
    expect(out).toContain('role="status"');
    expect(text(out)).toContain('12 cartes archivées');
    expect(out).toContain('aria-label="Annuler l’archivage des 12 cartes de « À faire »"');
    expect(out).not.toContain('Carte archivée');
  });
});

describe('phrases et noms coupés de façon idempotente', () => {
  it('annonces', () => {
    expect(A.cardsArchivedAnnouncement(12, 'À faire')).toBe('12 cartes archivées de « À faire ».');
    expect(A.cardsArchivedAnnouncement(1, 'À faire')).toBe('1 carte archivée de « À faire ».');
    expect(A.cardsRestoredAnnouncement(3)).toBe('3 cartes restaurées.');
    expect(A.cardsMovedAnnouncement(3, 'À faire', 'Fait')).toBe('3 cartes déplacées de « À faire » vers « Fait ».');
    expect(A.undoAllName(1, 'X')).toBe('Annuler l’archivage de la carte de « X »');
  });
  it('un nom long est coupé par `cutColumnName`, idempotent', () => {
    const long = 'é'.repeat(80) + ' fin';
    const once = cutColumnName(long);
    for (const f of [A.archiveAllTitle, A.moveAllTitle]) expect(f(once)).toBe(f(long));
    expect(A.archiveAllAsk(3, once)).toBe(A.archiveAllAsk(3, long));
    expect(A.moveAllLimit(once, 5, 4, 'exceeded')).toBe(A.moveAllLimit(long, 5, 4, 'exceeded'));
    expect(A.cardsMovedAnnouncement(2, once, once)).toBe(A.cardsMovedAnnouncement(2, long, long));
  });
  it('aucun jargon, aucun identifiant, aucun « (s) »', () => {
    const all = [A.ARCHIVE_ALL_ENTRY, A.MOVE_ALL_ENTRY, A.archiveAllAsk(2, 'X'), A.archiveAllConfirm(2), A.archiveAllTooMany(600), A.moveAllConfirm(2), A.MOVE_ALL_HELP, A.MOVE_ALL_NONE, A.moveAllTooMany(600), A.moveAllLimit('X', 5, 4, 'exceeded'), A.moveAllLimit('X', 4, 4, 'reached'), A.archiveAllFailed('X', 'R.'), A.moveAllFailed('X', 'R.')];
    for (const s of all) expect(s, s).not.toMatch(/workflow|objet\b|trait\b|Studio|dérogation|\brang\b|identifiant|[0-9a-f]{8}-[0-9a-f]{4}|\(s\)/i);
  });
});
