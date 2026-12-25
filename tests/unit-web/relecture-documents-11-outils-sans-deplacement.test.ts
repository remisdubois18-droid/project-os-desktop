/**
 * documents-11 (relecture d'ensemble de la version 2) : hors de l'outil « Sélection », rien ne bouge dans un tableau blanc. Avec
 * « Flèche » ou « Vote », un clic un peu tremblé déplaçait la note, parce que chaque élément se disait déplaçable quel que soit
 * l'outil. L'écran dit aussi, après le premier clic de l'outil « Flèche », qu'il faut cliquer l'arrivée ; et la flèche se tire.
 * Le canevas réel est joué par le petit moteur de crochets de la fixture, puis rendu en HTML par la brique elle-même.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WhiteboardModel } from '../../src/core/diagrams';
import { WHITEBOARD_TOOLS, type WhiteboardAnyFlowNode, type WhiteboardTool } from '../../src/renderer/components/diagram/whiteboard-flow';
import { elements, find, flush, has, renderWith, type FakeHooks, type ReactNode } from '../fixtures/tableau-blanc/crochets';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const fake = await vi.hoisted(async () => (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks);
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K) => ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[name] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect') };
});
/** Élément sous le pointeur, donné par l'essai. */
let under: string | null = null;
vi.stubGlobal('document', { documentElement: { dataset: {} }, elementFromPoint: () => ({ closest: () => (under === null ? null : { getAttribute: () => under }) }) });
vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });

const { default: WhiteboardCanvas } = await import('../../src/renderer/components/diagram/whiteboard-canvas');

/** Tableau blanc avec un élément de chaque sorte déplaçable : notes et formes, une image, une section. */
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const board = (): WhiteboardModel => ({ ...sampleWhiteboard(), schemaVersion: 3, images: [{ id: 'i1', mime: 'image/png', data: PIXEL, width: 1, height: 1, x: 0, y: 400, w: 80, h: 80 }], sections: [{ id: 'z1', label: 'Idées', x: -40, y: 600, w: 300, h: 200 }] }) as unknown as WhiteboardModel;

function mount(tool: WhiteboardTool, selectedId: string | null = null) {
  const said: unknown[][] = [];
  const note = (name: string) => (...args: unknown[]) => void said.push([name, ...args]);
  const props = { model: board(), selectedId, readOnly: false, tool, label: 'Atelier', taskLabelOf: () => 'Tâche', inkColor: 'neutral' as const, inkWidth: 'medium' as const, notice: null as string | null, onSelect: note('select'), onVote: note('vote'), onPlace: note('place'), onMove: note('move'), onResize: note('resize'), onLink: note('link'), onCreate: note('create'), onStroke: note('stroke'), onErase: note('erase') };
  fake.reset();
  const render = () => renderWith(fake, WhiteboardCanvas as unknown as (p: unknown) => ReactNode, props);
  let tree = render();
  const step = () => {
    flush(fake);
    tree = render();
  };
  step();
  const flow = () => elements(tree).find((e) => 'onNodeClick' in e.props)!.props as { nodes: WhiteboardAnyFlowNode[]; onNodeClick(e: unknown, n: unknown): void; onPaneClick(e: unknown): void };
  return {
    said,
    props,
    step,
    nodes: () => flow().nodes,
    html: () => renderToStaticMarkup(createElement(WhiteboardCanvas, props)),
    notice: () => (has(tree, 'data-testid', 'whiteboard-notice') ? find(tree, 'data-testid', 'whiteboard-notice').props['children'] : null),
    click: (id: string, mods: { shiftKey?: boolean } = {}) => {
      flow().onNodeClick({ shiftKey: false, ctrlKey: false, metaKey: false, ...mods }, flow().nodes.find((n) => n.id === id));
      step();
    },
    clickPane: () => {
      flow().onPaneClick({ clientX: 0, clientY: 0 });
      step();
    },
    drag: (from: string | null, to: string | null) => {
      const at = (name: string) => (find(tree, 'data-testid', 'whiteboard-canvas').props[name] as ((e: unknown) => void) | undefined)?.({ button: 0, clientX: 1, clientY: 1 });
      under = from;
      at('onPointerDownCapture');
      under = to;
      at('onPointerUp');
      step();
    },
  };
}

beforeEach(() => {
  under = null;
});

describe('documents-11 : hors de l’outil « Sélection », rien ne bouge', () => {
  it.each(WHITEBOARD_TOOLS.filter((t) => t !== 'select'))('outil « %s » : ni glisser, ni poignée de taille, ni point de liaison ; la brique n’en rend aucun déplaçable', (tool) => {
    const c = mount(tool, 'e1');
    expect(c.nodes()).toHaveLength(7);
    for (const n of c.nodes()) {
      expect(n.draggable, n.id).toBe(false);
      expect((n.data as { resizable?: boolean }).resizable ?? false, n.id).toBe(false);
      expect((n.data as { connectable?: boolean }).connectable ?? false, n.id).toBe(false);
    }
    const html = c.html();
    expect(html).toContain('react-flow__node-whiteboard');
    expect(html).not.toMatch(/class="react-flow__node [^"]*\bdraggable\b/);
  });

  it('outil « Sélection » : tout se déplace encore, l’élément choisi change de taille et se relie par ses points', () => {
    const c = mount('select', 'e1');
    for (const n of c.nodes()) expect(n.draggable, n.id).toBe(true);
    expect(c.nodes().find((n) => n.id === 'e1')!.data).toMatchObject({ resizable: true, connectable: true });
    expect(c.html()).toMatch(/class="react-flow__node [^"]*\bdraggable\b/);
  });

  it('outil « Vote » : un clic vote, Maj + clic retire un vote', () => {
    const c = mount('vote');
    c.click('e4');
    c.click('e4', { shiftKey: true });
    expect(c.said).toEqual([['vote', 'e4', 1], ['vote', 'e4', -1]]);
  });
});

describe('documents-11 : l’outil « Flèche » dit ce qu’il attend', () => {
  const ASK = 'Cliquez l’élément d’arrivée.';

  it('rien avant le premier clic ; « Cliquez l’élément d’arrivée » après ; la phrase part une fois la flèche tirée', () => {
    const c = mount('arrow');
    expect(c.notice()).toBeNull();
    c.click('e1');
    expect(c.notice()).toBe(ASK);
    c.click('e5');
    expect(c.said.filter((s) => s[0] === 'link')).toEqual([['link', 'e1', 'e5']]);
    expect(c.notice()).toBeNull();
  });

  it('un clic dans le vide, ou le départ supprimé entre-temps, abandonne', () => {
    const c = mount('arrow');
    c.click('e1');
    c.clickPane();
    expect(c.notice()).toBeNull();
    c.click('e1');
    c.props.model = { ...c.props.model, nodes: c.props.model.nodes.filter((n) => n.id !== 'e1') };
    c.step();
    expect(c.notice()).toBeNull();
    c.click('e4');
    c.click('e5');
    expect(c.said.filter((s) => s[0] === 'link')).toEqual([['link', 'e4', 'e5']]);
  });

  it('glisser d’un élément à un autre tire la flèche ; relâcher au même endroit ou dans le vide ne fait rien', () => {
    const c = mount('arrow');
    c.drag('e1', 'e1');
    c.drag('e1', null);
    c.drag(null, 'e4');
    expect(c.said).toEqual([]);
    c.drag('e1', 'e4');
    expect(c.said).toEqual([['link', 'e1', 'e4']]);
    expect(c.notice()).toBeNull();
    const vote = mount('vote');
    vote.drag('e1', 'e4');
    expect(vote.said).toEqual([]);
  });
});
