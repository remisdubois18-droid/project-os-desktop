/** Après une disposition automatique, aucune flèche ne passe derrière une autre étape (D-1276). */
import { describe, expect, it } from 'vitest';
import { checkDiagram, diagramSvg, linkDetours, linkPoints, nodeBox, routeLabel, shapeOf, type DiagramEdge, type DiagramModel, type DiagramNode } from '../../src/core/diagrams';
import { crossed } from '../../src/core/diagrams/bypass';
import { layoutDiagram } from '../../src/renderer/components/diagram/layout';
import { arranged } from '../../src/renderer/features/diagrams/model-ops';

/** Hasard rejouable. */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Procédure au hasard : une suite d'étapes, des décisions qui sautent en avant ou reviennent en arrière. */
function procedure(seed: number, lanes: number, elbow: boolean): DiagramModel {
  const next = dice(seed);
  const count = 6 + Math.floor(next() * 9);
  const nodes: DiagramNode[] = Array.from({ length: count }, (_, k) => ({
    id: `n${k}`,
    label: `Étape ${k}`,
    x: 0,
    y: 0,
    shape: k === 0 ? 'start' : k === count - 1 ? 'end' : 'step',
    ...(lanes ? { lane: `l${Math.floor(next() * lanes)}` } : {}),
  }));
  const edges: DiagramEdge[] = [];
  const route = elbow ? { route: 'elbow' as const } : {};
  for (let k = 0; k < count - 1; k++) {
    const jump = k > 0 && next() < 0.3 ? (next() < 0.35 ? Math.max(1, k - 1 - Math.floor(next() * 2)) : Math.min(count - 1, k + 2 + Math.floor(next() * 3))) : k;
    edges.push({ from: `n${k}`, to: `n${k + 1}`, ...route });
    if (jump === k || jump === k + 1) continue;
    nodes[k] = { ...nodes[k]!, shape: 'decision' };
    edges.push({ from: `n${k}`, to: `n${jump}`, label: 'Non', ...route });
  }
  return checkDiagram({ schemaVersion: elbow ? 3 : 1, kind: 'procedure', nodes, edges, ...(lanes ? { lanes: Array.from({ length: lanes }, (_, k) => ({ id: `l${k}`, label: `Acteur ${k}` })) } : {}) }) as DiagramModel;
}
const drawn = (m: DiagramModel) => {
  const detours = linkDetours(m);
  const byId = new Map(m.nodes.map((n) => [n.id, n]));
  return m.edges.map((e, k) => {
    const [a, b] = [byId.get(e.from)!, byId.get(e.to)!];
    return { e, a: nodeBox(m, a), b: nodeBox(m, b), points: linkPoints(nodeBox(m, a), nodeBox(m, b), { aDiamond: shapeOf(m, a) === 'decision', bDiamond: shapeOf(m, b) === 'decision', elbow: e.route === 'elbow', detour: detours[k] }) };
  });
};
/** Flèches qui passent derrière une étape qu'elles ne relient pas. */
const hidden = (m: DiagramModel) =>
  drawn(m)
    .filter(({ e, points }) => crossed(points, m.nodes.filter((n) => n.id !== e.from && n.id !== e.to).map((n) => ({ box: nodeBox(m, n), diamond: shapeOf(m, n) === 'decision' }))) > 0)
    .map(({ e }) => `${e.from}>${e.to}`);

