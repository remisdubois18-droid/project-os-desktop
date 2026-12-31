/** Flèches à angle droit (D-1175) : tracé, format enregistré, exports SVG et Visio. */
import { describe, expect, it } from 'vitest';
import { layoutDiagram } from '../../src/renderer/components/diagram/layout';
import { asDiagramTemplate, checkDiagram, diagramSvg, diagramVersionOf, diagramVsdxParts, drawingBounds, encodeDiagram, labelSides, laneBands, linkDetours, linkPoints, nodeBox, parseDiagramBytes, routeLabel, type DiagramModel } from '../../src/core/diagrams';

const box = (x: number, y: number, w = 100, h = 40) => ({ x, y, w, h });
const below = { side: 'after' as const, by: 24 };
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
    expect(linkDetours(both)).toEqual([undefined, below]);
    const [a, b] = both.nodes.map((n) => nodeBox(both, n));
    expect(xy(linkPoints(b!, a!, { ...elbow, detour: below }))).toEqual([[350, 60], [350, 84], [90, 84], [90, 60]]);
    expect(linkDetours(row([{ from: 'a', to: 'c', route: 'elbow' }]))).toEqual([below]);
    expect(linkDetours(row([{ from: 'a', to: 'c', route: 'elbow' }, { from: 'c', to: 'a', route: 'elbow' }]))).toEqual([below, { side: 'before', by: 24 }]);
    expect(linkDetours(row([{ from: 'b', to: 'a', route: 'elbow' }, { from: 'a', to: 'b' }]))).toEqual([below, undefined]);
    // En biais : l'aller et le retour prennent chacun leur coin.
    const go = linkPoints(box(0, 0), box(200, 200), elbow);
    const back = linkPoints(box(200, 200), box(0, 0), { ...elbow, detour: below });
    expect(go.some((p) => back.some((q) => p.x === q.x && p.y === q.y))).toBe(false);
  });
});

describe('D-1175 : le détour', () => {
  /** Formes que le long trait d'un détour traverse. */
  const crossings = (m: DiagramModel) => {
    const detours = linkDetours(m);
    let count = 0;
    m.edges.forEach((e, k) => {
      const [a, b] = [e.from, e.to].map((id) => nodeBox(m, m.nodes.find((n) => n.id === id)!)) as [ReturnType<typeof box>, ReturnType<typeof box>];
      const points = linkPoints(a, b, { ...elbow, detour: detours[k] });
      if (!detours[k] || points.length < 4) return;
      const [p, q] = [points[1]!, points[2]!];
      for (const n of m.nodes) {
        const o = nodeBox(m, n);
        if (Math.min(p.x, q.x) < o.x + o.w && Math.max(p.x, q.x) > o.x && Math.min(p.y, q.y) < o.y + o.h && Math.max(p.y, q.y) > o.y) count += 1;
      }
    });
    return count;
  };
  it('une forme décalée sur le chemin du détour est évitée aussi, dans une procédure disposée automatiquement', () => {
    let seed = 5;
    const r = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
    let detours = 0;
    for (let i = 0; i < 150; i++) {
      const n = 4 + r(8);
      const pairs = new Set<string>();
      for (let k = 1; k < n; k++) pairs.add(`${k - 1} ${k}`);
      for (let k = 0; k < 4; k++) {
        const [a, b] = [r(n), r(n)];
        if (a !== b) pairs.add(`${a} ${b}`);
      }
      const m = layoutDiagram({ schemaVersion: 3, kind: 'procedure', nodes: Array.from({ length: n }, (_, k) => ({ id: `n${k}`, label: 'x', x: 0, y: 0, shape: (['step', 'decision', 'database'] as const)[r(3)]! })), edges: [...pairs].map((p) => ({ from: `n${p.split(' ')[0]}`, to: `n${p.split(' ')[1]}`, route: 'elbow' as const })) }, i % 2 === 0 ? 'down' : 'across');
      detours += linkDetours(m).filter(Boolean).length;
      expect(crossings(m)).toBe(0);
    }
    expect(detours).toBeGreaterThan(50);
  });
  it('deux détours qui se chevauchent passent à deux hauteurs', () => {
    const m = checkDiagram({ schemaVersion: 3, kind: 'procedure', nodes: [1, 2, 3, 4].map((k) => ({ id: `n${k}`, label: 'x', x: k * 260, y: 0 })), edges: [{ from: 'n1', to: 'n3', route: 'elbow' }, { from: 'n2', to: 'n4', route: 'elbow' }] }) as DiagramModel;
    const [first, second] = linkDetours(m);
    expect(first).toEqual(below);
    expect(second).toBeDefined();
    expect(second).not.toEqual(first);
  });
  it('2 000 formes et 10 000 flèches se calculent sans attente', () => {
    const nodes = Array.from({ length: 2000 }, (_, k) => ({ id: `n${k}`, label: 'x', x: (k % 50) * 260, y: Math.floor(k / 50) * 90 }));
    const edges = Array.from({ length: 10_000 }, (_, k) => ({ from: `n${k % 2000}`, to: `n${(k % 2000) - ((k % 2000) % 50) + (((k % 50) + 2 + Math.floor(k / 2000)) % 50)}`, route: 'elbow' as const }));
    const start = performance.now();
    linkDetours({ schemaVersion: 3, kind: 'procedure', nodes, edges });
    const ms = performance.now() - start;
    expect(ms).toBeLessThan(5_000);
  });
});

