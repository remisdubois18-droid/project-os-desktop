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
