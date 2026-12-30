/**
 * D-940 (annuler et rétablir plusieurs gestes) et D-942 (plusieurs barres d'un coup), sur la vraie `GanttView` : le diagramme est remplacé par un faux qui rend
 * son API à l'essai, chaque écriture attend que l'essai la finisse. Lundi 1er février 2027, équipe du lundi au vendredi.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { revertGesture, type GanttCall, type GanttUndo } from '../../src/renderer/features/projects/gantt/gantt-write';
import { afterRevert, afterSave, EMPTY_HISTORY, PLAN_UNDO_MAX, pushStep } from '../../src/renderer/features/projects/views/plan-undo-stack';
import { planGroup } from '../../src/renderer/features/projects/gantt/gantt-group';
import { undoKey } from '../../src/renderer/features/projects/views/use-plan-undo';
import { parseShift } from '../../src/renderer/features/projects/views/PlanPicked';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { ganttDef, ganttItem, ganttLink, ganttScreen } from './vue-gantt';

type Handler = (ev: Record<string, unknown>) => unknown;
const svar = vi.hoisted(() => ({ on: new Map<string, Handler>(), started: false }));
vi.mock('@svar-ui/react-gantt', () => ({
  registerScaleUnit: () => undefined,
  Gantt: ({ init }: { init: (api: unknown) => void }) => {
    if (!svar.started) {
      svar.started = true;
      init({ intercept: (name: string, fn: Handler) => svar.on.set(name, fn), getState: () => ({ _chartWidth: 1 }), exec: () => undefined, getTask: () => ({ $x: 100, $w: 64 }) });
    }
    return null;
  },
}));

const screen = await ganttScreen();
const { person, part, doc } = screen;
// Le petit document n'a pas de fenêtre : l'essai tient les raccourcis que la vue y pose.
const shortcuts = new Set<(e: unknown) => void>();
Object.assign(globalThis, {
  addEventListener: (type: string, fn: (e: unknown) => void) => type === 'keydown' && shortcuts.add(fn),
  removeEventListener: (_type: string, fn: (e: unknown) => void) => shortcuts.delete(fn),
});
Object.assign(doc, { querySelector: () => null });
const shortcut = (key: string) => {
  for (const fn of shortcuts) fn({ key, ctrlKey: true, target: doc.activeElement, preventDefault: () => undefined });
};
const dates = (n: number) => {
  const f = screen.items.find((i) => i.id === `i${n}`)!.fields;
  return `${String(f.debut).slice(5)} ${String(f.echeance).slice(5)}`;
};
const focusRow = (n: number) => screen.row(n).querySelectorAll('[data-testid="gantt-row"]')[0]!.focus();
/** Finit toutes les écritures demandées, l'une après l'autre. */
const finishAll = async () => {
  await screen.calm();
  for (let i = 0; i < 20 && screen.waiting.length > 0; i += 1) await screen.finish();
};
const click = async (testId: string) => {
  part(testId)!.focus();
  await person.key('Enter');
  await finishAll();
};
const drop = async (n: number, diff: number) => {
  svar.on.get('update-task')!({ id: `i${n}`, diff, task: { start: 1, end: 1 } });
  await finishAll();
};
const pick = async (n: number, how: 'toggle' | 'range' = 'toggle') => {
  svar.on.get('select-task')!({ id: `i${n}`, [how]: true });
  await screen.calm();
};

beforeEach(async () => {
  svar.started = false;
  await screen.open(
    [
      ganttItem(1, 'Poncer', '2027-02-01', '2027-02-02'),
      ganttItem(2, 'Peindre', '2027-02-03', '2027-02-04'),
      ganttItem(3, 'Vernir', '2027-02-05', '2027-02-05'),
      ganttItem(4, 'Livrer', '2027-02-08', '2027-02-08'),
      ganttItem(5, 'Déjà lancé', '2027-02-01', '2027-02-03', { actualStart: '2027-02-01' }),
    ],
    [ganttLink(2, 1), ganttLink(3, 2)],
  );
});
afterEach(() => screen.leave());

