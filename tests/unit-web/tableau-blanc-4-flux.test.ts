/**
 * TABLEAU-BLANC TB-4 — passage du modèle vers la brique (`components/diagram/whiteboard-flow.ts`), à sens unique : un
 * élément donne un nœud de la taille du noyau (`whiteboardNodeBox`) ; une flèche relie deux éléments ; les tracés ne sont
 * pas des nœuds (calque à part) ; aucun format de la brique n'est rangé. Le composant est rendu en HTML par React
 * (`renderToStaticMarkup`, aucun environnement de navigateur dans la suite) : textes hostiles rendus en texte.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { checkWhiteboard, whiteboardNodeBox, WHITEBOARD_DEFAULT_SIZE, type WhiteboardModel } from '../../src/core/diagrams';
import WhiteboardCanvas from '../../src/renderer/components/diagram/whiteboard-canvas';
import { strokePointsAttr, toolShape, toWhiteboardFlowEdges, toWhiteboardFlowNodes, WHITEBOARD_TOOLS } from '../../src/renderer/components/diagram/whiteboard-flow';
import { placeElement, resizeElement } from '../../src/renderer/features/diagrams/whiteboard-ops';
import { HOSTILE_TEXTS, hostileWhiteboard, sampleWhiteboard } from '../fixtures/tableau-blanc/models';

// TB-5 : le canevas lit le thème de la racine (`useColorMode`, réemployé de `DiagramCanvas.tsx`) ; racine simulée, thème clair.
vi.stubGlobal('document', { documentElement: { dataset: {} } });

const labelOf = (itemId: string) => `Tâche ${itemId.length}`;
const MODEL_KEYS = new Set(['schemaVersion', 'kind', 'nodes', 'edges', 'strokes', 'id', 'label', 'shape', 'color', 'x', 'y', 'w', 'h', 'itemId', 'from', 'to', 'width', 'points', 'arrow']);
const keysOf = (value: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(value)) for (const v of value) keysOf(v, out);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) {
    out.add(k);
    keysOf(v, out);
  }
  return out;
};

describe('TABLEAU-BLANC TB-4 — nœuds et flèches de la brique', () => {
  it('un élément donne un nœud à sa position, de la taille du noyau (par défaut ou rangée)', () => {
    const m = sampleWhiteboard();
    const nodes = toWhiteboardFlowNodes(m, null, labelOf, false);
    expect(nodes.map((n) => n.id)).toEqual(m.nodes.map((n) => n.id));
    for (const n of nodes) {
      const box = whiteboardNodeBox(m.nodes.find((e) => e.id === n.id)!);
      expect(n.position).toEqual({ x: box.x, y: box.y });
      expect([n.width, n.height]).toEqual([box.w, box.h]);
      expect(n.type).toBe('whiteboard');
    }
    expect([nodes[0]!.width, nodes[0]!.height]).toEqual([WHITEBOARD_DEFAULT_SIZE.rect.w, WHITEBOARD_DEFAULT_SIZE.rect.h]);
    expect([nodes[2]!.width, nodes[2]!.height]).toEqual([160, 100]);
  });

  it('données du nœud : forme, couleur, lignes d’une note, tâche reliée ; nom accessible tiré du plan du noyau', () => {
    const nodes = toWhiteboardFlowNodes(sampleWhiteboard(), 'e4', labelOf, false);
    const note = nodes.find((n) => n.id === 'e4')!;
    // TB-5 (écran comme l'export) : une note sans couleur est jaune, par la règle du noyau (`whiteboardNodeColor`). Attente
    // ancienne (TB-4) : `color: 'neutral'`.
    expect(note.data).toMatchObject({ shape: 'note', color: 'yellow', lines: ['À faire lundi', 'appeler la banque', 'relire le devis'], task: 'Tâche 18' });
    expect(note.selected).toBe(true);
    expect(note.ariaLabel).toBe('Note : À faire lundi, reliée à la tâche Tâche 18');
    expect(nodes.find((n) => n.id === 'e2')!.ariaLabel).toBe('Ellipse : Instruction');
    expect(nodes.find((n) => n.id === 'e1')!.data.task).toBeNull();
  });

  it('lecture seule : ni glisser, ni relier, ni redimensionner', () => {
    for (const n of toWhiteboardFlowNodes(sampleWhiteboard(), 'e1', labelOf, true)) {
      expect(n.draggable).toBe(false);
      expect(n.data.connectable).toBe(false);
      expect(n.data.resizable).toBe(false);
    }
    expect(toWhiteboardFlowNodes(sampleWhiteboard(), 'e1', labelOf, false)[0]!.data.resizable).toBe(true);
  });

  it('une flèche relie deux éléments, avec sa pointe et son libellé ; les tracés ne sont pas des nœuds', () => {
    const edges = toWhiteboardFlowEdges(sampleWhiteboard());
    expect(edges.map((e) => [e.source, e.target, e.label ?? null])).toEqual([
      ['e1', 'e2', null],
      ['e2', 'e3', 'ensuite'],
    ]);
    expect(edges[0]!.markerEnd).toBeTruthy();
    const ids = toWhiteboardFlowNodes(sampleWhiteboard(), null, labelOf, false).map((n) => n.id);
    expect(ids).not.toContain('t1');
  });

  it('points d’un tracé : nombres seulement, par paires', () => {
    expect(strokePointsAttr([0, 0, 10.5, -3, 20, 4])).toBe('0,0 10.5,-3 20,4');
    expect(strokePointsAttr(['1" onload="x' as unknown as number, 2, 3, 4])).toBe('3,4');
  });

  it('outils : liste fermée ; seuls les outils de forme posent un élément', () => {
    expect([...WHITEBOARD_TOOLS]).toEqual(['select', 'rect', 'ellipse', 'diamond', 'note', 'text', 'section', 'arrow', 'pen', 'eraser', 'vote']);
    expect(WHITEBOARD_TOOLS.map(toolShape)).toEqual([null, 'rect', 'ellipse', 'diamond', 'note', 'text', null, null, null, null, null]);
  });
});

describe('TABLEAU-BLANC TB-4 — aucun format de la brique n’est rangé', () => {
  it('fin d’un glisser et d’un redimensionnement : le modèle rendu n’a que les clés du format, et le noyau le relit à l’identique', () => {
    const m = sampleWhiteboard();
    const flowNode = toWhiteboardFlowNodes(m, null, labelOf, false)[1]!;
    const moved = placeElement(m, flowNode.id, flowNode.position.x + 33.3, flowNode.position.y);
    if (!moved.ok) throw new Error(moved.message);
    const resized = resizeElement(moved.model, flowNode.id, { x: 330, y: 0, w: 200, h: 90 });
    if (!resized.ok) throw new Error(resized.message);
    for (const key of keysOf(resized.model)) expect(MODEL_KEYS.has(key), key).toBe(true);
    expect(checkWhiteboard(JSON.parse(JSON.stringify(resized.model)))).toEqual(resized.model);
  });
});

describe('TABLEAU-BLANC TB-4 — composant rendu en HTML', () => {
  const render = (model: WhiteboardModel, readOnly = false) =>
    renderToStaticMarkup(createElement(WhiteboardCanvas, { model, selectedId: null, readOnly, tool: 'select', label: 'Atelier', taskLabelOf: labelOf, inkColor: 'neutral', inkWidth: 'medium', notice: null, onSelect() {}, onPlace() {}, onResize() {}, onLink() {}, onCreate() {}, onStroke() {}, onErase() {} }));

  it('le canevas porte son nom accessible ; les textes des éléments sont rendus en texte', () => {
    const html = render(sampleWhiteboard());
    expect(html).toContain('aria-label="Dessin du tableau blanc « Atelier »"');
    expect(html).toContain('Instruction');
    expect(html).toContain('appeler la banque');
  });

  it('textes hostiles : ni balise, ni image, ni lien, ni attribut d’événement venus du contenu', () => {
    // La mention de la bibliothèque (lien vers son site, écrit par la brique et non par le contenu) reste : elle est retirée avant l'examen.
    const full = render(hostileWhiteboard());
    expect(full.match(/<a /g)).toHaveLength(1);
    const html = full.replace(/<div class="react-flow__panel react-flow__attribution[^"]*"[^>]*><a [^>]*>React Flow<\/a><\/div>/, '');
    // Un texte qui porte un signe de balise ou de guillemet n'est jamais recopié tel quel ; les autres le sont, en texte.
    for (const t of HOSTILE_TEXTS.filter((t) => /[<>"']/.test(t))) expect(html).not.toContain(t);
    expect(html).not.toMatch(/<script|<foreignObject|<img|<a |<image|\s(on[a-z]+|href|src)="/i);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('phrase rendue sous le canevas (tracé coupé, refus) ; rien sinon', () => {
    const withNotice = renderToStaticMarkup(createElement(WhiteboardCanvas, { model: sampleWhiteboard(), selectedId: null, readOnly: false, tool: 'pen', label: 'A', taskLabelOf: labelOf, inkColor: 'red', inkWidth: 'thin', notice: 'Tracé coupé : essai.', onSelect() {}, onPlace() {}, onResize() {}, onLink() {}, onCreate() {}, onStroke() {}, onErase() {} }));
    expect(withNotice).toMatch(/<p[^>]*data-testid="whiteboard-notice"[^>]*>Tracé coupé : essai\.<\/p>/);
    expect(render(sampleWhiteboard())).not.toContain('whiteboard-notice');
  });
});
