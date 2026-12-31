/** D-960, D-961 : gestes sur plusieurs formes, copie et collage, forme suivante, forme de la palette. */
import { describe, expect, it } from 'vitest';
import type { DiagramModel } from '../../src/core/diagrams';
import { layoutDiagram } from '../../src/renderer/components/diagram/layout';
import type { OpResult } from '../../src/renderer/features/diagrams/model-ops';
import { addNext, addShape, alignMany, clipOf, distributeMany, duplicateMany, laneMany, moveMany, pasteClip, readClip, removeMany, shapeMany } from '../../src/renderer/features/diagrams/several-ops';

const step = (id: string, x: number, y: number, more: object = {}) => ({ id, label: id.toUpperCase(), shape: 'step' as const, x, y, ...more });
const proc = (): DiagramModel => ({ schemaVersion: 1, kind: 'procedure', nodes: [step('a', 0, 0), step('b', 300, 40), step('c', 900, 10)], edges: [{ from: 'a', to: 'b', label: 'Oui' }, { from: 'b', to: 'c' }] });
const map = (): DiagramModel => ({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'r', label: 'Centre', x: 0, y: 0 }, { id: 'x', label: 'X', x: 200, y: 0, parent: 'r' }, { id: 'y', label: 'Y', x: 400, y: 0, parent: 'x' }], edges: [] });
const ok = (r: OpResult) => {
  if (!r.ok) throw new Error(r.message);
  return r;
};
const at = (m: DiagramModel, id: string) => m.nodes.find((n) => n.id === id)!;

describe('D-960 — plusieurs formes', () => {
  it('déplacer, aligner, répartir ; le choix reste', () => {
    const moved = ok(moveMany(proc(), ['a', 'b'], 10, 5));
    expect([at(moved.model, 'a').x, at(moved.model, 'b').y, at(moved.model, 'c').x]).toEqual([10, 45, 900]);
    expect(moved.selection).toEqual(['a', 'b']);
    expect(ok(alignMany(proc(), ['a', 'b', 'c'], 'top')).model.nodes.map((n) => n.y)).toEqual([0, 0, 0]);
    expect(ok(distributeMany(proc(), ['a', 'b', 'c'], 'x')).model.nodes.map((n) => n.x)).toEqual([0, 450, 900]);
    expect(alignMany(proc(), ['a'], 'top').ok).toBe(false);
    expect(distributeMany(proc(), ['a', 'b'], 'x').ok).toBe(false);
  });

  it('forme et couloir : refus hors procédure ou couloir inconnu', () => {
    expect(ok(shapeMany(proc(), ['a', 'b'], 'decision')).model.nodes.map((n) => n.shape)).toEqual(['decision', 'decision', 'step']);
    expect(shapeMany(map(), ['x'], 'step').ok).toBe(false);
    expect(laneMany(proc(), ['a'], 'absent').ok).toBe(false);
  });

  it('supprimer : liens compris, sous-branches comprises, équipe rattachée au-dessus', () => {
    const r = ok(removeMany(proc(), ['b']));
    expect([r.model.nodes.length, r.model.edges.length, r.selection]).toEqual([2, 0, []]);
    expect(ok(removeMany(map(), ['x'])).model.nodes.map((n) => n.id)).toEqual(['r']);
    const org = { ...map(), schemaVersion: 2, kind: 'orgchart' } as DiagramModel;
    expect(at(ok(removeMany(org, ['x'])).model, 'y').parent).toBe('r');
  });

  it('copier puis coller : liens internes gardés, tâche non recopiée, place décalée', () => {
    const src = proc();
    src.nodes[0] = { ...src.nodes[0]!, itemId: 't1' } as (typeof src.nodes)[number];
    const clip = readClip(JSON.stringify(clipOf(src, ['a', 'b'], 'doc')))!;
    const r = ok(pasteClip(src, clip, 'doc', ['a', 'b']));
    const [na, nb] = r.selection!.map((id) => at(r.model, id));
    expect([na!.label, na!.x, na!.y, 'itemId' in na!]).toEqual(['A', 24, 24, false]);
    expect(r.model.edges.at(-1)).toMatchObject({ from: na!.id, to: nb!.id, label: 'Oui' });
    const again = ok(pasteClip(r.model, clip, 'doc', r.selection!));
    expect(at(again.model, again.selection![0]!).x).toBe(48);
  });

  it('couper puis coller chez soi garde la tâche, une seule fois ; ailleurs, la perte est dite', () => {
    const src = proc();
    src.nodes[0] = { ...src.nodes[0]!, itemId: 't1' } as (typeof src.nodes)[number];
    const clip = readClip(JSON.stringify(clipOf(src, ['a'], 'doc', true)))!;
    const once = ok(pasteClip(ok(removeMany(src, ['a'])).model, clip, 'doc', []));
    expect(at(once.model, once.selection![0]!).itemId).toBe('t1');
    const twice = ok(pasteClip(once.model, clip, 'doc', []));
    expect(at(twice.model, twice.selection![0]!).itemId).toBeUndefined();
    expect(ok(pasteClip(proc(), clip, 'autre', [])).message).toContain('sans sa tâche');
  });

  it('couloir retrouvé par son nom, sinon hors couloir et dit', () => {
    const src = { ...proc(), lanes: [{ id: 'l1', label: 'Accueil' }] } as DiagramModel;
    src.nodes[0] = { ...src.nodes[0]!, lane: 'l1' };
    const clip = clipOf(src, ['a'], 'doc')!;
    const same = ok(pasteClip({ ...proc(), lanes: [{ id: 'z9', label: 'accueil' }] } as DiagramModel, clip, 'autre', []));
    expect(at(same.model, same.selection![0]!).lane).toBe('z9');
    expect(ok(pasteClip(proc(), clip, 'autre', [])).message).toContain('hors couloir');
  });

  it('carte d’idées : la branche recollée garde son parent, ou va sous l’idée choisie', () => {
    const dup = ok(duplicateMany(map(), ['x']));
    expect(at(dup.model, dup.selection![0]!).parent).toBe('r');
    const under = ok(pasteClip(map(), clipOf(map(), ['y'], 'autre')!, 'doc', ['r']));
    expect(at(under.model, under.selection![0]!).parent).toBe('r');
  });

  it('morceau illisible ou d’une autre sorte : refusé', () => {
    for (const bad of ['', 'null', '[]', '{"from":"d"}', '{"from":"d","model":{"schemaVersion":1,"kind":"procedure","nodes":[{"id":"a"}],"edges":[]}}']) expect(readClip(bad)).toBeNull();
    expect(pasteClip(map(), clipOf(proc(), ['a'], 'd')!, 'd', []).ok).toBe(false);
  });
});