describe('D-940 : annuler et rétablir plusieurs gestes', () => {
  it('trois gestes s’annulent un par un, à rebours, puis se rétablissent dans l’ordre', async () => {
    await drop(4, 1);
    await drop(4, 1);
    // Repousse aussi 2 et 3, qui en dépendent.
    await drop(1, 1);
    expect([dates(4), dates(1), dates(2), dates(3)]).toEqual(['02-10 02-10', '02-02 02-03', '02-04 02-05', '02-08 02-08']);
    await click('gantt-undo');
    expect([dates(1), dates(2), dates(3), dates(4)]).toEqual(['02-01 02-02', '02-03 02-04', '02-05 02-05', '02-10 02-10']);
    expect(screen.said()).toBe('Changement annulé.');
    await click('gantt-undo');
    await click('gantt-undo');
    expect([dates(4), part('gantt-undo')]).toEqual(['02-08 02-08', null]);
    await click('gantt-redo');
    expect([dates(4), screen.said()]).toEqual(['02-09 02-09', 'Changement rétabli.']);
    await click('gantt-redo');
    await click('gantt-redo');
    expect([dates(4), dates(1), dates(2), dates(3), part('gantt-redo')]).toEqual(['02-10 02-10', '02-02 02-03', '02-04 02-05', '02-08 02-08', null]);
    // Une annulation le dit au service ; un rétablissement est un geste ordinaire.
    const undone = screen.written.filter((w) => w.method === 'items.update').map((w) => w.params.undo === true);
    expect(undone.filter(Boolean)).toHaveLength(5);
  });

  it('Ctrl + Z deux fois de suite, sans attendre : les deux gestes s’annulent ; un geste nouveau efface ce qui se rétablissait', async () => {
    await drop(4, 1);
    await drop(4, 1);
    shortcut('z');
    shortcut('z');
    await finishAll();
    expect(dates(4)).toBe('02-08 02-08');
    shortcut('y');
    await finishAll();
    expect(dates(4)).toBe('02-09 02-09');
    await drop(1, 1);
    expect(part('gantt-redo')).toBeNull();
  });

  it('une tâche ajoutée puis déplacée : les deux gestes s’annulent, puis reviennent', async () => {
    part('plan-add')!.focus();
    await person.type('Nettoyer');
    await screen.submit(doc.activeElement.closest('form')!);
    await finishAll();
    const added = screen.items.at(-1)!;
    svar.on.get('update-task')!({ id: added.id, diff: 7, task: { start: 1, end: 1 } });
    await finishAll();
    await click('gantt-undo');
    await click('gantt-undo');
    expect(screen.items.some((i) => i.id === added.id)).toBe(false);
    await click('gantt-redo');
    expect(screen.items.some((i) => i.id === added.id)).toBe(true);
    await click('gantt-redo');
    expect(part('gantt-redo')).toBeNull();
    await click('gantt-undo');
    await click('gantt-undo');
    expect([screen.items.length, part('gantt-undo')]).toEqual([5, null]);
  });

  it('un lien retiré puis remis reçoit un autre identifiant : le geste d’avant suit', async () => {
    svar.on.get('add-link')!({ link: { source: 'i3', target: 'i4', type: 'e2s' } });
    await finishAll();
    const [link] = screen.links.filter((l) => l.fromId === 'i4');
    svar.on.get('delete-link')!({ id: link!.id });
    await finishAll();
    await click('gantt-undo');
    const again = screen.links.find((l) => l.fromId === 'i4')!;
    expect(again.id).not.toBe('l4-3');
    await click('gantt-undo');
    expect(screen.links.some((l) => l.fromId === 'i4')).toBe(false);
    await click('gantt-redo');
    expect(screen.links.filter((l) => l.fromId === 'i4')).toHaveLength(1);
  });

  it('changé ailleurs entre-temps : ce geste est oublié et le dit, les précédents restent', async () => {
    await drop(4, 1);
    await drop(3, 1);
    screen.items = screen.items.map((i) => (i.id === 'i3' ? { ...i, rev: i.rev + 1, fields: { debut: '2027-03-01', echeance: '2027-03-01' } } : i));
    await screen.draw();
    await click('gantt-undo');
    expect([dates(3), screen.said()]).toEqual(['03-01 03-01', 'Impossible d’annuler : les dates ont été changées depuis']);
    await click('gantt-undo');
    expect([dates(4), part('gantt-undo')]).toEqual(['02-08 02-08', null]);
  });
});

