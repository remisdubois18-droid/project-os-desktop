/** D-1389 : ranger l'Arbre. Un geste fait pendant qu'un autre s'écrit attend son tour, et part de la place que le premier a laissée. */
import { beforeEach, expect, test, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { comparePlanOrder } from '../../src/core/domain/rank';
import { ganttItem } from './vue-gantt';

vi.mock('@svar-ui/react-gantt', () => ({ Gantt: () => null, registerScaleUnit: () => undefined }));
vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact(await orig<object>()));
type Said = { text: string; undo?: () => unknown };
const said: Said[] = [];
const say = (text: string, more?: { actions?: { run: () => unknown }[] }) => void said.push({ text, ...(more?.actions ? { undo: more.actions[0]!.run } : {}) });
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ info: say, success: say, error: (title: string, why: string[]) => say(`${title} : ${why.join(' ')}`) }) }));
vi.mock('../../src/renderer/components/undo/last-gestures', () => ({ useUndoOwner: () => 'o' }));

/** Espace de travail joué : une écriture dure jusqu'à ce que l'essai la laisse finir. */
let stored: Item[] = [];
const waiting: (() => void)[] = [];
let writing = 0;
let most = 0;
const call = async (method: string, a: { id: string; parentId?: string | null; planRank?: string | null }) => {
  if (method === 'items.setPlanPlace') {
    most = Math.max(most, ++writing);
    await new Promise<void>((done) => waiting.push(done));
    writing -= 1;
    stored = stored.map((i) => (i.id === a.id ? ({ ...i, planRank: a.planRank ?? null, ...(a.parentId === undefined ? {} : { parentId: a.parentId ?? undefined }) } as Item) : i));
  }
  return stored.find((i) => i.id === a.id)!;
};
vi.mock('../../src/renderer/api/client', () => ({ call, withBatch: (work: (c: typeof call) => unknown) => work(call) }));
const { useTreeMoves } = await import('../../src/renderer/features/projects/wbs/use-tree-moves');
const { playScreen } = await import('../helpers/ecran-joue');

const quiet = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
/** Laisse finir les écritures, une par une, jusqu'à la dernière. */
const settle = async () => {
  await quiet();
  while (waiting.length > 0) {
    waiting.shift()!();
    await quiet();
  }
};
const order = (parent?: string) => stored.filter((i) => (i.parentId ?? undefined) === parent).sort(comparePlanOrder).map((i) => i.id).join(' ');

function arbre(over: { sorted?: boolean; refused?: string } = {}) {
  let moves!: ReturnType<typeof useTreeMoves>;
  // L'écran garde la liste lue avant les gestes : la relecture arrive plus tard.
  const read = stored;
  const props = { projectItems: read, viewItems: read, rows: read.map((item) => ({ item, level: 0 })) as never, sorted: false, refusal: (id: string) => (id === over.refused ? 'Non.' : null), onMoved: () => undefined, ...over };
  const Arbre = () => ((moves = useTreeMoves(props)), null);
  playScreen(Arbre, {}, []).render();
  return moves;
}

beforeEach(() => {
  stored = [1, 2, 3, 4].map((n) => ganttItem(n, `Tâche ${n}`, '2027-02-01', '2027-02-02'));
  [said.length, waiting.length, writing, most] = [0, 0, 0, 0];
});

test('trois gestes faits à la suite s’écrivent tous, l’un après l’autre', async () => {
  const moves = arbre();
  moves.move('down', 'i1');
  moves.move('down', 'i1');
  moves.drop('i4', 'i2', 'before');
  await settle();
  expect(order()).toBe('i4 i2 i3 i1');
  expect(most, 'une écriture à la fois').toBe(1);
  expect(said).toHaveLength(3);
});

test('« sous la ligne du dessus » vise celle que le geste précédent y a mise', async () => {
  const moves = arbre();
  moves.move('up', 'i3');
  moves.move('in', 'i3');
  await settle();
  expect(order()).toBe('i1 i2 i4');
  expect(order('i1')).toBe('i3');
});

test('un geste refusé dit pourquoi et laisse passer le suivant', async () => {
  const moves = arbre({ refused: 'i1' });
  moves.move('down', 'i1');
  moves.move('up', 'i4');
  await settle();
  expect(said[0]!.text).toBe('Non.');
  expect(order()).toBe('i1 i2 i4 i3');
});

test('« Annuler » attend aussi son tour', async () => {
  const moves = arbre();
  moves.move('down', 'i1');
  await settle();
  moves.move('down', 'i3');
  const undone = said[0]!.undo!();
  await settle();
  await undone;
  expect(order()).toBe('i1 i2 i4 i3');
  expect(said.at(-1)!.text).toMatch(/^C’est annulé/);
});
