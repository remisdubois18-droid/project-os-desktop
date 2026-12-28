/** Réseau des tâches (D-744 à D-746) : cases, enchaînements, place des cases et des flèches, schéma gardé. */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import { checkDiagram } from '../../src/core/diagrams';
import type { ScheduledTask } from '../../src/core/domain/critical-path';
import { layoutNetwork } from '../../src/renderer/components/diagram/network-layout';
import { networkDiagram } from '../../src/renderer/features/projects/network/keep-network';
import { buildNetwork, chainOf, type NetworkInput } from '../../src/renderer/features/projects/network/network-model';
import { ganttDef, ganttItem, ganttLink } from './vue-gantt';

const plan = (id: string, critical: boolean): [string, ScheduledTask] => [id, { id, critical, duration: 5 } as ScheduledTask];
const A = ganttItem(1, 'Cadrer', '2031-10-13', '2031-10-17');
const B = ganttItem(2, 'Rédiger', '2031-10-20', '2031-10-24');
const C = ganttItem(3, 'Maquetter', '2031-10-20', '2031-10-21');
const D = ganttItem(4, 'Idée', '', '');

function input(items: Item[], links: Link[] | null, more: Partial<NetworkInput> = {}): NetworkInput {
  const byId = new Map(items.map((i) => [i.id, i]));
  return {
    def: ganttDef,
    kept: items,
    items: byId,
    links,
    parentIds: new Set(items.flatMap((i) => (i.parentId ? [i.parentId] : []))),
    cancelled: new Set(),
    spans: new Map(),
    scheduled: new Map(),
    progress: new Map(),
    blocked: new Map(),
    late: new Set(),
    criticalOnly: false,
    isGone: () => false,
    refOf: (id) => byId.get(id)?.ref ?? 'Autre projet',
    ...more,
  };
}

describe('réseau des tâches : ce qui est montré', () => {
  it('une case par tâche, même sans date, et une flèche de la tâche attendue vers celle qui attend', () => {
    const n = buildNetwork(input([D, B, A], [ganttLink(2, 1), ganttLink(4, 2, { dependencyType: 'ss', lagDays: 2 })]));
    expect(n.boxes.map((b) => b.ref)).toEqual(['A-1', 'A-2', 'A-4']);
    expect(n.boxes[2]).toMatchObject({ start: null, end: null, days: null });
    expect(n.links).toMatchObject([
      { from: 'i1', to: 'i2', label: '' },
      { from: 'i2', to: 'i4', label: 'début → début, + 2 j' },
    ]);
  });

  it('un autre genre de lien n’est pas un enchaînement', () => {
    expect(buildNetwork(input([A, B], [ganttLink(2, 1, { kind: 'relates_to' } as Partial<Link>)])).links).toEqual([]);
  });

  it('un élément qui en contient d’autres n’a sa case que s’il est enchaîné ; les autres disent où ils sont', () => {
    const child = { ...B, parentId: 'i1' };
    expect(buildNetwork(input([A, child, C], [])).boxes.map((b) => [b.ref, b.parent])).toEqual([['A-2', 'A-1 Cadrer'], ['A-3', null]]);
    // Le filtre ne garde que lui : il se montre.
    expect(buildNetwork(input([A, child, C], [], { kept: [A] })).boxes.map((b) => b.ref)).toEqual(['A-1']);
    expect(buildNetwork(input([A, child, C], [ganttLink(3, 1)])).boxes.map((b) => b.ref)).toEqual(['A-1', 'A-2', 'A-3']);
  });

  it('une tâche attendue sans case ici est nommée, sauf si elle est supprimée', () => {
    const items = input([A, B, C], [ganttLink(2, 1), ganttLink(2, 9), ganttLink(3, 8, { toEnd: { deleted: true } } as Partial<Link>), ganttLink(3, 7)], { kept: [B, C], isGone: (id) => id === 'i7' });
    expect(buildNetwork(items).boxes.map((b) => b.alsoAfter)).toEqual([['A-1', 'Autre projet'], []]);
  });

  it('« Chemin critique » ne garde que ses tâches et leurs flèches', () => {
    const scheduled = new Map([plan('i1', true), plan('i2', true), plan('i3', false)]);
    const links = [ganttLink(2, 1), ganttLink(3, 1)];
    expect(buildNetwork(input([A, B, C], links, { scheduled })).links.map((l) => l.critical)).toEqual([true, false]);
    const only = buildNetwork(input([A, B, C], links, { scheduled, criticalOnly: true }));
    expect([only.boxes.map((b) => b.ref), only.links.length]).toEqual([['A-1', 'A-2'], 1]);
  });

  it('survol : tout ce qui précède et tout ce qui suit, sans les branches voisines', () => {
    const { links } = buildNetwork(input([A, B, C, D], [ganttLink(2, 1), ganttLink(3, 1), ganttLink(4, 2)]));
    expect([...chainOf(links, 'i2')].sort()).toEqual(['l2-1', 'l4-2']);
  });
});

