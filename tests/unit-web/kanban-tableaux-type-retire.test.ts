/** « Tableaux du projet » (studio-5) : un tableau dont le type n'existe plus reste visible, avec sa phrase et « Retirer du menu ». Rendu statique. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProjectBoard } from '../../src/core/contracts/entities';
import { withProjectBoards } from '../../src/core/domain/project-boards';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { ToastProvider } from '../../src/renderer/components/toast';
import { KanbanBoardsDialog } from '../../src/renderer/features/projects/views/KanbanBoardsDialog';
import type { ProjectContext } from '../../src/renderer/features/types';

const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!;
const board = (n: number, over: Partial<ProjectBoard> = {}): ProjectBoard => ({ id: `b${n}`, viewKey: `tableau_${n}`, name: `Tableau ${n}`, typeKeys: ['action'], labelId: null, retiredAt: null, ...over });
const draw = (boards: ProjectBoard[]): string =>
  renderToStaticMarkup(
    createElement(ToastProvider, null,
      createElement(KanbanBoardsDialog, {
        ctx: { project: { id: 'p1', status: 'active' }, method: { definition: withProjectBoards(def, boards) }, boards, items: [], showView: () => undefined, showTab: () => undefined } as unknown as ProjectContext,
        viewKey: 'kanban', labels: [], onClose: () => undefined,
      })),
  );
const button = (html: string, name: string): string => (html.match(/<button[^>]*>/g) ?? []).find((b) => b.includes(name)) ?? 'ABSENT';
const GONE = 'Ses éléments n’existent plus dans la méthode.';

describe('« Tableaux du projet »', () => {
  it('le tableau sans type connu est dans la liste : sa phrase, « Retirer du menu », ni « Ouvrir » ni « Modifier »', () => {
    const html = draw([board(1), board(2, { name: 'Lots urgents', typeKeys: ['lot'] })]);
    expect(html).toContain(`<strong>Lots urgents</strong><span class="small muted">${GONE}</span>`);
    expect(button(html, 'Retirer du menu « Lots urgents »')).not.toMatch(/ABSENT|disabled/);
    expect(button(html, 'Ouvrir « Lots urgents »')).toBe('ABSENT');
    expect(button(html, 'Modifier « Lots urgents »')).toBe('ABSENT');
    expect(html.split(GONE)).toHaveLength(2);
  });
  it('retiré : « Remettre » est grisé avec la même raison', () => {
    const html = draw([board(2, { name: 'Lots urgents', typeKeys: ['lot'], retiredAt: '2026-12-01T00:00:00.000Z' })]);
    expect(button(html, 'Remettre « Lots urgents »')).toMatch(/disabled/);
    expect(button(html, 'Remettre « Lots urgents »')).toContain(GONE);
  });
  it('dix tableaux en service, celui-ci compris : « Nouveau tableau » est grisé et la fenêtre dit pourquoi', () => {
    const nine = Array.from({ length: 9 }, (_, i) => board(i));
    const full = 'Un projet garde 10 tableaux ajoutés au plus : retirez-en un d’abord.';
    const html = draw([...nine, board(9, { typeKeys: ['lot'] })]);
    expect(button(html, 'boards-new')).toMatch(/disabled/);
    expect(html).toContain(full);
    expect(html.match(/data-board="tableau_/g)).toHaveLength(10);
    expect(draw(nine)).not.toContain(full);
    expect(button(draw(nine), 'boards-new')).not.toMatch(/disabled/);
  });
});
