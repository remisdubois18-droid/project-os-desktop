/** D-1296 : la suite des gestes que Ctrl + Z défait hors du Kanban et du Gantt. */
import { describe, expect, it } from 'vitest';
import { afterRefusal, gestureHistory, MAX_GESTURES, type UndoOutcome, type UndoOwner } from '../../src/renderer/components/undo/last-gestures';

const settle = () => new Promise((r) => setTimeout(r, 0));

function setup() {
  const h = gestureHistory();
  const undone: string[] = [];
  const add = (name: string, more: { owner?: UndoOwner; about?: string[]; shown?: boolean; answer?: () => UndoOutcome } = {}) =>
    h.remember({ owner: more.owner, about: more.about, undo: () => (undone.push(name), more.answer?.()) }, more.shown ?? true);
  const key = async () => {
    const did = h.last();
    await settle();
    return did;
  };
  return { h, undone, add, key };
}

describe('D-1296 : suite des gestes', () => {
  it('le dernier d’abord, dix au plus, puis plus rien', async () => {
    const { undone, add, key } = setup();
    for (let i = 1; i <= MAX_GESTURES + 2; i++) add(`g${i}`);
    for (let i = 0; i < MAX_GESTURES; i++) expect(await key()).toBe(true);
    expect(await key()).toBe(false);
    expect(undone).toEqual(['g12', 'g11', 'g10', 'g9', 'g8', 'g7', 'g6', 'g5', 'g4', 'g3']);
  });

  it('deux touches rapides se suivent : la seconde attend la première', async () => {
    const { h, undone } = setup();
    let free!: () => void;
    h.remember({ undo: () => void undone.push('un') });
    h.remember({ undo: () => new Promise<void>((r) => (free = r)).then(() => void undone.push('deux')) });
    h.last();
    h.last();
    await settle();
    expect(undone).toEqual([]);
    free();
    await settle();
    expect(undone).toEqual(['deux', 'un']);
  });

  it('un écran qui écrit plus tard écrit d’abord ; sans geste de sa part, rien n’est défait (D-1391)', async () => {
    const { h, undone, add, key } = setup();
    const answers = [() => null, async () => (add('flèche'), true), async () => false];
    const leave = h.writesLate(() => answers.shift()?.() ?? null);
    add('un');
    add('deux');
    for (let i = 0; i < 3; i++) expect(await key()).toBe(true);
    expect(undone).toEqual(['deux', 'flèche']);
    leave();
    expect(await key()).toBe(true);
    expect(await key()).toBe(false);
    expect(undone).toEqual(['deux', 'flèche', 'un']);
  });

  it('annonce partie : le geste sans écran est perdu, et ceux d’avant avec lui ; celui d’un écran ouvert reste', async () => {
    const { h, undone, add, key } = setup();
    const owner = { open: true };
    const first = add('liste', { owner });
    h.hidden(first);
    const lost = add('ailleurs');
    add('liste 2', { owner });
    h.hidden(lost);
    expect(await key()).toBe(true);
    expect(await key()).toBe(false);
    expect(undone).toEqual(['liste 2']);
  });

  it('écran quitté : ses gestes ne restent que le temps de leur annonce', async () => {
    const { h, undone, add, key } = setup();
    const owner = { open: true };
    h.hidden(add('ancien', { owner }));
    const shown = add('affiché', { owner });
    h.leave(owner);
    expect(await key()).toBe(true);
    expect(await key()).toBe(false);
    expect(undone).toEqual(['affiché']);
    h.hidden(shown);
  });

  it('« encore » : le geste revient à sa place si son écran est ouvert', async () => {
    const { undone, add, key } = setup();
    const owner = { open: true };
    let tries = 0;
    add('avant', { owner });
    add('réseau', { owner, answer: () => (++tries === 1 ? 'again' : undefined) });
    for (let i = 0; i < 3; i++) await key();
    expect(undone).toEqual(['réseau', 'réseau', 'avant']);
    expect(await key()).toBe(false);
  });

  it('refus pour de bon : le tour passe au geste d’avant ; refus passager ou lot interrompu : le geste se redemande', () => {
    for (const code of ['FORBIDDEN', 'CONFLICT', 'NOT_FOUND'] as const) expect(afterRefusal({ code })).toBeUndefined();
    expect(afterRefusal({ code: 'CONFLICT', details: { batch: 'gone' } })).toBe('again');
    expect(afterRefusal({ code: 'INTERNAL' })).toBe('again');
  });

  it('bouton « Annuler », effacement pour de bon, autre écran qui tient la touche', async () => {
    const { h, undone, add, key } = setup();
    add('un');
    h.forget(add('au bouton'));
    const release = h.takeOver();
    expect(await key()).toBe(false);
    release();
    release();
    expect(await key()).toBe(true);
    add('effacé', { about: ['x', 'y'] });
    add('gardé', { about: ['x', 'z'] });
    h.forgetErased(new Set(['x', 'y']));
    await key();
    expect(await key()).toBe(false);
    expect(undone).toEqual(['un', 'gardé']);
  });
});
