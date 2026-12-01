/**
 * EQUIPE-DROITS, étape 1b-suite (D-274 ; UC-08, UC-16) — écrans d'un lecteur partiel, suites de la décision (f) : bouton de colonne grisé
 * avant l'appui (1b-R1-D3), « N éléments que vous lisez » de la vue Liste (1b-R1-D5 (1)), gestes de colonne (décision (k)) et carte d'un
 * projet (m6). Fonctions pures, rendu statique (`react-dom/server`, sans DOM) et câblage lu dans les sources ; le parcours réel est prouvé
 * par `tests/e2e/equipe-droits-1b-suite-lecteur-partiel.spec.ts`.
 * Prénoms : Wil (tous les droits du tableau, lit 2 cartes sur 3), Léa (lit tout).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ButtonRecord } from '../../src/core/contracts/api/automations';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import { columnMenuEntries, type ColumnMenuState } from '../../src/core/domain/board-menu';
import { wholeColumnGestures } from '../../src/renderer/features/projects/reads-each-item';
import kanbanSource from '../../src/renderer/features/projects/views/KanbanView.tsx?raw';
import { BOARD_PARTIAL_READ } from '../../src/renderer/features/projects/views/use-sort-state';
import { AutomationsDialog } from '../../src/renderer/features/projects/views/AutomationsDialog';
import { COLUMN_BUTTON_PARTIAL, type RunRights } from '../../src/renderer/features/projects/views/automation-run';
import { blockedOf, type AutomationsUi } from '../../src/renderer/features/projects/views/use-automations';

const ALL: RunRights = { place: true, setDone: true, labels: true, edit: true, archive: true, comment: true, create: true, press: true, restore: true, readLabels: true, readDone: true };
const columnSpec = { target: { kind: 'column', column: 'c1', doneOnly: false }, steps: [{ kind: 'move', column: 'c2' }] } as unknown as ButtonSpec;
const newSpec = { target: { kind: 'new', column: 'c1' }, steps: [{ kind: 'comment', text: 'Créée' }] } as unknown as ButtonSpec;
const READ_ONLY = 'Ce projet ne se modifie pas : le bouton ne s’appuie pas.';

describe('1b-suite, point 2 : bouton de colonne grisé pour un lecteur partiel (1b-R1-D3)', () => {
  it('Wil : le bouton dont la cible est une colonne est grisé avec la phrase de l’aperçu ; un bouton qui crée une carte ne l’est pas', () => {
    expect(blockedOf(columnSpec, ALL, true, true)).toBe(COLUMN_BUTTON_PARTIAL);
    expect(blockedOf(newSpec, ALL, true, true)).toBeNull();
  });

  it('Léa (lit tout) et le poste seul : actif ; sans le quatrième paramètre : comportement d’avant', () => {
    expect(blockedOf(columnSpec, ALL, true, false)).toBeNull();
    expect(blockedOf(columnSpec, ALL, true)).toBeNull();
  });

  it('projet clos : la phrase « ne se modifie pas » d’abord, même pour un lecteur partiel', () => {
    expect(blockedOf(columnSpec, ALL, false, true)).toBe(READ_ONLY);
  });

  it('droits manquants : la phrase des droits reste celle d’avant pour qui lit tout', () => {
    expect(blockedOf(columnSpec, { ...ALL, press: false }, true, false)).toBe('Votre compte ne peut pas utiliser ce bouton.');
  });

  const button = (id: string, title: string, spec: ButtonSpec): ButtonRecord => ({ id, viewKey: 'kanban', scope: 'board', title, spec, paused: false, archivedAt: null }) as unknown as ButtonRecord;
  const calls: string[] = [];
  const ui = (partial: boolean): AutomationsUi =>
    ({
      ready: true,
      hidden: false,
      state: { projectId: 'p1', paused: false, buttons: [button('b1', 'Tout finir', columnSpec), button('b2', 'Nouvelle carte', newSpec)], runs: [], dueRepeats: [], dueOccurrences: [], cardRepeats: [] },
      rights: ALL,
      manage: false,
      dueSet: false,
      writable: true,
      partial,
      me: 'Moi',
      station: 'poste-essai',
      today: () => '2026-12-01',
      reload: () => undefined,
      preview: async () => (calls.push('preview'), null),
      press: async () => {
        calls.push('automation.beginRun');
        throw new Error('jamais appelé');
      },
      templateTitle: () => '',
      columnLabel: () => null,
    }) as unknown as AutomationsUi;
  const render = (partial: boolean) => renderToStaticMarkup(createElement(AutomationsDialog, { ui: ui(partial), onClose: () => undefined, editorBoard: async () => ({}) as never }));
  /** Rangée d'un bouton dans le rendu (de son `<li>` au suivant). */
  const row = (html: string, id: string): string => {
    const start = html.indexOf(`data-button-id="${id}"`);
    const end = html.indexOf('</li>', start);
    return html.slice(start, end);
  };
  const pressDisabled = (r: string): boolean => /<button[^>]*\sdisabled=""[^>]*data-testid="automation-press"|<button[^>]*data-testid="automation-press"[^>]*\sdisabled=""/.test(r);

  it('fenêtre des boutons, Wil : « Appuyer » du bouton de colonne est désactivé et relié à sa phrase ; le bouton qui crée une carte reste actif ; aucun appel', () => {
    const html = render(true);
    const column = row(html, 'b1');
    expect(pressDisabled(column)).toBe(true);
    expect(column).toContain('aria-describedby="automation-why-b1"');
    expect(column).toContain('ce bouton de colonne ne s’applique pas');
    expect(pressDisabled(row(html, 'b2'))).toBe(false);
    expect(row(html, 'b2')).not.toContain('ne lit pas chaque élément');
    expect(calls).toEqual([]);
  });

  it('fenêtre des boutons, Léa : le bouton de colonne est actif, sans phrase', () => {
    const html = render(false);
    expect(pressDisabled(row(html, 'b1'))).toBe(false);
    expect(html).not.toContain('ne lit pas chaque élément');
  });
});

