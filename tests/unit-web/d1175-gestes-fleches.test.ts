/** D-1175 : les gestes sur le tracé des flèches. */
import { describe, expect, it } from 'vitest';
import type { DiagramModel } from '../../src/core/diagrams';
import { addBranch, linkNodes, setAllRoutes, setLinkLabel, setLinkRoute, type OpResult } from '../../src/renderer/features/diagrams/model-ops';
import { addNext, duplicateMany } from '../../src/renderer/features/diagrams/several-ops';

const proc = (): DiagramModel => ({ schemaVersion: 1, kind: 'procedure', nodes: ['a', 'b', 'c'].map((id, k) => ({ id, label: id, x: k * 300, y: 0 })), edges: [{ from: 'a', to: 'b', label: 'Oui' }, { from: 'b', to: 'c' }] });
const ok = (r: OpResult) => {
  if (!r.ok) throw new Error(r.message);
  return r;
};

describe('D-1175', () => {
  it('une flèche change seule ; revenue droite, le schéma reprend son format', () => {
    const one = ok(setLinkRoute(proc(), 'a', 'b', true)).model;
    expect([one.schemaVersion, one.edges]).toEqual([3, [{ from: 'a', to: 'b', label: 'Oui', route: 'elbow' }, { from: 'b', to: 'c' }]]);
    expect(ok(setLinkRoute(one, 'a', 'b', false)).model).toEqual(proc());
    expect(setLinkRoute(proc(), 'a', 'c', true).ok).toBe(false);
  });
  it('changer ou retirer le texte garde le tracé', () => {
    const one = ok(setLinkRoute(proc(), 'a', 'b', true)).model;
    expect(ok(setLinkLabel(one, 'a', 'b', 'Non')).model.edges[0]).toEqual({ from: 'a', to: 'b', label: 'Non', route: 'elbow' });
    expect(ok(setLinkLabel(one, 'a', 'b', '')).model.edges[0]).toEqual({ from: 'a', to: 'b', route: 'elbow' });
  });
  it('toutes à la fois, le choix reste, et les flèches suivantes suivent', () => {
    const all = ok(setAllRoutes(proc(), true, ['a', 'b']));
    expect(all.selection).toEqual(['a', 'b']);
    for (const r of [linkNodes(all.model, 'a', 'c', 'Si besoin'), addBranch(all.model, 'c', 'd'), addNext(all.model, 'c', 'bottom', 'e'), duplicateMany(all.model, ['a', 'b'])]) expect(ok(r).model.edges.every((e) => e.route === 'elbow')).toBe(true);
    const mixed = ok(setLinkRoute(proc(), 'a', 'b', true)).model;
    expect(ok(addNext(mixed, 'c', 'right', 'd')).model.edges.at(-1)!.route).toBeUndefined();
    expect(setAllRoutes({ ...proc(), edges: [] }, true, []).ok).toBe(false);
  });
});
