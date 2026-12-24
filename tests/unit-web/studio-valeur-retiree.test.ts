/** Studio : valeur retirée dans une condition (studio-12), changement de type dans l'essai (studio-2), noms des encarts (studio-17). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Condition } from '../../src/core/contracts/method';
import { MODULE_DASHBOARD_CARDS } from '../../src/core/domain/dashboard';
import { decodeEntities } from '../helpers/texte-html';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };
const { ConditionsEditor } = await import('../../src/renderer/features/studio/ConditionsEditor');
const { sharedFields } = await import('../../src/renderer/features/studio/TrialPanel');
const { moduleCardLabel } = await import('../../src/renderer/features/projects/CockpitView');

const editeur = (condition: Condition) =>
  decodeEntities(renderToStaticMarkup(createElement(ConditionsEditor, { conditions: [condition], fields: [], states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }, { key: 'fini', label: 'Terminée', category: 'done' }], idBase: ['c'], onChange: () => undefined })));

describe('studio-12 — une valeur retirée se voit', () => {
  it('« est égal à » : choisie dans la liste, à la place du premier statut', () => {
    const html = editeur({ op: 'eq', field: 'state', value: 'bloquee' });
    expect(html).toContain('<option value="bloquee" selected="">« bloquee » (n’existe plus)</option>');
    expect(html).not.toContain('<option value="a_faire" selected="">');
  });
  it('« fait partie de » : une case cochée de plus', () => {
    expect(editeur({ op: 'in', field: 'state', values: ['fini', 'bloquee'] })).toMatch(/checked=""[^>]*\/>« bloquee » \(n’existe plus\)/);
  });
  it('valeur connue : aucune ligne de plus', () => expect(editeur({ op: 'eq', field: 'state', value: 'fini' })).not.toContain('n’existe plus'));
});

it('studio-2 — changer de type garde les champs communs', () => {
  const cause = { key: 'cause', label: 'Cause', type: 'text' as const };
  const note = { key: 'note', label: 'Note', type: 'number' as const };
  expect(sharedFields([cause, note], [cause, { ...note, type: 'text' }], { cause: 'Panne', note: 3 })).toEqual({ cause: 'Panne' });
});

it('studio-17 — chaque encart porte le nom que le Studio lui donne', () => {
  for (const c of MODULE_DASHBOARD_CARDS) expect(moduleCardLabel(c.key)).toBe(c.label);
});
