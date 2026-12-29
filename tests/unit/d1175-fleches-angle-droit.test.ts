/** Flèches à angle droit (D-1175) : tracé, format enregistré, exports SVG et Visio. */
import { describe, expect, it } from 'vitest';
import { asDiagramTemplate, checkDiagram, diagramSvg, diagramVersionOf, diagramVsdxParts, drawingBounds, encodeDiagram, laneBands, linkDetours, linkPoints, nodeBox, parseDiagramBytes, routeLabel, type DiagramModel } from '../../src/core/diagrams';

const box = (x: number, y: number, w = 100, h = 40) => ({ x, y, w, h });
const elbow = { aDiamond: false, bDiamond: false, elbow: true };
const xy = (points: { x: number; y: number }[]) => points.map((p) => [p.x, p.y]);

/** Trois étapes sur une ligne ; `edges` au choix. */
const row = (edges: DiagramModel['edges']): DiagramModel =>
  checkDiagram({
    schemaVersion: edges.some((e) => e.route) ? 3 : 1,
    kind: 'procedure',
    nodes: ['a', 'b', 'c'].map((id, k) => ({ id, label: id.toUpperCase(), x: k * 260, y: 0 })),
    edges,
  }) as DiagramModel;

describe('D-1175 : le tracé', () => {
  it('sans le réglage, la flèche reste droite, d’un bord à l’autre', () => {
    expect(linkPoints(box(0, 0), box(200, 100), { aDiamond: false, bDiamond: false })).toHaveLength(2);
  });
  it('deux formes alignées : un seul trait ; décalées : trois traits, chacun droit ou debout', () => {
    expect(xy(linkPoints(box(0, 0), box(200, 0), elbow))).toEqual([[100, 20], [200, 20]]);
    expect(xy(linkPoints(box(0, 0), box(200, 60), elbow))).toEqual([[100, 20], [150, 20], [150, 80], [200, 80]]);
    expect(xy(linkPoints(box(0, 0), box(30, 140), elbow))).toEqual([[50, 40], [50, 90], [80, 90], [80, 140]]);
  });
  it('vers la gauche et vers le haut, elle part du bon côté', () => {
    expect(xy(linkPoints(box(200, 60), box(0, 0), elbow))).toEqual([[200, 80], [150, 80], [150, 20], [100, 20]]);
    expect(xy(linkPoints(box(30, 140), box(0, 0), elbow))).toEqual([[80, 140], [80, 90], [50, 90], [50, 40]]);
  });
  it('formes collées ou l’une sur l’autre : trait droit, jamais un nombre invalide', () => {
    for (const b of [box(105, 0), box(20, 10), box(0, 0)]) {
      const points = linkPoints(box(0, 0), b, elbow);
      expect(points).toHaveLength(2);
      for (const p of points) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    }
  });
  it('un aller et un retour ne se superposent pas, et une forme sur le chemin est contournée', () => {
    const both = row([{ from: 'a', to: 'b', route: 'elbow' }, { from: 'b', to: 'a', route: 'elbow' }]);
    expect(linkDetours(both)).toEqual([undefined, 'after']);
    const [a, b] = both.nodes.map((n) => nodeBox(both, n));
    expect(xy(linkPoints(b!, a!, { ...elbow, detour: 'after' }))).toEqual([[350, 60], [350, 84], [90, 84], [90, 60]]);
    expect(linkDetours(row([{ from: 'a', to: 'c', route: 'elbow' }]))).toEqual(['after']);
    expect(linkDetours(row([{ from: 'a', to: 'c', route: 'elbow' }, { from: 'c', to: 'a', route: 'elbow' }]))).toEqual(['after', 'before']);
    expect(linkDetours(row([{ from: 'b', to: 'a', route: 'elbow' }, { from: 'a', to: 'b' }]))).toEqual(['after', undefined]);
    // En biais : l'aller et le retour prennent chacun leur coin.
    const go = linkPoints(box(0, 0), box(200, 200), elbow);
    const back = linkPoints(box(200, 200), box(0, 0), { ...elbow, detour: 'after' });
    expect(go.some((p) => back.some((q) => p.x === q.x && p.y === q.y))).toBe(false);
  });
});

