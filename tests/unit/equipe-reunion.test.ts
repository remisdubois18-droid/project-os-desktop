/** D-531 : réunion des écritures de plusieurs ordinateurs, indépendante de l'ordre d'arrivée. */
import { describe, expect, it } from 'vitest';
import type { TeamSeen } from '../../src/core/contracts/team';
import { compareHlc, formatHlc, initialHlc, parseHlc, receive, tick, type Hlc } from '../../src/core/team/hlc';
import { cellFrom, extendHeads, forkedDevices, isWellDated, presenceFrom, readiness, seqsOf, sawOp, viewCell, viewPresence, writeCell, writePresence, type Cell, type CellWrite, type Presence } from '../../src/core/team/merge';

const w = <V>(deviceId: string, seq: number, stamp: string, value: V, seen: TeamSeen = {}): CellWrite<V> => ({ deviceId, seq, stamp, value, seen });

function permutations<T>(list: readonly T[]): T[][] {
  return list.length < 2 ? [[...list]] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/** Tirage reproductible (mulberry32). */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('une case écrite par plusieurs ordinateurs', () => {
  it('deux saisies en même temps : la plus récente se montre, l’autre est gardée, dans les deux ordres', () => {
    const a = w('a', 1, '1', 'Lou');
    const b = w('b', 1, '2', 'Camille');
    for (const order of permutations([a, b])) {
      const view = viewCell(order.reduce<Cell<string>>(writeCell, []))!;
      expect(view.shown).toBe(b);
      expect(view.setAside).toEqual([a]);
    }
  });

  it('une saisie faite en ayant tout vu referme le conflit', () => {
    const cell = [w('a', 1, '1', 'Lou'), w('b', 1, '2', 'Camille'), w('a', 2, '3', 'Les deux', { b: 1 })].reduce<Cell<string>>(writeCell, []);
    expect(viewCell(cell)).toEqual({ shown: expect.objectContaining({ value: 'Les deux' }), setAside: [] });
  });

  it('la même valeur saisie deux fois n’est pas un conflit', () => {
    expect(viewCell([w('a', 1, '1', 5), w('b', 1, '2', 5)].reduce<Cell<number>>(writeCell, []))!.setAside).toEqual([]);
  });

  it('un lot reçu deux fois, ou déjà dépassé, ne change rien', () => {
    const old = w('a', 1, '1', 'x');
    const cell = writeCell(writeCell<string>([], old), w('b', 1, '2', 'y', { a: 1 }));
    expect(writeCell(cell, old)).toBe(cell);
    expect(writeCell(cell, cell[0]!)).toBe(cell);
  });
});

describe('présence d’une ligne', () => {
  it('modifiée ici, retirée là : elle reste et le retrait est à vérifier, dans tous les ordres', () => {
    const born = w<Presence>('a', 1, '1', 'present');
    const edited = w<Presence>('a', 2, '2', 'present');
    const removed = w<Presence>('b', 1, '3', 'gone', { a: 1 });
    for (const order of [[born, edited, removed], [born, removed, edited]]) {
      expect(viewPresence(order.reduce<Cell<Presence>>(writePresence, []))).toEqual({ presence: 'present', removalSetAside: removed });
    }
  });

  it('retirée en l’ayant vue : elle disparaît sans question', () => {
    const cell = [w<Presence>('a', 1, '1', 'present'), w<Presence>('b', 1, '2', 'gone', { a: 1 })].reduce<Cell<Presence>>(writePresence, []);
    expect(viewPresence(cell)).toEqual({ presence: 'gone', removalSetAside: null });
  });

  it('une suppression définitive l’emporte dans tous les ordres, même sur une modification plus récente', () => {
    const writes = [w<Presence>('a', 1, '1', 'purged'), w<Presence>('b', 1, '2', 'purged'), w<Presence>('c', 1, '9', 'present')];
    const ends = permutations(writes).map((order) => order.reduce<Cell<Presence>>(writePresence, []));
    for (const end of ends) expect(end).toEqual([writes[0]]);
  });
});

describe('ordre de réception', () => {
  const op = { deviceId: 'a', seq: 2, seen: { b: 3 }, teamSeen: { a: 1 } };
  it('attend le lot d’avant, ceux que l’auteur avait vus et les actes de l’équipe', () => {
    expect(readiness(op, { a: 1, b: 3 }, { a: 1 })).toBe('ready');
    expect(readiness(op, { a: 2, b: 3 }, { a: 1 })).toBe('already');
    expect(readiness(op, { b: 3 }, { a: 1 })).toBe('waiting');
    expect(readiness(op, { a: 1, b: 2 }, { a: 1 })).toBe('waiting');
    expect(readiness(op, { a: 1, b: 3 }, {})).toBe('waiting');
  });
  it('un lot refusé compte comme reçu : la suite de ceux qui l’avaient vu n’attend pas', () => {
    const received = { a: 1, b: 3 }; // b:3 reçu, puis refusé
    expect(readiness(op, received, { a: 1 })).toBe('ready');
  });
  it('« seen » n’avance que par le haut', () => {
    const at = (seq: number, c = 'a') => ({ seq, sha256: c.repeat(64) });
    expect(seqsOf(extendHeads({ a: at(1), b: at(2) }, { b: at(3, 'b'), c: at(1) })!)).toEqual({ a: 1, b: 3, c: 1 });
    expect(extendHeads({ a: at(1) }, { a: at(1, 'b') })).toBeNull();
  });
  it('deux contenus sous le même numéro se voient, sauf si le double est écarté ou n’est plus gardé ici', () => {
    const news = { a: { seq: 1, sha256: 'a'.repeat(64) }, b: { seq: 4, sha256: 'b'.repeat(64) } };
    const here = (r: { deviceId: string }) => (r.deviceId === 'a' ? 'c'.repeat(64) : undefined);
    expect(forkedDevices(news, here, () => false)).toEqual(['a']);
    expect(forkedDevices(news, here, (r) => r.deviceId === 'a')).toEqual([]);
  });
  it('un lot antidaté se voit', () => {
    expect(isWellDated('3', '1', ['2'])).toBe(true);
    expect(isWellDated('3', null, ['4'])).toBe(false);
    expect(isWellDated('3', '3', [])).toBe(false);
  });
});

describe('un lot refusé après coup', () => {
  it('la valeur qu’il avait dépassée revient, comme chez ceux qui ne l’ont jamais appliqué', () => {
    const a1 = w('a', 1, '1', 'Lou');
    const r8 = w('r', 8, '2', 'Camille', { a: 1 });
    expect(viewCell(cellFrom([a1, r8]))!.shown).toBe(r8);
    expect(cellFrom([a1])).toEqual([a1]);
    const purge = w<Presence>('r', 9, '3', 'purged', { a: 1 });
    expect(viewPresence(presenceFrom([w<Presence>('a', 1, '1', 'present')]))!.presence).toBe('present');
    expect(viewPresence(presenceFrom([w<Presence>('a', 1, '1', 'present'), purge]))!.presence).toBe('purged');
  });
});

describe('plusieurs postes, livraison au hasard', () => {
  interface Op { deviceId: string; seq: number; stamp: string; seen: TeamSeen; cell: string; value: number; presence: Presence }
  class Post {
    applied: Record<string, number> = {};
    cells = new Map<string, Cell<number>>();
    rows = new Map<string, Cell<Presence>>();
    clock: Hlc;
    waiting: Op[] = [];
    constructor(readonly id: string) {
      this.clock = initialHlc(id);
    }
    write(cell: string, value: number, presence: Presence, now: number): Op {
      this.clock = tick(this.clock, now);
      const { [this.id]: _own, ...seen } = this.applied;
      const op = { deviceId: this.id, seq: (this.applied[this.id] ?? 0) + 1, stamp: formatHlc(this.clock), seen, cell, value, presence };
      this.apply(op);
      return op;
    }
    get(op: Op, now: number): void {
      this.waiting.push(op);
      for (let again = true; again; ) {
        again = false;
        for (const next of [...this.waiting]) {
          const state = readiness({ ...next, teamSeen: {} }, this.applied, {});
          if (state === 'waiting') continue;
          this.waiting.splice(this.waiting.indexOf(next), 1);
          if (state === 'already') continue;
          this.clock = receive(this.clock, parseHlc(next.stamp), now);
          this.apply(next);
          again = true;
        }
      }
    }
    private apply(op: Op): void {
      this.applied[op.deviceId] = op.seq;
      if (op.presence !== 'purged') this.cells.set(op.cell, writeCell(this.cells.get(op.cell) ?? [], op));
      this.rows.set(op.cell, writePresence(this.rows.get(op.cell) ?? [], { ...op, value: op.presence }));
    }
    state(): unknown {
      const sorted = <V>(m: Map<string, V>) => [...m].sort(([a], [b]) => (a < b ? -1 : 1));
      return { applied: Object.entries(this.applied).sort(), cells: sorted(this.cells).map(([k, c]) => [k, c.map((x) => [x.deviceId, x.seq, x.value])]), rows: sorted(this.rows).map(([k, c]) => [k, viewPresence(c), c.map((x) => [x.deviceId, x.seq])]) };
    }
  }

  it.each([1, 2, 3, 4, 5])('quatre postes aux heures fausses, dans le désordre et en double : même état partout (tirage %i)', (seed) => {
    const rnd = random(seed);
    const posts = ['a', 'b', 'c', 'd'].map((id) => new Post(id));
    const mail = posts.map(() => [] as Op[]);
    const all: Op[] = [];
    let conflicts = 0;
    for (let step = 0; step < 1500; step += 1) {
      const i = Math.floor(rnd() * posts.length);
      const now = 1_000_000 + step * 10 + i * 5_000;
      if (rnd() < 0.4) {
        const dice = rnd();
        const op = posts[i]!.write(`case-${Math.floor(rnd() * 25)}`, Math.floor(rnd() * 1000), dice < 0.01 ? 'purged' : dice < 0.15 ? 'gone' : 'present', now);
        all.push(op);
        mail.forEach((box, j) => j !== i && box.push(op));
      } else {
        const box = mail[i]!;
        if (box.length === 0) continue;
        const at = Math.floor(rnd() * box.length);
        const op = box[at]!;
        if (rnd() > 0.1) box.splice(at, 1);
        posts[i]!.get(op, now);
      }
      conflicts += [...posts[i]!.cells.values()].some((c) => c.length > 1) ? 1 : 0;
    }
    mail.forEach((box, i) => box.sort(() => rnd() - 0.5).forEach((op) => posts[i]!.get(op, 2_000_000)));
    expect(conflicts).toBeGreaterThan(0);
    for (const post of posts) {
      expect(post.waiting).toEqual([]);
      expect(post.state()).toEqual(posts[0]!.state());
    }
    // Refuser après coup la fin de « d » : recalculée dans un ordre tiré au hasard, chaque case ne dépend que des lots acceptés.
    const kept = all.filter((op) => op.deviceId !== 'd' || op.seq <= 20);
    const cells = (ops: Op[]) => [...new Set(ops.map((op) => op.cell))].sort().map((c) => [c, cellFrom(ops.filter((op) => op.cell === c)).map((x) => [x.deviceId, x.seq])]);
    expect(cells([...kept].sort(() => rnd() - 0.5))).toEqual(cells(kept));
    // Chaque valeur gardée n'a été vue par aucune autre écriture acceptée de la case : comparé à la définition, sans `writeCell`.
    for (const [cell, held] of cells(all) as [string, unknown[]][]) {
      const writes = all.filter((op) => op.cell === cell);
      const tops = writes.filter((x) => !writes.some((y) => y !== x && sawOp(y, x)));
      expect(held).toHaveLength(tops.length);
      expect(held).toEqual(expect.arrayContaining(tops.map((x) => [x.deviceId, x.seq])));
    }
  });

  it('un lot plus récent que ceux qu’il a vus : la date logique suit la causalité', () => {
    const a = new Post('a');
    const b = new Post('b');
    const first = a.write('x', 1, 'present', 9_000);
    b.get(first, 10);
    const second = b.write('x', 2, 'present', 20);
    expect(sawOp(second, first)).toBe(true);
    expect(compareHlc(parseHlc(second.stamp), parseHlc(first.stamp))).toBe(1);
  });
});
