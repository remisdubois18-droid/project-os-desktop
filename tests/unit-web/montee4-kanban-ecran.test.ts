/** montee-4 : la phrase sur le Kanban, avec son bouton, dans la rubrique « Automatismes ». */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { KanbanAutomationsLine } from '../../src/renderer/features/flows/KanbanAutomationsLine';

const TAB = Object.values(import.meta.glob('../../src/renderer/features/flows/FlowsTab.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0]!;
const render = (found: { text: string; viewKey: string } | null) => renderToStaticMarkup(createElement(KanbanAutomationsLine, { found, onOpen: () => undefined }));

it('la phrase et le bouton qui mène au Kanban ; rien sans donnée', () => {
  const html = render({ text: 'Le Kanban de ce projet a aussi 1 bouton.', viewKey: 'k' });
  expect(html).toContain('Le Kanban de ce projet a aussi 1 bouton.');
  expect(html).toMatch(/<button[^>]*>Ouvrir le Kanban<\/button>/);
  expect(render(null)).toBe('');
});

it('sous la liste comme dans l’état vide ; une lecture en échec ne cache pas la rubrique', () => {
  expect(TAB.match(/\{kanbanLine\}/g)).toHaveLength(2);
  expect(TAB).toContain('found={kanban.data ?? null}');
  expect(TAB).not.toMatch(/kanban\.(error|loading|status)/);
});
