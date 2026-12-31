/** D-1391 : une flèche s'écrit après une courte pause. Ctrl + Z tapé avant défait cette flèche, jamais le geste d'une autre tâche. */
import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyDay } from '../../src/core/contracts/api/myday';
import type { DayLine } from '../../src/core/domain/day-plan';

vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact(await orig()));
type Place = { day: string | null; start: string | null; minutes: number | null };
const base = new Map<string, Place>();
let slow = Promise.resolve();
let broken = false;
vi.mock('../../src/renderer/api/client', async (original) => {
  const call = async (_method: string, { id, kind: _kind, from: _from, ...now }: Place & { id: string; kind: string; from: Place }) => {
    await slow;
    if (broken) throw new Error('refusé');
    const was = base.get(id)!;
    base.set(id, now);
    return { was, now };
  };
  /** Un lot : refusé, il ne laisse rien. */
  const withBatch = async (fn: (c: typeof call) => Promise<unknown>) => {
    const before = [...base];
    try {
      return await fn(call);
    } catch (e) {
      base.clear();
      for (const [id, p] of before) base.set(id, p);
      throw e;
    }
  };
  return { ...(await original<typeof import('../../src/renderer/api/client')>()), call, withBatch };
});
vi.stubGlobal('window', globalThis);
const { lastGestures } = await import('../../src/renderer/components/undo/last-gestures');
const said: string[] = [];
vi.mock('../../src/renderer/components/toast', () => ({
  useToast: () => ({
    success: (title: string, o?: { owner?: { open: boolean }; actions?: { run: (byKey?: true) => Promise<void> }[] }) => {
      said.push(title);
      if (o?.actions) lastGestures.remember({ undo: o.actions[0]!.run, owner: o.owner });
    },
    error: (title: string) => said.push(title),
  }),
}));
const { playScreen } = await import('../helpers/ecran-joue');
const { useDayPlace } = await import('../../src/renderer/features/my-work/use-day-place');

const DAY = '2026-12-30';
const line = (id: string, start: string): DayLine => ({ kind: 'own', id, title: id, start, minutes: 30, dueOn: null, done: false, day: DAY, item: null, own: null });
const [a, b] = [line('A', '10:00'), line('B', '14:00')];
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function open() {
  let placing!: ReturnType<typeof useDayPlace>;
  const day = {} as MyDay;
  const Screen = () => {
    placing = useDayPlace(day, DAY);
    return createElement('div');
  };
  const screen = playScreen(Screen, {}, []);
  screen.render();
  return { placeAll: (moves: { line: DayLine; start: string }[], left = '') => (placing.placeAll(moves, left), screen.render()), shown: (l: DayLine) => placing.shown(l).start, place: (l: DayLine, start: string, soon = false) => (placing.place(l, { start, minutes: 30 }, soon), screen.render()) };
}
const starts = () => [...base].map(([id, p]) => `${id} ${p.start}`);

describe('D-1391 : Ctrl + Z après une flèche', () => {
  beforeEach(() => {
    lastGestures.clear();
    said.length = 0;
    slow = Promise.resolve();
    broken = false;
    base.clear();
    for (const l of [a, b]) base.set(l.id, { day: l.day, start: l.start, minutes: l.minutes });
  });

  it('sans attendre : la flèche s’écrit d’abord, puis c’est elle qui se défait ; la suivante défait le geste d’avant', async () => {
    const { place } = open();
    place(a, '10:15');
    await wait();
    place(b, '14:15', true);
    place(b, '14:30', true);
    expect(starts()).toEqual(['A 10:15', 'B 14:00']);
    expect(lastGestures.last()).toBe(true);
    await wait();
    expect(starts()).toEqual(['A 10:15', 'B 14:00']);
    expect(said.at(-1)).toBe('C’est annulé : « B » revient à 14 h 00 – 14 h 30.');
    lastGestures.last();
    await wait();
    expect(starts()).toEqual(['A 10:00', 'B 14:00']);
    // Rien ne s'écrit après coup : la pause de la flèche est finie.
    await wait(550);
    expect(starts()).toEqual(['A 10:00', 'B 14:00']);
  });

  it('pendant l’écriture d’un geste à la souris : la touche l’attend', async () => {
    const { place } = open();
    place(a, '10:15');
    await wait();
    let free!: () => void;
    slow = new Promise((r) => (free = r));
    place(b, '15:00');
    lastGestures.last();
    free();
    await wait();
    expect(starts()).toEqual(['A 10:15', 'B 14:00']);
  });

  it('écriture refusée, ou flèche revenue à sa place : le geste d’une autre tâche reste', async () => {
    const { place } = open();
    place(a, '10:15');
    await wait();
    broken = true;
    place(b, '14:15', true);
    lastGestures.last();
    await wait();
    expect(said.at(-1)).toBe('L’heure n’a pas changé');
    broken = false;
    place(b, '14:15', true);
    place(b, '14:00', true);
    lastGestures.last();
    await wait();
    expect(starts()).toEqual(['A 10:15', 'B 14:00']);
  });

  it('« Placer mes tâches » : un seul geste, une seule annulation ; une ligne restée d’hier passe à aujourd’hui (D-1565)', async () => {
    const [c, d]: DayLine[] = [{ ...line('C', ''), start: null }, { ...line('D', ''), start: null, day: '2026-12-29' }];
    for (const l of [c!, d!]) base.set(l.id, { day: l.day, start: null, minutes: 30 });
    const { placeAll, shown } = open();
    placeAll([{ line: c!, start: '09:00' }, { line: d!, start: '09:30' }], '1 tâche ne tient pas et reste sans heure.');
    expect([shown(c!), shown(d!)]).toEqual(['09:00', '09:30']);
    await wait();
    expect([base.get('C'), base.get('D')]).toEqual([{ day: DAY, start: '09:00', minutes: 30 }, { day: DAY, start: '09:30', minutes: 30 }]);
    expect(said).toEqual(['2 tâches placées dans votre journée. 1 tâche ne tient pas et reste sans heure.']);
    lastGestures.last();
    await wait();
    expect([base.get('C'), base.get('D')]).toEqual([{ day: DAY, start: null, minutes: 30 }, { day: '2026-12-29', start: null, minutes: 30 }]);
    expect(said.at(-1)).toBe('C’est annulé : 2 tâches n’ont plus d’heure.');
  });

  it('« Placer mes tâches » refusé : rien n’est écrit, et l’écran rend les lignes', async () => {
    const c = { ...line('C', ''), start: null };
    base.set('C', { day: DAY, start: null, minutes: 30 });
    const { placeAll } = open();
    broken = true;
    placeAll([{ line: c, start: '09:00' }]);
    await wait();
    expect(base.get('C')!.start).toBeNull();
    expect(said).toEqual(['Vos tâches n’ont pas été placées']);
  });
});
