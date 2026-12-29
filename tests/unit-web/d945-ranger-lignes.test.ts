/** Ranger les lignes du planning (D-945, UC-16) : monter, descendre, sous-élément, niveau au-dessus, dépôt à la souris, puis « Annuler ». */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { comparePlanOrder } from '../../src/core/domain/rank';
import { planRowDrop, planRowMove, ROW_FIRST, ROW_ITSELF, ROW_LAST, ROW_MIXED, ROW_NO_ABOVE, ROW_TOP, topPicked, type RowPlan, type RowsInput } from '../../src/renderer/features/projects/views/plan-rows';
import { ganttItem, ganttScreen } from './vue-gantt';

vi.mock('@svar-ui/react-gantt', () => ({ Gantt: () => null, registerScaleUnit: () => undefined }));

const item = (n: number, more: Partial<Item> = {}) => ganttItem(n, `Tâche ${n}`, '2027-02-01', '2027-02-02', more);
/** Lignes dans l'ordre montré ; `masked` : cachées par un filtre. */
const input = (items: Item[], masked: string[] = []): RowsInput => ({ items, projectItems: items, rows: [...items].sort(comparePlanOrder).filter((i) => !masked.includes(i.id)).map((i) => ({ id: i.id, phase: false })) });
const after = (items: Item[], plan: RowPlan): Item[] => {
  if (!plan.ok) throw new Error(plan.why);
  const at = new Map(plan.steps.map((s) => [s.itemId, s.after]));
  return items.map((i) => ({ ...i, ...(at.has(i.id) ? { planRank: at.get(i.id)!.planRank!, ...(at.get(i.id)!.parentId === undefined ? {} : { parentId: at.get(i.id)!.parentId ?? undefined }) } : {}) }) as Item);
};
/** « 1(3) 2 » : l'arbre, frères rangés. */
const tree = (items: Item[], parent?: string): string =>
  items
    .filter((i) => (i.parentId ?? undefined) === parent)
    .sort(comparePlanOrder)
    .map((i) => i.id.slice(1) + (items.some((c) => c.parentId === i.id) ? `(${tree(items, i.id)})` : ''))
    .join(' ');

describe('place des lignes', () => {
  const four = [1, 2, 3, 4].map((n) => item(n));
  it('sans rang, l’ordre des références, 10 après 9, et un élément neuf vient en bas', () => {
    expect(tree([10, 9, 1].map((n) => item(n)))).toBe('1 9 10');
    expect(tree([...after(four, planRowMove(input(four), ['i1'], 'down')), item(5)])).toBe('2 1 3 4 5');
  });
  it('monte, descend, plusieurs lignes ensemble, une seule écriture par ligne', () => {
    const plan = planRowMove(input(four), ['i3', 'i4'], 'up');
    expect(plan.ok && plan.steps.length).toBe(2);
    expect(tree(after(four, plan))).toBe('1 3 4 2');
    expect(planRowMove(input(four), ['i1'], 'up')).toEqual({ ok: false, why: ROW_FIRST });
    expect(planRowMove(input(four), ['i4'], 'down')).toEqual({ ok: false, why: ROW_LAST });
  });
  it('sous la ligne du dessus, à la suite de ses sous-éléments, puis retour au niveau d’avant', () => {
    const nested = after(after(four, planRowMove(input(four), ['i2'], 'in')), planRowMove(input(after(four, planRowMove(input(four), ['i2'], 'in'))), ['i3'], 'in'));
    expect(tree(nested)).toBe('1(2 3) 4');
    expect(tree(after(nested, planRowMove(input(nested), ['i2'], 'out')))).toBe('1(3) 2 4');
    expect(planRowMove(input(nested), ['i1'], 'in')).toEqual({ ok: false, why: ROW_NO_ABOVE });
    expect(planRowMove(input(nested), ['i4'], 'out')).toEqual({ ok: false, why: ROW_TOP });
    expect(planRowMove(input(nested), ['i2', 'i4'], 'up')).toEqual({ ok: false, why: ROW_MIXED });
    expect(topPicked(input(nested), new Set(['i1', 'i2', 'i3', 'i4']))).toEqual(['i1', 'i4']);
    // Le parent du milieu n'est pas choisi : la ligne suit quand même son grand-parent.
    expect(topPicked(input(nested), new Set(['i1', 'i3', 'i4']))).toEqual(['i1', 'i4']);
    // Un parent ne va pas sous son propre sous-élément.
    expect(planRowDrop(input(nested), ['i1'], 'i3', 'inside')).toEqual({ ok: false, why: ROW_ITSELF });
  });
  it('dépôt avant, après et sur une ligne ; une ligne masquée garde sa place', () => {
    expect(tree(after(four, planRowDrop(input(four), ['i4'], 'i1', 'before')))).toBe('4 1 2 3');
    expect(tree(after(four, planRowDrop(input(four), ['i1'], 'i3', 'after')))).toBe('2 3 1 4');
    expect(tree(after(four, planRowDrop(input(four), ['i1'], 'i3', 'inside')))).toBe('2 3(1) 4');
    expect(tree(after(four, planRowMove(input(four, ['i2']), ['i3'], 'up')))).toBe('3 1 2 4');
  });
  it('des centaines de dépôts au même endroit restent possibles et justes', () => {
    let items = [1, 2, 3].map((n) => item(n));
    for (let n = 0; n < 300; n++) items = after(items, planRowDrop(input(items), [n % 2 ? 'i3' : 'i2'], n % 2 ? 'i2' : 'i3', 'before'));
    expect(tree(items)).toBe('1 3 2');
  });
});

describe('à l’écran', () => {
  let screen: Awaited<ReturnType<typeof ganttScreen>>;
  beforeAll(async () => {
    screen = await ganttScreen();
  });
  afterAll(() => screen.leave());
  const order = () => tree(screen.items);
  it('Alt + flèche bas descend la ligne ; « Annuler » puis « Rétablir »', async () => {
    await screen.open([item(1), item(2), item(3)]);
    screen.button('A-1 ').focus();
    await screen.person.key('ArrowDown', { altKey: true });
    await screen.calm();
    await screen.finish();
    expect([order(), screen.part('gantt-announce')?.textContent]).toEqual(['2 1 3', 'Ligne A-1 descendue.']);
    await screen.person.click(screen.part('gantt-undo')!);
    await screen.finish();
    expect([order(), screen.items.find((i) => i.id === 'i1')?.planRank]).toEqual(['1 2 3', undefined]);
    await screen.person.click(screen.part('gantt-redo')!);
    await screen.finish();
    expect(order()).toBe('2 1 3');
  });
});