describe('D-961 — suite, palette, de haut en bas', () => {
  it('la suite est reliée et ne recouvre rien', () => {
    const one = ok(addNext(proc(), 'a', 'right', 'Suite'));
    const two = ok(addNext(one.model, 'a', 'right', 'Suite'));
    expect(two.model.edges.filter((e) => e.from === 'a')).toHaveLength(3);
    const [p, q] = [at(one.model, one.selected!), at(two.model, two.selected!)];
    expect(p.x !== q.x || p.y !== q.y).toBe(true);
    expect(at(ok(addNext(map(), 'x', 'right', 'I')).model, 'n1').parent).toBe('x');
    expect(at(ok(addNext(map(), 'x', 'bottom', 'I')).model, 'n1').parent).toBe('r');
  });

  it('la suite reste chez le même acteur quand deux couloirs se chevauchent', () => {
    const m = { schemaVersion: 1, kind: 'procedure', lanes: [{ id: 'l1', label: 'Un' }, { id: 'l2', label: 'Deux' }], nodes: [step('a', 0, 0, { lane: 'l1' }), step('b', 0, 300, { lane: 'l1' }), step('c', 400, 200, { lane: 'l2' })], edges: [] } as DiagramModel;
    for (const side of ['right', 'bottom'] as const) {
      const r = ok(addNext(m, side === 'right' ? 'c' : 'a', side, 'S'));
      expect(at(r.model, r.selected!).lane).toBe(side === 'right' ? 'l2' : 'l1');
    }
  });

  it('palette : lâchée, sans lien et centrée ; cliquée, reliée à la forme choisie', () => {
    const dropped = ok(addShape(proc(), 'decision', 'Décision', { x: 500, y: 500 }, 'a'));
    expect(dropped.model.edges).toHaveLength(2);
    expect(at(dropped.model, dropped.selected!).x).toBeLessThan(500);
    expect(ok(addShape(proc(), 'decision', 'Décision', null, 'a')).model.edges.at(-1)!.from).toBe('a');
    expect(ok(addShape(proc(), 'note', 'Note', null, 'a')).model.edges).toHaveLength(2);
    expect(addShape(map(), 'step', 'E', null, null).ok).toBe(false);
  });

  it('disposer de haut en bas : chaque étape sous la précédente', () => {
    const ys = layoutDiagram(proc(), 'down').nodes.map((n) => n.y);
    expect(ys[0]! < ys[1]! && ys[1]! < ys[2]!).toBe(true);
    const xs = layoutDiagram(proc()).nodes.map((n) => n.x);
    expect(xs[0]! < xs[1]! && xs[1]! < xs[2]!).toBe(true);
  });
});
