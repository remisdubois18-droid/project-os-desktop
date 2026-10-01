/**
 * Mission 4 de L, réponse L-13 (2) : écrivain `.vsdx` pur (`core/formats/vsdx-writer.ts`) et écriture de l'archive
 * (`backend/modules/documents/vsdx.ts`) : disposition en couches, refus expliqués, bornes, texte relu par le lecteur
 * `vsdx` de Project OS, aucun lien ne traverse une forme.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { readerFor } from '../../src/backend/modules/documents/readers';
import { graphVsdxBytes, writeGraphVsdx } from '../../src/backend/modules/documents/vsdx';
import { layerOf, VSDX_LIMITS, vsdxParts, type VsdxGraph } from '../../src/core/formats/vsdx-writer';

const dir = mkdtempSync(join(tmpdir(), 'formats-vsdx-writer-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const nodes = (...ids: string[]) => ids.map((id) => ({ id, label: `Projet ${id}` }));
const GRAPH: VsdxGraph = {
  title: 'Dépendances',
  nodes: nodes('A', 'B', 'C', 'D', 'E', 'F'),
  edges: [
    { from: 'A', to: 'B', label: 'fin → début' },
    { from: 'A', to: 'C' },
    { from: 'B', to: 'D' },
    { from: 'A', to: 'D' },
    { from: 'E', to: 'F' },
    { from: 'F', to: 'E' },
  ],
};

function errorOf(fn: () => unknown): (Error & { code?: string }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string };
  }
  return undefined;
}

const page = (g: VsdxGraph) => vsdxParts(g).find((p) => p.name === 'visio/pages/page1.xml')!.data;
const cellOf = (shape: string, n: string) => Number(new RegExp(`<Cell N="${n}" V="([-\\d.]+)"`).exec(shape)![1]);

describe('écrivain .vsdx (graphe des dépendances)', () => {
  it('disposition en couches : plus long chemin depuis une source ; nœuds d’un cycle dans une dernière colonne', () => {
    expect(Object.fromEntries(layerOf(GRAPH.nodes, GRAPH.edges))).toEqual({ A: 0, B: 1, C: 1, D: 2, E: 3, F: 3 });
    expect(Object.fromEntries(layerOf(nodes('X'), [{ from: 'X', to: 'X' }]))).toEqual({ X: 0 });
  });

  it('paquet Visio écrit puis relu par le lecteur vsdx de Project OS : textes des formes et des liens, échappement XML', () => {
    const file = join(dir, 'graphe.vsdx');
    writeGraphVsdx(file, { title: 'Dépendances', nodes: [{ id: 'a', label: 'Étude & <cadrage>' }, ...nodes('B')], edges: [{ from: 'a', to: 'B', label: 'fin → début' }] });
    expect(readerFor(file)!.paragraphs(file)).toEqual(['Page 1', 'Étude & <cadrage>', 'Projet B', 'fin → début']);
    // Archive en mémoire (pour l'aide commune des exports, MC17-L-6) : identique au fichier écrit.
    expect(graphVsdxBytes({ title: 'Dépendances', nodes: [{ id: 'a', label: 'Étude & <cadrage>' }, ...nodes('B')], edges: [{ from: 'a', to: 'B', label: 'fin → début' }] }).length).toBe(readFileSync(file).length);
    const parts = vsdxParts(GRAPH).map((p) => p.name);
    expect(parts[0]).toBe('[Content_Types].xml');
    expect(parts).toEqual(expect.arrayContaining(['_rels/.rels', 'visio/document.xml', 'visio/pages/pages.xml', 'visio/pages/page1.xml']));
    // Liens rattachés à leurs formes (deux `Connect` par lien) et fléchés.
    expect(page(GRAPH).match(/<Connect /g)).toHaveLength(2 * GRAPH.edges.length);
    expect(page(GRAPH).match(/<Cell N="EndArrow" V="4"\/>/g)).toHaveLength(GRAPH.edges.length);
  });

  it('aucun lien ne traverse une forme (lien qui saute une colonne, retour, cycle)', () => {
    const xml = page(GRAPH);
    const shapes = [...xml.matchAll(/<Shape ID="\d+" NameU="(Element|Lien)\.\d+"[^>]*>(.*?)<\/Shape>/g)];
    const boxes = shapes
      .filter((m) => m[1] === 'Element')
      .map((m) => ({ cx: cellOf(m[2]!, 'PinX'), cy: cellOf(m[2]!, 'PinY'), w: cellOf(m[2]!, 'Width'), h: cellOf(m[2]!, 'Height') }));
    const links = shapes.filter((m) => m[1] === 'Lien');
    expect(links).toHaveLength(GRAPH.edges.length);
    for (const [, , body] of links) {
      const [ox, oy] = [cellOf(body!, 'PinX'), cellOf(body!, 'PinY')];
      const pts = [...body!.matchAll(/<Row T="(?:MoveTo|LineTo)" IX="\d+"><Cell N="X" V="([-\d.]+)"\/><Cell N="Y" V="([-\d.]+)"\/><\/Row>/g)].map((r) => [ox + Number(r[1]), oy + Number(r[2])] as const);
      expect(pts.length).toBeGreaterThanOrEqual(2);
      for (let k = 1; k < pts.length; k++) {
        const [[x1, y1], [x2, y2]] = [pts[k - 1]!, pts[k]!];
        for (const b of boxes) {
          // Segment horizontal ou vertical : il ne doit pas entrer dans l'intérieur d'une forme (bords tolérés).
          const inX = Math.max(x1, x2) > b.cx - b.w / 2 + 1e-6 && Math.min(x1, x2) < b.cx + b.w / 2 - 1e-6;
          const inY = Math.max(y1, y2) > b.cy - b.h / 2 + 1e-6 && Math.min(y1, y2) < b.cy + b.h / 2 - 1e-6;
          expect(inX && inY, `segment (${x1},${y1})–(${x2},${y2})`).toBe(false);
        }
      }
    }
  });

  it('refus expliqués : élément en double, lien vers un élément inconnu, bornes ; libellé trop long coupé', () => {
    const refusal = (g: Partial<VsdxGraph>) => errorOf(() => vsdxParts({ title: 'T', nodes: [], edges: [], ...g }));
    expect(refusal({ nodes: nodes('A', 'A') })).toMatchObject({ code: 'VALIDATION', message: 'Export du graphe en .vsdx impossible : élément « A » en double.' });
    expect(refusal({ nodes: nodes('A'), edges: [{ from: 'A', to: 'Z' }] })).toMatchObject({ code: 'VALIDATION', message: 'Export du graphe en .vsdx impossible : lien vers un élément inconnu « Z ».' });
    expect(refusal({ nodes: Array.from({ length: VSDX_LIMITS.nodes + 1 }, (_, k) => ({ id: `n${k}`, label: '' })) })).toMatchObject({ message: `Export du graphe en .vsdx impossible : plus de ${VSDX_LIMITS.nodes} éléments.` });
    expect(refusal({ nodes: nodes('A'), edges: Array.from({ length: VSDX_LIMITS.edges + 1 }, () => ({ from: 'A', to: 'A' })) })).toMatchObject({ message: `Export du graphe en .vsdx impossible : plus de ${VSDX_LIMITS.edges} liens.` });
    const long = page({ title: 'T', nodes: [{ id: 'a', label: 'x'.repeat(1_000) }], edges: [] });
    expect(long).toContain(`<Text>${'x'.repeat(VSDX_LIMITS.labelChars - 1)}…</Text>`);
    // Graphe vide : paquet valide, une page sans forme.
    expect(page({ title: '', nodes: [], edges: [] })).toContain('<Shapes></Shapes>');
  });
});