describe('D-1175 : le texte', () => {
  const placed = (text: string, a: ReturnType<typeof box>, b: ReturnType<typeof box>, more = {}) => routeLabel(text, linkPoints(a, b, { ...elbow, ...more }), a, b).box;
  const apart = (p: ReturnType<typeof box>, q: ReturnType<typeof box>) => p.x >= q.x + q.w || q.x >= p.x + p.w || p.y >= q.y + q.h || q.y >= p.y + p.h;
  it('sur le trait du milieu quand il est assez long, au-dessus d’un petit coude, jamais sur les formes', () => {
    const long = placed('Oui', box(0, 0), box(200, 100));
    expect([long.x + long.w / 2, long.y + long.h / 2]).toEqual([150, 70]);
    const small = placed('Oui', box(0, 0), box(200, 20));
    expect(small.y + small.h).toBeLessThan(20);
    const cases: [ReturnType<typeof box>, ReturnType<typeof box>, object][] = [[box(0, 0), box(130, 70), {}], [box(0, 0), box(10, 64), {}], [box(0, 0), box(160, 0), { detour: 'after' }], [box(0, 0), box(0, 120), { detour: 'before' }]];
    for (const [a, b, more] of cases)
      for (const text of ['Non', 'Oui, avec une réserve à lever']) {
        const label = placed(text, a, b, more);
        expect(apart(label, a) && apart(label, b)).toBe(true);
      }
  });
});

describe('D-1175 : le format enregistré', () => {
  it('un schéma sans flèche à angle droit garde son format, et ses octets', () => {
    const plain = row([{ from: 'a', to: 'b', label: 'Oui' }]);
    expect(diagramVersionOf(plain)).toBe(1);
    expect(new TextDecoder().decode(encodeDiagram(plain).bytes)).not.toContain('route');
  });
  it('une flèche à angle droit s’écrit au format 3, se relit, et le modèle la garde', () => {
    const m = row([{ from: 'a', to: 'b', route: 'elbow' }]);
    expect(parseDiagramBytes(encodeDiagram(m).bytes)).toEqual(m);
    expect((asDiagramTemplate(m) as DiagramModel).edges).toEqual(m.edges);
    expect(() => checkDiagram({ ...m, schemaVersion: 1 })).toThrow(/version 3/);
    expect(() => checkDiagram({ ...m, edges: [{ from: 'a', to: 'b' }] })).toThrow(/version 1/);
    expect(() => checkDiagram({ ...m, edges: [{ from: 'a', to: 'b', route: 'courbe' }] })).toThrow(/tracé inconnu/);
  });
});

describe('D-1175 : les exports', () => {
  const back = row([{ from: 'a', to: 'b', route: 'elbow' }, { from: 'b', to: 'a', label: 'Non', route: 'elbow' }]);
  it('le SVG dessine le détour en entier, dans la feuille', () => {
    const { svg, height } = diagramSvg(back);
    const path = /<path d="(M[^"]+)" fill="none"/.exec(svg)![1]!;
    expect(path.match(/L/g)).toHaveLength(3);
    for (const [, y] of path.matchAll(/,([\d.]+)/g)) expect(Number(y)).toBeLessThan(height);
    expect(drawingBounds(back, laneBands(back)).h).toBeGreaterThanOrEqual(84);
  });
  it('un schéma sans flèche à angle droit s’exporte comme avant', () => {
    expect(diagramSvg(row([{ from: 'a', to: 'b' }])).svg).toContain('<line ');
  });
  it('Visio reçoit les mêmes points, et le style à angle droit', () => {
    const page = diagramVsdxParts(back, 'Retour').find((p) => p.name.endsWith('page1.xml'))!.data;
    expect(page.match(/N="ShapeRouteStyle" V="1"/g)).toHaveLength(2);
    expect(page.match(/T="LineTo"/g)).toHaveLength(1 + 3);
  });
});