describe('flèches qui contournent les étapes (D-1276)', () => {
  it.each([0, 2, 3, 4])('procédures au hasard, %i couloirs : aucune flèche derrière une étape, droites ou à angle droit', (lanes) => {
    for (let seed = 1; seed <= 60; seed++)
      for (const elbow of [false, true])
        for (const way of ['across', 'down', 'rows'] as const) {
          const m = layoutDiagram(procedure(seed, lanes, elbow), way);
          expect(checkDiagram(m)).toEqual(m);
          expect(hidden(m), `graine ${seed}, angle droit ${elbow}, sens ${way}`).toEqual([]);
        }
  });

  it('seule la flèche gênante change ; elle part d’un côté, arrive à un autre, et son texte est sur elle', () => {
    let seen = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const start = procedure(seed, 2, false);
      const m = layoutDiagram(start);
      expect(m.edges.map(({ route: _r, ...e }) => e)).toEqual(start.edges);
      expect(hidden({ ...m, schemaVersion: 1, edges: start.edges })).toEqual(m.edges.filter((e) => e.route).map((e) => `${e.from}>${e.to}`));
      for (const { e, a, b, points } of drawn(m)) {
        if (e.route !== 'elbow') continue;
        seen += 1;
        for (let k = 1; k < points.length; k++) expect(points[k]!.x === points[k - 1]!.x || points[k]!.y === points[k - 1]!.y).toBe(true);
        const onSide = (p: { x: number; y: number }, s: typeof a) => ((p.x === s.x || p.x === s.x + s.w) && p.y === s.y + s.h / 2) || ((p.y === s.y || p.y === s.y + s.h) && p.x === s.x + s.w / 2);
        expect(onSide(points[0]!, a) && onSide(points.at(-1)!, b)).toBe(true);
        if (!e.label || points.length === 4) continue;
        const { box } = routeLabel(e.label, points, a, b);
        const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
        expect(points.some((q, k) => k > 0 && Math.min(q.x, points[k - 1]!.x) - 20 <= middle.x && middle.x <= Math.max(q.x, points[k - 1]!.x) + 20 && Math.min(q.y, points[k - 1]!.y) - 20 <= middle.y && middle.y <= Math.max(q.y, points[k - 1]!.y) + 20)).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(10);
  });

  it('disposer deux fois ne change plus rien, et le geste annonce les flèches changées', () => {
    const start = Array.from({ length: 40 }, (_, k) => procedure(k + 1, 0, false)).find((m) => layoutDiagram(m).edges.filter((e) => e.route).length === 1)!;
    const once = layoutDiagram(start);
    expect(layoutDiagram(once)).toEqual(once);
    expect(arranged(start, { model: once, rows: 1 }, 'across', []).message).toBe('Schéma disposé automatiquement, de gauche à droite. Une flèche passe à angle droit pour contourner une étape.');
    expect(arranged(once, { model: once, rows: 1 }, 'down', []).message).toBe('Schéma disposé automatiquement, de haut en bas.');
  });

  it('un schéma enregistré garde ses flèches droites tant que personne ne le dispose', () => {
    const m = checkDiagram({ schemaVersion: 1, kind: 'procedure', nodes: ['a', 'b', 'c'].map((id, k) => ({ id, label: id, x: k * 260, y: 0 })), edges: [{ from: 'a', to: 'c' }] }) as DiagramModel;
    expect(linkDetours(m)).toEqual([undefined]);
    expect(hidden(m)).toEqual(['a>c']);
    expect(diagramSvg(m).svg).not.toContain('<path');
  });

  it('le chemin suit les deux formes déplacées ensemble ; une seule déplacée, le tracé ordinaire reprend', () => {
    const at = (id: string, x: number, y: number): DiagramNode => ({ id, label: id, x, y });
    // En biais : les deux coins possibles sont occupés, seul un passage entre les étapes est libre.
    const m = checkDiagram({ schemaVersion: 3, kind: 'procedure', nodes: [at('a', 0, 0), at('b', 600, 300), at('c', 300, 0), at('d', 300, 300), at('e', 0, 150), at('f', 600, 150)], edges: [{ from: 'a', to: 'b', route: 'elbow' }] }) as DiagramModel;
    const [detour] = linkDetours(m);
    expect(detour && 'points' in detour).toBe(true);
    expect(hidden(m)).toEqual([]);
    const [a, b] = [nodeBox(m, m.nodes[0]!), nodeBox(m, m.nodes[1]!)];
    const shape = { aDiamond: false, bDiamond: false, elbow: true };
    const path = linkPoints(a, b, { ...shape, detour });
    const moved = (s: typeof a) => ({ ...s, x: s.x + 50, y: s.y - 30 });
    expect(linkPoints(moved(a), moved(b), { ...shape, detour })).toEqual(path.map((p) => ({ x: p.x + 50, y: p.y - 30 })));
    expect(linkPoints(a, moved(b), { ...shape, detour })).toEqual(linkPoints(a, moved(b), shape));
  });

  it('un très grand schéma ne bloque pas l’écran, et ne se trace qu’une fois par version', () => {
    const next = dice(3);
    const nodes = Array.from({ length: 400 }, (_, k) => ({ id: `n${k}`, label: `Étape ${k}`, x: (k % 20) * 260, y: Math.floor(k / 20) * 90 }));
    const pairs = new Set<string>();
    while (pairs.size < 500) {
      const [a, b] = [Math.floor(next() * 400), Math.floor(next() * 400)];
      if (a !== b) pairs.add(`n${a}>n${b}`);
    }
    const m = checkDiagram({ schemaVersion: 3, kind: 'procedure', nodes, edges: [...pairs].map((p) => ({ from: p.split('>')[0]!, to: p.split('>')[1]!, route: 'elbow' as const })) }) as DiagramModel;
    const start = performance.now();
    const first = linkDetours(m);
    // Une demi-seconde ici ; la marge est pour une machine chargée.
    expect(performance.now() - start).toBeLessThan(2_500);
    expect(linkDetours(m)).toBe(first);
  });
});
