/**
 * W4-5 (studio-documents-reunions-1) : l’assistant nomme ses suites de statuts « Statuts : Actions ». Chaque écran qui écrit
 * « Statuts » devant le nom ne doit pas le répéter : page d’une méthode publiée (type et carte), cases et détail de la
 * bibliothèque d’éléments, aperçu d’import.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { atelier } from '../fixtures/studio-diff/atelier';

vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    call: vi.fn(() => new Promise(() => undefined)),
    onAppEvent: () => () => undefined,
    toApiError: (e: unknown) => e,
  }),
);
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { MethodDefinitionView } = await import('../../src/renderer/features/studio/MethodViewer');
const { PackWorkflowChoice, PackWorkflowsLine } = await import('../../src/renderer/features/studio/ElementPacksPage');
const { statutsSansPrefixe } = await import('../../src/renderer/features/studio/mots-methodes');
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');

const def = (() => {
  const d = atelier('1.0.0');
  d.workflows = [{ key: 'wf_actions', label: 'Statuts : Actions', initial: 'st_a', states: [{ key: 'st_a', label: 'À faire', category: 'open' }], transitions: [] }] as unknown as MethodDefinition['workflows'];
  d.objectTypes[0]!.workflow = 'wf_actions';
  return d;
})();

describe('W4-5 : « Statuts » n’est jamais dit deux fois', () => {
  it('page d’une méthode publiée : le type dit « Statuts : Actions », la carte est nommée « Statuts Actions »', () => {
    const html = renderToStaticMarkup(createElement(MethodDefinitionView, { def }));
    const t = plain(html);
    expect(t).toContain('Statuts : Actions');
    expect(t).not.toMatch(/Statuts : Statuts/);
    expect(html).not.toMatch(/Statuts Statuts/);
    expect(html).toContain('aria-label="Statuts Actions"');
  });
  it('bibliothèque, case du choix : « Statuts Actions »', () => {
    const t = plain(renderToStaticMarkup(createElement(PackWorkflowChoice, { label: 'Statuts : Actions', checked: false, onChange: () => undefined })));
    expect(t).toContain('Statuts Actions');
    expect(t).not.toMatch(/Statuts Statuts/);
  });
  it('bibliothèque, détail d’un pack : « Statuts : Actions, Réunions »', () => {
    const t = plain(renderToStaticMarkup(createElement('ul', null, createElement(PackWorkflowsLine, { labels: ['Statuts : Actions', 'Statuts : Réunions'] }))));
    expect(t).toContain('Statuts : Actions, Réunions');
    expect(t).not.toMatch(/Statuts : Statuts/);
  });
  it('la fonction partagée ne touche qu’au préfixe', () => {
    expect(statutsSansPrefixe('Statuts : Actions')).toBe('Actions');
    expect(statutsSansPrefixe('Suivi des risques')).toBe('Suivi des risques');
    expect(statutsSansPrefixe('Statuts : ')).toBe('Statuts : ');
  });
});
