/**
 * SCHEMAS T2 — disposition automatique (dagre) : déterministe, de gauche à droite, positions rangées dans le modèle ;
 * couloirs d'une procédure en bandes horizontales sans chevauchement. Le modèle disposé reste valide.
 */
import { describe, expect, it } from 'vitest';
import { checkDiagram, laneBands, nodeBox, type DiagramModel } from '../../src/core/diagrams';
import { layoutDiagram } from '../../src/renderer/components/diagram/layout';
import { deepMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';

const at = (m: DiagramModel, id: string) => m.nodes.find((n) => n.id === id)!;
const overlap = (m: DiagramModel) => {
  const boxes = m.nodes.map((n) => nodeBox(m, n));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]!;
    const b = boxes[j]!;
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) return true;
  }
  return false;
};

describe('SCHEMAS T2 — disposition de la carte d’idées', () => {
  it('le parent est à gauche de ses enfants ; aucun chevauchement ; le modèle reste valide et seul x, y changent', () => {
    const scrambled: DiagramModel = { ...sampleMindmap(), nodes: sampleMindmap().nodes.map((n) => ({ ...n, x: 5, y: 5 })) };
    const out = layoutDiagram(scrambled);
    expect(checkDiagram(out)).toEqual(out);
    expect(at(out, 'n1').x).toBeLessThan(at(out, 'n2').x);
    expect(at(out, 'n3').x).toBeLessThan(at(out, 'n4').x);
    expect(at(out, 'n2').x).toBe(at(out, 'n3').x);
    expect(overlap(out)).toBe(false);
    expect(out.nodes.map(({ x: _x, y: _y, ...rest }) => rest)).toEqual(scrambled.nodes.map(({ x: _x, y: _y, ...rest }) => rest));
    expect(out.edges).toEqual(scrambled.edges);
    for (const n of out.nodes) expect(Number.isInteger(n.x) && Number.isInteger(n.y)).toBe(true);
  });

  it('déterministe : deux dispositions du même modèle donnent les mêmes positions, et disposer deux fois ne bouge plus rien', () => {
    const a = layoutDiagram(sampleMindmap());
    expect(layoutDiagram(sampleMindmap())).toEqual(a);
    expect(layoutDiagram(a)).toEqual(a);
  });

  it('schéma vide : inchangé ; arbre de 300 niveaux : disposé', () => {
    const empty: DiagramModel = { schemaVersion: 1, kind: 'mindmap', nodes: [], edges: [] };
    expect(layoutDiagram(empty)).toBe(empty);
    const deep = layoutDiagram(deepMindmap(300));
    expect(at(deep, 'd299').x).toBeGreaterThan(at(deep, 'd0').x);
    expect(checkDiagram(deep).nodes).toHaveLength(300);
  });
});

describe('SCHEMAS T2 — disposition de la procédure', () => {
  it('de gauche à droite dans le sens du flux, malgré le retour « Non »', () => {
    const out = layoutDiagram(sampleProcedure());
    expect(at(out, 's1').x).toBeLessThan(at(out, 's2').x);
    expect(at(out, 's2').x).toBeLessThan(at(out, 's3').x);
    expect(at(out, 's3').x).toBeLessThan(at(out, 's4').x);
    expect(overlap(out)).toBe(false);
    expect(checkDiagram(out)).toEqual(out);
  });

  it('couloirs : bandes horizontales dans l’ordre des couloirs, sans chevauchement', () => {
    const out = layoutDiagram(sampleProcedure());
    const bands = laneBands(out);
    expect(bands.map((b) => b.id)).toEqual(['l1', 'l2']);
    expect(bands[0]!.y + bands[0]!.h).toBeLessThanOrEqual(bands[1]!.y);
    // Les deux étapes du premier couloir sont sur la même ligne.
    expect(at(out, 's1').y).toBe(at(out, 's2').y);
  });

  it('un nœud sans couloir va sous les couloirs ; sans couloir du tout, dagre décide seul', () => {
    const p = sampleProcedure();
    const mixed: DiagramModel = { ...p, nodes: [...p.nodes, { id: 'libre', label: 'Hors couloir', shape: 'step', x: 0, y: 0 }] };
    const out = layoutDiagram(mixed);
    const lowest = Math.max(...laneBands(out).map((b) => b.y + b.h));
    expect(at(out, 'libre').y).toBeGreaterThanOrEqual(lowest);
    const { lanes: _lanes, ...rest } = p;
    const plain: DiagramModel = { ...rest, nodes: p.nodes.map(({ lane: _lane, ...n }) => n) };
    expect(overlap(layoutDiagram(plain))).toBe(false);
  });
});