describe('D-1175 : le texte', () => {
  const placed = (text: string, a: ReturnType<typeof box>, b: ReturnType<typeof box>, more = {}) => routeLabel(text, linkPoints(a, b, { ...elbow, ...more }), a, b).box;
  const apart = (p: ReturnType<typeof box>, q: ReturnType<typeof box>) => p.x >= q.x + q.w || q.x >= p.x + p.w || p.y >= q.y + q.h || q.y >= p.y + p.h;
  it('sur le trait du milieu quand il est assez long, à côté d’un petit coude, jamais sur les formes', () => {
    const long = placed('Oui', box(0, 0), box(200, 100));
    expect([long.x + long.w / 2, long.y + long.h / 2]).toEqual([150, 70]);
    const small = placed('Oui', box(0, 0), box(200, 20));
    expect(small.y).toBeGreaterThan(40);
    const up = placed('Oui', box(0, 20), box(200, 0));
    expect(up.y + up.h).toBeLessThan(20);
    const cases: [ReturnType<typeof box>, ReturnType<typeof box>, object][] = [[box(0, 0), box(130, 70), {}], [box(0, 0), box(10, 64), {}], [box(0, 0), box(160, 0), { detour: below }], [box(0, 0), box(0, 120), { detour: { side: 'before', by: 24 } }]];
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
  it('« Oui » et « Non » d’une décision : chaque texte du côté libre, et posé après tous les traits', () => {
    const m = checkDiagram({
      schemaVersion: 3,
      kind: 'procedure',
      nodes: [{ id: 'd', label: 'Complet ?', shape: 'decision', x: 0, y: 100 }, { id: 'o', label: 'Répondre', x: 260, y: 100 }, { id: 'n', label: 'Demander', x: 260, y: -20 }],
      edges: [{ from: 'd', to: 'o', label: 'Oui', route: 'elbow' }, { from: 'd', to: 'n', label: 'Non', route: 'elbow' }],
    }) as DiagramModel;
    expect(labelSides(m)).toEqual(['down', 'up']);
    const { svg } = diagramSvg(m);
    expect(svg.lastIndexOf('<path')).toBeLessThan(svg.indexOf('>Oui<'));
    const [d, o] = m.nodes.map((n) => nodeBox(m, n));
    const points = linkPoints(d!, o!, { aDiamond: true, bDiamond: false, elbow: true });
    expect(routeLabel('Oui', points, d!, o!, 'down').box.y).toBeGreaterThan(Math.max(...points.map((p) => p.y)));
  });
  it('un schéma sans flèche à angle droit s’exporte comme avant', () => {
    expect(diagramSvg(row([{ from: 'a', to: 'b' }])).svg).toContain('<line ');
  });
  it('Visio reçoit les mêmes points, et le style à angle droit', () => {
    const page = diagramVsdxParts(back, 'Retour').find((p) => p.name.endsWith('page1.xml'))!.data;
    expect(page.match(/N="ShapeRouteStyle" V="1"/g)).toHaveLength(2);
    expect(page.match(/T="LineTo"/g)).toHaveLength(1 + 3);
  });
  it('organigramme : les branches vont du responsable à la personne, un autre lien se trace comme à l’écran', () => {
    const chart = checkDiagram({ schemaVersion: 2, kind: 'orgchart', nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', label: 'B', x: 0, y: 200, parent: 'a' }, { id: 'c', label: 'C', x: 300, y: 200, parent: 'a' }], edges: [{ from: 'b', to: 'c' }] }) as DiagramModel;
    const page = diagramVsdxParts(chart, 'Équipe').find((p) => p.name.endsWith('page1.xml'))!.data;
    expect([...page.matchAll(/N="ShapeRouteStyle" V="(\d)"/g)].map((m) => m[1])).toEqual(['1', '1', '2']);
  });
});
