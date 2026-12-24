/**
 * Fenêtre des boutons (« Appuyer » actif quand le projet se modifie, grisé avec sa phrase sinon) et nombres de la carte d'un projet.
 * Rendu statique (`react-dom/server`, sans DOM).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ButtonRecord } from '../../src/core/contracts/api/automations';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import { ProjectMarksBlocks } from '../../src/renderer/features/projects/ProjectMarks';
import { AutomationsDialog } from '../../src/renderer/features/projects/views/AutomationsDialog';
import type { AutomationsUi } from '../../src/renderer/features/projects/views/use-automations';
import { withoutTags } from '../helpers/texte-html';

const columnSpec = { target: { kind: 'column', column: 'c1', doneOnly: false }, steps: [{ kind: 'move', column: 'c2' }] } as unknown as ButtonSpec;
const newSpec = { target: { kind: 'new', column: 'c1' }, steps: [{ kind: 'comment', text: 'Créée' }] } as unknown as ButtonSpec;
const READ_ONLY = 'Ce projet ne se modifie pas : le bouton ne s’appuie pas.';

describe('fenêtre des boutons', () => {
  const button = (id: string, title: string, spec: ButtonSpec): ButtonRecord => ({ id, viewKey: 'kanban', scope: 'board', title, spec, paused: false, archivedAt: null }) as unknown as ButtonRecord;
  const calls: string[] = [];
  const ui = (writable: boolean): AutomationsUi =>
    ({
      ready: true,
      hidden: false,
      state: { projectId: 'p1', paused: false, buttons: [button('b1', 'Tout finir', columnSpec), button('b2', 'Nouvelle carte', newSpec)], runs: [], dueRepeats: [], dueOccurrences: [], cardRepeats: [] },
      writable,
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
  const render = (writable: boolean) => renderToStaticMarkup(createElement(AutomationsDialog, { ui: ui(writable), onClose: () => undefined, editorBoard: async () => ({}) as never }));
  /** Rangée d'un bouton dans le rendu (de son `<li>` au suivant). */
  const row = (html: string, id: string): string => {
    const start = html.indexOf(`data-button-id="${id}"`);
    const end = html.indexOf('</li>', start);
    return html.slice(start, end);
  };
  const pressDisabled = (r: string): boolean => /<button[^>]*\sdisabled=""[^>]*data-testid="automation-press"|<button[^>]*data-testid="automation-press"[^>]*\sdisabled=""/.test(r);

  it('projet qui ne se modifie pas : « Appuyer » est désactivé et relié à sa phrase ; aucun appel', () => {
    const html = render(false);
    for (const id of ['b1', 'b2']) {
      const r = row(html, id);
      expect(pressDisabled(r)).toBe(true);
      expect(r).toContain(`aria-describedby="automation-why-${id}"`);
      expect(r).toContain(READ_ONLY);
    }
    expect(calls).toEqual([]);
  });

  it('projet qui se modifie : les deux boutons sont actifs, sans phrase', () => {
    const html = render(true);
    for (const id of ['b1', 'b2']) expect(pressDisabled(row(html, id))).toBe(false);
    expect(html).not.toContain(READ_ONLY);
  });
});

describe('nombres de la carte d’un projet', () => {
  const travaux: ProjectSummary = {
    id: 'p1', name: 'Travaux', code: 'TRV', description: '', methodKey: 'builtin.simple', methodVersion: '1.3.0', status: 'active', fields: {}, currentPhase: null,
    createdAt: '2026-10-01T08:00:00.000Z', createdBy: 'Marc', updatedAt: '2026-10-01T08:00:00.000Z', updatedBy: 'Marc', rev: 2, methodName: 'Méthode simple',
    counts: { total: 3, todo: 2, active: 0, done: 1, cancelled: 0, none: 0 },
  };
  const noop = () => undefined;
  const blocks = (over: Partial<Parameters<typeof ProjectMarksBlocks>[0]> = {}) =>
    renderToStaticMarkup(createElement(ProjectMarksBlocks, { favorites: [travaux], recent: [], blockedOf: () => 0, lateOf: () => 0, canSave: true, onOpen: noop, onRemoveFavorite: noop, onClearRecent: noop, ...over }));
  /** Texte des nombres d'une carte (balises retirées). */
  const counts = (html: string): string => withoutTags(/<span class="project-card-counts">(.*?)<\/span><\/button>/.exec(html)?.[1] ?? 'ABSENT');

  /** Texte de la ligne des signaux d'une carte (blocages, puis retards) ; absente : aucun signal. */
  const signals = (html: string): string => withoutTags(/<span class="project-card-signals">(.*?)<\/span><span class="project-card-counts">/.exec(html)?.[1] ?? 'ABSENT');

  it('carte d’un projet : ses nombres, précédés des blocages puis des retards', () => {
    expect(counts(blocks())).toBe('2 en cours ou à faire · 1 terminé');
    expect(signals(blocks())).toBe('ABSENT');
    expect(counts(blocks({ lateOf: () => 1 }))).toBe('2 en cours ou à faire · 1 terminé');
    expect(signals(blocks({ lateOf: () => 1 }))).toBe('1 élément en retard. ');
    expect(signals(blocks({ blockedOf: () => 2, lateOf: () => 1 }))).toBe('2 éléments bloqués, 1 élément en retard. ');
  });

  it('copie reçue : le nombre est celui de la copie', () => {
    const copy = { ...travaux, copy: true as const };
    expect(counts(blocks({ favorites: [copy] }))).toBe('3 éléments visibles dans votre périmètre');
    expect(signals(blocks({ favorites: [copy], blockedOf: () => 1, lateOf: () => 1 }))).toBe('ABSENT');
  });
});
