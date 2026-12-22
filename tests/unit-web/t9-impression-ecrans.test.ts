/**
 * T9c — rendu statique de la fenêtre « Imprimer en colonnes » et du menu du tableau (accessibilité vérifiée au rendu statique ; lecteur d'écran non
 * essayé) : focus initial sur le bouton d'impression, ce qui sera imprimé dit avant le clic, filtre dit, raison dite quand rien n'est à imprimer ou
 * quand le tableau dépasse les bornes, entrées de menu pilotées par des drapeaux facultatifs testés avec `=== true`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Project } from '../../src/core/contracts/entities';
import type { ViewDef } from '../../src/core/contracts/method';
import { boardMenuEntries, type BoardMenuState } from '../../src/core/domain/board-menu';
import { KanbanPrintDialog, type PrintScreenColumn } from '../../src/renderer/features/projects/views/KanbanPrintDialog';
import { BOARD_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';

const project = { id: 'p1', name: 'Mon tableau', description: '', methodKey: 'builtin.board', methodVersion: '1.2.0', code: null, status: 'active' } as unknown as Project;
const view = { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['carte'] } as unknown as ViewDef;
const noop = () => undefined;
const col = (label: string, n: number): PrintScreenColumn => ({ label, ids: Array.from({ length: n }, (_, i) => `${label}-${i}`) });
const dialog = (columns: PrintScreenColumn[], hiddenCount = 0) => renderToStaticMarkup(createElement(KanbanPrintDialog, { project, view, columns, hiddenCount, onClose: noop }));

describe('la fenêtre « Imprimer en colonnes »', () => {
  it('dit avant le clic ce qui sera imprimé et ce qui ne l’est pas ; le bouton d’impression a le focus initial', () => {
    const html = dialog([col('À faire', 2), col('Fait', 1)], 0);
    expect(html).toContain('Imprimer en colonnes');
    expect(html).toContain('Seront imprimées : 3 cartes dans 2 colonnes.');
    for (const p of ['Les cartes masquées par le filtre ne sont pas imprimées.', 'Les cartes archivées ne sont pas imprimées.', 'Les colonnes repliées sont imprimées.']) expect(html).toContain(p);
    expect(html).toMatch(/<button[^>]*data-autofocus=""[^>]*data-testid="board-print-submit"|<button[^>]*data-testid="board-print-submit"[^>]*data-autofocus=""/);
    expect(html).toContain('Choisir l’emplacement et imprimer');
    expect(html).toContain('>Annuler<');
    expect(html).not.toContain('board-print-hidden');
    expect(html).not.toContain('board-print-blocked');
  });
  it('un filtre qui cache des cartes : le nombre est dit', () => {
    expect(dialog([col('A', 2)], 4)).toContain('4 cartes sont masquées par le filtre : elles ne sont pas imprimées.');
    expect(dialog([col('A', 2)], 1)).toContain('1 carte est masquée par le filtre : elle n’est pas imprimée.');
  });
  it('aucune carte affichée : « Aucune carte à imprimer. » et le bouton est inactif', () => {
    const html = dialog([col('A', 0)]);
    expect(html).toContain('Aucune carte à imprimer.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*data-testid="board-print-submit"|<button[^>]*data-testid="board-print-submit"[^>]*disabled=""/);
  });
  it('trop de colonnes, trop de cartes, trop de cartes dans une colonne : la raison est dite et le bouton est inactif', () => {
    expect(dialog(Array.from({ length: 31 }, (_, i) => col(`C${i}`, 1)))).toContain('31 colonnes : on en imprime 30 au plus.');
    expect(dialog(Array.from({ length: 5 }, (_, i) => col(`C${i}`, 401)))).toMatch(/on en imprime 2\s000 au plus/);
    const one = dialog([col('Grosse', 501)]);
    expect(one).toContain('Une colonne compte plus de 500 cartes');
    expect(one).toMatch(/disabled=""[^>]*data-testid="board-print-submit"|data-testid="board-print-submit"[^>]*disabled=""/);
  });
  it('le cliché est pris à l’ouverture : le texte vient des colonnes reçues, sans appel ni jour courant', () => {
    expect(dialog([col('A', 1)])).toBe(dialog([col('A', 1)]));
  });
});

describe('entrées du menu du tableau', () => {
  const base: BoardMenuState = { status: 'active', canColumns: false, copy: false, canLabels: false };
  it('« Imprimer en colonnes… » et « Exporter le projet… » viennent après « Garder comme modèle » et avant « Historique du projet »', () => {
    const keys = boardMenuEntries({ ...base, canCopyBoard: true, canSaveModel: true, canPrint: true, canExportProject: true });
    expect(keys).toEqual(['copyBoard', 'saveModel', 'print', 'exportProject', 'history', 'close']);
    expect(BOARD_ENTRY.print).toBe('Imprimer en colonnes…');
    expect(BOARD_ENTRY.exportProject).toBe('Exporter le projet…');
  });
  it('un état d’essai qui ne fournit pas les drapeaux garde la liste actuelle (testés avec === true)', () => {
    expect(boardMenuEntries(base)).toEqual(['history', 'close']);
    expect(boardMenuEntries({ ...base, canPrint: undefined, canExportProject: undefined })).toEqual(['history', 'close']);
    expect(boardMenuEntries({ ...base, canPrint: 'oui' as never, canExportProject: 1 as never })).toEqual(['history', 'close']);
  });
  it('projets clos et archivés : imprimer et exporter sont des lectures, donc offertes ; une copie reçue n’a ni l’une ni l’autre', () => {
    for (const status of ['closed', 'archived'] as const) expect(boardMenuEntries({ ...base, status, canPrint: true, canExportProject: true }).slice(0, 3)).toEqual(['print', 'exportProject', 'history']);
    expect(boardMenuEntries({ ...base, copy: true, canPrint: true, canExportProject: true })).toEqual(['history']);
  });
});
