/**
 * T4a, étape 2 (UC-16, UC-37) — l'écran de l'archive des cartes, rendu statique (modèle : `tl2-menu-ecrans.test.ts`) : le bouton à
 * texte visible dont le nom accessible cite la référence et le titre entiers, le message « Carte archivée · Annuler » (région
 * d'état), le panneau (vide, chargement, échec, lignes, lecture seule), la mention des autres vues, l'entrée du menu du tableau et le
 * modèle pur des droits. Le comportement (clic, clavier, focus) est prouvé par `tests/e2e/t4-archiver-cartes.spec.ts`. Essai écrit
 * dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { boardMenuEntries } from '../../src/core/domain/board-menu';
import { ToastProvider } from '../../src/renderer/components/toast';
import { ArchiveMention, ArchivePanel, ArchiveUndoBar, KanbanArchiveButton, type ArchivePanelProps } from '../../src/renderer/features/projects/views/KanbanArchivePanel';
import { archiveAccess } from '../../src/renderer/features/projects/views/use-archive-state';

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);

describe('bouton « Archiver » de la carte', () => {
  const out = html(createElement(KanbanArchiveButton, { itemRef: 'A-12', title: 'Préparer la réunion « du lundi » & plus', busy: false, onClick: () => undefined }));
  it('texte visible « Archiver » et nom accessible qui cite la référence et le titre entiers', () => {
    expect(out).toContain('>Archiver<');
    expect(out).toContain('aria-label="Archiver la carte A-12 — Préparer la réunion « du lundi » &amp; plus"');
    expect(out).toContain('data-testid="kanban-card-archive"');
  });
  it('occupé : aria-busy, jamais disabled (le focus reste sur le bouton)', () => {
    const busy = html(createElement(KanbanArchiveButton, { itemRef: 'A-12', title: 'T', busy: true, onClick: () => undefined }));
    expect(busy).toContain('aria-busy="true"');
    expect(busy).not.toContain('disabled');
  });
});

describe('message « Carte archivée · Annuler »', () => {
  const out = html(createElement(ArchiveUndoBar, { itemRef: 'A-12', title: 'Titre', busy: false, onUndo: () => undefined, onClose: () => undefined }));
  it('une région d’état annoncée, avec « Annuler » et une fermeture au clavier', () => {
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-live="polite"');
    expect(out).toContain('Carte archivée');
    expect(out).toContain('>Annuler<');
    expect(out).toContain('aria-label="Annuler l’archivage de la carte A-12 — Titre"');
    expect(out).toContain('aria-label="Fermer ce message"');
  });
  it('aucun délai : le message ne disparaît pas seul (il n’a ni minuterie ni attribut de fin)', () => {
    expect(out).not.toMatch(/data-timeout|data-duration/);
  });
});

describe('mention des autres vues', () => {
  it('rien à dire quand rien n’est masqué', () => {
    expect(html(createElement(ArchiveMention, { count: 0 }))).toBe('');
  });
  it('un texte simple qui dit où restaurer : ni lien, ni bouton ; le singulier s’accorde', () => {
    const one = html(createElement(ArchiveMention, { count: 1 }));
    expect(one).toContain('1 élément archivé masqué. Ils se restaurent depuis « Éléments archivés » du tableau Kanban.');
    expect(one).not.toMatch(/<a |<button/);
    expect(html(createElement(ArchiveMention, { count: 3 }))).toContain('3 éléments archivés masqués.');
  });
  it('l’export n’est cité que là où il existe', () => {
    expect(html(createElement(ArchiveMention, { count: 2, withExport: true }))).toContain('L’export de la vue les contient.');
    expect(html(createElement(ArchiveMention, { count: 2, withExport: false }))).not.toContain('export');
  });
});

describe('panneau « Éléments archivés »', () => {
  const base: ArchivePanelProps = {
    cards: [
      { itemId: 'i1', archivedAt: '2026-11-12T10:00:00.000Z', archivedBy: 'Marie', columnId: 'c2' },
      { itemId: 'i2', archivedAt: '2026-11-13T10:00:00.000Z', archivedBy: 'Paul', columnId: null },
    ],
    items: [
      { id: 'i1', ref: 'A-1', title: 'Première carte' },
      { id: 'i2', ref: 'A-2', title: 'Seconde carte' },
    ],
    columns: [{ id: 'c1', label: 'À faire' }, { id: 'c2', label: 'Fait' }],
    ready: true,
    failed: false,
    canRestore: true,
    readOnly: false,
    onRestore: async () => undefined,
    onClose: () => undefined,
  };
  const panel = (over: Partial<ArchivePanelProps>) => html(createElement(ToastProvider, null, createElement(ArchivePanel, { ...base, ...over })));

  it('lignes : référence, titre entier, colonne d’origine, qui et quand ; « Restaurer » dont le nom cite la référence et le titre', () => {
    const out = panel({});
    expect(out).toContain('2 cartes archivées');
    expect(out).toContain('Première carte');
    expect(out).toContain('Colonne d’origine : Fait');
    expect(out).toContain('Colonne d’origine : À faire');
    expect(out).toMatch(/Archivée par Marie le /);
    expect(out).toContain('aria-label="Restaurer la carte A-1 — Première carte"');
    expect(out.match(/data-testid="archive-restore"/g)).toHaveLength(2);
    expect(out).toContain('role="dialog"');
  });
  it('vide : la phrase dite, aucune ligne', () => {
    const out = panel({ cards: [] });
    expect(out).toContain('Rien n’est archivé sur ce tableau.');
    expect(out).not.toContain('archive-restore');
  });
  it('chargement et échec de lecture : une phrase chacun, jamais une liste vide trompeuse', () => {
    expect(panel({ ready: false })).toContain('Chargement des éléments archivés…');
    const failed = panel({ failed: true });
    expect(failed).toContain('Impossible de lire les éléments archivés.');
    expect(failed).not.toContain('Rien n’est archivé');
  });
  it('lecture seule : « Restaurer » absent et la raison dite', () => {
    const out = panel({ readOnly: true, canRestore: false });
    expect(out).not.toContain('archive-restore');
    expect(out).toContain('Ce tableau est en lecture seule');
  });
  it('sans droit de restaurer : « Restaurer » absent et la raison dite', () => {
    const out = panel({ canRestore: false });
    expect(out).not.toContain('archive-restore');
    expect(out).toContain('Votre compte ne peut pas restaurer de cartes.');
  });
  it('carte introuvable : le titre n’est pas inventé, aucun bouton', () => {
    const out = panel({ items: [] });
    expect(out).toContain('Carte introuvable');
    expect(out).not.toContain('archive-restore');
  });
});

describe('entrée du menu du tableau et droits (modèle pur)', () => {
  const state = { status: 'active' as const, canColumns: true, copy: false, canLabels: true, canClose: true, canReopen: false };
  it('« Éléments archivés… » est offerte à qui lit l’archive, avant l’historique', () => {
    expect(boardMenuEntries({ ...state, canArchive: true })).toEqual(['columns', 'labels', 'archive', 'history', 'close']);
  });
  it('absente en lecture limitée, en copie reçue et sur un projet clos ou archivé ; le modèle sans la clé garde ses anciennes entrées', () => {
    expect(boardMenuEntries({ ...state, canArchive: false })).not.toContain('archive');
    expect(boardMenuEntries(state)).toEqual(['columns', 'labels', 'history', 'close']);
    expect(boardMenuEntries({ ...state, copy: true, canArchive: true })).not.toContain('archive');
    expect(boardMenuEntries({ ...state, status: 'closed', canArchive: true })).not.toContain('archive');
    expect(boardMenuEntries({ ...state, status: 'archived', canArchive: true })).not.toContain('archive');
  });
  it('droits : écrire demande les deux droits, lire seul garde la lecture ; lecture refusée ou partielle : limité', () => {
    expect(archiveAccess({ readOnly: false, read: 'yes', archive: 'yes', restore: 'yes' })).toMatchObject({ limited: false, canWrite: true });
    expect(archiveAccess({ readOnly: false, read: 'yes', archive: 'yes', restore: 'no' })).toMatchObject({ limited: false, canWrite: false });
    expect(archiveAccess({ readOnly: true, read: 'yes', archive: 'yes', restore: 'yes' })).toMatchObject({ limited: false, canWrite: false });
    expect(archiveAccess({ readOnly: false, read: 'partial', archive: 'yes', restore: 'yes' })).toMatchObject({ limited: true, canWrite: false });
    expect(archiveAccess({ readOnly: false, read: 'no', archive: 'yes', restore: 'yes' })).toMatchObject({ limited: true, canWrite: false });
  });
});
