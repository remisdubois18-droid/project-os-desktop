/**
 * TABLEAU-BLANC TB-5 — l'écran dessine comme l'export (relecture de TB-4, R1 ; point 3 du lancement et correction 3).
 * Un même modèle donne, à l'écran (canevas rendu en HTML par React) et dans le SVG du noyau, la **même couleur** (une note
 * sans couleur est jaune, tout autre élément neutre) et le **même alignement** du texte (note et texte : à gauche ; formes :
 * au centre ; note centrée en hauteur, comme dans le SVG). La règle de couleur et le remplissage d'une note viennent du noyau
 * (`whiteboardNodeColor`, `NOTE_PADDING` de `whiteboard-svg.ts`) : ni l'écran ni sa feuille n'en recopient la valeur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NOTE_PADDING, whiteboardNodeColor, whiteboardSvg, type WhiteboardModel, type WhiteboardNode } from '../../src/core/diagrams';
import { PALETTE } from '../../src/core/diagrams/svg-parts';
import WhiteboardCanvas from '../../src/renderer/components/diagram/whiteboard-canvas';
import { toWhiteboardFlowNodes } from '../../src/renderer/components/diagram/whiteboard-flow';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';
// Modules de Node chargés par leur nom (la configuration de types de l'écran ne connaît pas Node), comme `bao8-export-ecran`.
const nodeFs = 'node:fs';
const { readFileSync } = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

// Le canevas lit le thème de la racine (`useColorMode` de `DiagramCanvas.tsx`) : racine simulée, sans navigateur.
const root = { dataset: {} as Record<string, string> };
vi.stubGlobal('document', { documentElement: root });

const labelOf = () => 'Tâche';
const one = (node: WhiteboardNode): WhiteboardModel => ({ schemaVersion: 2, kind: 'whiteboard', nodes: [node], edges: [], strokes: [] });
const screen = (model: WhiteboardModel) =>
  renderToStaticMarkup(createElement(WhiteboardCanvas, { model, selectedId: null, readOnly: false, tool: 'select', label: 'Atelier', taskLabelOf: labelOf, inkColor: 'neutral', inkWidth: 'medium', notice: null, onSelect() {}, onPlace() {}, onResize() {}, onLink() {}, onCreate() {}, onStroke() {}, onErase() {} }));
/** Ancrage du premier texte du SVG (le seul élément du modèle). */
const svgAnchor = (model: WhiteboardModel) => /<text [^>]*text-anchor="(start|middle)"/.exec(whiteboardSvg(model).svg)?.[1];
/** Alignement montré à l'écran pour le seul élément du modèle. */
const screenAlign = (html: string) => /data-whiteboard-node="[^"]+"[^>]*data-align="(start|middle)"|data-align="(start|middle)"[^>]*data-whiteboard-node=/.exec(html)?.slice(1).find(Boolean);

describe('TB-5 — couleur : une seule règle, celle du noyau', () => {
  it('note sans couleur : jaune ; forme ou texte sans couleur : neutre ; couleur rangée : elle-même', () => {
    expect(whiteboardNodeColor({ shape: 'note' })).toBe('yellow');
    for (const shape of ['rect', 'ellipse', 'diamond', 'text'] as const) expect(whiteboardNodeColor({ shape })).toBe('neutral');
    expect(whiteboardNodeColor({ shape: 'note', color: 'blue' })).toBe('blue');
    expect(whiteboardNodeColor({ shape: 'rect', color: 'red' })).toBe('red');
  });

  it('chaque élément du modèle d’essai : même couleur à l’écran (données et classe) que dans le SVG', () => {
    const m = sampleWhiteboard();
    const nodes = toWhiteboardFlowNodes(m, null, labelOf, false);
    for (const n of m.nodes) {
      const color = whiteboardNodeColor(n);
      expect(nodes.find((f) => f.id === n.id)!.data.color, n.id).toBe(color);
      expect(screen(one(n)), n.id).toContain(`diagram-color--${color}`);
      if (n.shape !== 'text') expect(whiteboardSvg(one(n)).svg, n.id).toContain(`fill="${PALETTE[color].fill}"`);
    }
    // La note du modèle d'essai n'a pas de couleur : jaune partout.
    expect(nodes.find((f) => f.id === 'e4')!.data.color).toBe('yellow');
  });
});

describe('TB-5 — alignement du texte : comme l’export', () => {
  it('note et texte à gauche, formes au centre, à l’écran comme dans le SVG', () => {
    const shapes = { rect: 'middle', ellipse: 'middle', diamond: 'middle', note: 'start', text: 'start' } as const;
    for (const [shape, anchor] of Object.entries(shapes)) {
      const model = one({ id: 'a1', label: 'Bonjour', shape: shape as WhiteboardNode['shape'], x: 0, y: 0 });
      expect(svgAnchor(model), shape).toBe(anchor);
      expect(screenAlign(screen(model)), shape).toBe(anchor);
    }
  });

  it('remplissage d’une note : `NOTE_PADDING` du noyau, posé en ligne sur le texte de la note, et seulement sur elle', () => {
    expect(NOTE_PADDING).toBeGreaterThan(0);
    const note = screen(one({ id: 'a1', label: 'Une note\nsur deux lignes', shape: 'note', x: 0, y: 0 }));
    expect(note).toContain(`padding:${NOTE_PADDING}px`);
    const rect = screen(one({ id: 'a1', label: 'Forme', shape: 'rect', x: 0, y: 0 }));
    expect(rect).not.toContain(`padding:${NOTE_PADDING}px`);
  });

  it('la feuille du tableau blanc n’écrit ni remplissage de note ni couleur par défaut propre à la note', () => {
    const css = readFileSync('src/renderer/components/diagram/whiteboard.css', 'utf8');
    const noteRules = [...css.matchAll(/([^{}]*whiteboard-node--note[^{}]*)\{([^}]*)\}/g)].map((m) => m[2]!);
    expect(noteRules.length).toBeGreaterThan(0);
    for (const body of noteRules) {
      expect(body).not.toMatch(/padding/);
      expect(body).not.toMatch(/yellow|--diagram-(bg|border)\s*:/);
    }
  });
});

describe('TB-5 — boutons de zoom et thème réemployés du canevas des schémas (TB-D18)', () => {
  // Les libellés de la brique sont posés par un effet (absent d'un rendu statique) : leur texte français est éprouvé par l'e2e.
  it('boutons de zoom de la brique présents ; thème suivi (`useColorMode`)', () => {
    root.dataset = {};
    const light = screen(sampleWhiteboard());
    expect(light).toContain('react-flow__controls');
    expect(light).toContain('react-flow__controls-zoomin');
    expect(light).toContain('data-color-mode="light"');
    expect(light).not.toContain('Verrouiller');
    root.dataset = { theme: 'dark' };
    expect(screen(sampleWhiteboard())).toContain('data-color-mode="dark"');
    root.dataset = {};
  });

  it('descriptions propres au tableau blanc par-dessus celles des schémas ; mention propre au tableau blanc', () => {
    const src = readFileSync('src/renderer/components/diagram/whiteboard-canvas.tsx', 'utf8');
    expect(src).toMatch(/import \{ ARIA_FR, useColorMode \} from '\.\/DiagramCanvas'/);
    expect(src).toContain("const ATTRIBUTION_LABEL = 'Tableau blanc dessiné avec la bibliothèque React Flow';");
    expect(src).not.toMatch(/'controls\.zoomIn\.ariaLabel'/);
  });
});