describe('1b-suite, point 7, décision (k) : gestes de colonne réservés à qui lit chaque élément', () => {
  const HELD = { copy: true, moveAll: true, archiveAll: true };
  const NONE = { copy: false, moveAll: false, archiveAll: false };
  /** Menu d'une colonne ordinaire, avec ce que l'écran calcule pour les trois gestes. */
  const menu = (g: { copy: boolean; moveAll: boolean; archiveAll: boolean }) =>
    columnMenuEntries({ provisional: false, locked: false, canRename: true, canAddTop: true, canLimit: true, canArchive: true, canIntake: true, canSelectAll: false, canFold: true, canCopy: g.copy, canMoveAll: g.moveAll, canArchiveCards: g.archiveAll } as ColumnMenuState);

  it('Wil (lit 2 cartes sur 3) : « Copier la colonne », « Déplacer toutes les cartes » et « Archiver toutes les cartes » ne sont pas offerts, quels que soient ses droits', () => {
    expect(wholeColumnGestures(false, HELD)).toEqual(NONE);
    const keys = menu(wholeColumnGestures(false, HELD));
    for (const key of ['copy', 'moveAll', 'archiveCards']) expect(keys).not.toContain(key);
    // Le reste du menu ne change pas.
    expect(keys).toContain('rename');
  });

  it('Léa (lit tout) et le poste seul : permis, selon leurs droits seulement', () => {
    expect(wholeColumnGestures(true, HELD)).toEqual(HELD);
    for (const key of ['copy', 'moveAll', 'archiveCards']) expect(menu(wholeColumnGestures(true, HELD))).toContain(key);
    expect(wholeColumnGestures(true, { copy: true, moveAll: false, archiveAll: false })).toEqual({ copy: true, moveAll: false, archiveAll: false });
    expect(wholeColumnGestures(true, NONE)).toEqual(NONE);
  });

  it('avant la lecture de l’aide : rien n’est offert sur « toutes » les cartes', () => {
    expect(wholeColumnGestures(null, HELD)).toEqual(NONE);
  });

  it('chacun des trois gestes est jugé à part : aucun ne reste ouvert à Wil', () => {
    for (const only of ['copy', 'moveAll', 'archiveAll'] as const) expect(wholeColumnGestures(false, { ...NONE, [only]: true })[only]).toBe(false);
  });

  it('tableau : le menu de colonne et les trois confirmations passent par l’aide ; la phrase est celle du tri, déjà affichée au lecteur partiel', () => {
    expect(kanbanSource).toContain('const columnAll = wholeColumnGestures(readsEach, { copy: columnRights.copy, moveAll: archive.canMoveAll, archiveAll: archive.canArchiveAll });');
    expect(kanbanSource).toMatch(/canArchiveCards: columnAll\.archiveAll &&/);
    expect(kanbanSource).toMatch(/canMoveAll: columnAll\.moveAll &&/);
    expect(kanbanSource).toMatch(/canCopy: columnAll\.copy &&/);
    // Plus aucun droit brut dans le menu ni dans les confirmations : aucun appel de l'API ne part pour un lecteur partiel.
    expect(kanbanSource).not.toMatch(/can(ArchiveCards|MoveAll|Copy): (archive\.can|columnRights\.copy)/);
    for (const guard of ['if (!columnAll.archiveAll) return;', 'if (!columnAll.moveAll) return;', 'if (!columnAll.copy) return;']) expect(kanbanSource).toContain(guard);
    expect(kanbanSource).toMatch(/readsEach === false && \(\s*<p[^>]*data-testid="kanban-partial-read">\s*\{BOARD_PARTIAL_READ\}/);
    expect(BOARD_PARTIAL_READ).toContain('ne lit pas chaque élément');
  });
});