describe('D-940 : la suite, sans écran', () => {
  const dated = (itemId: string): GanttUndo => ({ kind: 'dates', itemId, written: {}, before: {} });
  it('vingt gestes au plus ; un refus passager garde le geste, un refus définitif l’oublie', () => {
    let h = EMPTY_HISTORY;
    for (let i = 0; i < PLAN_UNDO_MAX + 3; i += 1) h = pushStep(h, { undo: dated(`i${i}`), text: `${i}` });
    expect([h.past.length, h.past[0]!.text]).toEqual([PLAN_UNDO_MAX, '3']);
    expect(afterRevert(h, 'undo', { ok: false, why: 'occupé', again: true })).toBe(h);
    expect(afterRevert(h, 'undo', { ok: false, why: 'parti', again: false })).toMatchObject({ future: [] });
    expect(afterRevert(h, 'undo', { ok: false, why: 'parti', again: false }).past).toHaveLength(PLAN_UNDO_MAX - 1);
  });
  /** Service factice : `refuse` dit par quel code une écriture d'un élément est refusée. */
  const service = (items: Record<string, Record<string, unknown>>, refuse: Record<string, string> = {}) =>
    (async (method: string, params: { id: string; fields?: object }) => {
      const code = method === 'items.get' ? undefined : refuse[params.id];
      if (code) throw Object.assign(new Error(code), { code });
      if (method === 'items.update') Object.assign(items[params.id]!.fields as object, params.fields);
      return { rev: 1, deletedAt: null, ...items[params.id] };
    }) as unknown as GanttCall;
  const moved = (itemId: string) => ({ kind: 'dates' as const, itemId, written: { d: '2' }, before: { d: '1' } });
  it('un refus de règle est définitif, une panne du disque ne l’est pas', async () => {
    const items = () => ({ a: { fields: { d: '2' } } });
    for (const code of ['VALIDATION', 'IMMUTABLE', 'CONFLICT', 'FORBIDDEN']) expect(await revertGesture(service(items(), { a: code }), moved('a'))).toMatchObject({ ok: false, again: false });
    expect(await revertGesture(service(items(), { a: 'STORAGE' }), moved('a'))).toMatchObject({ ok: false, again: true });
  });
  it('geste composé arrêté par une panne sur une tâche : ce qui reste à remettre reste dans la suite', async () => {
    const items = { a: { fields: { d: '2' } }, b: { fields: { d: '2' } }, c: { fields: { d: '2' } } };
    const refuse: Record<string, string> = { b: 'STORAGE' };
    const undo: GanttUndo = { kind: 'shift', steps: ['a', 'b', 'c'].map(moved) };
    const h = pushStep(EMPTY_HISTORY, { undo, text: 'groupe' });
    const first = await revertGesture(service(items, refuse), undo);
    const then = afterRevert(h, 'undo', first);
    expect(then.past).toEqual([{ undo: { kind: 'shift', steps: [moved('b')] }, text: 'groupe' }]);
    delete refuse.b;
    const end = afterRevert(then, 'undo', await revertGesture(service(items, refuse), then.past[0]!.undo));
    expect([end.past.length, end.future.length, items.b.fields.d]).toEqual([0, 2, '1']);
  });
  it('un ajout dont quelqu’un a noté l’avancement ou posé une date limite ne part pas à la corbeille', async () => {
    const undo: GanttUndo = { kind: 'created', itemId: 'a', rev: 1 };
    expect(await revertGesture(service({ a: { fields: {}, percentComplete: 50, actualStart: '2027-02-01' } }), undo)).toMatchObject({ ok: false, again: false });
    expect(await revertGesture(service({ a: { fields: {}, deadline: '2027-02-01' } }), undo)).toMatchObject({ ok: false, again: false });
    expect(await revertGesture(service({ a: { fields: {} } }), undo)).toMatchObject({ ok: true });
  });
  it('un ajout suit nos propres écritures, pas celles d’une autre personne', () => {
    const h = pushStep(EMPTY_HISTORY, { undo: { kind: 'created', itemId: 'a', rev: 1 }, text: '' });
    expect(afterSave(h, { id: 'a', rev: 2 }).past[0]!.undo).toMatchObject({ rev: 2 });
    expect(afterSave(h, { id: 'a', rev: 3 })).toBe(h);
    expect(afterSave(h, { id: 'b', rev: 2 })).toBe(h);
  });
  it('touches : Ctrl + Z, Ctrl + Y, Ctrl + Maj + Z', () => {
    const key = (k: string, more: object = {}) => undoKey({ key: k, ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, defaultPrevented: false, ...more });
    expect([key('z'), key('y'), key('Z', { shiftKey: true }), key('z', { ctrlKey: false }), key('z', { altKey: true }), key('a')]).toEqual(['undo', 'redo', 'redo', null, null, null]);
  });
});

