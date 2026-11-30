/**
 * TABLEAU-BLANC TB-5 — l'écran **appelle** la règle du noyau, il ne la recopie pas (CH-12 ; mutations « couleur par défaut
 * recopiée » et « remplissage recopié »). La règle de couleur et le remplissage d'une note sont remplacés ici par des valeurs
 * qu'aucune recopie ne peut deviner (couleur violette pour tout élément, remplissage de 37 points) : l'écran doit les suivre.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('document', { documentElement: { dataset: {} } });
vi.mock('../../src/core/diagrams/whiteboard-svg', async (orig) => ({ ...(await orig<object>()), NOTE_PADDING: 37, whiteboardNodeColor: () => 'purple' }));

const { default: WhiteboardCanvas } = await import('../../src/renderer/components/diagram/whiteboard-canvas');
const { toWhiteboardFlowNodes } = await import('../../src/renderer/components/diagram/whiteboard-flow');
const { sampleWhiteboard } = await import('../fixtures/tableau-blanc/models');
const { defaultColorLabel } = await import('../../src/renderer/features/diagrams/whiteboard-ops');

describe('TB-5 — l’écran suit la règle du noyau', () => {
  it('couleur de chaque élément : celle que rend `whiteboardNodeColor`', () => {
    for (const n of toWhiteboardFlowNodes(sampleWhiteboard(), null, () => 'T', false)) expect(n.data.color, n.id).toBe('purple');
  });

  it('libellé « Par défaut » du choix de couleur : la couleur que rend `whiteboardNodeColor` (relecture du moment C de TB-5)', () => {
    const labels = { neutral: 'Neutre', yellow: 'Jaune', purple: 'Violet' } as unknown as Parameters<typeof defaultColorLabel>[1];
    expect(defaultColorLabel('note', labels)).toBe('Violet');
    expect(defaultColorLabel('rect', labels)).toBe('Violet');
  });

  it('remplissage d’une note : `NOTE_PADDING`', () => {
    const html = renderToStaticMarkup(
      createElement(WhiteboardCanvas, { model: sampleWhiteboard(), selectedId: null, readOnly: false, tool: 'select', label: 'A', taskLabelOf: () => 'T', inkColor: 'neutral', inkWidth: 'medium', notice: null, onSelect() {}, onPlace() {}, onResize() {}, onLink() {}, onCreate() {}, onStroke() {}, onErase() {} }),
    );
    expect(html).toContain('padding:37px');
    expect(html).not.toContain('diagram-color--yellow');
  });
});