describe('réseau des tâches : place des cases', () => {
  const boxes = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, w: 236, h: 104 }));
  const arrow = (from: number, to: number, labelWidth = 0) => ({ id: `${from}>${to}`, from: `t${from}`, to: `t${to}`, labelWidth });

  it('une tâche est à droite de celles qu’elle attend, aucune case n’en couvre une autre', () => {
    // Suite fixe : chaque tâche attend une ou deux tâches d'avant.
    const arrows = Array.from({ length: 79 }, (_, i) => i + 1).flatMap((i) => [...new Set([Math.max(0, i - 1 - ((i * 7) % 9)), Math.max(0, i - 1 - ((i * 5) % 4))])].map((p) => arrow(p, i)));
    const l = layoutNetwork(boxes(90), arrows);
    for (const a of arrows) expect(l.spots.get(a.to)!.x).toBeGreaterThanOrEqual(l.spots.get(a.from)!.x + 236);
    const spots = [...l.spots.values()];
    expect(spots).toHaveLength(90);
    for (const [i, p] of spots.entries()) for (const q of spots.slice(i + 1)) expect(Math.abs(p.x - q.x) >= 236 || Math.abs(p.y - q.y) >= 104).toBe(true);
  });

  it('les tâches sans enchaînement sont dessous, en grille ; seules, elles commencent en haut', () => {
    const l = layoutNetwork(boxes(7), [arrow(0, 1)]);
    expect(l.looseTop).toBeGreaterThanOrEqual(104);
    expect(new Set([2, 3, 4, 5].map((i) => l.spots.get(`t${i}`)!.y)).size).toBe(1);
    expect(l.spots.get('t6')!.y).toBeGreaterThan(l.spots.get('t5')!.y);
    expect(layoutNetwork(boxes(2), []).looseTop).toBe(0);
    expect(layoutNetwork(boxes(2), [arrow(0, 1)]).looseTop).toBeNull();
    expect(layoutNetwork([], [])).toMatchObject({ width: 0, height: 0 });
  });

  it('une flèche part du bord droit et arrive au bord gauche ; une étiquette a sa place entre les deux', () => {
    const l = layoutNetwork(boxes(2), [arrow(0, 1, 90)]);
    const [from, to] = [l.spots.get('t0')!, l.spots.get('t1')!];
    expect(l.arrows.get('0>1')!.path).toMatch(new RegExp(`^M${from.x + 236} ${from.y + 52} .*${to.x} ${to.y + 52}$`));
    expect(to.x - from.x - 236).toBeGreaterThanOrEqual(90);
  });

  it('une boucle dans d’anciennes données ne bloque pas le dessin', () => {
    expect(layoutNetwork(boxes(2), [arrow(0, 1), arrow(1, 0)]).spots.size).toBe(2);
  });
});

describe('garder comme schéma', () => {
  it('un schéma valide : cases reliées aux tâches, critique en orange, libellés ramenés à ce qu’un schéma accepte', () => {
    const long = ganttItem(5, `Avant\n${'x'.repeat(400)}`, '2031-10-27', '2031-10-28');
    const n = buildNetwork(input([A, B, long, D], [ganttLink(2, 1), ganttLink(5, 2, { lagDays: 1 })], { scheduled: new Map([plan('i1', true)]) }));
    const model = checkDiagram(networkDiagram(n));
    if (model.kind === 'whiteboard') throw new Error('un schéma est attendu');
    expect(model.nodes.map((x) => x.itemId)).toEqual(['i1', 'i2', 'i5', 'i4']);
    expect(model.nodes.map((x) => x.color)).toEqual(['orange', undefined, undefined, undefined]);
    expect(model.nodes[2]!.label).toMatch(/^Avant x+$/);
    expect(model.edges).toEqual([{ from: 't1', to: 't2' }, { from: 't2', to: 't3', label: '+ 1 j' }]);
  });

  it('un très grand réseau tient dans les bornes d’un schéma', () => {
    const items = Array.from({ length: 500 }, (_, i) => ganttItem(i + 1, `T${i}`, '2031-10-13', '2031-10-17'));
    const links = items.slice(1).map((_, i) => ganttLink(i + 2, i + 1));
    const model = checkDiagram(networkDiagram(buildNetwork(input(items, links))));
    if (model.kind === 'whiteboard') throw new Error('un schéma est attendu');
    const xs = model.nodes.map((n) => n.x).sort((a, b) => a - b);
    for (const [i, x] of xs.slice(1).entries()) expect(x - xs[i]!).toBeGreaterThanOrEqual(model.nodes[0]!.w!);
  });
});