describe('D-942 : plusieurs barres d’un coup', () => {
  it('glisser une barre choisie les déplace toutes, une seule annulation', async () => {
    await pick(1);
    await pick(4);
    expect(part('plan-picked')!.textContent).toContain('2 tâches choisies');
    // Du lundi au mercredi : deux jours de travail pour chacune ; 2 et 3, non choisies, sont repoussées une seule fois.
    await drop(1, 2);
    expect([dates(1), dates(4), dates(2), dates(3)]).toEqual(['02-03 02-04', '02-10 02-10', '02-05 02-08', '02-09 02-09']);
    expect(screen.said()).toBe('2 tâches déplacées de 2 jours de travail, plus tard. 2 éléments repoussés : A-2 (+ 2 j), A-3 (+ 2 j).');
    await click('gantt-undo');
    expect([dates(1), dates(4), dates(2), dates(3), part('gantt-undo')]).toEqual(['02-01 02-02', '02-08 02-08', '02-03 02-04', '02-05 02-05', null]);
  });

  it('une plage à la touche Maj ; ce qui est commencé reste et c’est dit ; rien n’est repoussé deux fois', async () => {
    await pick(1);
    await pick(5, 'range');
    await person.key('Tab');
    part('plan-picked-days')!.focus();
    await person.type('1');
    await screen.submit(part('plan-picked')!);
    await finishAll();
    expect([dates(1), dates(2), dates(3), dates(4), dates(5)]).toEqual(['02-02 02-03', '02-04 02-05', '02-08 02-08', '02-09 02-09', '02-01 02-03']);
    expect(screen.said()).toBe('4 tâches déplacées de 1 jour de travail, plus tard. 1 élément non déplacé : A-5 est déjà commencé.');
  });

  it('au clavier : la case devant le nom, puis Alt + flèche ; « Tout décocher » rend les gestes seuls', async () => {
    for (const n of [3, 4]) {
      const box = doc.body.querySelector(`input[aria-label="Choisir A-${n} pour la déplacer ou la ranger"]`)!;
      (box as unknown as { checked: boolean }).checked = true;
      await person.click(box);
      await screen.calm();
    }
    expect(part('plan-picked')!.textContent).toContain('2 tâches choisies');
    focusRow(4);
    await person.key('ArrowLeft', { altKey: true });
    await finishAll();
    // 3 dépend de 2, qui n'est pas choisie et n'avance pas : le geste est voulu, il est fait.
    expect([dates(3), dates(4)]).toEqual(['02-04 02-04', '02-05 02-05']);
    await click('plan-picked-clear');
    expect(part('plan-picked')).toBeNull();
    focusRow(4);
    await person.key('ArrowRight', { altKey: true });
    await finishAll();
    expect([dates(3), dates(4)]).toEqual(['02-04 02-04', '02-08 02-08']);
  });

  it('choisir un parent prend ses sous-tâches ; un clic simple dans le diagramme décoche tout', async () => {
    screen.items = screen.items.map((i) => (i.id === 'i3' || i.id === 'i4' ? { ...i, parentId: 'i5' } : i));
    await screen.draw();
    await pick(5);
    expect(part('plan-picked')!.textContent).toContain('2 tâches choisies');
    await drop(5, 1);
    expect([dates(3), dates(4), dates(5)]).toEqual(['02-08 02-08', '02-09 02-09', '02-01 02-03']);
    svar.on.get('select-task')!({ id: 'i1' });
    await screen.calm();
    expect(part('plan-picked')).toBeNull();
  });

  it('une tâche choisie que l’on ne peut pas modifier n’est pas repoussée par les autres, et n’est nommée qu’une fois', () => {
    const items = new Map([1, 2].map((n) => [`i${n}`, ganttItem(n, 'x', `2027-02-0${n}`, `2027-02-0${n}`)]));
    const planTasks = [...items.values()].map((i) => ({ id: i.id, start: String(i.fields.debut), end: String(i.fields.echeance), milestone: false, category: 'todo' as const, started: false }));
    const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
    const ctx = { def: ganttDef, model: { planTasks, cpmLinks: [{ pred: 'i1', succ: 'i2' }] }, rowDays: new Map(), team, projectItemIds: new Set(items.keys()), currentItem: (id: string) => items.get(id), refOf: (id: string) => items.get(id)!.ref, parentIds: new Set() };
    const plan = planGroup(ctx as never, ['i1', 'i2'], 2, (id) => (id === 'i2' ? 'droit absent' : null));
    if (!plan.ok) throw new Error(plan.why);
    expect([plan.writes.map((w) => w.item.id), plan.after.writes, plan.after.kept, plan.left]).toEqual([['i1'], [], [], [{ ref: 'A-2', why: { text: 'droit absent' } }]]);
  });

  it('rien à déplacer, nombre refusé', async () => {
    await pick(5);
    svar.on.get('update-task')!({ id: 'i4', diff: 0, task: {} });
    await screen.submit(part('plan-picked')!);
    expect([screen.said(), screen.written.length]).toEqual(['Aucune des tâches choisies ne peut être déplacée. 1 élément non déplacé : A-5 est déjà commencé.', 0]);
    expect(['3', '-2', '−4', '+1', '0', '1,5', '', '400', 'deux'].map(parseShift)).toEqual([3, -2, -4, 1, null, null, null, null, null]);
  });
});

describe('« Vérifier le planning » et « Imprimer le Gantt… » (D-943, D-944)', () => {
  it('l’impression est dans le menu « … » ; la vérification, demandée par « Analyser » (D-1290), nomme les tâches', async () => {
    await screen.open([ganttItem(1, 'Poncer', '2027-02-01', '2027-02-02'), ganttItem(2, 'Peindre', '2027-02-03', '2027-02-04')]);
    await person.click(part('gantt-more')!);
    await screen.calm();
    expect(part('gantt-print')).not.toBeNull();
    screen.analysis = 'check';
    await screen.draw();
    screen.analysis = null;
    expect(part('plan-check-headline')!.textContent).toMatch(/à regarder/);
    expect(doc.body.querySelector('[data-check="unlinked"]')!.textContent).toContain('A-1');
  });
});
